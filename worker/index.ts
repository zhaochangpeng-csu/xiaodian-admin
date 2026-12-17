import { createRemoteJWKSet, jwtVerify } from 'jose'
import type { Product, Order } from '../src/model.ts'

interface Env {
  DB: D1Database
  ASSETS: Fetcher
  LOCAL_DEMO?: string
  ADMIN_PASSWORD?: string
  ACCESS_TEAM?: string
  ACCESS_AUD?: string
}

class Problem extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const json = (data: unknown, status = 200, extraHeaders?: Record<string, string>) =>
  Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  })

const random = () => crypto.randomUUID().replaceAll('-', '')
const encoder = new TextEncoder()

async function sha256Bytes(text: string) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text)))
}

async function hash(token: string) {
  const bytes = await sha256Bytes(token)
  return btoa(String.fromCharCode(...bytes))
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}

function toBase64Url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
}

async function signAdminSession(expires: number, secret: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode('xy-admin-session:' + secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, encoder.encode(String(expires))),
  )
  return `${expires}.${toBase64Url(sig)}`
}

async function verifyAdminCookie(req: Request, secret: string) {
  const cookieHeader = req.headers.get('Cookie') || ''
  const match = cookieHeader.match(/(?:^|;\s*)xy_admin=([^;]+)/)
  if (!match) return false
  const [expStr, sig] = match[1].split('.')
  const exp = Number(expStr)
  if (!expStr || !sig || !Number.isFinite(exp) || exp <= Date.now()) return false
  const expected = await signAdminSession(exp, secret)
  const expectedSig = expected.split('.')[1]
  return timingSafeEqual(encoder.encode(sig), encoder.encode(expectedSig))
}

function makeCookieHeader(value: string, url: URL, maxAge: number) {
  const secure = url.protocol === 'https:' ? '; Secure' : ''
  return `xy_admin=${value}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`
}

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined

async function canManage(req: Request, env: Env) {
  const host = new URL(req.url).hostname
  if (env.LOCAL_DEMO === 'yes' && ['127.0.0.1', 'localhost'].includes(host)) return true

  // 方式 1：免绑卡内置管理员密码 Cookie 鉴权（推荐）
  if (env.ADMIN_PASSWORD && env.ADMIN_PASSWORD.trim().length > 0) {
    if (await verifyAdminCookie(req, env.ADMIN_PASSWORD.trim())) return true
  }

  // 方式 2：兼容 Cloudflare Zero Trust Access JWT 鉴权
  const jwt = req.headers.get('Cf-Access-Jwt-Assertion')
  if (jwt && env.ACCESS_TEAM && env.ACCESS_AUD && /^[a-z0-9-]+$/.test(env.ACCESS_TEAM)) {
    const issuer = 'https://' + env.ACCESS_TEAM + '.cloudflareaccess.com'
    jwks ??= createRemoteJWKSet(new URL(issuer + '/cdn-cgi/access/certs'))
    try {
      const { payload } = await jwtVerify(jwt, jwks, {
        issuer,
        audience: env.ACCESS_AUD,
        algorithms: ['RS256'],
        requiredClaims: ['exp'],
      })
      if (payload.email) return true
    } catch {}
  }

  return false
}

async function parse(req: Request, url: URL) {
  if (req.method === 'GET') return {}
  if (req.method !== 'POST') throw new Problem(405, '不支持的方法')
  if (
    req.headers.get('Origin') !== url.origin ||
    !req.headers.get('Content-Type')?.startsWith('application/json')
  )
    throw new Problem(403, '请求来源无效')
  if (Number(req.headers.get('Content-Length')) > 256000) throw new Problem(413, '请求内容过长')
  const raw = await req.text()
  try {
    const b = JSON.parse(raw)
    if (raw.length <= 256000 && b && typeof b === 'object' && !Array.isArray(b))
      return b as Record<string, unknown>
  } catch {}
  throw new Problem(400, '数据格式错误')
}

const available = `SELECT i.id FROM inventory i WHERE i.disabled=0 AND NOT EXISTS
  (SELECT 1 FROM orders o WHERE o.item=i.id AND o.state IN ('pending','verifying','delivered'))`

const fields = 'id,name,cents,state,payer_note,created,expires,paid_at,delivered,card_key'

