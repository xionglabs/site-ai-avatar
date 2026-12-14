// Site AI Avatar — backend Worker (Cloudflare Workers, also runnable on any
// fetch-compatible runtime). Routes:
// POST /api/chat streaming chat (SSE data: {"delta":"..."})
// GET /admin config page (model / API / prompt), needs ADMIN_PASSWORD
// POST /api/admin/login {password} -> {token}
// GET|PUT /api/admin/config (Bearer token) read/write settings
// POST /api/admin/models {provider,baseUrl?,apiKey?} -> upstream model list
// GET /healthz
//
// Config precedence: KV (binding CONFIG, key "settings") > env vars > defaults.
// Env vars: SITE_NAME, OWNER_NAME, SITE_INTRO, SYSTEM_PROMPT, INDEX_URL,
// AI_PROVIDER=openai|workers-ai|gemini, AI_BASE_URL, AI_API_KEY, AI_MODEL,
// ALLOWED_ORIGINS (comma list, default *), ADMIN_PASSWORD (secret),
// RATE_LIMIT_PER_MIN (default 20, per IP, best-effort in-memory).
// Bindings: AI (Workers AI, optional), CONFIG (KV, optional), ASSETS (optional,
// used to read /index.json when INDEX_URL is not set).
// Index format: [{title, category, date, description, url, heading, text}]
// produced by cli/build-index.mjs.

const DEFAULTS = {
siteName: 'My Site',
ownerName: '',
siteIntro: '',
systemPrompt: '',
provider: 'workers-ai',
baseUrl: 'https://api.openai.com/v1',
model: '',
indexUrl: '',
synonyms: [], // [[regexSource, "extra keywords"],...]
};

let indexCache = { url: '', data: null, at: 0};
const rateBuckets = new Map();

function json(status, obj, cors) {
return new Response(JSON.stringify(obj), {
status, headers: { 'content-type': 'application/json; charset=utf-8',...cors},
});
}
function corsHeaders(req, env) {
const allowed = (env.ALLOWED_ORIGINS || '*').split(',').map((s) => s.trim()).filter(Boolean);
const origin = req.headers.get('origin') || '';
const allow = allowed.includes('*')? '*': (allowed.includes(origin)? origin: allowed[0] || '*');
return {
'access-control-allow-origin': allow,
'access-control-allow-methods': 'GET,POST,PUT,OPTIONS',
'access-control-allow-headers': 'content-type,authorization',
'vary': 'origin',
};
}

async function loadSettings(env) {
const s = {...DEFAULTS};
if (env.SITE_NAME) s.siteName = env.SITE_NAME;
if (env.OWNER_NAME) s.ownerName = env.OWNER_NAME;
if (env.SITE_INTRO) s.siteIntro = env.SITE_INTRO;
if (env.SYSTEM_PROMPT) s.systemPrompt = env.SYSTEM_PROMPT;
if (env.AI_PROVIDER) s.provider = env.AI_PROVIDER;
if (env.AI_BASE_URL) s.baseUrl = env.AI_BASE_URL;
if (env.AI_MODEL) s.model = env.AI_MODEL;
if (env.INDEX_URL) s.indexUrl = env.INDEX_URL;
if (env.CONFIG) {
try {
const raw = await env.CONFIG.get('settings');
if (raw) { const kv = JSON.parse(raw);
for (const k of ['siteName','ownerName','siteIntro','systemPrompt','provider','baseUrl','model','indexUrl','synonyms','apiKey'])
if (k in kv) s[k] = kv[k]; }
} catch { /* KV unavailable: env config still works */}
}
// API key: KV-stored key wins so the admin page can rotate it; env is fallback.
s.apiKey = s.apiKey || env.AI_API_KEY || env.GEMINI_API_KEY || '';
if (!['workers-ai','openai','gemini'].includes(s.provider)) s.provider = 'workers-ai';
s.baseUrl = validBaseUrl(s.baseUrl) || 'https://api.openai.com/v1';
s.indexUrl = s.indexUrl ? (validBaseUrl(s.indexUrl) || '') : '';
if (!Array.isArray(s.synonyms)) s.synonyms = [];
return s;
}

