PRAGMA foreign_keys = ON;

CREATE TABLE product (
  id INTEGER PRIMARY KEY CHECK (id=1),
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  cents INTEGER NOT NULL CHECK (cents BETWEEN 1 AND 9999999),
  listed INTEGER NOT NULL CHECK (listed IN (0,1)),
  notice TEXT NOT NULL,
  guide TEXT NOT NULL,
  faq TEXT NOT NULL,
  support TEXT NOT NULL
);

INSERT INTO product VALUES (
  1,
  'Plus 独享成品号（1个月）',
  '一个月独享 Plus 成品账号，支持 dot、codex 6.3 astra。一单一号，售出即从库存移除并写入已售库，绝不二次售卖。',
  1500,
  1,
  '支付宝扫码支付 ¥15.00 后点击「我已完成付款」，店主核验到账后立即自动发放账号卡密，页面自动刷新可见。',
  '发货格式:账号-----密码------2fa。
登录时在gpt网页端使用电子邮件登录，输入邮箱和密码直接登录，然后使用2fa中生成的6位验证码验证(2fa使用说明在末尾)，不要使用Google登录。登录后自己在gpt改密码。
2fa使用说明:打开网址2fa.fun或者2fa.cn，输入付款中的2fa那一串字符，会获得一个6位数字验证码。',
  '1. 使用过程中会封号吗？
使用过程中不乱切ip一般不会封号，建议保持相对固定的网络环境。

2. Codex 登录弹出电话号码验证怎么办？
codex登录弹出电话号码验证是概率问题，我没弹过。如弹出可找网站买个一次性号码验证，找国外朋友帮忙验证，或者私信我找人验证(5元）。

3. 关闭网页后怎么找回订单和卡密？
点击右上角「查询订单」，直接选择本机保存的订单记录，或输入下单时的订单号和查询口令即可查看。

4. 为什么显示已售罄？
当前可用账号已全部售出，或正被其他待付款/待核验订单锁定。店主补货或超时订单释放后将自动恢复有号状态。',
  '每个账号均为独立成品号，确认收款发货后即永久标记为已售并归档，不再二次售卖。
下单后请妥善保存「订单号」与「查询口令」。如付款后长时间未发货，或需要代接码验证（5元），请凭订单号联系店主处理。'
);

CREATE TABLE inventory (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  payload TEXT NOT NULL UNIQUE,
  disabled INTEGER NOT NULL DEFAULT 0 CHECK (disabled IN (0,1)),
  created INTEGER NOT NULL
);

CREATE TABLE orders (
  id TEXT PRIMARY KEY NOT NULL,
  proof TEXT NOT NULL,
  item INTEGER NOT NULL REFERENCES inventory(id),
  name TEXT NOT NULL,
  cents INTEGER NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending','verifying','delivered','cancelled','expired')),
  payer_note TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  paid_at INTEGER,
  delivered INTEGER,
  card_key TEXT,
  CHECK (
    (state='delivered' AND delivered IS NOT NULL AND card_key IS NOT NULL AND length(card_key) > 0)
    OR (state!='delivered' AND delivered IS NULL AND card_key IS NULL)
  )
);

-- 同一条库存同一时间只能被一个活跃订单（待付款/待核验）或已发货订单占用，从数据库层彻底杜绝超卖与二次售卖
CREATE UNIQUE INDEX occupied_item ON orders(item) WHERE state IN ('pending','verifying','delivered');
CREATE INDEX deadlines ON orders(expires) WHERE state='pending';
CREATE INDEX verifying_queue ON orders(paid_at DESC) WHERE state='verifying';
CREATE INDEX recent ON orders(created DESC);

CREATE VIEW sold AS
SELECT id, item, name, cents, payer_note, delivered, card_key
FROM orders
WHERE state='delivered';