const PENDING_TTL_MS = 15 * 60 * 1000 // 待付款锁定 15 分钟
const VERIFYING_TTL_MS = 24 * 60 * 60 * 1000 // 提交已付款后锁定 24 小时待店主核验
const SESSION_TTL_SEC = 7 * 24 * 60 * 60 // 管理员登录态保留 7 天

async function handle(req: Request, env: Env) {
  const url = new URL(req.url)
  const path = url.pathname
  const isAdminApi = path.startsWith('/admin/api/')
  const isAdminPage = path === '/admin' || path === '/admin/'

  // 静态页面与资源（/admin 仅返回前端空壳 HTML，敏感数据全部受 /admin/api/* 保护）
  if (!path.startsWith('/api/') && !isAdminApi) {
    if (!['GET', 'HEAD'].includes(req.method)) throw new Problem(405, '不支持的方法')
    if (['/', '/admin', '/admin/'].includes(path)) url.pathname = '/index.html'
    const res = await env.ASSETS.fetch(new Request(url, req))
    const headers = new Headers(res.headers)
    headers.set(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    )
    headers.set('Referrer-Policy', 'no-referrer')
    headers.set('X-Content-Type-Options', 'nosniff')
    if (isAdminPage || url.pathname === '/index.html') headers.set('Cache-Control', 'no-store')
    return new Response(res.body, { status: res.status, headers })
  }

  const b: Record<string, unknown> = await parse(req, url)
  const route = req.method + ' ' + path

  // 管理员登录接口（免绑卡密码验证）
  if (route === 'POST /admin/api/login') {
    const secret = (env.ADMIN_PASSWORD || '').trim()
    if (!secret) {
      throw new Problem(503, '尚未在 Cloudflare 环境变量中配置 ADMIN_PASSWORD')
    }
    const input = typeof b.password === 'string' ? b.password : ''
    if (!input) throw new Problem(400, '请输入管理员密码')
    const ok = timingSafeEqual(await sha256Bytes(input), await sha256Bytes(secret))
    if (!ok) throw new Problem(401, '管理员密码错误')

    const expires = Date.now() + SESSION_TTL_SEC * 1000
    const token = await signAdminSession(expires, secret)
    return json(
      { ok: true },
      200,
      { 'Set-Cookie': makeCookieHeader(token, url, SESSION_TTL_SEC) },
    )
  }

  // 管理员退出登录接口
  if (route === 'POST /admin/api/logout') {
    return json({ ok: true }, 200, { 'Set-Cookie': makeCookieHeader('', url, 0) })
  }

  // 其余全部 /admin/api/* 强制鉴权
  if (isAdminApi && !(await canManage(req, env))) {
    throw new Problem(401, '请先登录管理后台')
  }

  const db = env.DB
  const sql = (query: string, ...args: unknown[]) =>
    args.length ? db.prepare(query).bind(...args) : db.prepare(query)
  const now = Date.now()
  const cleanup = sql(
    "UPDATE orders SET state='expired' WHERE state='pending' AND expires<=?",
    now,
  )
  const product = sql(`SELECT p.*, (SELECT COUNT(*) FROM (${available})) AS available FROM product p`)

  // 1. 公共接口：获取商品及实时可用库存
  if (route === 'GET /api/product') {
    const [, result] = await db.batch([cleanup, product])
    return json(result.results[0])
  }

  // 2. 公共接口：创建订单并锁定一条真实可用库存（15 分钟）
  if (route === 'POST /api/orders') {
    const id = 'XY' + random().slice(0, 10).toUpperCase()
    const token = random().slice(0, 20)
    const create = sql(
      `INSERT INTO orders(id,proof,item,name,cents,state,created,expires)
       SELECT ?,?,stock.id,p.name,p.cents,'pending',?,?
       FROM product p CROSS JOIN (${available} ORDER BY i.id ASC LIMIT 1) stock
       WHERE p.listed=1 AND p.cents=?
       RETURNING ${fields}`,
      id,
      await hash(token),
      now,
      now + PENDING_TTL_MS,
      Number(b.cents) || 0,
    )
    const [, result] = await db.batch<Order>([cleanup, create])
    if (!result.results.length) throw new Problem(409, '当前已售罄或价格已更新，请刷新后再试')
    return json({ order: result.results[0], token, now }, 201)
  }

  // 3. 公共接口：查询订单 / 提交已付款 / 主动取消未付订单
  if (['POST /api/query', 'POST /api/mark-paid', 'POST /api/cancel'].includes(route)) {
    if (typeof b.id !== 'string' || typeof b.token !== 'string' || !b.token.trim())
      throw new Problem(400, '请输入订单号和查询口令')
    const key = [b.id.trim().toUpperCase(), await hash(b.token.trim())]
    const statements = [cleanup]

    if (path === '/api/mark-paid') {
      const note = typeof b.payer_note === 'string' ? b.payer_note.trim().slice(0, 64) : ''
      statements.push(
        sql(
          `UPDATE orders
           SET state='verifying', payer_note=?, paid_at=?, expires=?
           WHERE id=? AND proof=? AND state='pending' AND expires>?`,
          note,
          now,
          now + VERIFYING_TTL_MS,
          ...key,
          now,
        ),
      )
    } else if (path === '/api/cancel') {
      statements.push(
        sql(
          `UPDATE orders
           SET state='cancelled'
           WHERE id=? AND proof=? AND state='pending'`,
          ...key,
        ),
      )
    }

    statements.push(sql(`SELECT ${fields} FROM orders WHERE id=? AND proof=?`, ...key))
    const order = (await db.batch<Order>(statements)).at(-1)?.results[0]
    if (!order) throw new Problem(404, '订单号或查询口令不正确')
    return json({ order, now })
  }

  // 4. 后台接口：看板数据（支持待核验 / 全部订单 / 已售记录 / 库存管理）
  if (route === 'GET /admin/api/dashboard') {
    const term = (url.searchParams.get('q') || '').trim().slice(0, 64)
    const upperTerm = term.toUpperCase()
    const day = Math.floor((now + 28800000) / 86400000) * 86400000 - 28800000
    const offset = Math.max(0, Math.floor(Number(url.searchParams.get('page')) || 0)) * 30
    const mode = url.searchParams.get('mode') || 'verifying'

    const listQuery =
      mode === 'inventory'
        ? sql(
            `SELECT i.id, i.payload, i.created,
                    COALESCE(o.state, 'available') AS state,
                    o.id AS orderId
             FROM inventory i
             LEFT JOIN orders o ON o.item=i.id AND o.state IN ('pending','verifying','delivered')
             WHERE i.disabled=0
               AND (?='' OR CAST(i.id AS TEXT)=? OR instr(lower(i.payload), lower(?))>0)
             ORDER BY
               CASE COALESCE(o.state, 'available')
                 WHEN 'available' THEN 0
                 WHEN 'verifying' THEN 1
                 WHEN 'pending' THEN 2
                 ELSE 3
               END,
               i.id DESC
             LIMIT 31 OFFSET ?`,
            term,
            term,
            term,
            offset,
          )
        : mode === 'verifying'
          ? sql(
              `SELECT o.${fields.replaceAll(',', ',o.')}, o.item, i.payload AS preview
               FROM orders o
               JOIN inventory i ON i.id=o.item
               WHERE o.state='verifying'
                 AND (?='' OR instr(o.id, ?)>0 OR instr(lower(o.payer_note), lower(?))>0)
               ORDER BY o.paid_at ASC, o.created ASC
               LIMIT 31 OFFSET ?`,
              term,
              upperTerm,
              term,
              offset,
            )
          : mode === 'sold'
            ? sql(
                `SELECT o.${fields.replaceAll(',', ',o.')}, o.item, i.payload AS preview
                 FROM orders o
                 JOIN inventory i ON i.id=o.item
                 WHERE o.state='delivered'
                   AND (?='' OR instr(o.id, ?)>0 OR instr(lower(o.card_key), lower(?))>0 OR instr(lower(o.payer_note), lower(?))>0)
                 ORDER BY o.delivered DESC, o.id DESC
                 LIMIT 31 OFFSET ?`,
                term,
                upperTerm,
                term,
                term,
                offset,
              )
            : sql(
                `SELECT o.${fields.replaceAll(',', ',o.')}, o.item, i.payload AS preview
                 FROM orders o
                 JOIN inventory i ON i.id=o.item
                 WHERE (?='' OR instr(o.id, ?)>0 OR instr(lower(COALESCE(o.card_key,'')), lower(?))>0 OR instr(lower(o.payer_note), lower(?))>0)
                 ORDER BY o.created DESC, o.id DESC
                 LIMIT 31 OFFSET ?`,
                term,
                upperTerm,
                term,
                term,
                offset,
              )

    const [, p, stats, records] = await db.batch([
      cleanup,
      product,
      sql(
        `SELECT
          (SELECT COUNT(*) FROM orders WHERE created>=?) today,
          (SELECT COALESCE(SUM(cents),0) FROM sold WHERE delivered>=?) revenue,
          (SELECT COUNT(*) FROM sold) sold,
          (SELECT COUNT(*) FROM orders WHERE state='pending') pending,
          (SELECT COUNT(*) FROM orders WHERE state='verifying') verifying`,
        day,
        day,
      ),
      listQuery,
    ])

    const rows = records.results.slice(0, 30)
    return json({
      product: p.results[0],
      stats: stats.results[0],
      orders: mode === 'inventory' ? [] : rows,
      inventory: mode === 'inventory' ? rows : [],
      more: records.results.length > 30,
    })
  }

  // 5. 后台接口：一键确认收款并发货
  if (route === 'POST /admin/api/confirm-order') {
    if (typeof b.id !== 'string' || !b.id.trim()) throw new Problem(400, '缺少订单号')
    const orderId = b.id.trim().toUpperCase()
    const confirm = sql(
      `UPDATE orders
       SET state='delivered',
           paid_at=COALESCE(paid_at, ?),
           delivered=?,
           card_key=(SELECT payload FROM inventory WHERE id=orders.item)
       WHERE id=? AND state IN ('verifying','pending')
       RETURNING id`,
      now,
      now,
      orderId,
    )
    const [, result] = await db.batch([cleanup, confirm])
    if (!result.results.length)
      throw new Problem(409, '该订单已发货、已取消或已过期，请刷新列表后确认')
    return json({ ok: true })
  }

  // 6. 后台接口：驳回/关闭未到账订单（立即释放库存回可用池）
  if (route === 'POST /admin/api/reject-order') {
    if (typeof b.id !== 'string' || !b.id.trim()) throw new Problem(400, '缺少订单号')
    const orderId = b.id.trim().toUpperCase()
    const reject = sql(
      `UPDATE orders
       SET state='cancelled'
       WHERE id=? AND state IN ('verifying','pending')
       RETURNING id`,
      orderId,
    )
    const [, result] = await db.batch([cleanup, reject])
    if (!result.results.length) throw new Problem(409, '该订单状态已变更，无法驳回')
    return json({ ok: true })
  }

  // 7. 后台接口：批量导入真实账号卡密
  if (route === 'POST /admin/api/import') {
    if (typeof b.lines !== 'string' || !b.lines.trim())
      throw new Problem(400, '请粘贴要导入的账号卡密（每行一条）')
    const uniqueLines = Array.from(
      new Set(
        b.lines
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter((s) => s.length > 0),
      ),
    )
    if (!uniqueLines.length) throw new Problem(400, '未检测到有效卡密')
    if (uniqueLines.length > 200) throw new Problem(400, '单次最多导入 200 条卡密')
    if (uniqueLines.some((l) => l.length > 500))
      throw new Problem(400, '单条卡密长度不能超过 500 字符')

    const stmts = uniqueLines.map((line) =>
      sql(
        'INSERT OR IGNORE INTO inventory(payload, disabled, created) VALUES (?, 0, ?) RETURNING id',
        line,
        now,
      ),
    )
    const results = await db.batch(stmts)
    const added = results.reduce((acc, r) => acc + (r.results?.length ? 1 : 0), 0)
    const skipped = uniqueLines.length - added
    return json({ ok: true, added, skipped })
  }

  // 8. 后台接口：手动将某条可用库存标记为已售
  if (route === 'POST /admin/api/mark-sold') {
    if (typeof b.item !== 'number' || !Number.isSafeInteger(b.item) || b.item < 1)
      throw new Problem(400, '请选择有效的可用库存')
    const note = typeof b.payer_note === 'string' ? b.payer_note.trim().slice(0, 64) : '后台手动售出'
    const mark = sql(
      `INSERT INTO orders(id,proof,item,name,cents,state,payer_note,created,expires,paid_at,delivered,card_key)
       SELECT ?,'',i.id,p.name,p.cents,'delivered',?,?,?,?,?,i.payload
       FROM product p
       CROSS JOIN inventory i
       WHERE i.id=? AND i.disabled=0
         AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.item=i.id AND o.state IN ('pending','verifying','delivered'))
         AND p.cents=?
       RETURNING item`,
      'MD' + random().slice(0, 10).toUpperCase(),
      note || '后台手动售出',
      now,
      now,
      now,
      now,
      b.item,
      Number(b.cents) || 0,
    )
    const [, result] = await db.batch([cleanup, mark])
    if (!result.results.length)
      throw new Problem(409, '该账号已不可用或商品价格已变更，请刷新后再试')
    return json({ ok: true })
  }

  // 9. 后台接口：移除一条可用库存
  if (route === 'POST /admin/api/remove-stock') {
    if (typeof b.item !== 'number' || !Number.isSafeInteger(b.item) || b.item < 1)
      throw new Problem(400, '请选择有效的库存编号')
    const [, check] = await db.batch([
      cleanup,
      sql(
        `SELECT i.id,
                (SELECT COUNT(*) FROM orders o WHERE o.item=i.id AND o.state IN ('pending','verifying','delivered')) AS active_cnt,
                (SELECT COUNT(*) FROM orders o WHERE o.item=i.id) AS total_cnt
         FROM inventory i WHERE i.id=? AND i.disabled=0`,
        b.item,
      ),
    ])
    const row = check.results[0] as
      | { id: number; active_cnt: number; total_cnt: number }
      | undefined
    if (!row) throw new Problem(404, '库存不存在或已移除')
    if (row.active_cnt > 0) throw new Problem(409, '该库存已被订单锁定或已售出，无法移除')

    if (row.total_cnt === 0) {
      await sql('DELETE FROM inventory WHERE id=?', b.item).run()
    } else {
      await sql('UPDATE inventory SET disabled=1 WHERE id=?', b.item).run()
    }
    return json({ ok: true })
  }

  // 10. 后台接口：更新商品信息、价格、上下架状态与教程文案
  if (route === 'POST /admin/api/product') {
    const text = (key: keyof Product, max: number) => {
      const value = b[key]
      if (typeof value !== 'string' || !value.trim() || value.length > max)
        throw new Problem(400, '请检查内容和字数')
      return value.trim()
    }
    if (
      typeof b.cents !== 'number' ||
      !Number.isInteger(b.cents) ||
      b.cents < 1 ||
      b.cents > 9999999 ||
      ![0, 1].includes(Number(b.listed))
    )
      throw new Problem(400, '请检查价格及上架状态')
    await sql(
      'UPDATE product SET name=?,description=?,cents=?,listed=?,notice=?,guide=?,faq=?,support=? WHERE id=1',
      text('name', 48),
      text('description', 300),
      b.cents,
      Number(b.listed),
      text('notice', 200),
      text('guide', 3000),
      text('faq', 3000),
      text('support', 3000),
    ).run()
    return json({ ok: true })
  }

  // 11. 后台接口：导出全部已售记录 CSV
  if (route === 'GET /admin/api/export-sold') {
    const { results } = await sql(
      'SELECT id, item, name, cents, payer_note, delivered, card_key FROM sold ORDER BY delivered DESC',
    ).all<{
      id: string
      item: number
      name: string
      cents: number
      payer_note: string
      delivered: number
      card_key: string
    }>()
    const esc = (v: unknown) => '"' + String(v ?? '').replaceAll('"', '""') + '"'
    const lines = [
      '\uFEFF订单号,库存编号,商品名称,金额(元),付款备注,发货时间(北京时间),已售卡密',
      ...results.map((r) =>
        [
          r.id,
          r.item,
          r.name,
          (r.cents / 100).toFixed(2),
          r.payer_note,
          new Date(r.delivered).toLocaleString('zh-CN', {
            timeZone: 'Asia/Shanghai',
            hour12: false,
          }),
          r.card_key,
        ]
          .map(esc)
          .join(','),
      ),
    ]
    return new Response(lines.join('\r\n'), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="sold-records.csv"',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  }

  throw new Problem(404, '接口不存在')
}

export default {
  async fetch(req: Request, env: Env) {
    try {
      return await handle(req, env)
    } catch (error) {
      if (error instanceof Problem) return json({ error: error.message }, error.status)
      console.error(
        'Store request failed',
        new URL(req.url).pathname,
        error instanceof Error ? error.name : 'unknown',
      )
      return json({ error: '服务暂时不可用，请稍后重试' }, 503)
    }
  },
}