async function loadIndex(env, settings, reqUrl) {
const url = settings.indexUrl || '';
if (url && indexCache.url === url && indexCache.data && Date.now() - indexCache.at < 300000) {
return indexCache.data;
}
let data = null;
try {
if (url) {
const r = await fetch(url);
if (r.ok) data = await r.json();
} else if (env.ASSETS) {
const r = await env.ASSETS.fetch(new URL('/index.json', reqUrl));
if (r.ok) data = await r.json();
}
} catch { data = null;}
if (Array.isArray(data)) {
indexCache = { url, data, at: Date.now()};
return data;
}
return indexCache.data || [];
}

// ---- RAG-lite retrieval: CJK bigrams + latin words, IDF scoring ----
const STOP_BIGRAMS = new Set([
'为什', '什么', '怎么', '请问', '这个', '那个', '是否', '有没', '没有', '可以',
'告诉', '介绍', '一下', '呢', '吗', '啊', '的', '了', '是', '在',
'我', '你', '他', '她', '它', '们', '和', '与', '或', '就', '都', '也', '还',
]);

export function queryTokens(query, synonyms = []) {
const q = String(query || '').toLowerCase();
const tokens = new Map();
const add = (t, w) => { if (t) tokens.set(t, Math.max(tokens.get(t) || 0, w));};
for (const m of q.matchAll(/[a-z0-9][a-z0-9.+-]*/g)) add(m[0], 1);
for (const m of q.matchAll(/[\u4e00-\u9fff]+/g)) {
const s = m[0];
if (s.length === 1) add(s, 0.6);
for (let i = 0; i + 1 < s.length; i++) {
const bi = s.slice(i, i + 2);
if (!STOP_BIGRAMS.has(bi)) add(bi, 1);
}
if (s.length >= 3 && s.length <= 8) add(s, 1.6);
}
for (const [src, words] of synonyms || []) {
let re; try { re = new RegExp(src);} catch { continue;}
if (!re.test(q)) continue;
for (const w of String(words).split(' ')) {
add(w.toLowerCase(), 0.35);
for (let i = 0; i + 1 < w.length; i++) {
const bi = w.slice(i, i + 2);
if (/[\u4e00-\u9fff]{2}/.test(bi) &&!STOP_BIGRAMS.has(bi)) add(bi, 0.35);
}
}
}
return tokens;
}

function countOccurrences(haystack, needle) {
if (!needle) return 0;
let n = 0, i = haystack.indexOf(needle);
while (i!== -1 && n < 5) { n++; i = haystack.indexOf(needle, i + needle.length);}
return n;
}

