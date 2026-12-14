/* Site AI Avatar — one-line embed widget.
 * Usage:
 *   <script src="https://your-cdn.example.com/avatar.js"
 *           data-api="https://your-worker.example.com/api/chat"
 *           data-site-name="My Site" data-owner="Alice"
 *           data-color="#0f766e" data-lang="zh"></script>
 * Or set window.SiteAvatarConfig = { api, siteName, owner, welcome, chips, color, lang, article }
 * before loading. article: {title, description, excerpt} enables "read & chat" context;
 * when omitted on a page with <article>, title/excerpt are auto-extracted.
 */
(function () {
  'use strict';
  var script = document.currentScript;
  var cfg = Object.assign({}, window.SiteAvatarConfig || {});
  if (script) {
    ['api', 'siteName', 'owner', 'welcome', 'color', 'lang', 'title'].forEach(function (k) {
      var v = script.getAttribute('data-' + k.replace(/[A-Z]/g, function (c) { return '-' + c.toLowerCase(); }));
      if (v && cfg[k] == null) cfg[k] = v;
    });
    var chipsAttr = script.getAttribute('data-chips');
    if (chipsAttr && !cfg.chips) cfg.chips = chipsAttr.split('|').map(function (s) { return s.trim(); }).filter(Boolean);
  }
  cfg.api = cfg.api || '/api/chat';
  cfg.siteName = cfg.siteName || document.title || 'This site';
  cfg.owner = cfg.owner || '';
  cfg.color = /^(#[0-9a-f]{3,8}|[a-z]+|rgba?\([0-9., %]+\))$/i.test(cfg.color || '') ? cfg.color : '#0f766e';
  var en = cfg.lang === 'en';
  var T = en ? {
    title: cfg.title || ((cfg.owner ? cfg.owner + "'s " : '') + 'AI Avatar'),
    sub: 'Ask about this site — answers cite its own pages',
    welcome: cfg.welcome || ('Hi, I am the AI avatar of ' + cfg.siteName + '. Ask me what the articles say, or let me recommend something worth reading.'),
    chips: cfg.chips || ['What is this site about?', 'Recommend an article', 'Who is the author?'],
    placeholder: 'Type a message…', send: 'Send', thinking: 'Thinking…',
    note: 'AI answers are generated from public site content and may be inaccurate.',
    err: 'AI service unavailable, please retry later.',
  } : {
    title: cfg.title || ((cfg.owner ? cfg.owner + '的 ' : '') + 'AI 分身'),
    sub: '整站对话 · 基于本站公开内容回答',
    welcome: cfg.welcome || ('你好，我是' + cfg.siteName + '的 AI 分身。你可以问我文章讲了什么，或让我推荐值得看的内容。'),
    chips: cfg.chips || ['这个站是做什么的？', '推荐一篇值得看的文章', '作者是谁？'],
    placeholder: '输入消息…', send: '发送', thinking: '思考中…',
    note: 'AI 回复基于公开内容生成，可能存在偏差',
    err: 'AI 服务暂时不可用，请稍后再试。',
  };

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function trimUrlTail(url) {
    var tail = '';
    while (url && /[.,;:!?，。；：！？、…·'"’”»›」』】》]$/.test(url)) { tail = url.slice(-1) + tail; url = url.slice(0, -1); }
    while (url && /[)）]$/.test(url)) {
      var open = (url.match(/[(（]/g) || []).length, close = (url.match(/[)）]/g) || []).length;
      if (close <= open) break;
      tail = url.slice(-1) + tail; url = url.slice(0, -1);
    }
    return [url, tail];
  }
  function anchor(href, label) {
    return '<a href="' + href + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
  }
  // Escape first (XSS-safe), then linkify http(s)/www and Markdown links only.
  function linkify(text) {
    var html = escapeHtml(String(text == null ? '' : text).replace(/\u0000/g, ''));
    var anchors = [];
    html = html.replace(/\[([^\]\n]{1,200})\]\((https?:\/\/[^\s)]+)\)/g, function (m, label, url) {
      var p = trimUrlTail(url); anchors.push(anchor(p[0], label));
      return '\u0000' + (anchors.length - 1) + '\u0000' + p[1];
    });
    html = html.replace(/(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)/g, function (m) {
      var p = trimUrlTail(m); if (!p[0]) return m;
      return anchor(p[0].indexOf('www.') === 0 ? 'https://' + p[0] : p[0], p[0]) + p[1];
    });
    return html.replace(/\u0000(\d+)\u0000/g, function (m, i) { return anchors[Number(i)] || m; });
  }

  function articleContext() {
    if (cfg.article) return cfg.article;
    var el = document.querySelector('article');
    if (!el) return null;
    var h = el.querySelector('h1');
    var meta = document.querySelector('meta[name="description"]');
    return {
      title: (h ? h.textContent.trim() : document.title).slice(0, 200),
      description: (meta ? meta.getAttribute('content') || '' : '').slice(0, 500),
      excerpt: el.textContent.replace(/\s+/g, ' ').trim().slice(0, 6000),
    };
  }

  var host = document.createElement('div');
  host.id = 'site-ai-avatar';
  document.body.appendChild(host);
  var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
  root.innerHTML =
    '<style>' +
    ':host{all:initial}' +
    '*{box-sizing:border-box;font-family:system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif}' +
    '.fab{position:fixed;right:20px;bottom:20px;z-index:2147483000;border:0;cursor:pointer;' +
    'background:' + cfg.color + ';color:#fff;border-radius:999px;padding:12px 18px;font-size:15px;' +
    'box-shadow:0 8px 24px rgba(0,0,0,.25)}' +
    '.fab:hover{filter:brightness(1.1)}' +
    '.mask{position:fixed;inset:0;z-index:2147483001;background:rgba(0,0,0,.45);display:none;' +
    'align-items:flex-end;justify-content:center}' +
    '.mask.open{display:flex}' +
    '.panel{background:#fff;color:#1c1917;width:min(560px,100vw);height:min(640px,92dvh);display:flex;' +
    'flex-direction:column;border-radius:18px 18px 0 0;overflow:hidden}' +
    '@media(min-width:640px){.mask{align-items:center}.panel{border-radius:18px}}' +
    '.head{padding:16px 20px 10px;border-bottom:1px solid #e7e5e4;position:relative}' +
    '.head h2{margin:0;font-size:18px}.head p{margin:4px 0 0;color:#78716c;font-size:13px}' +
    '.close{position:absolute;right:14px;top:14px;border:0;background:#f5f5f4;border-radius:999px;' +
    'width:32px;height:32px;cursor:pointer;font-size:16px}' +
    '.msgs{flex:1;overflow-y:auto;padding:16px 20px;display:flex;flex-direction:column;gap:10px}' +
    '.bubble{max-width:88%;padding:10px 14px;border-radius:14px;line-height:1.65;font-size:15px;' +
    'white-space:pre-wrap;word-break:break-word}' +
    '.bot{background:#f0fdfa;align-self:flex-start}.user{background:' + cfg.color + ';color:#fff;align-self:flex-end}' +
    '.bubble a{color:' + cfg.color + ';text-decoration:underline;word-break:break-all}' +
    '.user a{color:#fff}' +
    '.chips{display:flex;flex-wrap:wrap;gap:8px;padding:0 20px 10px}' +
    '.chip{border:1px solid #d6d3d1;background:#fff;border-radius:999px;padding:7px 13px;cursor:pointer;font-size:14px}' +
    '.chip:hover{border-color:' + cfg.color + ';color:' + cfg.color + '}' +
    '.chip:disabled{opacity:.45;cursor:default}' +
    '.row{display:flex;gap:10px;padding:0 20px 8px}' +
    '.row input{flex:1;border:1px solid #d6d3d1;border-radius:12px;padding:11px 14px;font-size:15px;min-width:0}' +
    '.send{border:0;background:' + cfg.color + ';color:#fff;border-radius:12px;padding:0 20px;cursor:pointer;font-size:15px}' +
    '.send:disabled{opacity:.5;cursor:default}' +
    '.note{text-align:center;color:#a8a29e;font-size:12px;padding:0 20px 14px;margin:0}' +
    '@media(prefers-color-scheme:dark){.panel{background:#1c1917;color:#e7e5e4}' +
    '.head{border-color:#292524}.close{background:#292524;color:#e7e5e4}' +
    '.bot{background:#134e4a}.chip{background:#292524;color:#e7e5e4;border-color:#44403c}' +
    '.row input{background:#292524;color:#e7e5e4;border-color:#44403c}}' +
    '</style>' +
    '<button class="fab" type="button">✦ ' + escapeHtml(T.title) + '</button>' +
    '<div class="mask" role="dialog" aria-modal="true" aria-label="' + escapeHtml(T.title) + '">' +
    '<div class="panel"><div class="head"><h2>' + escapeHtml(T.title) + '</h2><p>' + escapeHtml(T.sub) +
    '</p><button class="close" type="button" aria-label="Close">×</button></div>' +
    '<div class="msgs"></div><div class="chips"></div>' +
    '<div class="row"><input type="text" placeholder="' + escapeHtml(T.placeholder) + '">' +
    '<button class="send" type="button">' + escapeHtml(T.send) + '</button></div>' +
    '<p class="note">' + escapeHtml(T.note) + '</p></div></div>';

  var $ = function (s) { return root.querySelector(s); };
  var msgsEl = $('.msgs'), chipsEl = $('.chips'), input = $('.row input'), sendBtn = $('.send');
  var history = [], busy = false, greeted = false;

  function bubble(role, text) {
    var d = document.createElement('div');
    d.className = 'bubble ' + role;
    if (role === 'bot') d.innerHTML = linkify(text); else d.textContent = text;
    msgsEl.appendChild(d);
    msgsEl.scrollTop = msgsEl.scrollHeight;
    return d;
  }
  function setBusy(b) {
    busy = b; sendBtn.disabled = b;
    chipsEl.querySelectorAll('.chip').forEach(function (c) { c.disabled = b; });
  }
  async function ask(question) {
    if (busy || !question.trim()) return;
    setBusy(true);
    bubble('user', question);
    history.push({ role: 'user', content: question });
    var bot = bubble('bot', T.thinking);
    var full = '';
    try {
      var ctx = articleContext();
      var res = await fetch(cfg.api, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode: ctx ? 'article' : 'site', messages: history.slice(-12), context: ctx }),
      });
      if (!res.ok) {
        var j = await res.json().catch(function () { return null; });
        throw new Error((j && j.error) || T.err);
      }
      var reader = res.body.getReader(), dec = new TextDecoder(), buf = '';
      for (;;) {
        var part = await reader.read();
        if (part.done) break;
        buf += dec.decode(part.value, { stream: true });
        var lines = buf.split('\n'); buf = lines.pop();
        for (var i = 0; i < lines.length; i++) {
          var s = lines[i].trim();
          if (s.indexOf('data:') !== 0) continue;
          var data = s.slice(5).trim();
          if (data === '[DONE]') continue;
          try {
            var ev = JSON.parse(data);
            if (ev.error) throw new Error(ev.error);
            var delta = ev.delta || ev.response || '';
            if (delta) { full += delta; bot.innerHTML = linkify(full); msgsEl.scrollTop = msgsEl.scrollHeight; }
          } catch (e) { if (!(e instanceof SyntaxError)) throw e; }
        }
      }
      if (!full) full = T.err;
      bot.innerHTML = linkify(full);
      history.push({ role: 'assistant', content: full });
    } catch (e) {
      bot.textContent = e.message || T.err;
    } finally { setBusy(false); input.focus(); }
  }

  T.chips.forEach(function (q) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = q;
    b.addEventListener('click', function () { ask(q); }); // click = ask immediately
    chipsEl.appendChild(b);
  });
  function open() {
    $('.mask').classList.add('open');
    if (!greeted) { greeted = true; bubble('bot', T.welcome); }
    input.focus();
  }
  function close() { $('.mask').classList.remove('open'); }
  $('.fab').addEventListener('click', open);
  $('.close').addEventListener('click', close);
  $('.mask').addEventListener('click', function (e) { if (e.target === $('.mask')) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  sendBtn.addEventListener('click', function () { var q = input.value; input.value = ''; ask(q); });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { var q = input.value; input.value = ''; ask(q); }
  });
  window.SiteAvatar = { open: open, close: close, ask: ask, linkify: linkify };
})();
