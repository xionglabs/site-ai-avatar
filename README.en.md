# Site AI Avatar

[![License: MIT](https://img.shields.io/badge/License-MIT-teal.svg)](LICENSE)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![One-line embed](https://img.shields.io/badge/embed-one%20line%20of%20code-blue.svg)](#option-2-do-it-yourself-in-3-steps)
[![GitHub stars](https://img.shields.io/github/stars/xionglabs/site-ai-avatar?style=social)](https://github.com/xionglabs/site-ai-avatar)

**One line of frontend code adds an AI avatar to any site that allows script embeds** (the backend is a Cloudflare Worker you deploy, plus an article index you generate — see the 3 steps below). Readers just ask; the avatar retrieves your indexed articles first, and the prompt instructs it to answer from the original text with source links and admit misses — a constraint, not a guarantee (see FAQ).

🌐 **Live demo**: [ifmay.com](https://ifmay.com) (AI button in the header, or "chat while reading" on article pages)

📦 **Repo**: [github.com/xionglabs/site-ai-avatar](https://github.com/xionglabs/site-ai-avatar)

✍️ **Author**: Bear @ [Bear AI Utopia](https://ifmay.com)

[中文 README](README.md)

## Screenshots

Live on the demo site [ifmay.com](https://ifmay.com): the site-wide AI avatar chat on the left, "chat while reading" on article pages on the right. Note these are the demo site's own UI; this repo's widget is a bottom-right button opening a popup (article pages auto-attach the current article as context) — no sidebar layout, similar function, different UI.

| Site-wide AI avatar | Chat while reading |
|---|---|
| ![Site-wide AI avatar: answers grounded in your articles, with source links](docs/site-avatar.png) | ![Chat while reading: follow up on the current article in the sidebar](docs/read-alongside.png) |

---

## What is this? (plain-English version)

You have published a lot; readers cannot find it and search engines only half-understand it. This tool turns your archive into a **conversational avatar**:

- Readers ask "did you write about X?" and get an answer **from your own text, with article links**
- On article pages the popup can follow up on the current post (auto-extracted `<article>` context) without leaving; there is no sidebar layout
- Three preset topics answer on click, no typing needed
- **No site migration**: WordPress, static sites, hand-written pages — if you can insert a `<script>`, the frontend is one line (you still deploy the backend Worker and generate the index; articles must exist as Markdown)
- **No vector store**: the index is one file generated at build time; admin settings optionally persist in Cloudflare KV, or use env vars only
- **Free-tier start**: defaults to Cloudflare Workers AI's free model (daily quota; enough depends on traffic); bring your own API key for an OpenAI-compatible endpoint (OpenAI / DeepSeek…, with the right base_url) or Gemini native

Unlike a full open-source blog you must fork and migrate to, this is a **standalone widget**: your site stays as it is, plus one frontend line and one backend Worker.

---

## Option 1: Let an AI install it in one sentence (recommended)

Copy this prompt to your AI coding assistant (Muse, Codex, Cursor, or anything with terminal access) and let it install step by step. You will need to log in to Cloudflare and enter secrets yourself; whether it finishes in one pass depends on your site — verify with step 7:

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

Afterwards: `https://your-worker/admin` edits the backend prompt's site name, intro and model (the widget button/title display name comes from `data-site-name`/`data-owner` in the embed code, not the admin page); re-run the index build and re-upload it when you publish (the Worker caches the old index for up to 5 minutes).

## Option 2: Do it yourself in 3 steps

You need: a free Cloudflare account, Node.js, and your articles as Markdown files.

### Step 1: Build the site index

```bash
git clone https://github.com/xionglabs/site-ai-avatar.git
cd site-ai-avatar
node cli/build-index.mjs --input ./your-posts \
  --base-url https://your-domain --out ./index.json
```

Host the generated `index.json` at a public https URL (e.g. your site root; note it contains full article text — anyone with the URL can download it). Article URLs default to `/blog/{slug}/`; pass `--url-pattern /your-format/{slug}/` if yours differ, and `--recursive` if posts live in subfolders. Frontmatter parsing is single-line scalars only: `title/description/category/pubDate` (or `date`)`/slug/draft` (`draft: true` skips); code blocks are skipped. Re-run and re-upload after publishing.

### Step 2: Deploy the backend

```bash
npx wrangler login
npx wrangler kv namespace create CONFIG   # paste the id into wrangler.toml, uncomment
npx wrangler deploy
npx wrangler secret put ADMIN_PASSWORD    # your admin password; keep it safe
```

Before deploying, set `SITE_NAME` in `wrangler.toml`, uncomment `INDEX_URL` with the public https URL of your `index.json`, and ideally uncomment `ALLOWED_ORIGINS` with your domain (default `*` lets any site call your API). The default is Cloudflare Workers AI's free model (AI binding included in `wrangler.toml`; without `INDEX_URL` nothing is retrieved).

To switch models: open `https://your-worker/admin`, pick OpenAI-compatible (OpenAI / DeepSeek / Gemini compat / Moonshot…, each with its own base_url) or Gemini native, enter the key and use "Fetch model list" for a dropdown (Workers AI has no list fetch — type the model name; some upstreams lack a models endpoint too). Saves apply from the next question, no redeploy. There is no test-connection button; verify by asking the avatar a question.

### Step 3: Paste one line

Add this before `</body>` on every page (WordPress: theme footer or a code-insertion plugin):

```html
<script src="https://cdn.jsdelivr.net/gh/xionglabs/site-ai-avatar@main/widget/avatar.js"
        data-api="https://your-worker/api/chat"
        data-site-name="Your Site" data-owner="Your Name" data-lang="en"></script>
```

Refresh your site: the avatar button appears bottom-right. The snippet loads from jsDelivr tracking this repo's `main` branch, so it updates with the repo; self-host `widget/avatar.js` to pin a version.

---

## Technical details (developer version)

### Architecture

```
build time: Markdown ──cli/build-index.mjs──▶ index.json (chunked full text, ~480 chars/chunk)
ask time:   question ─▶ keyword retrieval in your Worker (CJK bigrams + IDF)
            ─▶ top passages (up to 6) injected into the system prompt
            ─▶ streamed answer with article links; admits misses
```

- **Frontend** `widget/avatar.js`: single-file widget, Shadow DOM isolation (modern browsers), dark mode follows the OS `prefers-color-scheme` (not your site theme toggle), Chinese/English UI via `data-lang` (default Chinese, no auto-detect; admin page is Chinese only), streaming, clickable links (escaped before linkifying); pages with `<article>` auto-extract the first one's title/excerpt (6000-char cap) as current-article context — listing pages with many `<article>` elements may pick the wrong one — or pass `window.SiteAvatarConfig.article` explicitly
- **Backend** `worker/worker.js`: single-file Cloudflare Worker. `/api/chat` retrieves then answers; `/admin` config page (password login, HMAC token); CORS origin restriction (set `ALLOWED_ORIGINS`; default `*`) + per-IP rate limiting (in-memory, per instance); API keys stay server-side and are masked on read
- **Three model options**: Workers AI (free tier) / OpenAI-compatible (base_url + key + model) / Gemini native; the latter two can fetch the model list from upstream in the admin page
- **Index**: build-time `index.json` fetched via `INDEX_URL` (the code also supports an ASSETS binding reading `/index.json`, but `wrangler.toml` does not configure it by default); no vector store. Retrieval takes up to 6 passages, max 3 per article, ~6000 chars total; the article list caps at 200 posts

### Configuration

Frontend `data-*` attributes (or `window.SiteAvatarConfig`): `data-api`, `data-site-name`, `data-owner`, `data-welcome`, `data-chips` (`|`-separated), `data-color`, `data-lang` (`zh`/`en`), `data-title`.

Backend env vars: `SITE_NAME`, `OWNER_NAME`, `SITE_INTRO`, `SYSTEM_PROMPT`, `INDEX_URL`, `AI_PROVIDER` (`workers-ai`/`openai`/`gemini`), `AI_BASE_URL`, `AI_MODEL`, `ALLOWED_ORIGINS` (default `*`), `RATE_LIMIT_PER_MIN` (default 20 per IP).
Secrets: `ADMIN_PASSWORD`, `AI_API_KEY` (`GEMINI_API_KEY` also works as a fallback). Admin settings persist in KV (binding `CONFIG`); without KV, env vars configure everything and the admin page is read-only. Admin site name/intro only feed the backend prompt, not the widget UI.

### Try it locally

```bash
node cli/build-index.mjs --input example/posts --base-url https://example.com --out example/index.json
python3 -m http.server 8000   # separate terminal, serves example/index.json
npx wrangler dev --var INDEX_URL:http://localhost:8000/example/index.json  # backend at http://localhost:8787; local Workers AI may require wrangler login first
# open example/index.html and click the bottom-right button
npm test                  # smoke test: retrieval, streaming, admin login/save
```

## FAQ

**Is it free?** Cloudflare Workers + Workers AI have free quotas; a low-traffic personal site may fit, beyond quota it errors or needs a paid plan. Bringing your own API key bills at upstream rates.

**Is my archive fed to a third party?** Retrieval runs in your Worker; sent to the model are the question and recent turns, matched passages, the article list (titles/descriptions/links, up to 200 posts), and on article pages the current-article excerpt. The index file itself is full article text at a public URL anyone can download, on par with llms-full.txt.

**Do I need Astro / a static site?** No for the frontend, as long as pages allow `<script>` embeds and CSP does not block them; the backend is a standalone Worker. The index builds from a Markdown folder only — export to Markdown first if your posts live elsewhere.

**Will it hallucinate?** The system prompt constrains answers to retrieved text with links, and to admit misses. That is a constraint, not a guarantee — readers should verify via the cited links.

**How do I stop quota abuse?** Built-in per-IP rate limiting (in-memory, best-effort); setting `ALLOWED_ORIGINS` to your domain stops other sites using it in browsers but not direct curl calls. Add Cloudflare WAF/Turnstile for strict control.

**API key safety?** Keys stay server-side. A key saved via the admin page is stored in KV as-is; guard KV and the admin password, or use env secrets only.

## Limitations

- Keyword retrieval (CJK bigrams + IDF), not semantic vectors; `synonyms` helps alternate phrasings but has no admin-page field (edit KV settings or write via API). Follow-ups retrieve on the last question only (plus the previous one when very short). A custom system prompt replaces the default template including the article list; retrieved passages are still appended
- Index input is a Markdown folder for now (sitemap/RSS input planned)
- Rate limiting is best-effort in-memory
- Popup widget only, no sidebar "chat while reading" layout; admin page is Chinese only

## Links

- 🌐 Demo / author site: [Bear AI Utopia · ifmay.com](https://ifmay.com)
- 🛠 Author's tool: [wechat.ifmay.com](https://wechat.ifmay.com) — turn WeChat articles into a book
- 📦 This repo: [xionglabs/site-ai-avatar](https://github.com/xionglabs/site-ai-avatar)

## License

MIT. Stars, issues and PRs welcome.
