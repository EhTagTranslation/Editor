# 浏览器兼容性与回归验证

对照基线为公开仓库默认分支 master 的 2d4218f。生产入口使用 React DOM。History API 处理路由，React 管理账户菜单、编辑表单、通知和日志。数据层使用 Fetch、RxJS、IndexedDB 及共享的 TypeScript 数据库和 Markdown 实现。

| 地址 | 行为 |
| --- | --- |
| /、/list、未匹配路径 | 转到 /list/all |
| /list/:namespace | 列表。规范命名空间按该空间筛选，all 或其余名称显示全部 |
| /edit | 转到 /edit/artist/*new |
| /edit/:namespace | 转到 /edit/:namespace/*new，随后执行命名空间守卫 |
| /edit/:namespace/:raw | 有效原始标签打开编辑，*new 打开创建。原始标签的判断继续使用 RawTag |
| /edit/invalid | 显示无法识别的命名空间及原有论坛链接。此路径优先于 /edit/:namespace |
| /assets/callback.html?code=…&state=… | 静态 OAuth 回调。向 opener 回传 code/state；原有无 opener 流程保留 |

编辑深链接复用共享的命名空间解析器。命名空间会尝试小写、去除两侧空白，识别别名后转向规范路径并保留查询参数。未知命名空间进入 /edit/invalid。直接深链接保留查询参数、片段和旧路由的分号段参数。可用简称与别名如下。

| 规范名 | 其他输入 |
| --- | --- |
| rows | — |
| mixed | x, mix |
| reclass | r |
| language | l, lang |
| parody | p, series |
| character | c, char |
| group | g, creator, circle |
| artist | a |
| cosplayer | cos, coser |
| male | m |
| female | f |
| other | o |
| location | loc |

列表查询参数为 search（普通文本或 /正则/）、showImg（none、no-r18、no-r18g、all）、pageSize（默认 10）、pageIndex（从 0 开始）、sortBy（namespace、raw、name、intro、links）及 sortDirection（asc、desc、空）。编辑页使用 namespace、raw、name、intro、links 查询参数。已有标签的 namespace 和 raw 锁定。创建、复制模板和草稿继续使用 URL。可编辑空间为 parody、character、group、artist 和 cosplayer。

## 部署与数据

Vercel 使用原 Angular preset，在域名根目录提供页面，安装命令为 pnpm install，开发命令为 pnpm start:browser --port $PORT，构建命令为 pnpm build:browser && pnpm test:browser，输出目录为 dist/browser。GitHub Actions 上传同一目录。Angular CLI 仅作为构建工具，输出根路径 base、favicon、assets、数据库 worker 和 ngsw.json。原 /ngsw-worker.js 地址提供原生 service worker，依据同次构建的清单缓存应用入口与静态资源。Fly.io 继续单独构建 NestJS 后端。

页面继续使用 GitHub release、release 分支及 jsDelivr 数据文件和 IndexedDB 缓存。数据库地址为 https://ehtt.fly.dev/database。编辑器先 HEAD 查询标签，再按存在性 PUT 或 POST。写请求使用原 Bearer 凭证和可用的 If-Match 版本。GitHub 账户、授权弹窗、state 检查、令牌存储和 GitHub 请求头沿用原 OAuth 协议及存储键，HTTP 传输由 Fetch 实现。

## 本地运行

使用 package.json 指定的 Node 和 pnpm 版本，在仓库根目录执行：

```sh
pnpm install --frozen-lockfile
pnpm build:browser
pnpm test:browser
pnpm start:browser --port 3000
```

test:browser 检查生产入口、静态资源、service worker 清单与脚本、生产依赖图（包含 React DOM，排除 Angular 和 Zone.js）。交互回归测试使用独立的 Python Playwright 和 Chromium，另开终端执行：

```sh
python -m pip install playwright
python -m playwright install chromium
python test/browser/workspace.py
```

已有 Chromium 可用 CHROMIUM 指定可执行文件。测试只允许指定 localhost 端口的请求访问网络，其余 HTTP 请求全部由 fixture 接管，浏览器使用临时上下文并屏蔽 service worker。可用 EDITOR_TEST_PORT 指向本机提供 dist/browser 的静态站点（需要 SPA 回退）。该检查覆盖浏览器路径、账户回调、列表到编辑的往返导航、编辑日志、移动预览及新增和修改的请求内容。

生产静态服务器启动后，可运行 `EDITOR_TEST_PORT=3100 python test/browser/offline.py`。该检查在独立浏览器上下文中启用 service worker，阻断外部域名，等待接管后切换离线，打开带点号的标签深链接和无效命名空间页。
