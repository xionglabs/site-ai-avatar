# Site AI Avatar

[![License: MIT](https://img.shields.io/badge/License-MIT-teal.svg)](LICENSE)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![One-line embed](https://img.shields.io/badge/embed-one%20line%20of%20code-blue.svg)](#quick-start)
[![GitHub stars](https://img.shields.io/github/stars/xionglabs/site-ai-avatar?style=social)](https://github.com/xionglabs/site-ai-avatar)

**One line of code adds an AI avatar to any website.** It retrieves your own articles first, answers grounded in the original text with links, and says "not written here" instead of making things up.

🌐 **Live demo**: [ifmay.com](https://ifmay.com) (AI button in the header, or "chat while reading" on article pages)
📦 **Repo**: [github.com/xionglabs/site-ai-avatar](https://github.com/xionglabs/site-ai-avatar)
✍️ **Author**: [Bear AI Utopia · ifmay.com](https://ifmay.com) · [WeChat article tool](https://wechat.ifmay.com)

[中文 README](README.md)

> Screenshot placeholder: demo chat panel and article-page chat screenshots to be added under `docs/` — PRs welcome.

## Why

The more you publish, the harder it is for readers (and search engines) to find what you actually wrote. Turn your archive into a conversational knowledge base: readers ask, the avatar answers from your own text with sources.

Unlike a full open-source blog you must fork and migrate to, this is a **standalone widget**: keep your current site, embed one line.

## Features

- **One-line embed** — a single `<script>` tag for WordPress, static sites, hand-written pages
- **Any API** — start on Cloudflare Workers AI free tier, or plug in any OpenAI-compatible endpoint (OpenAI / DeepSeek / Gemini compat / Moonshot…) or Gemini native; pick models from a dropdown fetched from upstream
- **Admin UI** — `/admin` edits site name, intro, system prompt, model and API key; saves take effect immediately, no redeploy
- **Retrieve, then answer** — CJK-bigram + IDF keyword retrieval injects the most relevant passages; answers cite article links and admit when nothing matches
- **Chat while reading** — article pages carry the current article as context; preset topics answer on click
- **No database** — the index is a build-time `index.json`; no vector DB, no feeding your archive to a third party
- **Polite guest** — Shadow DOM isolation, dark-mode aware, Chinese/English UI, streaming, clickable links
- **Abuse controls** — per-IP rate limiting + CORS allowlist; API keys stay server-side

## Quick start

### 1. Build the site index

```bash
node cli/build-index.mjs --input ./posts \
  --base-url https://example.com --out ./index.json
```

Markdown in (frontmatter: `title/description/category/pubDate/slug/draft`),
`index.json` out. Host it anywhere public; re-run when you publish.

### 2. Deploy the backend Worker

```bash
npx wrangler deploy
npx wrangler secret put ADMIN_PASSWORD
```

| Provider | Config |
|---|---|
| Cloudflare Workers AI | Default, free tier, `[ai]` binding in `wrangler.toml` |
| OpenAI-compatible | `AI_PROVIDER=openai` + `AI_BASE_URL` + `AI_API_KEY` + `AI_MODEL` |
| Gemini native | `AI_PROVIDER=gemini` + `AI_API_KEY` + `AI_MODEL` |

In admin AI settings, "Fetch model list" pulls available models from the upstream API for dropdown selection (manual entry also works), and "Test connection" confirms the active provider/model.

Point `INDEX_URL` at your hosted `index.json`, or ship it as a static asset.
Admin settings persist in KV (enable the `CONFIG` binding), then open
`https://your-worker/admin`. Without KV, env vars configure everything.

### 3. Embed one line

```html
<script src="https://your-cdn.example.com/avatar.js"
        data-api="https://your-worker.example.com/api/chat"
        data-site-name="My Site" data-owner="Alice" data-lang="en"></script>
```

## How it works

```
build time: Markdown ──cli/build-index.mjs──▶ index.json (chunked full text)
ask time:   question ─▶ keyword retrieval in your Worker (CJK bigrams + IDF)
            ─▶ top passages injected into the system prompt
            ─▶ streamed answer with article links
```

## Config

Env: `SITE_NAME`, `OWNER_NAME`, `SITE_INTRO`, `SYSTEM_PROMPT`, `INDEX_URL`,
`AI_PROVIDER`, `AI_BASE_URL`, `AI_MODEL`, `ALLOWED_ORIGINS` (default `*`),
`RATE_LIMIT_PER_MIN` (default 20 per IP).
Secrets: `ADMIN_PASSWORD`, `AI_API_KEY`.

## FAQ

**Is it free?** Cloudflare Workers + Workers AI free tiers cover a personal site. Bringing your own API key bills at upstream rates.

**Is my archive fed to a third party?** Retrieval runs in your Worker; only matched passages plus the question go to the model. The index is your public article text, on par with llms-full.txt.

**Do I need Astro?** No. The frontend is a generic widget, the backend a standalone Worker, and the index builds from any Markdown folder.

**Will it hallucinate?** The system prompt constrains answers to the retrieved text with links, and to admit misses. That is a constraint, not a guarantee — readers should verify via the cited links.

**How do I stop quota abuse?** Built-in per-IP rate limiting and CORS allowlist; add Cloudflare WAF/Turnstile for strict control.

**API key safety?** Keys stay server-side. A key saved via the admin page is stored in KV as-is; guard KV and the admin password, or use env secrets only.

## Limitations

- Keyword retrieval, not semantic vectors; add `synonyms` for alternate phrasings
- Rate limiting is best-effort in-memory

## Links

- Demo: [ifmay.com](https://ifmay.com)
- Author's tool: [wechat.ifmay.com](https://wechat.ifmay.com)
- Repo: [xionglabs/site-ai-avatar](https://github.com/xionglabs/site-ai-avatar)

## License

MIT
