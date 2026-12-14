# Site AI Avatar

[![License: MIT](https://img.shields.io/badge/License-MIT-teal.svg)](LICENSE)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![One-line embed](https://img.shields.io/badge/embed-one%20line%20of%20code-blue.svg)](#option-2-do-it-yourself-in-3-steps)
[![GitHub stars](https://img.shields.io/github/stars/xionglabs/site-ai-avatar?style=social)](https://github.com/xionglabs/site-ai-avatar)

**One line of code adds an AI avatar to any website.** Readers just ask; the avatar retrieves your own articles first, answers grounded in the original text with source links, and says "not written here" instead of making things up.

🌐 **Live demo**: [ifmay.com](https://ifmay.com) (AI button in the header, or "chat while reading" on article pages)
📦 **Repo**: [github.com/xionglabs/site-ai-avatar](https://github.com/xionglabs/site-ai-avatar)
✍️ **Author**: Bear, ex-finance journalist turned AI explorer · [Bear AI Utopia · ifmay.com](https://ifmay.com) · [WeChat article book tool](https://wechat.ifmay.com)

[中文 README](README.md)

## Screenshots

Live on the demo site [ifmay.com](https://ifmay.com): the site-wide AI avatar chat on the left, "chat while reading" on article pages on the right.

| Site-wide AI avatar | Chat while reading |
|---|---|
| ![Site-wide AI avatar: answers grounded in your articles, with source links](docs/site-avatar.png) | ![Chat while reading: follow up on the current article in the sidebar](docs/read-alongside.png) |

---

## What is this? (plain-English version)

You have published a lot; readers cannot find it and search engines only half-understand it. This tool turns your archive into a **conversational avatar**:

- Readers ask "did you write about X?" and get an answer **from your own text, with article links**
- On article pages they can **chat while reading** — follow up on the current post without leaving
- Three preset topics answer on click, no typing needed
- **No site migration**: WordPress, static sites, hand-written pages — paste one line
- **No database, no vector store**: the index is one file generated at build time
- **Free to start** on Cloudflare's free tier; bring your own API key (OpenAI / DeepSeek / Gemini…) in the admin page for a better model

Unlike a full open-source blog you must fork and migrate to, this is a **standalone widget**: your site stays exactly as it is, plus one line.

---

## Option 1: Let an AI install it in one sentence (recommended)

No coding needed. Copy this prompt to your AI coding assistant (Muse, Codex, Cursor, or anything with terminal access) and it will set everything up:

```text
Please install the open-source project site-ai-avatar
(https://github.com/xionglabs/site-ai-avatar) on my website to give it an AI avatar.
Requirements:
1. Clone the repo and read the README first; follow its steps, do not invent a flow;
2. Before starting, ask me four things: site name, site domain, where my article
   Markdown files live, and whether I have a Cloudflare account. Ask, do not guess;
3. Generate the site index with cli/build-index.mjs and host index.json somewhere
   publicly reachable on my site;
4. Deploy worker/worker.js to my Cloudflare with wrangler, enable the Workers AI
   free model, and bind a KV namespace (CONFIG) for admin settings;
5. Let me enter secrets such as ADMIN_PASSWORD myself; never write them to files
   or commit them to git;
6. Add the one-line <script> embed to my site template (data-api pointing at the
   deployed Worker, data-site-name and data-owner filled with my info);
7. Verify end to end: open the site, ask the avatar a question covered by my
   articles, confirm the answer cites the original link, then tell me the admin
   URL and how to use it.
```

Afterwards you only need two things: `https://your-worker/admin` edits the avatar's name, intro and model; re-run the index build when you publish new articles (your AI can do that too).

## Option 2: Do it yourself in 3 steps

You need: a free Cloudflare account, Node.js, and your articles as Markdown files.

### Step 1: Build the site index

```bash
git clone https://github.com/xionglabs/site-ai-avatar.git
cd site-ai-avatar
node cli/build-index.mjs --input ./your-posts \
  --base-url https://your-domain --out ./index.json
```

Host the generated `index.json` somewhere public (e.g. your site root). Frontmatter supports `title/description/category/pubDate/slug/draft`; re-run after publishing.

### Step 2: Deploy the backend

```bash
npx wrangler login
npx wrangler kv namespace create CONFIG   # paste the id into wrangler.toml, uncomment
npx wrangler deploy
npx wrangler secret put ADMIN_PASSWORD    # your admin password; keep it safe
```

Set `SITE_NAME` and `INDEX_URL` (the public URL of your `index.json`) in `wrangler.toml`, then `npx wrangler deploy` again. The default Cloudflare Workers AI free model works out of the box.

To switch models: open `https://your-worker/admin`, pick a provider — OpenAI-compatible (OpenAI / DeepSeek / Gemini compat / Moonshot…) with base_url + key, "Fetch model list" for a dropdown, "Test connection" to confirm. Saves take effect immediately, no redeploy.

### Step 3: Paste one line

Add this before `</body>` on every page (WordPress: theme footer or a code-insertion plugin):

```html
<script src="https://cdn.jsdelivr.net/gh/xionglabs/site-ai-avatar@main/widget/avatar.js"
        data-api="https://your-worker/api/chat"
        data-site-name="Your Site" data-owner="Your Name" data-lang="en"></script>
```

Refresh your site: the avatar button appears bottom-right. You can also self-host `widget/avatar.js`.

---

## Technical details (developer version)

### Architecture

```
build time: Markdown ──cli/build-index.mjs──▶ index.json (chunked full text, ~480 chars/chunk)
ask time:   question ─▶ keyword retrieval in your Worker (CJK bigrams + IDF)
            ─▶ top passages (up to 6) injected into the system prompt
            ─▶ streamed answer with article links; admits misses
```

- **Frontend** `widget/avatar.js`: single-file widget, Shadow DOM isolation, dark-mode aware, Chinese/English UI, streaming, clickable links (escaped first, XSS-safe); article pages auto-extract `<article>` title/excerpt as "chat while reading" context, or pass `window.SiteAvatarConfig.article` explicitly
- **Backend** `worker/worker.js`: single-file Cloudflare Worker. `/api/chat` retrieves then answers; `/admin` config page (password login, HMAC token); CORS allowlist + per-IP rate limiting; API keys stay server-side and are masked on read
- **Three model options**: Workers AI (free tier) / OpenAI-compatible (base_url + key + model) / Gemini native; admin can fetch the model list from upstream
- **Index**: build-time `index.json`, fetched via `INDEX_URL` or shipped as a static asset; no database, no vector store

### Configuration

Frontend `data-*` attributes (or `window.SiteAvatarConfig`): `data-api`, `data-site-name`, `data-owner`, `data-welcome`, `data-chips` (`|`-separated), `data-color`, `data-lang` (`zh`/`en`), `data-title`.

Backend env vars: `SITE_NAME`, `OWNER_NAME`, `SITE_INTRO`, `SYSTEM_PROMPT`, `INDEX_URL`, `AI_PROVIDER` (`workers-ai`/`openai`/`gemini`), `AI_BASE_URL`, `AI_MODEL`, `ALLOWED_ORIGINS` (default `*`), `RATE_LIMIT_PER_MIN` (default 20 per IP).
Secrets: `ADMIN_PASSWORD`, `AI_API_KEY`. Admin settings persist in KV (binding `CONFIG`); without KV, env vars configure everything.

### Try it locally

```bash
node cli/build-index.mjs --input example/posts --base-url https://example.com --out example/index.json
npx wrangler dev          # backend at http://localhost:8787
# open example/index.html and click the bottom-right button
npm test                  # smoke test: retrieval, streaming, admin login/save
```

## FAQ

**Is it free?** Cloudflare Workers + Workers AI free tiers cover a personal site. Bringing your own API key bills at upstream rates.

**Is my archive fed to a third party?** Retrieval runs in your Worker; only matched passages plus the question go to the model. The index is your public article text, on par with llms-full.txt.

**Do I need Astro / a static site?** No. The frontend is a generic widget and the backend a standalone Worker; the index builds from any Markdown folder. Export to Markdown first if your posts live elsewhere.

**Will it hallucinate?** The system prompt constrains answers to retrieved text with links, and to admit misses. That is a constraint, not a guarantee — readers should verify via the cited links.

**How do I stop quota abuse?** Built-in per-IP rate limiting and CORS allowlist; add Cloudflare WAF/Turnstile for strict control.

**API key safety?** Keys stay server-side. A key saved via the admin page is stored in KV as-is; guard KV and the admin password, or use env secrets only.

## Limitations

- Keyword retrieval (CJK bigrams + IDF), not semantic vectors; add `synonyms` for alternate phrasings
- Index input is a Markdown folder for now (sitemap/RSS input planned)
- Rate limiting is best-effort in-memory

## Links

- 🌐 Demo / author site: [Bear AI Utopia · ifmay.com](https://ifmay.com)
- 🛠 Author's tool: [wechat.ifmay.com](https://wechat.ifmay.com) — turn WeChat articles into a book
- 📦 This repo: [xionglabs/site-ai-avatar](https://github.com/xionglabs/site-ai-avatar)

## License

MIT. Stars, issues and PRs welcome.
