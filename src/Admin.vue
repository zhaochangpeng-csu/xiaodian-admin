<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { api, ApiError, message } from './api'
import { date, price, labels, type Product, type Dashboard } from './model'
import {
  RefreshCw,
  Plus,
  Search,
  Check,
  X,
  Download,
  Trash2,
  Eye,
  EyeOff,
  Copy,
  Lock,
  LogOut,
} from 'lucide-vue-next'

const tabs = [
  { key: 'verifying', label: '待核验订单' },
  { key: 'all', label: '全部订单' },
  { key: 'sold', label: '已售记录' },
  { key: 'inventory', label: '账号库存' },
  { key: 'product', label: '商品与教程' },
] as const

const stockStates: Record<string, string> = {
  available: '可用',
  pending: '待付款锁定',
  verifying: '待核验锁定',
  delivered: '已售出',
}

const needLogin = ref(false),
  password = ref(''),
  loginError = ref('')

const tab = ref(0),
  page = ref(0),
  term = ref(''),
  importLines = ref(''),
  revealSecrets = ref(false)

const data = ref<Dashboard>(),
  edit = ref<Product>(),
  amount = ref(''),
  error = ref(''),
  info = ref(''),
  busy = ref(false)

const confirmDialog = ref<HTMLDialogElement>()
const pendingAction = ref<{
  kind: 'confirm-order' | 'reject-order' | 'mark-sold' | 'remove-stock'
  title: string
  desc: string
  payload: Record<string, unknown>
  danger?: boolean
} | null>(null)
const manualNote = ref('')

const fields = [
  ['description', '商品描述', 300],
  ['notice', '首页公告', 200],
  ['guide', '使用教程', 3000],
  ['faq', '注意事项与常见问题', 3000],
  ['support', '售后说明', 3000],
] as const

function maskCard(raw: string) {
  if (revealSecrets.value) return raw
  const parts = raw.split(/-{3,}/)
  if (parts.length >= 3) {
    const email = parts[0]
    const maskedEmail = email.length > 6 ? email.slice(0, 4) + '***' + email.slice(-6) : email
    return `${maskedEmail} ----- ****** ------ ******`
  }
  return raw.length > 10 ? raw.slice(0, 5) + '******' + raw.slice(-3) : '******'
}

async function copyText(val: string) {
  try {
    await navigator.clipboard.writeText(val)
    info.value = '已复制到剪贴板'
  } catch {
    error.value = '复制失败，请手动选中复制'
  }
}

async function doLogin() {
  if (busy.value || !password.value) return
  busy.value = true
  loginError.value = ''
  try {
    await api('/admin/api/login', { password: password.value })
    password.value = ''
    needLogin.value = false
    busy.value = false
    await run()
  } catch (e) {
    loginError.value = message(e)
    busy.value = false
  }
}

async function doLogout() {
  if (busy.value) return
  busy.value = true
  try {
    await api('/admin/api/logout', {})
  } catch {}
  data.value = undefined
  edit.value = undefined
  needLogin.value = true
  busy.value = false
}

function askAction(
  kind: NonNullable<typeof pendingAction.value>['kind'],
  title: string,
  desc: string,
  payload: Record<string, unknown>,
  danger = false,
) {
  manualNote.value = ''
  pendingAction.value = { kind, title, desc, payload, danger }
  confirmDialog.value?.showModal()
}

function executePending() {
  if (!pendingAction.value) return
  const act = pendingAction.value
  const payload =
    act.kind === 'mark-sold' ? { ...act.payload, payer_note: manualNote.value } : act.payload
  confirmDialog.value?.close()
  pendingAction.value = null
  void run(act.kind, payload)
}

async function run(action = '', body?: unknown, silent = false) {
  if (busy.value) return
  if (!silent) {
    busy.value = true
    error.value = ''
    info.value = ''
  }
  try {
    if (action) {
      const res = await api<{ ok?: boolean; added?: number; skipped?: number }>(
        '/admin/api/' + action,
        body,
      )
      if (action === 'import') {
        importLines.value = ''
        term.value = ''
        page.value = 0
        info.value = `成功导入 ${res.added ?? 0} 个新账号${res.skipped ? `（已自动跳过 ${res.skipped} 条重复记录）` : ''}`
      } else if (action === 'confirm-order') {
        info.value = '已确认收款并自动发卡，该账号已归档至已售库'
      } else if (action === 'reject-order') {
        info.value = '已关闭订单并立即释放账号库存'
      } else if (action === 'mark-sold') {
        info.value = '已将该账号手动标记为已售并存入已售库'
      } else if (action === 'remove-stock') {
        info.value = '已移除该条可用库存'
      } else if (action === 'product') {
        info.value = '商品设置与教程文案已保存'
      }
    }
    const mode = tabs[tab.value].key === 'product' ? 'verifying' : tabs[tab.value].key
    data.value = await api<Dashboard>(
      '/admin/api/dashboard?' +
        new URLSearchParams({
          page: String(page.value),
          mode,
          q: term.value,
        }),
    )
    needLogin.value = false
    if (!silent || !edit.value) {
      edit.value = { ...data.value.product }
      amount.value = price(edit.value.cents)
    }
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      needLogin.value = true
      data.value = undefined
    } else if (!silent) {
      error.value = message(e)
    }
  } finally {
    if (!silent) busy.value = false
  }
}

