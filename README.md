# Site AI Avatar · 给网站加一个 AI 分身

[![License: MIT](https://img.shields.io/badge/License-MIT-teal.svg)](LICENSE)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![One-line embed](https://img.shields.io/badge/embed-one%20line%20of%20code-blue.svg)](#方式二自己动手三步)
[![GitHub stars](https://img.shields.io/github/stars/xionglabs/site-ai-avatar?style=social)](https://github.com/xionglabs/site-ai-avatar)

**前端一行代码，给能插入脚本的网站加一个 AI 分身**（后端需部署一个 Cloudflare Worker，并生成文章索引，见下文三步）。读者不用翻文章，直接问；分身先检索已索引的文章，提示词要求依据原文回答并附上出处链接、站里没写过的明说没写——这是约束不是保证，模型仍可能出错（见 FAQ）。

🌐 **在线演示**：[ifmay.com](https://ifmay.com)（点顶栏 AI，或打开任一文章看右侧「边读边聊」）

📦 **仓库**：[github.com/xionglabs/site-ai-avatar](https://github.com/xionglabs/site-ai-avatar)

✍️ **作者**：大熊 @ [大熊AI理想国](https://ifmay.com)

[English README](README.en.md)

## 效果展示

演示站 [ifmay.com](https://ifmay.com) 实拍：左边是整站 AI 分身对话窗，右边是文章页「边读边聊」。注意这是演示站自己的界面；本仓库挂件是右下角按钮点开的弹窗（文章页会自动带上当前文章上下文），没有右侧栏内嵌版式，功能相近、界面不同。

| 整站 AI 分身 | 边读边聊 |
|---|---|
| ![整站 AI 分身：点开对话窗，依据全站文章回答并附原文链接](docs/site-avatar.png) | ![边读边聊：文章页右侧就当前文章追问](docs/read-alongside.png) |

---

## 这是干什么的（普通人版）

你写了很多文章，读者来了找不到、搜索引擎也未必懂你。这个工具把你的全站文章变成一个**能对话的分身**：

- 读者问「你写过 XX 吗」，分身翻你的文章，**按原文回答并给出文章链接**
- 文章页里点开弹窗还能就当前这篇追问（自动提取 `<article>` 内容作上下文），不用跳出去；挂件没有右侧栏内嵌版式
- 三个默认话题点一下直接出答案，不用打字
- **不用换网站**：WordPress、静态站、自己写的页面，只要能插入 `<script>`，前端贴一行就行（后端 Worker 和文章索引仍需按下面步骤部署/生成；文章需有 Markdown 文件）
- **不用向量库**：文章索引是构建时生成的一个文件；后台配置可选存 Cloudflare KV，不绑 KV 就用环境变量
- **免费额度起步**：默认 Cloudflare Workers AI 免费模型（有每日额度，够不够取决于流量）；想换模型，后台填自己的 API key，接 OpenAI 兼容接口（OpenAI / DeepSeek 等，需填对 base_url）或 Gemini 原生接口

和整站开源博客不同，这是**独立挂件**：不用 fork 别人的博客、不用迁移内容，你的站原样不动，前端加一行、后端部署一个 Worker，就多一个分身。

---

## 方式一：让 AI 一句话安装（推荐）

把下面这段话复制，发给你的 AI 编程助手（Muse、Codex、Cursor 等能操作终端的都行），让它按步骤替你装。过程中需要你配合登录 Cloudflare、自己输入密钥；AI 能否一次装完取决于你的网站结构，装完请按第 7 步实测：

```text
请帮我把开源项目 site-ai-avatar（https://github.com/xionglabs/site-ai-avatar）
装到我的网站上，给我的站加一个 AI 分身。要求：
1. 先 clone 仓库并读完 README，按 README 的步骤执行，不要自己发明流程；
2. 开始前先问我四件事：网站名称、网站域名、文章 Markdown 所在目录、
   是否已有 Cloudflare 账号；缺什么问我，不要猜；
3. 用 cli/build-index.mjs 生成全站 index.json，并放到我网站能公开访问的位置；
4. 用 wrangler 把 worker/worker.js 部署到我的 Cloudflare，启用 Workers AI
   免费模型，绑定 KV（CONFIG）以便后台改配置；
5. ADMIN_PASSWORD 等密钥让我自己输入设置，不要写进任何文件、不要提交到 git；
6. 把一行 <script> 嵌入代码加到我网站的页面模板里（data-api 指向部署好的
   Worker，data-site-name 和 data-owner 填我的信息）；
7. 装完实测：打开网站点分身问一个我文章里的问题，确认回答附了原文链接，
   再把后台地址和用法告诉我。
```

AI 装完后，你只需要记住两件事：打开 `https://你的-worker/admin` 可以改后端提示词里的站名、介绍和模型（挂件按钮/标题的显示名由嵌入代码的 `data-site-name`/`data-owner` 决定，后台改不了）；以后发了新文章，重新生成索引并重新上传到原地址即可（也可以让 AI 帮你跑，Worker 最多缓存旧索引 5 分钟）。

## 方式二：自己动手，三步

需要：一个 Cloudflare 账号（免费）、Node.js、你的文章 Markdown 文件。

### 第 1 步：生成全站索引

```bash
git clone https://github.com/xionglabs/site-ai-avatar.git
cd site-ai-avatar
node cli/build-index.mjs --input ./你的文章目录 \
  --base-url https://你的域名 --out ./index.json
```

把生成的 `index.json` 放到能公开访问的 https 地址（比如网站根目录；注意它包含文章全文，任何人拿到地址都能下载）。文章链接默认按 `/blog/{slug}/` 拼，你的站不是这个格式要加 `--url-pattern /你的格式/{slug}/`；文章在子目录里要加 `--recursive`。frontmatter 只解析单行标量字段 `title/description/category/pubDate`（或 `date`）`/slug/draft`（`draft: true` 跳过），不支持多行/数组写法；正文代码块会被跳过。新增文章重新跑一次并重新上传即可。

### 第 2 步：部署后端

```bash
npx wrangler login
npx wrangler kv namespace create CONFIG   # 把返回的 id 填进 wrangler.toml 并取消注释
npx wrangler deploy
npx wrangler secret put ADMIN_PASSWORD    # 设置后台口令，自己记好
```

部署前先把 `wrangler.toml` 里的 `SITE_NAME` 改成你的站名、取消注释 `INDEX_URL` 并改成上一步 `index.json` 的公开 https 地址；建议同时取消注释 `ALLOWED_ORIGINS` 并填你的域名（默认 `*`，任何网站都能调用你的接口）。默认用 Cloudflare Workers AI 免费模型（`wrangler.toml` 已带 AI binding；没设 `INDEX_URL` 时检索不到文章）。

想换模型：打开 `https://你的-worker/admin` 登录，选提供方——OpenAI 兼容（OpenAI / DeepSeek / Gemini 兼容端点 / Moonshot / 通义等，填对各自的 base_url）或 Gemini 原生，填 key 后点「获取模型列表」下拉选模型（Workers AI 不支持拉列表，模型名手填；个别上游不支持模型列表接口时也手填）。保存后下一次提问即生效，不用重新部署；后台没有测试连接按钮，保存后直接去网站问一句验证。

### 第 3 步：贴一行代码

把下面这行贴进你网站每个页面的 `</body>` 前（WordPress 放主题页脚或用插入代码插件）：

```html
<script src="https://cdn.jsdelivr.net/gh/xionglabs/site-ai-avatar@main/widget/avatar.js"
        data-api="https://你的-worker/api/chat"
        data-site-name="你的站名" data-owner="你的名字"></script>
```

刷新网站，右下角出现分身按钮，点开就能问。上面用 jsDelivr 直引本仓库 `main` 分支，会随仓库更新；想固定版本或不受第三方 CDN 影响，把 `widget/avatar.js` 下载下来放自己服务器上引用。

---

## 技术细节（开发者版）

### 架构

```
构建时: Markdown ──cli/build-index.mjs──▶ index.json（全文分段，单块约 480 字）
提问时: 问题 ─▶ Worker 关键词检索（中文二元组 + IDF 打分）
        ─▶ 最相关原文段落（至多 6 段）注入 system prompt
        ─▶ 模型流式回答（附文章链接，检索不到明说没写）
```

- **前端** `widget/avatar.js`：单文件挂件，Shadow DOM 隔离样式（现代浏览器）；深色模式跟随系统 `prefers-color-scheme`，不跟随网站自己的主题开关；界面中英二选一（`data-lang`，默认中文，不自动检测；后台页只有中文）；流式输出；回答里的网址自动 linkify（先转义再加链接）；页面有 `<article>` 时自动提取第一个的标题与节选（上限 6000 字）作当前文章上下文，列表页有多个 `<article>` 时可能误取，也可由 `window.SiteAvatarConfig.article` 显式传入
- **后端** `worker/worker.js`：单文件 Cloudflare Worker。`/api/chat` 先检索再答；`/admin` 配置页（口令登录、HMAC token）；CORS 来源限制（需设 `ALLOWED_ORIGINS`，默认 `*`）+ 每 IP 限流（单实例内存计数）；API key 只存在服务端，后台读取时打码
- **模型层三选一**：Workers AI（免费额度）/ OpenAI 兼容（填 base_url + key + 模型名）/ Gemini 原生；后两者后台可从上游 API 拉模型列表下拉选择
- **索引**：构建时生成的 `index.json`，Worker 经 `INDEX_URL` 拉取（代码也支持 ASSETS binding 读 `/index.json`，但 `wrangler.toml` 默认没配，需自行加 assets 配置）；无向量库。检索至多取 6 段、每篇至多 3 段、合计约 6000 字；文章清单至多列 200 篇

### 配置参考

前端 `data-*` 属性（或 `window.SiteAvatarConfig`）：`data-api`、`data-site-name`、`data-owner`、`data-welcome`、`data-chips`（`|` 分隔）、`data-color`、`data-lang`（`zh`/`en`）、`data-title`。

后端环境变量：`SITE_NAME`、`OWNER_NAME`、`SITE_INTRO`、`SYSTEM_PROMPT`、`INDEX_URL`、`AI_PROVIDER`（`workers-ai`/`openai`/`gemini`）、`AI_BASE_URL`、`AI_MODEL`、`ALLOWED_ORIGINS`（跨域白名单，默认 `*`）、`RATE_LIMIT_PER_MIN`（每 IP 每分钟上限，默认 20）。
密钥走 secret：`ADMIN_PASSWORD`、`AI_API_KEY`（Gemini 也可用 `GEMINI_API_KEY` 兜底）。后台设置存 KV（binding 名 `CONFIG`），无 KV 时全部走环境变量、后台只能看不能存。后台改的站名/介绍只进后端提示词，不改挂件界面显示名。

### 本地试玩

```bash
node cli/build-index.mjs --input example/posts --base-url https://example.com --out example/index.json
python3 -m http.server 8000   # 另开终端，托管 example/index.json
npx wrangler dev --var INDEX_URL:http://localhost:8000/example/index.json  # 后端 http://localhost:8787；Workers AI 本地调用可能需要先 wrangler login
# 打开 example/index.html，点右下角按钮
npm test                  # 冒烟测试：检索、流式、后台登录保存
```

## FAQ

**免费吗？** Cloudflare Workers + Workers AI 有免费额度，个人站低流量可能够用，超出额度会报错或需付费；接自己的 API key 按上游计费。

**文章会被喂给第三方吗？** 检索在你自己的 Worker 里跑；发给模型的有：问题与最近对话、命中的原文段落、文章清单（标题/描述/链接，至多 200 篇），文章页还有当前文章节选。索引文件本身是文章全文，放在公开地址任何人可下载，和 llms-full.txt 同级。

**不是 Astro / 不是静态站能用吗？** 前端能，只要页面能插入 `<script>` 且站点 CSP 不拦截；后端是独立 Worker。索引目前只要 Markdown 目录，文章不在 Markdown 里的话先导出成 Markdown 再建索引。

**回答会编造吗？** system prompt 约束依据原文、附链接、检索不到明说没写。这是约束不是保证，模型仍可能出错，重要内容请读者点链接核对原文。

**怎么防刷额度？** 内置每 IP 限流（单实例内存计数，best-effort）；把 `ALLOWED_ORIGINS` 设成你的域名可挡其他网站在浏览器里盗用，但挡不住 curl 直连。严格防刷请在 Cloudflare 侧加 WAF/Turnstile。

**API key 安全吗？** key 只在服务端。后台存 KV 的 key 是明文存 KV，请管好 KV 与后台口令权限；介意的话只用 secret 环境变量。

## 已知限制

- 检索是关键词匹配（中文二元组 + IDF），不是语义向量；同义问法靠 `synonyms` 配置补（后台页没有这个字段，需改 KV 里的 settings 或用 API 写入）。追问只用最后一问检索（最后一问很短时带上上一问），不做完整上下文检索。自定义 system prompt 会替换默认模板（含文章清单），检索段落仍会附上
- 索引目前只支持 Markdown 目录输入（sitemap/RSS 输入在计划中）
- 限流是单实例内存计数，best-effort
- 挂件是弹窗式，没有右侧栏内嵌「边读边聊」版式；后台页只有中文

## 相关链接

- 🌐 演示站 / 作者站：[大熊AI理想国 ifmay.com](https://ifmay.com)
- 🛠 作者工具：[wechat.ifmay.com](https://wechat.ifmay.com) 公众号文章整理成书
- 📦 本仓库：[xionglabs/site-ai-avatar](https://github.com/xionglabs/site-ai-avatar)

## License

MIT。欢迎 star、issue、PR。
