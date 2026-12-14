# Site AI Avatar · 给网站加一个 AI 分身

[![License: MIT](https://img.shields.io/badge/License-MIT-teal.svg)](LICENSE)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![One-line embed](https://img.shields.io/badge/embed-one%20line%20of%20code-blue.svg)](#三步接入)
[![GitHub stars](https://img.shields.io/github/stars/xionglabs/site-ai-avatar?style=social)](https://github.com/xionglabs/site-ai-avatar)

**一行代码，给任何网站加一个 AI 分身。** 先检索全站文章，再依据原文回答并附链接；检索不到就明说站里没写，不编造。

🌐 **在线演示**：[ifmay.com](https://ifmay.com)（点顶栏 AI，或文章页右侧「边读边聊」）
📦 **仓库**：[github.com/xionglabs/site-ai-avatar](https://github.com/xionglabs/site-ai-avatar)
✍️ **作者站**：[大熊AI理想国 ifmay.com](https://ifmay.com) · [公众号文章整理工具](https://wechat.ifmay.com)

[English README](README.en.md)

> 截图占位：演示站 AI 分身对话窗与文章页边读边聊截图待补，欢迎 PR 补图到 `docs/`。

## 为什么做这个

博客文章越写越多，读者找不到、搜索引擎也未必懂你。把全站内容做成可对话的知识体，读者直接问，分身依据你的原文回答并给出处——拿回对自己内容的解释权。

和整站开源博客不同，这个项目是**独立挂件**：不用换站、不用 fork 别人的博客，现有网站一行嵌入即可。

## 核心特性

- **一行嵌入** — 一个 `<script>` 标签，WordPress、静态站、自己写的页面都能用
- **任意 API** — Cloudflare Workers AI 免费额度起步；也可接 OpenAI 兼容接口（OpenAI / DeepSeek / Gemini 兼容端点 / Moonshot / 通义等）或 Gemini 原生，后台下拉选模型
- **后台配置** — `/admin` 可视化改站点名、介绍、system prompt、模型与 API key，保存即生效，不用改代码重新部署
- **先检索再回答** — 中文二元组 + IDF 关键词检索，取最相关原文段落注入，回答附文章链接，检索不到明说没写
- **边读边聊** — 文章页自动带当前文章上下文；三个默认话题点一下直接出答案
- **零数据库** — 索引是构建时生成的 `index.json`，不用向量数据库，不把文章喂给第三方
- **不污染宿主站** — Shadow DOM 隔离样式，深色模式自动适配，中英双语界面，流式输出，网址自动变可点击链接
- **防刷** — 每 IP 限流 + CORS 白名单，API key 只存在服务端

## 它长什么样

- 右下角悬浮按钮，点开是对话窗；三个默认话题点一下直接出答案，不用再点发送
- 文章页自动带当前文章上下文（边读边聊），追问在输入框里发
- 回答里的网址自动变成可点击链接；流式输出

## 三步接入

### 1. 生成全站索引

```bash
node cli/build-index.mjs --input ./posts \
  --base-url https://example.com --out ./index.json
```

输入是 Markdown 目录（frontmatter 支持 `title/description/category/pubDate/slug/draft`），
输出 `index.json`，放到你网站能公开访问的位置。新增文章重新跑一次即可，不用手动喂。

### 2. 部署后端 Worker

后端是单个 `worker/worker.js`，跑在 Cloudflare Workers（免费额度够个人站用）：

```bash
npx wrangler deploy
npx wrangler secret put ADMIN_PASSWORD   # 后台口令
```

模型三选一，后台 `/admin` 页面里改，或用环境变量：

| 提供方 | 配置 |
|---|---|
| Cloudflare Workers AI | 默认，免费额度，`wrangler.toml` 里 `[ai]` binding |
| OpenAI 兼容 | `AI_PROVIDER=openai`，填 `AI_BASE_URL` + `AI_API_KEY` + `AI_MODEL` |
| Gemini 原生 | `AI_PROVIDER=gemini`，填 `AI_API_KEY` + `AI_MODEL` |

后台 AI 设置可点「获取模型列表」从上游 API 拉可用模型下拉选择，也可手填模型名；「测试连接」一键确认当前生效的 provider 与模型。

索引地址：`INDEX_URL=https://example.com/index.json`，或把 `index.json` 作为静态资产随 Worker 部署。

后台设置存 KV：在 `wrangler.toml` 里启用 `CONFIG` binding 后，打开 `https://你的-worker/admin` 登录修改。没绑 KV 时用环境变量配置。

### 3. 前端一行嵌入

```html
<script src="https://your-cdn.example.com/avatar.js"
        data-api="https://your-worker.example.com/api/chat"
        data-site-name="我的站" data-owner="站主名"
        data-chips="这个站是做什么的？|推荐一篇文章|作者是谁？"></script>
```

更多配置（欢迎语、主题色、语言、文章上下文）见 `widget/avatar.js` 头部注释，或用 `window.SiteAvatarConfig`。

## 工作原理

```
构建时: Markdown ──cli/build-index.mjs──▶ index.json（全文分段）
提问时: 问题 ─▶ Worker 关键词检索（中文二元组 + IDF）─▶ 最相关原文段落
        ─▶ 注入 system prompt ─▶ 模型流式回答（附文章链接）
```

## 配置参考

环境变量：`SITE_NAME`、`OWNER_NAME`、`SITE_INTRO`、`SYSTEM_PROMPT`、`INDEX_URL`、
`AI_PROVIDER`、`AI_BASE_URL`、`AI_MODEL`、`ALLOWED_ORIGINS`（跨域白名单，默认 `*`）、
`RATE_LIMIT_PER_MIN`（每 IP 每分钟上限，默认 20）。
密钥走 secret：`ADMIN_PASSWORD`、`AI_API_KEY`。

## 示例

`example/` 里有示例文章和页面：

```bash
node cli/build-index.mjs --input example/posts --base-url https://example.com --out example/index.json
npx wrangler dev          # 后端 http://localhost:8787
# 打开 example/index.html 点右下角按钮
```

## FAQ

**免费吗？** Cloudflare Workers 免费额度 + Workers AI 免费额度，个人站够用。接自己的 API key 则按上游计费。

**文章会被喂给第三方吗？** 索引在你自己的 Worker 里检索，只有命中的段落和问题发给模型。索引本身是公开文章全文，和 llms-full.txt 同级。

**不是 Astro 能用吗？** 能。前端是通用挂件，后端是独立 Worker；索引只要有 Markdown 目录就能生成。

**回答会编造吗？** system prompt 约束依据原文、附链接、检索不到明说没写。这是约束不是保证，模型仍可能出错，重要内容请读者点链接核对原文。

**怎么防刷额度？** 内置每 IP 限流与 CORS 白名单；严格防刷请在 Cloudflare 侧加 WAF/Turnstile。

**API key 安全吗？** key 只在服务端。后台存 KV 的 key 是明文存 KV，请管好 KV 与后台口令权限；介意的话只用 secret 环境变量。

## 已知限制

- 检索是关键词匹配（中文二元组），不是语义向量；同义问法靠 `synonyms` 配置补
- 限流是单实例内存计数

## 相关链接

- 演示站：[ifmay.com](https://ifmay.com)
- 作者工具：[wechat.ifmay.com](https://wechat.ifmay.com) 公众号文章整理成书
- 仓库：[xionglabs/site-ai-avatar](https://github.com/xionglabs/site-ai-avatar)

## License

MIT
