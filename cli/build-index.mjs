#!/usr/bin/env node
// Build index.json for Site AI Avatar from a directory of Markdown files.
//
//   node cli/build-index.mjs --input ./posts --base-url https://example.com \
//        --out ./index.json [--url-pattern /blog/{slug}/] [--recursive]
//
// Frontmatter fields used: title, description, category, pubDate/date, slug, draft.
// Output: [{title, category, date, description, url, heading, text}] chunked
// by heading/paragraph (<= ~480 chars per chunk), newest first.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';

const args = process.argv.slice(2);
function opt(name, fallback) {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}
const input = opt('input', './posts');
const baseUrl = (opt('base-url', '') || '').replace(/\/$/, '');
const out = opt('out', './index.json');
const urlPattern = opt('url-pattern', '/blog/{slug}/');
const recursive = args.includes('--recursive');
const MAX_CHUNK = 480;

if (!baseUrl) {
  console.error('Missing --base-url https://your-site.example.com');
  process.exit(1);
}

function listMd(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (recursive) files.push(...listMd(p)); }
    else if (/\.mdx?$/.test(name)) files.push(p);
  }
  return files;
}

function parseFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  const fm = {};
  if (!m) return { fm, body: text };
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^([\w-]+):\s*(.*)$/);
    if (kv) fm[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, '');
  }
  return { fm, body: text.slice(m[0].length) };
}

function cleanInline(s) {
  return s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*|__|\*|_|~~)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function chunkBody(body) {
  const chunks = [];
  let heading = '', buf = [], bufLen = 0;
  const flush = () => {
    if (buf.length) chunks.push({ heading, text: buf.join('\n') });
    buf = []; bufLen = 0;
  };
  const pushLong = (para) => {
    const sentences = para.match(/[^。！？!?；;.]+[。！？!?；;.]?/g) || [para];
    let cur = '';
    for (const s of sentences) {
      if (s.length > MAX_CHUNK) {
        if (cur) { chunks.push({ heading, text: cur }); cur = ''; }
        for (let i = 0; i < s.length; i += MAX_CHUNK) chunks.push({ heading, text: s.slice(i, i + MAX_CHUNK) });
      } else if (cur.length + s.length > MAX_CHUNK) {
        chunks.push({ heading, text: cur }); cur = s;
      } else cur += s;
    }
    if (cur) chunks.push({ heading, text: cur });
  };
  for (const rawPara of body.split(/\n\s*\n/)) {
    const para = rawPara.trim();
    if (!para || /^```/.test(para)) continue;
    const lines = [];
    for (const line of para.split('\n')) {
      const lh = line.match(/^(#{1,6})\s+(.+)$/);
      if (lh) { flush(); heading = cleanInline(lh[2]); }
      else if (!/^```/.test(line.trim())) lines.push(line.replace(/^\s*(>|[-*+]|\d+[.)])\s+/, ''));
    }
    const text = cleanInline(lines.join(' '));
    if (!text) continue;
    if (text.length > MAX_CHUNK) { flush(); pushLong(text); }
    else if (bufLen + text.length > MAX_CHUNK) { flush(); buf = [text]; bufLen = text.length; }
    else { buf.push(text); bufLen += text.length; }
  }
  flush();
  return chunks.filter((c) => c.text.length >= 2);
}

const posts = listMd(input)
  .map((file) => {
    const { fm, body } = parseFrontmatter(readFileSync(file, 'utf8'));
    const slug = fm.slug || basename(file).replace(/\.mdx?$/, '');
    return { slug, fm, body };
  })
  .filter((p) => p.fm.draft !== 'true')
  .sort((a, b) => String(b.fm.pubDate || b.fm.date || '').localeCompare(String(a.fm.pubDate || a.fm.date || '')));

const index = [];
for (const p of posts) {
  const meta = {
    title: p.fm.title || p.slug,
    category: p.fm.category || '',
    date: String(p.fm.pubDate || p.fm.date || '').slice(0, 10),
    description: p.fm.description || '',
    url: baseUrl + urlPattern.replace('{slug}', p.slug),
  };
  for (const c of chunkBody(p.body)) index.push({ ...meta, heading: c.heading, text: c.text });
}

writeFileSync(out, JSON.stringify(index));
const chars = index.reduce((n, c) => n + c.text.length, 0);
console.log(`${out}: ${posts.length} posts, ${index.length} chunks, ${chars} chars`);
