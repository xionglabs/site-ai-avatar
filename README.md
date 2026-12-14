# Site AI Avatar · 给网站加一个 AI 分身

[![License: MIT](https://img.shields.io/badge/License-MIT-teal.svg)](LICENSE)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![One-line embed](https://img.shields.io/badge/embed-one%20line%20of%20code-blue.svg)](#方式二自己动手三步)
[![GitHub stars](https://img.shields.io/github/stars/xionglabs/site-ai-avatar?style=social)](https://github.com/xionglabs/site-ai-avatar)

**一行代码，给任何网站加一个 AI 分身。** 读者不用翻文章，直接问；分身先检索你全站文章，依据原文回答并附上出处链接；站里没写过的，它会明说没写，不编造。

🌐 **在线演示**：[ifmay.com](https://ifmay.com)（点顶栏 AI，或打开任一文章看右侧「边读边聊」）
📦 **仓库**：[github.com/xionglabs/site-ai-avatar](https://github.com/xionglabs/site-ai-avatar)
✍️ **作者**：大熊，财经媒体人转 AI 探索者 · [大熊AI理想国 ifmay.com](https://ifmay.com) · [公众号文章整理成书工具](https://wechat.ifmay.com)

[English README](README.en.md)

## 效果展示

演示站 [ifmay.com](https://ifmay.com) 实拍：左边是整站 AI 分身对话窗，右边是文章页「边读边聊」。

| 整站 AI 分身 | 边读边聊 |
|---|---|
| ![整站 AI 分身：点开对话窗，依据全站文章回答并附原文链接](docs/site-avatar.png) | ![边读边聊：文章页右侧就当前文章追问](docs/read-alongside.png) |

---

## 这是干什么的（普通人版）

你写了很多文章，读者来了找不到、搜索引擎也未必懂你。这个工具把你的全站文章变成一个**能对话的分身**：

- 读者问「你写过 XX 吗」，分身翻你的文章，**按原文回答并给出文章链接**
- 文章页里还能**边读边聊**：就当前这篇追问，不用跳出去
- 三个默认话题点一下直接出答案，不用打字
- **不用换网站**：WordPress、静态站、自己写的页面，贴一行代码就行
- **不用数据库、不用向量库**：文章索引是构建时生成的一个文件
- **免费起步**：跑在 Cloudflare 免费额度上；想用更好的模型，后台填自己的 API key 即可（OpenAI / DeepSeek / Gemini 等都行）

和整站开源博客不同，这是**独立挂件**：不用 fork 别人的博客、不用迁移内容，你的站原样不动，加一行就多一个分身。

---

## 方式一：让 AI 一句话安装（推荐）

不会写代码也没关系。把下面这段话复制，发给你的 AI 编程助手（Muse、Codex、Cursor 等能操作终端的都行），它会替你装好：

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

AI 装完后，你只需要记住两件事：打开 `https://你的-worker/admin` 可以改分身的名字、介绍、模型；以后发了新文章，重新生成一次索引即可（也可以让 AI 帮你跑）。

## 方式二：自己动手，三步

需要：一个 Cloudflare 账号（免费）、Node.js、你的文章 Markdown 文件。

### 第 1 步：生成全站索引

```bash
git clone https://github.com/xionglabs/site-ai-avatar.git
cd site-ai-avatar
node cli/build-index.mjs --input ./你的文章目录 \
  --base-url https://你的域名 --out ./index.json
```

把生成的 `index.json` 放到你网站能公开访问的位置（比如网站根目录）。文章 frontmatter 支持 `title/description/category/pubDate/slug/draft`；新增文章重新跑一次即可，不用手动喂。

### 第 2 步：部署后端

```bash
npx wrangler login
npx wrangler kv namespace create CONFIG   # 把返回的 id 填进 wrangler.toml 并取消注释
npx wrangler deploy
npx wrangler secret put ADMIN_PASSWORD    # 设置后台口令，自己记好
```

再把 `wrangler.toml` 里的 `SITE_NAME` 改成你的站名、`INDEX_URL` 改成上一步 `index.json` 的公开地址，重新 `npx wrangler deploy` 一次。默认用 Cloudflare Workers AI 免费模型，开箱即用。

想换模型：打开 `https://你的-worker/admin` 登录，AI 设置里选提供方——OpenAI 兼容（OpenAI / DeepSeek / Gemini 兼容端点 / Moonshot / 通义等）填 base_url + key，点「获取模型列表」下拉选模型，「测试连接」确认生效，保存即时生效，不用重新部署。

### 第 3 步：贴一行代码

把下面这行贴进你网站每个页面的 `</body>` 前（WordPress 放主题页脚或用插入代码插件）：

```html
<script src="https://cdn.jsdelivr.net/gh/xionglabs/site-ai-avatar@main/widget/avatar.js"
        data-api="https://你的-worker/api/chat"
        data-site-name="你的站名" data-owner="你的名字"></script>
```

刷新网站，右下角出现分身按钮，点开就能问。也可以把 `widget/avatar.js` 下载下来放自己服务器上引用。

---

## 技术细节（开发者版）

### 架构

```
构建时: Markdown ──cli/build-index.mjs──▶ index.json（全文分段，单块约 480 字）
提问时: 问题 ─▶ Worker 关键词检索（中文二元组 + IDF 打分）
        ─▶ 最相关原文段落（至多 6 段）注入 system prompt
        ─▶ 模型流式回答（附文章链接，检索不到明说没写）
```

- **前端** `widget/avatar.js`：单文件挂件，Shadow DOM 隔离样式不污染宿主站；深色模式自动适配；中英双语界面；流式输出；回答里的网址自动 linkify（先转义防 XSS）；文章页自动提取 `<article>` 标题与节选作「边读边聊」上下文，也可由 `window.SiteAvatarConfig.article` 显式传入
- **后端** `worker/worker.js`：单文件 Cloudflare Worker。`/api/chat` 先检索再答；`/admin` 配置页（口令登录、HMAC token）；CORS 白名单 + 每 IP 限流；API key 只存在服务端，读取时打码
- **模型层三选一**：Workers AI（免费额度）/ OpenAI 兼容（填 base_url + key + 模型名）/ Gemini 原生；后台可从上游 API 拉模型列表下拉选择
- **索引**：构建时生成的 `index.json`，Worker 经 `INDEX_URL` 拉取或作为静态资产读取；无数据库、无向量库

### 配置参考

前端 `data-*` 属性（或 `window.SiteAvatarConfig`）：`data-api`、`data-site-name`、`data-owner`、`data-welcome`、`data-chips`（`|` 分隔）、`data-color`、`data-lang`（`zh`/`en`）、`data-title`。

后端环境变量：`SITE_NAME`、`OWNER_NAME`、`SITE_INTRO`、`SYSTEM_PROMPT`、`INDEX_URL`、`AI_PROVIDER`（`workers-ai`/`openai`/`gemini`）、`AI_BASE_URL`、`AI_MODEL`、`ALLOWED_ORIGINS`（跨域白名单，默认 `*`）、`RATE_LIMIT_PER_MIN`（每 IP 每分钟上限，默认 20）。
密钥走 secret：`ADMIN_PASSWORD`、`AI_API_KEY`。后台设置存 KV（binding 名 `CONFIG`），无 KV 时全部走环境变量。

### 本地试玩

```bash
node cli/build-index.mjs --input example/posts --base-url https://example.com --out example/index.json
npx wrangler dev          # 后端 http://localhost:8787
# 打开 example/index.html，点右下角按钮
npm test                  # 冒烟测试：检索、流式、后台登录保存
```

## FAQ

**免费吗？** Cloudflare Workers + Workers AI 免费额度，个人站够用。接自己的 API key 则按上游计费。

**文章会被喂给第三方吗？** 检索在你自己的 Worker 里跑，只有命中的段落和问题发给模型。索引本身是公开文章全文，和 llms-full.txt 同级。

**不是 Astro / 不是静态站能用吗？** 能。前端是通用挂件，后端是独立 Worker；索引只要有 Markdown 目录就能生成。文章不在 Markdown 里的话，先导出成 Markdown 再建索引。

**回答会编造吗？** system prompt 约束依据原文、附链接、检索不到明说没写。这是约束不是保证，模型仍可能出错，重要内容请读者点链接核对原文。

**怎么防刷额度？** 内置每 IP 限流与 CORS 白名单；严格防刷请在 Cloudflare 侧加 WAF/Turnstile。

**API key 安全吗？** key 只在服务端。后台存 KV 的 key 是明文存 KV，请管好 KV 与后台口令权限；介意的话只用 secret 环境变量。

## 已知限制

- 检索是关键词匹配（中文二元组 + IDF），不是语义向量；同义问法靠 `synonyms` 配置补
- 索引目前只支持 Markdown 目录输入（sitemap/RSS 输入在计划中）
- 限流是单实例内存计数，best-effort

## 相关链接

- 🌐 演示站 / 作者站：[大熊AI理想国 ifmay.com](https://ifmay.com)
- 🛠 作者工具：[wechat.ifmay.com](https://wechat.ifmay.com) 公众号文章整理成书
- 📦 本仓库：[xionglabs/site-ai-avatar](https://github.com/xionglabs/site-ai-avatar)

## License

MIT。欢迎 star、issue、PR。
