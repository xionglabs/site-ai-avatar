// Smoke test: retrieval, system prompt, chat via mocked OpenAI-compatible
// upstream, admin login + KV config round-trip. Run: npm test
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import worker, { retrieveChunks, buildSystem } from '../worker/worker.js';

const index = JSON.parse(readFileSync(new URL('../example/index.json', import.meta.url), 'utf8'));
assert(index.length >= 2, 'example index has chunks');

const hits = retrieveChunks(index, '这个站是做什么的？');
assert(hits.length && hits[0].url.includes('hello-world'), 'retrieval hits hello-world');

const sys = buildSystem({ siteName: 'Example', ownerName: 'Alice', siteIntro: '', synonyms: [] }, index, 'static sites');
assert(sys.includes('second-post') || sys.includes('Second Post'), 'system prompt cites article');

// Mock upstream OpenAI-compatible SSE + index fetch
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.endsWith('/index.json')) return new Response(JSON.stringify(index), { headers: { 'content-type': 'application/json' } });
  if (u.endsWith('/chat/completions')) {
    const body = JSON.parse(init.body);
    assert(body.messages[0].role === 'system');
    assert(init.headers.authorization === 'Bearer test-key');
    const sse = 'data: {"choices":[{"delta":{"content":"你好"}}]}\n\ndata: {"choices":[{"delta":{"content":"，见 https://example.com/blog/hello-world/"}}]}\n\ndata: [DONE]\n\n';
    return new Response(sse, { headers: { 'content-type': 'text/event-stream' } });
  }
  throw new Error('unexpected fetch ' + u);
};

const kv = new Map();
const env = {
  SITE_NAME: 'Example', AI_PROVIDER: 'openai', AI_BASE_URL: 'https://api.example.com/v1',
  AI_API_KEY: 'test-key', AI_MODEL: 'test-model', INDEX_URL: 'https://example.com/index.json',
  ADMIN_PASSWORD: 'pw123',
  CONFIG: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => kv.set(k, v) },
};

let res = await worker.fetch(new Request('https://w.example.com/api/chat', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ mode: 'site', messages: [{ role: 'user', content: '这个站是做什么的？' }] }),
}), env);
assert.equal(res.status, 200);
const text = await res.text();
assert(text.includes('你好') && text.includes('[DONE]'), 'streamed delta + DONE');

// Admin: login, save config, read back (key masked)
res = await worker.fetch(new Request('https://w.example.com/api/admin/login', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ password: 'pw123' }),
}), env);
const { token } = await res.json();
assert(token, 'login token');

res = await worker.fetch(new Request('https://w.example.com/api/admin/config', {
  method: 'PUT', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
  body: JSON.stringify({ siteName: 'Renamed', provider: 'openai', model: 'other-model', apiKey: 'new-key' }),
}), env);
assert.equal(res.status, 200);

res = await worker.fetch(new Request('https://w.example.com/api/admin/config', {
  headers: { authorization: 'Bearer ' + token },
}), env);
const cfg = await res.json();
assert.equal(cfg.siteName, 'Renamed');
assert.equal(cfg.model, 'other-model');
assert.equal(cfg.apiKey, '••••••••', 'api key masked on read');

// Wrong password rejected; admin page served
res = await worker.fetch(new Request('https://w.example.com/api/admin/login', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ password: 'wrong' }),
}), env);
assert.equal(res.status, 401);
res = await worker.fetch(new Request('https://w.example.com/admin'), env);
assert.equal(res.status, 200);
assert((await res.text()).includes('AI 分身设置'));

globalThis.fetch = realFetch;
console.log('smoke ok: retrieval, chat stream, admin login/config');