export function retrieveChunks(index, query, synonyms = [], limit = 6) {
const tokens = queryTokens(query, synonyms);
if (!index.length ||!tokens.size) return [];
const fields = index.map((c) => ({
title: (c.title || '').toLowerCase(),
head: `${c.category || ''} ${c.heading || ''} ${c.description || ''}`.toLowerCase(),
text: (c.text || '').toLowerCase(),
}));
const df = new Map();
for (const t of tokens.keys()) {
let n = 0;
for (const f of fields) if (f.title.includes(t) || f.head.includes(t) || f.text.includes(t)) n++;
df.set(t, n);
}
const core = String(query || '').toLowerCase().replace(/[\s？?！!。，,、：:；;「」『』《》"'']/g, '');
const scored = index.map((c, i) => {
const f = fields[i];
let score = 0;
for (const [t, w] of tokens) {
const d = df.get(t) || 0;
if (!d) continue;
const idf = Math.log(1 + index.length / d);
score += w * idf * (
Math.min(countOccurrences(f.title, t), 2) * 6 +
Math.min(countOccurrences(f.head, t), 2) * 3 +
countOccurrences(f.text, t)
);
}
if (core.length >= 4 && f.text.includes(core)) score += 30;
if (core.length >= 4 && f.title.includes(core)) score += 30;
return {...c, score};
}).filter((c) => c.score > 0).sort((a, b) => b.score - a.score);
if (!scored.length) return [];
const floor = Math.max(1.2, scored[0].score * 0.25);
const picked = [], perUrl = new Map();
let chars = 0;
for (const c of scored) {
if (c.score < floor || picked.length >= limit) break;
if ((perUrl.get(c.url) || 0) >= 3) continue;
if (chars + c.text.length > 6000 && picked.length) continue;
picked.push(c);
perUrl.set(c.url, (perUrl.get(c.url) || 0) + 1);
chars += c.text.length;
}
return picked;
}

function articleListText(index) {
const seen = new Map();
for (const c of index) if (!seen.has(c.url)) seen.set(c.url, c);
const list = [...seen.values()].slice(0, 200);
if (!list.length) return '(no articles indexed yet)';
return list.map((a) =>
`- 《${a.title}》${a.category? `[${a.category}] `: ''}${a.date || ''} ${a.url}\n ${a.description || ''}`,
).join('\n');
}

export function buildSystem(settings, index, query) {
const hits = retrieveChunks(index, query, settings.synonyms);
const retrieval = hits.length
? '以下是刚从站内全文检索到的最相关原文段落，回答必须优先依据这些段落，并附上对应链接；检索到了就说明站内有相关内容，禁止声称没有相关信息。\n\n' +
hits.map((c, i) => `[${i + 1}] 《${c.title}》${c.heading? ` · ${c.heading}`: ''} ${c.url}\n${c.text}`).join('\n\n')
: '没有检索到相关站内段落。涉及站内文章/作者的问题要明说站里还没写，不要编造；普通闲聊或通用知识可正常回答。';
const base = settings.systemPrompt || [
`你是「${settings.siteName}」的 AI 分身${settings.ownerName? `，站主 ${settings.ownerName} 的硅基分身`: ''}。`,
settings.siteIntro,
'回答"站里有什么文章、某主题写过没有"只能依据此清单并给出链接：',
articleListText(index),
'简洁直接，先给结论，用提问者的语言回答。涉及具体文章内容优先依据检索原文并附链接；清单和检索里都没有的不要编造，明确说站里还没写。',
].filter(Boolean).join('\n\n');
return base + '\n\n' + retrieval;
}

// ---- model providers: all normalized to an async emit(delta) stream ----
function sseStream(run, cors) {
const enc = new TextEncoder();
const stream = new ReadableStream({
async start(controller) {
try {
await run((delta) => {
if (delta) controller.enqueue(enc.encode(`data: ${JSON.stringify({ delta})}\n\n`));
});
controller.enqueue(enc.encode('data: [DONE]\n\n'));
} catch (e) {
controller.enqueue(enc.encode(`data: ${JSON.stringify({ error: 'AI 生成中断，请重试'})}\n\n`));
} finally { controller.close();}
},
});
return new Response(stream, {
headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache',...cors},
});
}

async function pipeSse(body, parseLine, emit) {
const reader = body.getReader(), dec = new TextDecoder();
let buf = '';
for (;;) {
const { done, value} = await reader.read();
if (done) break;
buf += dec.decode(value, { stream: true});
const lines = buf.split('\n'); buf = lines.pop();
for (const line of lines) {
const s = line.trim();
if (!s.startsWith('data:')) continue;
const data = s.slice(5).trim();
if (data === '[DONE]') continue;
try { const t = parseLine(JSON.parse(data)); if (t) emit(t);} catch { /* partial line */}
}
}
}

// OpenAI-compatible: OpenAI, DeepSeek, Gemini (…/v1beta/openai/), Moonshot, etc.
async function runOpenAI(settings, messages, emit) {
const base = (settings.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
const r = await fetch(`${base}/chat/completions`, {
method: 'POST',
headers: { 'content-type': 'application/json', authorization: `Bearer ${settings.apiKey}`},
body: JSON.stringify({ model: settings.model, messages, stream: true, max_tokens: 1024, temperature: 0.7}),
});
if (!r.ok ||!r.body) throw new Error(`upstream ${r.status}`);
await pipeSse(r.body, (j) => j.choices?.[0]?.delta?.content || '', emit);
}

async function runGemini(settings, system, messages, emit) {
const model = settings.model || 'gemini-flash-lite-latest';
const r = await fetch(
`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
{
method: 'POST',
headers: { 'content-type': 'application/json', 'x-goog-api-key': settings.apiKey},
body: JSON.stringify({
systemInstruction: { parts: [{ text: system}]},
contents: messages.map((m) => ({
role: m.role === 'assistant'? 'model': 'user', parts: [{ text: m.content}],
})),
generationConfig: { maxOutputTokens: 1024, temperature: 0.7},
}),
},
);
if (!r.ok ||!r.body) throw new Error(`upstream ${r.status}`);
await pipeSse(r.body, (j) =>
(j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join(''), emit);
}

async function runWorkersAI(env, settings, messages, emit) {
const model = settings.model || '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const upstream = await env.AI.run(model, { messages, stream: true, max_tokens: 1024});
await pipeSse(upstream, (j) => j.response || '', emit);
}

function rateLimited(req, env, limitOverride, scope = 'chat') {
const limit = limitOverride ?? Number(env.RATE_LIMIT_PER_MIN || 20);
if (!limit) return false;
const ip = req.headers.get('cf-connecting-ip') || 'local';
const key = scope + ':' + ip;
const now = Date.now();
const bucket = (rateBuckets.get(key) || []).filter((t) => now - t < 60000);
bucket.push(now);
rateBuckets.set(key, bucket);
if (rateBuckets.size > 10000) rateBuckets.clear();
return bucket.length > limit;
}
function bodyTooLarge(req) {
return Number(req.headers.get('content-length') || 0) > 65536;
}
function timingSafeEqual(a, b) {
if (a.length !== b.length) return false;
let diff = 0;
for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
return diff === 0;
}

async function handleChat(req, env, cors) {
if (bodyTooLarge(req)) return json(413, { error: '请求太大'}, cors);
if (rateLimited(req, env)) return json(429, { error: '提问太频繁，请稍后再试'}, cors);
let body;
try { body = await req.json();} catch { return json(400, { error: '请求格式不对'}, cors);}
const messages = (Array.isArray(body.messages)? body.messages: [])
.filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
.slice(-12)
.map((m) => ({ role: m.role, content: m.content.slice(0, 2000)}));
if (!messages.length || messages[messages.length - 1].role!== 'user') {
return json(400, { error: '请输入问题'}, cors);
}
const settings = await loadSettings(env);
const index = await loadIndex(env, settings, req.url);
const userMsgs = messages.filter((m) => m.role === 'user');
let query = userMsgs[userMsgs.length - 1].content;
if (query.length <= 8 && userMsgs.length > 1) query = `${userMsgs[userMsgs.length - 2].content} ${query}`;
let system = buildSystem(settings, index, query);
if (body.mode === 'article' && body.context) {
const c = body.context;
system += `\n\n当前文章：《${String(c.title || '').slice(0, 200)}》\n摘要：${String(c.description || '').slice(0, 500)}\n正文节选：\n${String(c.excerpt || '').slice(0, 6000)}\n优先围绕这篇文章回答；节选没覆盖时可依据全站检索补充并附链接，两处都没有的不要编造。`;
}
const full = [{ role: 'system', content: system},...messages];

if (settings.provider === 'openai') {
if (!settings.apiKey ||!settings.model) return json(503, { error: 'AI 后端未配置（缺 API key 或模型名）'}, cors);
return sseStream((emit) => runOpenAI(settings, full, emit), cors);
}
if (settings.provider === 'gemini') {
if (!settings.apiKey) return json(503, { error: 'AI 后端未配置（缺 Gemini API key）'}, cors);
return sseStream((emit) => runGemini(settings, system, messages, emit), cors);
}
if (!env.AI) return json(503, { error: 'AI 后端未配置（缺 Workers AI binding: AI，或改用 openai/gemini）'}, cors);
return sseStream((emit) => runWorkersAI(env, settings, full, emit), cors);
}

// ---- admin: password login + settings in KV ----
async function hmac(secret, text) {
const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret),
{ name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text));
return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function makeToken(env) {
const exp = Date.now() + 7 * 86400000;
return `${exp}.${await hmac(env.ADMIN_PASSWORD, String(exp))}`;
}
async function checkToken(env, req) {
if (!env.ADMIN_PASSWORD) return false;
const t = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
const [exp, sig] = t.split('.');
if (!exp ||!sig || Number(exp) < Date.now()) return false;
return timingSafeEqual(sig, await hmac(env.ADMIN_PASSWORD, exp));
}

// ---- upstream model list: OpenAI-compatible GET {base}/models, Gemini GET /v1beta/models ----
function validBaseUrl(raw) {
const base = String(raw || '').trim().replace(/\/+$/, '');
if (!base || base.length > 300) return '';
try {
const u = new URL(base);
const ok = u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost','127.0.0.1'].includes(u.hostname));
return ok ? base : '';
} catch { return ''; }
}
async function fetchModels(provider, baseUrl, apiKey) {
const resp = provider === 'gemini'
? await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', { headers: { 'x-goog-api-key': apiKey } })
: await fetch(baseUrl + '/models', { headers: { authorization: 'Bearer ' + apiKey } });
if (!resp.ok) throw new Error('上游返回 ' + resp.status + '（检查 Base URL 与 API key）');
const j = await resp.json().catch(() => null);
let models = [];
if (provider === 'gemini') {
models = ((j && j.models) || [])
.filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent'))
.map((m) => { const id = String(m.name || '').replace(/^models\//, '');
return { id, label: m.displayName ? m.displayName + '（' + id + '）' : id }; });
} else {
models = ((j && j.data) || []).map((m) => { const id = String((m && m.id) || ''); return { id, label: id }; });
}
const seen = new Set();
return models.filter((m) => m.id && !seen.has(m.id) && seen.add(m.id))
.sort((a,b) => a.id.localeCompare(b.id)).slice(0, 500);
}

async function handleAdminApi(req, env, cors, pathname) {
if (pathname === '/api/admin/login') {
if (!env.ADMIN_PASSWORD) return json(503, { error: '未设置 ADMIN_PASSWORD'}, cors);
if (bodyTooLarge(req)) return json(413, { error: '请求太大'}, cors);
if (rateLimited(req, env, 10, 'login')) return json(429, { error: '尝试太频繁，请稍后再试'}, cors);
const body = await req.json().catch(() => ({}));
const given = typeof body.password === 'string' ? body.password : '';
if (!timingSafeEqual(await hmac('login', given), await hmac('login', env.ADMIN_PASSWORD)))
return json(401, { error: '口令不对'}, cors);
return json(200, { token: await makeToken(env)}, cors);
}
if (!(await checkToken(env, req))) return json(401, { error: '请先登录'}, cors);
if (pathname === '/api/admin/models' && req.method === 'POST') {
const body = await req.json().catch(() => ({}));
const provider = body.provider === 'gemini' ? 'gemini' : 'openai';
const s = await loadSettings(env);
const typed = typeof body.apiKey === 'string' && body.apiKey.trim() && body.apiKey.trim() !== '••••••••' ? body.apiKey.trim() : '';
const apiKey = typed || s.apiKey || '';
if (!apiKey) return json(400, { error: '还没填 API key，先填 key（或保存后）再获取模型列表' }, cors);
const baseUrl = provider === 'openai' ? validBaseUrl(body.baseUrl || s.baseUrl || 'https://api.openai.com/v1') : '';
if (provider === 'openai' && !baseUrl) return json(400, { error: 'API Base URL 不对，需 https:// 开头' }, cors);
try {
const models = await fetchModels(provider, baseUrl, apiKey);
if (!models.length) return json(502, { error: '上游没返回可用模型，可手填模型名' }, cors);
return json(200, { provider, models }, cors);
} catch (e) {
return json(502, { error: '获取模型列表失败：' + String((e && e.message) || e).slice(0,200) }, cors);
}
}
if (req.method === 'GET') {
const s = await loadSettings(env);
return json(200, {...s, apiKey: s.apiKey? '••••••••': '', hasKv:!!env.CONFIG}, cors);
}
if (req.method === 'PUT') {
if (!env.CONFIG) return json(503, { error: '未绑定 KV（CONFIG），无法保存；请改环境变量'}, cors);
const body = await req.json().catch(() => null);
if (!body || typeof body!== 'object') return json(400, { error: '格式不对'}, cors);
const prev = await loadSettings(env);
const next = {...prev};
const caps = { siteName: 100, ownerName: 100, siteIntro: 2000, systemPrompt: 8000, model: 200 };
for (const k of Object.keys(caps)) {
if (k in body) {
if (typeof body[k] !== 'string' || body[k].length > caps[k]) return json(400, { error: k + ' 格式不对或太长'}, cors);
next[k] = body[k];
}
}
if ('provider' in body) {
if (!['workers-ai','openai','gemini'].includes(body.provider)) return json(400, { error: 'provider 不对'}, cors);
next.provider = body.provider;
}
for (const k of ['baseUrl', 'indexUrl']) {
if (k in body) {
const v = typeof body[k] === 'string' ? body[k].trim() : '';
if (v && !validBaseUrl(v)) return json(400, { error: k + ' 需 https:// 开头'}, cors);
next[k] = v;
}
}
if ('synonyms' in body) {
const syn = body.synonyms;
const okSyn = Array.isArray(syn) && syn.length <= 50 && syn.every((pair) =>
Array.isArray(pair) && pair.length === 2 && pair.every((x) => typeof x === 'string' && x.length <= 200));
if (!okSyn) return json(400, { error: 'synonyms 格式不对'}, cors);
next.synonyms = syn;
}
// Only persist a key that was typed here or already in KV — never copy an
// env/secret key into KV plaintext as a side effect of saving other fields.
let kvKey = '';
try { kvKey = (JSON.parse(await env.CONFIG.get('settings') || '{}').apiKey) || ''; } catch {}
if (typeof body.apiKey === 'string' && body.apiKey && body.apiKey !== '••••••••') {
if (body.apiKey.length > 500) return json(400, { error: 'API key 太长'}, cors);
next.apiKey = body.apiKey;
} else if (kvKey) next.apiKey = kvKey;
else delete next.apiKey;
delete next.hasKv;
await env.CONFIG.put('settings', JSON.stringify(next));
indexCache = { url: '', data: null, at: 0};
return json(200, { ok: true}, cors);
}
return json(405, { error: 'method not allowed'}, cors);
}

const ADMIN_HTML = `<!doctype html><html lang="zh"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Site AI Avatar · 设置</title><style>
body{font-family:system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 16px;color:#1c1917}
label{display:block;margin:14px 0 4px;font-weight:600;font-size:14px}
input,select,textarea{width:100%;padding:9px 11px;border:1px solid #d6d3d1;border-radius:8px;font-size:14px;box-sizing:border-box}
button{background:#0f766e;color:#fff;border:0;border-radius:8px;padding:10px 22px;cursor:pointer;margin-top:18px}
.hint{color:#78716c;font-size:13px} #msg{margin-top:12px}
</style></head><body><h1>AI 分身设置</h1>
<div id="login"><label>后台口令</label><input id="pw" type="password">
<button onclick="login()">登录</button></div>
<form id="form" style="display:none" onsubmit="return save(event)">
<label>站点名</label><input name="siteName">
<label>站主名</label><input name="ownerName">
<label>站点介绍（进 system prompt）</label><textarea name="siteIntro" rows="3"></textarea>
<label>自定义 system prompt（留空用默认模板）</label><textarea name="systemPrompt" rows="5"></textarea>
<label>模型提供方</label><select name="provider">
<option value="workers-ai">Cloudflare Workers AI（免费额度）</option>
<option value="openai">OpenAI 兼容（OpenAI / DeepSeek / Gemini 兼容端点等）</option>
<option value="gemini">Gemini 原生</option></select>
<label>API Base URL（openai 兼容时）</label><input name="baseUrl" placeholder="https://api.openai.com/v1">
<label>模型名（可下拉选，也可手填）</label><input name="model" list="model-list" placeholder="gpt-4o-mini / deepseek-chat / gemini-flash-lite-latest">
<datalist id="model-list"></datalist>
<button type="button" onclick="fetchModels()">获取模型列表</button><p class="hint" id="models-hint"></p>
<label>API Key（留空不改）</label><input name="apiKey" type="password" autocomplete="off">
<label>索引 index.json 地址</label><input name="indexUrl" placeholder="https://example.com/index.json">
<button>保存</button><p class="hint" id="kv"></p></form><p id="msg"></p>
<script>
let token=localStorage.getItem('saa-token')||'';
async function login(){const r=await fetch('/api/admin/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password:pw.value})});
const j=await r.json();if(!r.ok){msg.textContent=j.error;return}token=j.token;localStorage.setItem('saa-token',token);load()}
async function load(){const r=await fetch('/api/admin/config',{headers:{authorization:'Bearer '+token}});
if(!r.ok)return;const s=await r.json();loginEl=document.getElementById('login');loginEl.style.display='none';
form.style.display='block';for(const k in s){if(form[k])form[k].value=s[k]||''}
kv.textContent=s.hasKv?'设置存 KV，保存即生效。':'未绑定 KV：只能看，保存会失败，请用环境变量配置。'}
async function fetchModels(){modelsHint=document.getElementById('models-hint');modelsHint.textContent='正在从上游拉模型列表…';
try{const r=await fetch('/api/admin/models',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},
body:JSON.stringify({provider:form.provider.value,baseUrl:form.baseUrl.value,apiKey:form.apiKey.value})});
const j=await r.json();if(!r.ok)throw new Error(j.error||r.status);
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
document.getElementById('model-list').innerHTML=j.models.map(m=>'<option value="'+esc(m.id)+'" label="'+esc(m.label)+'">').join('');
modelsHint.textContent='已获取 '+j.models.length+' 个模型，点模型名输入框下拉选择，也可手填。'}
catch(e){modelsHint.textContent='❌ '+e.message}}
async function save(e){e.preventDefault();const o={};for(const el of form.elements)if(el.name)o[el.name]=el.value;
const r=await fetch('/api/admin/config',{method:'PUT',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(o)});
msg.textContent=r.ok?'已保存':(await r.json()).error;return false}
if(token)load();
</script></body></html>`;

export default {
async fetch(req, env) {
const url = new URL(req.url);
const cors = corsHeaders(req, env);
if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors});
if (url.pathname === '/api/chat' && req.method === 'POST') return handleChat(req, env, cors);
if (url.pathname.startsWith('/api/admin/')) {
const origin = req.headers.get('origin') || '';
const adminCors = origin === url.origin ? cors
: { ...cors, 'access-control-allow-origin': url.origin };
return handleAdminApi(req, env, adminCors, url.pathname);
}
if (url.pathname === '/admin' || url.pathname === '/admin/') {
return new Response(ADMIN_HTML, { headers: {
'content-type': 'text/html; charset=utf-8',
'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'",
'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
'cache-control': 'no-store',
}});
}
if (url.pathname === '/healthz') return json(200, { ok: true}, cors);
if (env.ASSETS) return env.ASSETS.fetch(req);
return json(404, { error: 'not found'}, cors);
},
};
