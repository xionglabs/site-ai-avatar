# Site AI Avatar · 给网站加一个 AI 分身

一行代码，给任何网站加一个 AI 分身：先检索全站文章，再依据原文回答并附链接；检索不到就明说站里没写，不编造。

[English README](README.en.md)

## 它长什么样

- 右下角悬浮按钮，点开是对话窗；三个默认话题点一下直接出答案，不用再点发送
- 文章页自动带当前文章上下文（边读边聊），追问在输入框里发
- 回答里的网址自动变成可点击链接；流式输出
- Shadow DOM 隔离，不污染宿主站样式；深色模式自动适配；中英双语界面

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
| OpenAI 兼容 | `AI_PROVIDER=openai`，填 `AI_BASE_URL` + `AI_API_KEY` + `AI_MODEL`（OpenAI / DeepSeek / Gemini 兼容端点 / Moonshot 等） |
| Gemini 原生 | `AI_PROVIDER=gemini`，填 `AI_API_KEY` + `AI_MODEL` |

索引地址：`INDEX_URL=https://example.com/index.json`，或把 `index.json` 作为静态资产随 Worker 部署。

后台设置（站点名、介绍、system prompt、模型、API key）存 KV：在 `wrangler.toml` 里启用 `CONFIG` binding 后，打开 `https://你的-worker/admin` 登录修改，保存即生效。没绑 KV 时用环境变量配置。

### 3. 前端一行嵌入

```html
<script src="https://your-cdn.example.com/avatar.js"
        data-api="https://your-worker.example.com/api/chat"
        data-site-name="我的站" data-owner="站主名"
        data-chips="这个站是做什么的？|推荐一篇文章|作者是谁？"></script>
```

WordPress、静态站、自己写的页面都能嵌。更多配置（欢迎语、主题色、语言、文章上下文）见 `widget/avatar.js` 头部注释，或用 `window.SiteAvatarConfig`。

## 工作原理

```
构建时: Markdown ──cli/build-index.mjs──▶ index.json（全文分段）
提问时: 问题 ─▶ Worker 关键词检索（中文二元组 + IDF）─▶ 最相关原文段落
        ─▶ 注入 system prompt ─▶ 模型流式回答（附文章链接）
```

不用向量数据库，不用把文章喂给第三方。检索在你自己的 Worker 里跑，
索引是公开文章全文（和 llms-full.txt 同级），API key 只存在服务端。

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

## 已知限制

- 检索是关键词匹配（中文二元组），不是语义向量；同义问法靠 `synonyms` 配置补
- 限流是单实例内存计数，防刷额度够用，严格防刷请在 Cloudflare 侧加 WAF/Turnstile
- 后台存 KV 的 API key 是明文存 KV，请给 KV 和后台口令做好权限管理；介意的话只用 secret 环境变量

## License

MIT

> 后台 AI 设置可点「获取模型列表」从上游 API 拉可用模型下拉选择，也可手填模型名。
