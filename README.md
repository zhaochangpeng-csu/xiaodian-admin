# 星屿小店（生产版 · 免绑卡直部署）

基于 **Vue 3 + TypeScript + Tailwind CSS + Cloudflare Workers + D1 (SQLite)** 构建的 Plus 独享成品号自助发卡小店。全程使用 Cloudflare 免费版（**无需绑卡、无需开通 Zero Trust**）。

## 部署到 Cloudflare 网页端（全程浏览器操作）

目标域名：`mai-gpt-plus-hao-ke-yong-codex-astra.ccwu.cc`


### 1. 创建并初始化 D1 数据库（免费免绑卡）
1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/)，左侧进入 **Storage & Databases -> D1 SQL Database -> Create**。
2. 数据库名称填 `xingyu-shop`，点击创建，复制详情页里的 **Database ID**。
3. 切换到该数据库的 **Console** 标签页，把本压缩包里 `migrations/0001_store.sql` 的全部内容粘贴进去，点击 **Execute** 执行建表。

### 2. 填入 Database ID 并上传到 GitHub
1. 打开根目录的 `wrangler.jsonc`，将 `REPLACE_WITH_YOUR_D1_DATABASE_ID` 替换为第一步复制的 **Database ID**。
2. 在 GitHub 创建一个**私有仓库（Private）**，把本文件夹内的所有文件上传进去。

### 3. 在 Cloudflare 网页端一键构建部署
1. 进入 **Workers & Pages -> Create -> Workers -> Import a repository**，连接你的 GitHub 私有仓库。
2. 构建参数填写：
   - **Worker name**：`xingyu-shop`
   - **Build command**：`npm run build`
   - **Deploy command**：`npx wrangler deploy`
3. 点击 **Save and Deploy** 等待部署完成。

### 4. 设置管理员密码（免绑卡替代 Zero Trust）
1. 进入 **Workers & Pages -> `xingyu-shop` -> Settings -> Variables and Secrets**。
2. 点击 **Add**，Type 选 **Secret（加密）**：
   - Variable name：`ADMIN_PASSWORD`
   - Value：设置一个你自己的高强度管理密码（建议 12 位以上字母+数字）
3. 点击 **Deploy / Save** 保存生效。

### 5. 绑定你的域名
1. 确认 `ccwu.cc` 在 Cloudflare DNS 里没有同名的 `mai-gpt-plus-hao-ke-yong-codex-astra` CNAME 记录。
2. 进入 **Workers & Pages -> `xingyu-shop` -> Settings -> Domains & Routes -> Add -> Custom Domain**。
3. 输入 `mai-gpt-plus-hao-ke-yong-codex-astra.ccwu.cc`，点击 **Add Custom Domain**，等待 1–2 分钟自动签发 HTTPS 证书即可访问。

### 6. 正式使用
- **前台商城**：`https://mai-gpt-plus-hao-ke-yong-codex-astra.ccwu.cc/`
- **管理后台**：`https://mai-gpt-plus-hao-ke-yong-codex-astra.ccwu.cc/admin`（输入刚才设置的 `ADMIN_PASSWORD` 登录，在「账号库存」批量导入 `账号-----密码------2fa` 即可开售）
