# 光屿照片集

独立的 React + TypeScript 照片集网站。前端由 Vite 构建，同一 Cloudflare Worker 提供静态资源、公开 API 和管理 API，使用 D1 保存元数据、R2 保存原图、Cloudflare Access 保护管理入口。

## 已实现功能

- 公开 Overview：按后台顺序展示封面和标题；无封面时使用第一张照片，无照片时显示占位图。
- 公开详情页：保留照片比例的响应式网格、全屏大图、上一张/下一张、键盘方向键、Esc、触摸滑动和移动端布局。
- 管理后台：新建、改名、删除照片集，选择封面，调整并保存照片集顺序。
- 照片管理：上传到已有或新建照片集、多文件独立进度、失败单项重试、删除、排序。
- R2 浏览器直传：Worker 生成 SigV4 预签名 PUT URL，确认文件存在后写入 D1，不经 Worker 中转图片。
- 安全：管理页面和管理 API 均验证 Access JWT；公开接口只读；本地鉴权绕过仅对 localhost 生效。
- 数据库只包含 `albums`、`photos` 两张核心表，不记录时间、标签或上传任务。

## 环境要求

- Node.js 22.14 或更高的 22.x 版本
- npm 10+
- 需要真实上传和部署时：Cloudflare 账号、D1、R2、Access 和一个图片公开域名

## 本地运行

1. 安装依赖：

   ```powershell
   npm install
   ```

2. 创建本地变量文件并填写 R2 与图片域名配置：

   ```powershell
   Copy-Item .dev.vars.example .dev.vars
   ```

   `.dev.vars` 已被 Git 忽略。`LOCAL_ADMIN_BYPASS=true` 只允许 `localhost`、`127.0.0.1` 或 `[::1]` 绕过 Access，不能在生产环境设置。

3. 将 `wrangler.toml` 中的 `REPLACE_WITH_D1_DATABASE_ID` 替换为实际 D1 ID。创建本地数据表：

   ```powershell
   npx wrangler d1 migrations apply albums --local
   ```

4. 启动 Worker：

   ```powershell
   npm run dev:worker
   ```

5. 另开一个 PowerShell 窗口启动前端：

   ```powershell
   npm run dev
   ```

   打开 `http://localhost:5173`，管理后台为 `http://localhost:5173/admin`。Vite 将 `/api` 代理到 `http://localhost:8787`。

**本地上传说明：** Wrangler 的本地 R2 模拟存储不能与真实 R2 S3 预签名 URL 共用。如需在开发环境验证完整上传，请填写真实 R2 API 密钥、执行远程迁移，然后使用 `npm run dev:remote` 替代 `npm run dev:worker`：

```powershell
npx wrangler d1 migrations apply albums --remote
npm run dev:remote
```

## 验证

```powershell
npm run typecheck
npm test
npm run build
```

## Cloudflare 部署

### 1. 创建 D1 和 R2

```powershell
npx wrangler login
npx wrangler d1 create albums
npx wrangler r2 bucket create album-photos
```

把命令输出的 D1 `database_id` 填入 `wrangler.toml`，再执行：

```powershell
npx wrangler d1 migrations apply albums --remote
```

### 2. 配置图片公开域名

在 Cloudflare 的 R2 Bucket 设置中绑定自定义域名，例如 `photos.example.com`，并将 `wrangler.toml` 和 `.dev.vars` 中的 `PHOTO_BASE_URL` 设置为：

```text
https://photos.example.com
```

数据库只保存 Object Key，公开页面通过此域名读取图片。该方案会公开图片内容；当前版本不使用私有图片签名访问。

### 3. 创建 R2 API Token

在 Cloudflare 的 R2 API Token 页面创建具有该 Bucket 对象读写权限的 Token，记录：

- Account ID
- Access Key ID
- Secret Access Key

将 Account ID 填入 `wrangler.toml` 的 `R2_ACCOUNT_ID`。Access Key ID 和 Secret Access Key 只通过密钥命令配置，不要写入源码：

```powershell
npx wrangler secret put R2_ACCESS_KEY_ID
npx wrangler secret put R2_SECRET_ACCESS_KEY
```

### 4. 配置 Bucket CORS

复制 `r2-cors.example.json` 为 `r2-cors.json`，把 `https://your-site.example.com` 改为网站实际源（协议、域名和端口必须完整匹配），然后执行：

```powershell
npx wrangler r2 bucket cors set album-photos --file r2-cors.json
```

浏览器直传依赖此配置。本地开发保留文件中的 `http://localhost:5173` 和 `http://localhost:8787`。

### 5. 配置 Cloudflare Access

1. 在 Zero Trust 中创建 Access Application，保护网站的 `/admin/*` 和 `/api/admin/*`。
2. 配置允许进入后台的管理员身份。
3. 将团队域名填入 `ACCESS_TEAM_DOMAIN`，格式为 `https://your-team.cloudflareaccess.com`。
4. 将 Application 的 AUD Tag 填入 `ACCESS_AUDIENCE`。

Worker 会再次验证 `Cf-Access-Jwt-Assertion` 的 RS256 签名、签发者、AUD、过期时间和生效时间。即使绕开 Cloudflare 边缘规则直接请求 Worker，管理 API 也不会只依赖前端隐藏按钮。

### 6. 部署

```powershell
npm run deploy
```

将网站实际域名加入 Access 和 R2 CORS 配置。生产环境不要设置 `LOCAL_ADMIN_BYPASS`。

部署后检查：

1. 未登录访问 `/api/admin/albums` 返回 401 或被 Access 拦截。
2. 通过 Access 进入 `/admin`，新建照片集并上传 JPEG、PNG、WebP。
3. 分别验证上传到已有照片集、新建照片集上传、失败单项重试。
4. 调整照片集和照片顺序，保存并刷新，确认顺序保持。
5. 设置封面、删除封面照片，确认封面自动回退。
6. 公开打开 `/` 和 `/albums/:slug`，验证网格、大图、前后切换与移动端。
7. 删除测试照片或照片集，确认 D1 记录和 R2 文件均被删除。

## 仍需手动提供的配置

- D1 `database_id`
- Cloudflare Account ID
- R2 Access Key ID 和 Secret Access Key
- R2 图片公开自定义域名
- Access 团队域名、Application AUD 和管理员策略
- 网站正式域名对应的 R2 CORS 与 Access Application

这些真实账号信息没有写入项目。其余源码、迁移、Worker 配置和本地开发配置均已完成。
