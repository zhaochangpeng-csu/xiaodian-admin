<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, defineAsyncComponent, nextTick } from 'vue'
import {
  BookOpen,
  ReceiptText,
  ShoppingBag,
  Zap,
  ShieldCheck,
  ChevronDown,
  CircleHelp,
  Headphones,
  Copy,
  Check,
  X,
  CircleCheck,
  CircleX,
  Clock3,
  ArrowRight,
  RefreshCw,
  Info,
  KeyRound,
  Search,
  History,
  ExternalLink,
  Hourglass,
} from 'lucide-vue-next'
import PassArt from './PassArt.vue'
import { api, message } from './api'
import {
  price,
  labels,
  date,
  parseCardKey,
  type Product,
  type Order,
  type Key,
  type Receipt,
} from './model'

const admin = location.pathname.startsWith('/admin')
const Admin = defineAsyncComponent(() => import('./Admin.vue'))

const product = ref<Product>()
const error = ref(''),
  loading = ref(true),
  busy = ref(false)
const dialog = ref<HTMLDialogElement>()
const view = ref<'checkout' | 'verifying' | 'query' | 'result'>('query')
const key = ref<Key>({ id: '', token: '' })
const payerNote = ref('')
const order = ref<Order>()
const time = ref(Date.now()),
  offset = ref(0)
const feedback = ref(''),
  localSaved = ref(true)
const recent = ref<Key[]>([])

const left = computed(() =>
  Math.max(0, Math.ceil(((order.value?.expires || 0) - time.value) / 1000)),
)
const timer = computed(() =>
  [Math.floor(left.value / 60), left.value % 60].map((s) => String(s).padStart(2, '0')).join(':'),
)
const stock = computed(() => !!product.value?.listed && product.value.available > 0)
const parsedCard = computed(() => (order.value?.card_key ? parseCardKey(order.value.card_key) : null))

const sections = computed(() => [
  { title: '使用教程（必看）', icon: BookOpen, content: product.value?.guide },
  { title: '注意事项与常见问题', icon: CircleHelp, content: product.value?.faq },
  { title: '售后与保障说明', icon: Headphones, content: product.value?.support },
])
// 默认展开使用教程，方便买家直接阅读
const opened = ref(0)
const homeError = ref('')

let tick: number,
  refresh: number,
  poll: number,
  clearMessage: number,
  retryAfter = 0

async function load() {
  try {
    product.value = await api<Product>('/api/product')
    document.title = product.value.name + ' · 星屿小店'
    homeError.value = ''
  } catch (e) {
    homeError.value = message(e)
  } finally {
    loading.value = false
  }
}

function tell(value: string) {
  feedback.value = value
  clearTimeout(clearMessage)
  clearMessage = window.setTimeout(() => (feedback.value = ''), 2400)
}

async function copy(value: string, label = '内容') {
  try {
    await navigator.clipboard.writeText(value)
    tell(`已复制${label}`)
  } catch {
    tell('请选中文字手动复制')
  }
}

function remember() {
  if (!key.value.id || !key.value.token) return
  recent.value = [{ ...key.value }, ...recent.value.filter((r) => r.id !== key.value.id)].slice(
    0,
    10,
  )
  try {
    localStorage.setItem('xy.receipts', JSON.stringify(recent.value))
    localSaved.value = true
  } catch {
    localSaved.value = false
  }
}

function show(page: typeof view.value) {
  error.value = ''
  feedback.value = ''
  view.value = page
  if (!dialog.value?.open) dialog.value?.showModal()
  if (dialog.value) dialog.value.scrollTop = 0
}

function openQuery() {
  key.value = { id: '', token: '' }
  order.value = undefined
  show('query')
}

function close() {
  if (busy.value) return
  dialog.value?.close()
}

function render(receipt: Receipt, silent = false) {
  order.value = receipt.order
  time.value = receipt.now
  offset.value = receipt.now - Date.now()
  remember()
  const targetView: typeof view.value =
    receipt.order.state === 'pending'
      ? 'checkout'
      : receipt.order.state === 'verifying'
        ? 'verifying'
        : 'result'
  if (!silent || view.value !== targetView) {
    show(targetView)
  }
  void load()
}

