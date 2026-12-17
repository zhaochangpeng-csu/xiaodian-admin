import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import worker from '../worker/index.ts'

function fixture(extraEnv = {}) {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('../migrations/0001_store.sql', import.meta.url), 'utf8'))
  const DB = {
    prepare(sql) {
      const s = db.prepare(sql)
      return {
        args: [],
        bind(...args) {
          this.args = args
          return this
        },
        run() {
          return { results: s.all(...this.args) }
        },
        all() {
          return Promise.resolve({ results: s.all(...this.args) })
        },
      }
    },
    async batch(stmts) {
      db.exec('BEGIN')
      try {
        const out = stmts.map((s) => s.run())
        db.exec('COMMIT')
        return out
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
  }
  const env = {
    DB,
    LOCAL_DEMO: 'yes',
    ASSETS: { fetch: async () => new Response('<html></html>') },
    ...extraEnv,
  }
  const call = async (path, body, origin = 'http://127.0.0.1:8787', cookie = '') => {
    const headers = {}
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
      headers['Origin'] = origin
    }
    if (cookie) headers['Cookie'] = cookie
    const res = await worker.fetch(
      new Request(origin + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      env,
    )
    const contentType = res.headers.get('Content-Type') || ''
    return {
      status: res.status,
      setCookie: res.headers.get('Set-Cookie') || '',
      data: contentType.includes('application/json') ? await res.json() : await res.text(),
    }
  }
  return { db, call }
}

test('full production flow: import -> buy -> mark-paid -> confirm -> sold out -> no double sell', async () => {
  const { db, call } = fixture()
  const card = 'plus1@example.com-----SecretPass123------JBSWY3DPEHPK3PXP'

  let p = await call('/api/product')
  assert.equal(p.status, 200)
  assert.equal(p.data.available, 0)

  let imp = await call('/admin/api/import', { lines: `${card}\n\n${card}` })
  assert.equal(imp.status, 200)
  assert.equal(imp.data.added, 1)

  const created = await call('/api/orders', { cents: 1500 })
  assert.equal(created.status, 201)
  assert.equal(created.data.order.card_key, null)

  const paid = await call('/api/mark-paid', {
    id: created.data.order.id,
    token: created.data.token,
    payer_note: '支付宝昵称测试',
  })
  assert.equal(paid.status, 200)
  assert.equal(paid.data.order.state, 'verifying')

  const confirmed = await call('/admin/api/confirm-order', { id: created.data.order.id })
  assert.equal(confirmed.status, 200)

  const queried = await call('/api/query', {
    id: created.data.order.id,
    token: created.data.token,
  })
  assert.equal(queried.status, 200)
  assert.equal(queried.data.order.state, 'delivered')
  assert.equal(queried.data.order.card_key, card)

  const soldRows = db.prepare('SELECT * FROM sold').all()
  assert.equal(soldRows.length, 1)
})

test('built-in ADMIN_PASSWORD cookie authentication works without Zero Trust', async () => {
  const origin = 'https://mai-gpt-plus-hao-ke-yong-codex-astra.ccwu.cc'
  const { call } = fixture({ LOCAL_DEMO: '', ADMIN_PASSWORD: 'MyStrongPassword2026!' })

  // 1. 未登录访问后台接口 -> 401
  const unauth = await call('/admin/api/dashboard', undefined, origin)
  assert.equal(unauth.status, 401)

  // 2. 错误密码 -> 401
  const bad = await call('/admin/api/login', { password: 'wrong' }, origin)
  assert.equal(bad.status, 401)

  // 3. 正确密码 -> 200 并签发 HttpOnly Cookie
  const ok = await call('/admin/api/login', { password: 'MyStrongPassword2026!' }, origin)
  assert.equal(ok.status, 200)
  assert.ok(ok.setCookie.includes('xy_admin='))
  assert.ok(ok.setCookie.includes('HttpOnly'))
  assert.ok(ok.setCookie.includes('Secure'))

  const cookiePair = ok.setCookie.split(';')[0]
  const authed = await call('/admin/api/dashboard', undefined, origin, cookiePair)
  assert.equal(authed.status, 200)
})
