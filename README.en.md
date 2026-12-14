# Site AI Avatar

One line of code adds an AI avatar to any website: it retrieves your own
articles first, answers grounded in the original text with links, and says
"not written here" instead of making things up.

[中文 README](README.md)

## What you get

- Floating button + chat panel; preset topics answer on click, no extra submit
- Article pages automatically carry the current article as context
- URLs in answers become clickable links; streaming output
- Shadow DOM isolation, dark-mode aware, Chinese/English UI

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

Model providers (switch in the `/admin` page or via env vars):

| Provider | Config |
|---|---|
| Cloudflare Workers AI | Default, free tier, `[ai]` binding in `wrangler.toml` |
| OpenAI-compatible | `AI_PROVIDER=openai` + `AI_BASE_URL` + `AI_API_KEY` + `AI_MODEL` (OpenAI / DeepSeek / Gemini compat endpoint / Moonshot…) |
| Gemini native | `AI_PROVIDER=gemini` + `AI_API_KEY` + `AI_MODEL` |

Point `INDEX_URL` at your hosted `index.json`, or ship it as a static asset.
Admin settings persist in KV (enable the `CONFIG` binding), then open
`https://your-worker/admin`. Without KV, env vars configure everything.

### 3. Embed one line

```html
<script src="https://your-cdn.example.com/avatar.js"
        data-api="https://your-worker.example.com/api/chat"
        data-site-name="My Site" data-owner="Alice" data-lang="en"></script>
```

Works on WordPress, static sites, and hand-written pages alike.

## How it works

```
build time: Markdown ──cli/build-index.mjs──▶ index.json (chunked full text)
ask time:   question ─▶ keyword retrieval in your Worker (CJK bigrams + IDF)
            ─▶ top passages injected into the system prompt
            ─▶ streamed answer with article links
```

No vector database, no feeding your archive to a third party. The index is
your public article text; API keys stay server-side.

## Config

Env: `SITE_NAME`, `OWNER_NAME`, `SITE_INTRO`, `SYSTEM_PROMPT`, `INDEX_URL`,
`AI_PROVIDER`, `AI_BASE_URL`, `AI_MODEL`, `ALLOWED_ORIGINS` (default `*`),
`RATE_LIMIT_PER_MIN` (default 20 per IP).
Secrets: `ADMIN_PASSWORD`, `AI_API_KEY`.

## Limitations

- Keyword retrieval, not semantic vectors; add `synonyms` for alternate phrasings
- Rate limiting is best-effort in-memory; add WAF/Turnstile for strict abuse control
- An API key saved via the admin page is stored in KV as-is; use env secrets if that matters

## License

MIT

> In admin AI settings, use "Fetch model list" to pull available models from the upstream API and pick from the dropdown, or type a model name manually.