async function submit(action: 'new' | 'query' | 'paid' | 'cancel', previous?: Key, silent = false) {
  if (busy.value) return
  if (!silent) {
    busy.value = true
    error.value = ''
  }
  try {
    if (action === 'new') {
      payerNote.value = ''
      const data = await api<Receipt & { token: string }>('/api/orders', {
        cents: product.value?.cents,
      })
      key.value = { id: data.order.id, token: data.token }
      render(data)
    } else {
      if (previous) key.value = { ...previous }
      const endpoint =
        action === 'paid'
          ? '/api/mark-paid'
          : action === 'cancel'
            ? '/api/cancel'
            : '/api/query'
      const payload =
        action === 'paid'
          ? { ...key.value, payer_note: payerNote.value }
          : { ...key.value }
      const data = await api<Receipt>(endpoint, payload)
      key.value.id = data.order.id
      render(data, silent)
    }
  } catch (e) {
    if (!silent) {
      if (dialog.value?.open) error.value = message(e)
      else {
        await load()
        homeError.value = message(e)
      }
    }
    retryAfter = Date.now() + 5000
  } finally {
    if (!silent) busy.value = false
  }
}

function guide() {
  opened.value = 0
  nextTick(() => document.getElementById('guide')?.scrollIntoView({ behavior: 'smooth' }))
}

function clearRecent() {
  recent.value = []
  try {
    localStorage.removeItem('xy.receipts')
  } catch {}
}

onMounted(() => {
  if (admin) return
  try {
    const list = JSON.parse(localStorage.getItem('xy.receipts') || '[]')
    if (Array.isArray(list))
      recent.value = list
        .filter((k) => typeof k?.id === 'string' && typeof k?.token === 'string')
        .slice(0, 10)
  } catch {}
  void load()
  tick = window.setInterval(() => {
    time.value = Date.now() + offset.value
    if (dialog.value?.open && view.value === 'checkout' && !left.value && Date.now() > retryAfter) {
      void submit('query', undefined, true)
    }
  }, 500)
  // 待核验状态下每 5 秒静默轮询一次，店主确认后页面自动秒出卡密
  poll = window.setInterval(() => {
    if (
      !document.hidden &&
      dialog.value?.open &&
      view.value === 'verifying' &&
      key.value.id &&
      key.value.token &&
      !busy.value
    ) {
      void submit('query', undefined, true)
    }
  }, 5000)
  refresh = window.setInterval(() => {
    if (!document.hidden && !dialog.value?.open) void load()
  }, 30000)
})

onUnmounted(() => {
  clearInterval(tick)
  clearInterval(poll)
  clearInterval(refresh)
  clearTimeout(clearMessage)
})
</script>