function changePage(next: number) {
  page.value = next
  void run()
}

function select(i: number) {
  tab.value = i
  term.value = ''
  page.value = 0
  void run()
}

let autoRefresh: number
onMounted(() => {
  document.title = '管理后台 · 星屿小店'
  void run()
  autoRefresh = window.setInterval(() => {
    if (
      !document.hidden &&
      !needLogin.value &&
      !confirmDialog.value?.open &&
      tab.value !== 4 &&
      !busy.value
    ) {
      void run('', undefined, true)
    }
  }, 15000)
})

onUnmounted(() => {
  clearInterval(autoRefresh)
})
</script>

<template>
  <main class="wrap admin">
    <!-- 管理员登录卡片（未登录时显示） -->
    <section v-if="needLogin" class="box p-7 md:p-10 max-w-md mx-auto mt-10">
      <div class="flex items-center gap-3 mb-2">
        <span class="tile"><Lock /></span>
        <h1>管理员登录</h1>
      </div>
      <p class="subtle mb-6">
        请输入你在 Cloudflare 环境变量中设置的 <code>ADMIN_PASSWORD</code> 登录店铺后台。
      </p>
      <form class="grid gap-4" @submit.prevent="doLogin">
        <label>
          管理员密码
          <input
            v-model="password"
            type="password"
            autocomplete="current-password"
            placeholder="请输入管理密码"
            required
            autofocus
          />
        </label>
        <p v-if="loginError" class="warning m-0" role="alert">{{ loginError }}</p>
        <button class="primary" :disabled="busy || !password">
          {{ busy ? '正在验证…' : '登录后台' }}
        </button>
      </form>
    </section>

    <!-- 已登录后台主界面 -->
    <template v-else>
      <div class="flex flex-wrap justify-between items-center gap-3">
        <h1>店铺管理</h1>
        <div class="flex items-center gap-2 flex-wrap">
          <button class="outline" @click="revealSecrets = !revealSecrets">
            <EyeOff v-if="revealSecrets" /><Eye v-else />{{
              revealSecrets ? '隐藏卡密' : '显示明文'
            }}
          </button>
          <button class="outline" :disabled="busy" @click="run()"><RefreshCw />刷新</button>
          <button class="outline" :disabled="busy" @click="doLogout"><LogOut />退出</button>
        </div>
      </div>

      <p v-if="error" class="warning" role="alert">{{ error }}</p>

      <template v-if="data && edit">
        <div class="grid grid-cols-2 md:grid-cols-5 gap-3 my-6">
          <div class="box p-5" :class="{ 'ring-2 ring-amber-400': data.stats.verifying > 0 }">
            <p class="subtle">待核验发卡</p>
            <h2 :class="data.stats.verifying > 0 ? 'text-amber-600' : ''">
              {{ data.stats.verifying }}
            </h2>
          </div>
          <div class="box p-5">
            <p class="subtle">可用账号库存</p>
            <h2 :class="data.product.available === 0 ? 'text-red-600' : 'text-emerald-700'">
              {{ data.product.available }}
            </h2>
          </div>
          <div class="box p-5">
            <p class="subtle">今日订单</p>
            <h2>{{ data.stats.today }}</h2>
          </div>
          <div class="box p-5">
            <p class="subtle">今日成交额</p>
            <h2>¥{{ price(data.stats.revenue) }}</h2>
          </div>
          <div class="box p-5 col-span-2 md:col-span-1">
            <p class="subtle">累计已售</p>
            <h2>{{ data.stats.sold }}</h2>
          </div>
        </div>

        <div class="flex gap-2 flex-wrap mb-5">
          <button
            v-for="(t, i) in tabs"
            :key="t.key"
            class="outline"
            :class="{ selected: i === tab }"
            :disabled="busy"
            @click="select(i)"
          >
            {{ t.label }}
            <span v-if="t.key === 'verifying' && data.stats.verifying > 0" class="badge">{{
              data.stats.verifying
            }}</span>
          </button>
        </div>

        <section class="box p-5 md:p-8">
          <p v-if="info" class="text-emerald-700 font-medium mb-4" role="status">{{ info }}</p>

          <template v-if="tab <= 3">
            <form
              v-if="tab === 3"
              class="mb-6 pb-6 border-b border-gray-100"
              @submit.prevent="run('import', { lines: importLines })"
            >
              <h2>批量导入账号卡密</h2>
              <p class="subtle my-2">
                可用 {{ data.product.available }} 个 · 待付款锁定 {{ data.stats.pending }} 个 ·
                待核验锁定 {{ data.stats.verifying }} 个 · 累计已售 {{ data.stats.sold }} 个
              </p>
              <label class="block">
                每行粘贴一条（格式：<code>账号-----密码------2fa</code>，系统自动去重，已售过的账号无法重复入库）
                <textarea
                  v-model="importLines"
                  rows="5"
                  placeholder="user1@example.com-----Pass123456------JBSWY3DPEHPK3PXP&#10;user2@example.com-----Pass654321------KRSXG5CTMVRXEZLU"
                  required
                ></textarea>
              </label>
              <div class="mt-3">
                <button class="primary max-w-xs" :disabled="busy || !importLines.trim()">
                  <Plus />立即导入库存
                </button>
              </div>
            </form>

            <div class="flex flex-wrap gap-2 mb-5 items-center">
              <form class="flex gap-2 flex-1 min-w-[220px]" @submit.prevent="changePage(0)">
                <input
                  type="search"
                  v-model="term"
                  :placeholder="
                    tab === 3 ? '搜索库存编号或账号邮箱' : '搜索订单号、付款备注或卡密邮箱'
                  "
                  maxlength="64"
                />
                <button class="outline shrink-0" :disabled="busy"><Search />搜索</button>
              </form>
              <a
                v-if="tab === 2"
                href="/admin/api/export-sold"
                class="outline shrink-0"
                download="sold-records.csv"
              >
                <Download />导出已售 CSV
              </a>
            </div>

            <div v-if="tab === 3">
              <div
                v-for="row in data.inventory"
                :key="row.id"
                class="flex flex-wrap gap-3 items-center justify-between py-3.5 border-t border-gray-100"
              >
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2 flex-wrap">
                    <strong>#{{ row.id }}</strong>
                    <span class="state-pill" :class="row.state">{{ stockStates[row.state] }}</span>
                    <span class="subtle text-xs" v-if="row.orderId">订单 {{ row.orderId }}</span>
                  </div>
                  <p class="mt-1 font-mono text-xs text-gray-700 break-all">
                    {{ maskCard(row.payload) }}
                  </p>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <button class="outline" @click="copyText(row.payload)" title="复制卡密">
                    <Copy />复制
                  </button>
                  <button
                    v-if="row.state === 'available'"
                    class="outline"
                    :disabled="busy"
                    @click="
                      askAction(
                        'mark-sold',
                        '确认手动标为已售？',
                        `库存 #${row.id} 将按 ¥${price(data.product.cents)} 记入已售库，不再参与线上售卖。`,
                        { item: row.id, cents: data.product.cents },
                      )
                    "
                  >
                    标记已售
                  </button>
                  <button
                    v-if="row.state === 'available'"
                    class="outline text-red-600"
                    :disabled="busy"
                    @click="
                      askAction(
                        'remove-stock',
                        '确认移除该库存？',
                        `将从可用库存中移除 #${row.id}（仅建议在卡密录错时使用）。`,
                        { item: row.id },
                        true,
                      )
                    "
                  >
                    <Trash2 />移除
                  </button>
                </div>
              </div>
            </div>

            <div v-else class="overflow-auto">
              <table class="w-full text-left text-sm">
                <thead>
                  <tr>
                    <th>时间（北京时间）</th>
                    <th>订单号 / 备注</th>
                    <th>金额 / 状态</th>
                    <th>对应账号卡密</th>
                    <th v-if="tab <= 1">操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="o in data.orders" :key="o.id">
                    <td class="whitespace-nowrap">
                      <div>{{ date(o.created) }}</div>
                      <p class="subtle text-xs" v-if="o.delivered">
                        发货：{{ date(o.delivered) }}
                      </p>
                      <p class="subtle text-xs" v-else-if="o.paid_at">
                        付款：{{ date(o.paid_at) }}
                      </p>
                    </td>
                    <td>
                      <strong class="font-mono">{{ o.id }}</strong>
                      <p class="subtle text-xs" v-if="o.payer_note">备注：{{ o.payer_note }}</p>
                      <p class="subtle text-xs">库存 #{{ o.item }}</p>
                    </td>
                    <td class="whitespace-nowrap">
                      <div>¥{{ price(o.cents) }}</div>
                      <span class="state-pill mt-1" :class="o.state">
                        {{ o.id.startsWith('MD') ? '手动售出' : labels[o.state] }}
                      </span>
                    </td>
                    <td class="max-w-xs">
                      <div class="font-mono text-xs break-all">
                        {{ maskCard(o.card_key || o.preview) }}
                      </div>
                      <button
                        v-if="o.card_key"
                        class="link text-xs mt-1 justify-start"
                        @click="copyText(o.card_key)"
                      >
                        <Copy class="w-3 h-3" />复制卡密
                      </button>
                    </td>
                    <td v-if="tab <= 1" class="whitespace-nowrap">
                      <div
                        v-if="o.state === 'verifying' || o.state === 'pending'"
                        class="flex items-center gap-2"
                      >
                        <button
                          class="outline selected"
                          :disabled="busy"
                          @click="
                            askAction(
                              'confirm-order',
                              '确认已收到 ¥' + price(o.cents) + ' 并发货？',
                              `订单 ${o.id}（库存 #${o.item}）将立即发货并写入已售库，买家页面会自动显示该账号卡密。`,
                              { id: o.id },
                            )
                          "
                        >
                          <Check />确认发货
                        </button>
                        <button
                          class="outline text-red-600"
                          :disabled="busy"
                          @click="
                            askAction(
                              'reject-order',
                              '未收到款，关闭并释放库存？',
                              `订单 ${o.id} 将标记为已取消，库存 #${o.item} 会立即回到可用库存池供其他买家购买。`,
                              { id: o.id },
                              true,
                            )
                          "
                        >
                          <X />驳回
                        </button>
                      </div>
                      <span v-else class="subtle">—</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <p v-if="!data.orders.length && !data.inventory.length" class="text-center p-8 subtle">
              {{ tab === 0 ? '当前没有待核验的订单' : '暂无记录' }}
            </p>

            <div class="flex gap-3 mt-4 items-center">
              <button class="outline" :disabled="busy || !page" @click="changePage(page - 1)">
                上一页
              </button>
              <span>第 {{ page + 1 }} 页</span>
              <button class="outline" :disabled="busy || !data.more" @click="changePage(page + 1)">
                下一页
              </button>
            </div>
          </template>

          <form
            v-else
            class="grid gap-5"
            @submit.prevent="run('product', { ...edit, cents: Math.round(Number(amount) * 100) })"
          >
            <label>商品名称<input v-model="edit.name" maxlength="48" required /></label>
            <label
              >商品售价（元，修改价格后请同步替换收款码图片）<input
                v-model="amount"
                type="number"
                min="0.01"
                max="99999.99"
                step="0.01"
                required
            /></label>
            <label class="flex items-center gap-2"
              ><input
                type="checkbox"
                v-model="edit.listed"
                :true-value="1"
                :false-value="0"
              />上架销售（取消勾选后前台将显示暂未上架）</label
            >
            <label v-for="[field, title, max] in fields" :key="field"
              >{{ title
              }}<textarea
                :rows="max > 300 ? 6 : 2"
                :maxlength="max"
                required
                v-model="edit[field]"
              ></textarea>
            </label>
            <button class="primary max-w-xs" :disabled="busy">保存商品与教程</button>
          </form>
        </section>
      </template>

      <dialog ref="confirmDialog" aria-labelledby="confirm-title">
        <template v-if="pendingAction">
          <h2 id="confirm-title">{{ pendingAction.title }}</h2>
          <p class="my-4 subtle">{{ pendingAction.desc }}</p>
          <label v-if="pendingAction.kind === 'mark-sold'" class="block mb-4">
            售出备注（选填，例如买家微信/私聊渠道）
            <input v-model.trim="manualNote" maxlength="64" placeholder="如：微信私聊成交" />
          </label>
          <div class="flex justify-end gap-3">
            <button class="outline" @click="confirmDialog?.close()">取消</button>
            <button
              class="primary w-auto px-5"
              :class="{ danger: pendingAction.danger }"
              :disabled="busy"
              @click="executePending"
            >
              确认执行
            </button>
          </div>
        </template>
      </dialog>
    </template>
  </main>
</template>