<template>
  <header class="top">
    <nav class="wrap flex items-center justify-between">
      <a class="brand flex items-center" href="/"
        ><img src="/island.svg" width="36" height="36" alt="" />星屿小店<span v-if="admin" class="tag"
          >管理后台</span
        ></a
      >
      <div v-if="!admin" class="flex items-center gap-7">
        <button class="link tutorial" @click="guide"><BookOpen />使用教程</button>
        <button class="outline" :disabled="busy" @click="openQuery"><ReceiptText />查询订单</button>
      </div>
      <a v-else href="/" class="outline">返回商城</a>
    </nav>
  </header>

  <Admin v-if="admin" />

  <template v-else>
    <main class="wrap">
      <div v-if="homeError" class="warning flex items-center gap-3">
        {{ homeError }}<button class="link" @click="load"><RefreshCw />刷新</button>
      </div>
      <div v-if="loading" class="box p-14 text-center">正在获取商品信息…</div>
      <template v-if="product">
        <section class="hero box">
          <div class="art"><PassArt /></div>
          <div class="detail">
            <div class="flex items-center justify-between">
              <span class="pill" :class="{ out: !stock }"
                ><i />{{ !product.listed ? '已下架' : stock ? '有号 · 现货' : '已售罄' }}</span
              >
              <span class="subtle count" v-if="stock">剩余 {{ product.available }} 个</span>
            </div>
            <h1>{{ product.name }}</h1>
            <p class="description">{{ product.description }}</p>
            <div class="value"><span>¥</span>{{ price(product.cents) }}<small>/ 个</small></div>
            <button class="primary buy" :disabled="busy || !stock" @click="submit('new')">
              <ShoppingBag />{{
                !product.listed
                  ? '暂未上架'
                  : !stock
                    ? '已售罄'
                    : busy
                      ? '正在锁定库存…'
                      : '立即购买'
              }}
            </button>
            <div class="perks">
              <span><ShieldCheck />一单一号不复售</span>
              <span><Zap />核验自动发卡</span>
              <span><History />随时回查卡密</span>
            </div>
          </div>
        </section>

        <p class="notice"><Info />{{ product.notice }}</p>

        <section id="guide" class="box guides">
          <div v-for="(item, i) in sections" :key="item.title" class="section">
            <button @click="opened = opened === i ? -1 : i" :aria-expanded="opened === i">
              <span class="tile"><component :is="item.icon" /></span>
              {{ item.title }}<ChevronDown :class="{ up: opened === i }" />
            </button>
            <p v-if="opened === i" class="prose">{{ item.content }}</p>
          </div>
        </section>
      </template>
    </main>

    <footer>
      © {{ new Date().getFullYear() }} 星屿小店 <span>·</span> 独享成品号自助发卡平台
    </footer>

    <dialog
      ref="dialog"
      @cancel="busy && $event.preventDefault()"
      @close="load"
      aria-labelledby="modal-title"
    >
      <div class="flex items-center justify-between mb-4">
        <h2 id="modal-title">
          {{
            view === 'query'
              ? '查询订单'
              : view === 'checkout'
                ? '支付宝扫码付款'
                : view === 'verifying'
                  ? '等待核验发卡'
                  : '订单详情'
          }}
        </h2>
        <button class="iconbtn" :disabled="busy" @click="close" aria-label="关闭"><X /></button>
      </div>

      <!-- 1. 查询订单 -->
      <template v-if="view === 'query'">
        <form class="grid gap-4" @submit.prevent="submit('query')">
          <label
            >订单号<input v-model.trim="key.id" required maxlength="32" placeholder="如 XY..."
          /></label>
          <label
            >查询口令<input
              v-model.trim="key.token"
              required
              maxlength="64"
              autocomplete="off"
              placeholder="请输入下单时的查询口令"
          /></label>
          <button class="primary" :disabled="busy"><Search />立即查询</button>
        </form>
        <div v-if="recent.length" class="mt-6">
          <div class="flex justify-between subtle mb-2">
            <span>本机最近订单</span><button @click="clearRecent">清除本机记录</button>
          </div>
          <button
            v-for="r in recent"
            :key="r.id"
            class="row link"
            :disabled="busy"
            @click="submit('query', r)"
          >
            {{ r.id }}<ArrowRight />
          </button>
        </div>
      </template>

      <!-- 2. 支付宝扫码收银台 -->
      <template v-else-if="order">
        <div v-if="view === 'checkout'" class="text-center">
          <p class="subtle">{{ order.name }} × 1</p>
          <div class="value justify-center">¥{{ price(order.cents) }}</div>

          <div class="qr-box">
            <img src="/alipay-qr.jpg" alt="支付宝收款码 ¥15.00" class="alipay-qr" />
            <p class="text-xs text-gray-500 mt-2">
              请打开支付宝扫码支付 <strong>¥{{ price(order.cents) }}</strong
              ><br />建议在支付宝转账备注中填入订单号：<code>{{ key.id }}</code>
            </p>
          </div>

          <p class="link justify-center my-3 text-sm text-emerald-700">
            <Clock3 />库存已为你锁定，剩余 {{ timer }}
          </p>

          <label class="block text-left mb-3">
            付款备注 / 支付宝昵称（选填，便于快速核验）
            <input
              v-model.trim="payerNote"
              maxlength="64"
              placeholder="例如：支付宝尾号/昵称或付款时间"
            />
          </label>
        </div>

        <!-- 3. 已提交付款，等待核验（自动轮询） -->
        <div v-else-if="view === 'verifying'" class="text-center py-2">
          <Hourglass class="statusIcon pulse-icon" />
          <h2 class="my-2">已提交付款，等待核验</h2>
          <p class="subtle">
            你的专属账号已为你锁定。店主核验到账后会立即发卡，<strong>本页面每 5 秒自动刷新</strong>，无需手动操作。
          </p>
          <p class="subtle mt-2" v-if="order.payer_note">付款备注：{{ order.payer_note }}</p>
          <button class="outline w-full mt-4" :disabled="busy" @click="submit('query')">
            <RefreshCw />立即刷新发货状态
          </button>
        </div>

        <!-- 4. 已发货 / 已取消 / 已过期 -->
        <div v-else class="text-center">
          <CircleCheck v-if="order.card_key" class="statusIcon" />
          <CircleX v-else class="statusIcon fail" />
          <h2 class="my-2">{{ labels[order.state] }}</h2>
          <p class="subtle">
            {{ order.name }} · ¥{{ price(order.cents) }} · {{ date(order.created) }}
          </p>

          <div v-if="order.card_key" class="voucher text-left">
            <div class="flex items-center justify-between">
              <span class="flex items-center gap-1.5 font-semibold text-sm">
                <KeyRound class="w-4 h-4" /> 专属账号卡密
              </span>
              <button class="link text-xs" @click="copy(order.card_key, '完整卡密')">
                <Copy class="w-3.5 h-3.5" />复制全部
              </button>
            </div>
            <div class="raw-card">{{ order.card_key }}</div>

            <div v-if="parsedCard" class="parsed-grid">
              <div class="parsed-row">
                <span>邮箱账号</span>
                <code>{{ parsedCard.account }}</code>
                <button @click="copy(parsedCard.account, '邮箱账号')" aria-label="复制邮箱账号">
                  <Copy />
                </button>
              </div>
              <div class="parsed-row">
                <span>登录密码</span>
                <code>{{ parsedCard.password }}</code>
                <button @click="copy(parsedCard.password, '登录密码')" aria-label="复制登录密码">
                  <Copy />
                </button>
              </div>
              <div class="parsed-row">
                <span>2FA 密钥</span>
                <code>{{ parsedCard.totp }}</code>
                <button @click="copy(parsedCard.totp, '2FA 密钥')" aria-label="复制2FA密钥">
                  <Copy />
                </button>
              </div>
            </div>

            <div class="quick-tips">
              <p>
                <strong>登录提醒：</strong>请在 GPT 网页端使用<strong>电子邮件登录</strong>（勿用
                Google 登录），登录后请自行修改密码。
              </p>
              <div class="flex flex-wrap gap-3 mt-1.5">
                <a
                  href="https://2fa.fun"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="link text-xs"
                  >打开 2fa.fun 获取验证码 <ExternalLink class="w-3.5 h-3.5"
                /></a>
                <a
                  href="https://2fa.cn"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="link text-xs"
                  >打开 2fa.cn 获取验证码 <ExternalLink class="w-3.5 h-3.5"
                /></a>
              </div>
            </div>
          </div>

          <p v-else class="subtle my-4">库存已自动释放，如需购买请返回商城重新下单。</p>
        </div>

        <!-- 订单凭证区（所有订单状态均展示，方便买家留存） -->
        <div class="receipt mt-4">
          <div class="row">
            <span>订单号</span><code>{{ key.id }}</code
            ><button aria-label="复制订单号" @click="copy(key.id, '订单号')"><Copy /></button>
          </div>
          <div class="row">
            <span>查询口令</span><code>{{ key.token }}</code
            ><button aria-label="复制口令" @click="copy(key.token, '查询口令')"><Copy /></button>
          </div>
        </div>
        <p class="subtle my-3 text-xs">
          {{
            localSaved
              ? '本机已自动记住该订单，关闭页面后可点击「查询订单」找回；换设备请先复制保存上方两项。'
              : '请务必复制保存上方订单号与查询口令，以便随时查询卡密。'
          }}
        </p>

        <template v-if="view === 'checkout'">
          <button class="primary" :disabled="busy || !left" @click="submit('paid')">
            <Check />我已完成付款，提交核验
          </button>
          <button class="outline w-full mt-2" :disabled="busy" @click="submit('cancel')">
            取消订单并释放库存
          </button>
        </template>
        <button v-else class="primary" @click="close">返回商城</button>
      </template>

      <div v-if="error" class="warning" role="alert">{{ error }}</div>
      <div v-if="feedback" class="toast" role="status">{{ feedback }}</div>
    </dialog>
  </template>
</template>
