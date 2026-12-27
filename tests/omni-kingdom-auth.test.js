import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HUB = 'https://onemissionnetworkandinstitute.org';
const scriptSource = fs.readFileSync(path.join(root, 'js/omni-kingdom-auth.js'), 'utf8');

function parseSimple(simple) {
  const out = { tag: '*', id: null, classes: [], attrs: [] };
  const re = /([#.])?([A-Za-z0-9_-]+)|\[([A-Za-z0-9_:-]+)(?:([~|^$*]?=)"([^"]*)")?\]/g;
  let m;
  let saw = false;
  while ((m = re.exec(simple))) {
    saw = true;
    if (m[3]) out.attrs.push({ name: m[3], op: m[4] || '', value: m[5] || '' });
    else if (m[1] === '#') out.id = m[2];
    else if (m[1] === '.') out.classes.push(m[2]);
    else out.tag = m[2].toUpperCase();
  }
  if (!saw) throw new Error('bad selector ' + simple);
  return out;
}

function compile(selector) {
  return selector.split(',').map((part) => {
    const bits = part.trim().split(/\s+/).filter(Boolean);
    const tokens = [];
    const rels = [];
    for (let i = 0; i < bits.length; i++) {
      if (bits[i] === '>') continue;
      tokens.push(parseSimple(bits[i]));
      if (tokens.length > 1) rels.push(bits[i - 1] === '>' ? '>' : ' ');
    }
    return { tokens, rels };
  });
}

function matchSimple(el, spec) {
  if (spec.tag !== '*' && el.tagName !== spec.tag) return false;
  if (spec.id && el.id !== spec.id) return false;
  for (const c of spec.classes) if (!el._classList.includes(c)) return false;
  for (const a of spec.attrs) {
    const v = el.getAttribute(a.name);
    if (v == null) return false;
    if (!a.op) continue;
    if (a.op === '=') {
      if (v !== a.value) return false;
    } else if (a.op === '*=') {
      if (String(v).indexOf(a.value) === -1) return false;
    } else {
      throw new Error('unsupported attr op ' + a.op);
    }
  }
  return true;
}

function matchesChain(el, group) {
  let node = el;
  const last = group.tokens.length - 1;
  if (!matchSimple(node, group.tokens[last])) return false;
  for (let i = last - 1; i >= 0; i--) {
    const rel = group.rels[i];
    if (rel === '>') {
      node = node.parentElement;
      if (!node || !matchSimple(node, group.tokens[i])) return false;
    } else {
      node = node.parentElement;
      let found = null;
      while (node) {
        if (matchSimple(node, group.tokens[i])) {
          found = node;
          break;
        }
        node = node.parentElement;
      }
      if (!found) return false;
      node = found;
    }
  }
  return true;
}

function walk(node, includeSelf) {
  const out = [];
  function rec(n, self) {
    if (self && n.nodeType === 1) out.push(n);
    const kids = n.childNodes || [];
    for (let i = 0; i < kids.length; i++) rec(kids[i], true);
  }
  rec(node, includeSelf);
  return out;
}

function queryAll(root, selector, includeSelf) {
  const groups = compile(selector);
  return walk(root, includeSelf).filter((el) => groups.some((g) => matchesChain(el, g)));
}

class Node {
  constructor(doc) {
    this.ownerDocument = doc;
    this.childNodes = [];
    this.parentNode = null;
  }
  get parentElement() {
    const p = this.parentNode;
    return p && p.nodeType === 1 ? p : null;
  }
  get nextSibling() {
    if (!this.parentNode) return null;
    const i = this.parentNode.childNodes.indexOf(this);
    return this.parentNode.childNodes[i + 1] || null;
  }
  get firstChild() {
    return this.childNodes[0] || null;
  }
  get isConnected() {
    let n = this;
    while (n) {
      if (n.nodeType === 9) return true;
      n = n.parentNode;
    }
    return false;
  }
  appendChild(child) {
    return this.insertBefore(child, null);
  }
  insertBefore(child, ref) {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    if (!ref) this.childNodes.push(child);
    else {
      const i = this.childNodes.indexOf(ref);
      if (i < 0) this.childNodes.push(child);
      else this.childNodes.splice(i, 0, child);
    }
    return child;
  }
  removeChild(child) {
    const i = this.childNodes.indexOf(child);
    if (i >= 0) this.childNodes.splice(i, 1);
    if (child.parentNode === this) child.parentNode = null;
    return child;
  }
  get textContent() {
    if (this.childNodes.length) return this.childNodes.map((c) => c.textContent).join('');
    return this._text || '';
  }
  set textContent(v) {
    this.childNodes = [];
    this._text = String(v);
  }
}

class Element extends Node {
  constructor(doc, tag) {
    super(doc);
    this.nodeType = 1;
    this.tagName = tag.toUpperCase();
    this.nodeName = this.tagName;
    this.attrs = {};
    this._classList = [];
    this._listeners = {};
  }
  get id() {
    return this.attrs.id || '';
  }
  set id(v) {
    this.attrs.id = String(v);
  }
  get className() {
    return this._classList.join(' ');
  }
  set className(v) {
    this._classList = String(v || '').split(/\s+/).filter(Boolean);
    this.attrs.class = this._classList.join(' ');
  }
  get classList() {
    const self = this;
    return {
      contains(c) {
        return self._classList.includes(c);
      },
      add(...cs) {
        cs.forEach((c) => {
          if (!self._classList.includes(c)) self._classList.push(c);
        });
        self.attrs.class = self._classList.join(' ');
      },
      remove(...cs) {
        self._classList = self._classList.filter((c) => !cs.includes(c));
        self.attrs.class = self._classList.join(' ');
      },
    };
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'id') this.attrs.id = String(v);
    if (k === 'class') this.className = String(v);
  }
  getAttribute(k) {
    return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null;
  }
  set href(v) {
    this.setAttribute('href', v);
  }
  get href() {
    return this.getAttribute('href');
  }
  set title(v) {
    this.setAttribute('title', v);
  }
  get title() {
    return this.getAttribute('title') || '';
  }
  addEventListener(type, fn) {
    (this._listeners[type] || (this._listeners[type] = [])).push(fn);
  }
  click() {
    (this._listeners.click || []).slice().forEach((fn) => fn({ target: this, currentTarget: this, preventDefault() {}, stopPropagation() {} }));
  }
  querySelector(sel) {
    return queryAll(this, sel, false)[0] || null;
  }
  querySelectorAll(sel) {
    return queryAll(this, sel, false);
  }
  closest(sel) {
    const groups = compile(sel);
    let n = this;
    while (n && n.nodeType === 1) {
      if (groups.some((g) => matchesChain(n, g))) return n;
      n = n.parentElement;
    }
    return null;
  }
}

class Document extends Node {
  constructor() {
    super(null);
    this.nodeType = 9;
    this.ownerDocument = this;
    this.documentElement = new Element(this, 'html');
    this.head = new Element(this, 'head');
    this.body = new Element(this, 'body');
    this.appendChild(this.documentElement);
    this.documentElement.appendChild(this.head);
    this.documentElement.appendChild(this.body);
    this.readyState = 'complete';
  }
  createElement(tag) {
    return new Element(this, String(tag).toLowerCase());
  }
  addEventListener() {}
  getElementById(id) {
    return walk(this.documentElement, true).find((el) => el.id === id) || null;
  }
  querySelector(sel) {
    return queryAll(this.documentElement, sel, true)[0] || null;
  }
  querySelectorAll(sel) {
    return queryAll(this.documentElement, sel, true);
  }
}

function memoryStorage(seed) {
  const m = new Map(seed || []);
  return {
    getItem(k) {
      return m.has(k) ? m.get(k) : null;
    },
    setItem(k, v) {
      m.set(k, String(v));
    },
    removeItem(k) {
      m.delete(k);
    },
  };
}

function makeLocation(href) {
  const u = new URL(href);
  const loc = {
    origin: u.origin,
    hostname: u.hostname,
    host: u.host,
    pathname: u.pathname,
    search: u.search,
    hash: u.hash,
  };
  Object.defineProperty(loc, 'href', {
    get() {
      return loc.origin + loc.pathname + loc.search + loc.hash;
    },
  });
  return loc;
}

function el(doc, tag, attrs, kids) {
  const node = doc.createElement(tag);
  if (attrs) {
    if (attrs.class) node.className = attrs.class;
    if (attrs.id) node.id = attrs.id;
    Object.keys(attrs).forEach((k) => {
      if (k === 'class' || k === 'id') return;
      node.setAttribute(k, attrs[k]);
    });
  }
  (kids || []).forEach((kid) => {
    if (typeof kid === 'string') {
      const span = doc.createElement('span');
      span.textContent = kid;
      node.appendChild(span);
    } else node.appendChild(kid);
  });
  return node;
}

function load(options) {
  const href = options.href || 'https://intekspace.com/store';
  const doc = new Document();
  if (options.build) options.build(doc);
  const loc = makeLocation(href);
  const storage = memoryStorage(options.storage);
  const session = memoryStorage(options.sessionStorage);
  const fetchCalls = [];
  const logs = [];
  const sandbox = {
    console: {
      warn(...args) {
        logs.push(args.join(' '));
      },
      log(...args) {
        logs.push(args.join(' '));
      },
    },
    URL,
    URLSearchParams,
    Date,
    JSON,
    Promise,
    Object,
    Math,
    Number,
    isFinite,
    decodeURIComponent,
    encodeURIComponent,
    setTimeout,
    clearTimeout,
    requestAnimationFrame(fn) {
      return setTimeout(fn, 0);
    },
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    document: doc,
    localStorage: storage,
    sessionStorage: session,
    location: loc,
    history: {
      state: null,
      replaceState(state, _title, url) {
        this.state = state;
        const next = new URL(url, loc.origin);
        loc.pathname = next.pathname;
        loc.search = next.search;
        loc.hash = next.hash;
      },
    },
    fetch(url, opts) {
      fetchCalls.push({ url, opts });
      if (options.fetch) return options.fetch(url, opts);
      return Promise.resolve({
        ok: false,
        status: 503,
        json: () => Promise.resolve({ ok: false }),
      });
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(scriptSource, sandbox, { filename: 'omni-kingdom-auth.js' });
  return { sandbox, document: doc, loc, storage, session, fetchCalls, logs };
}

function authNav(doc) {
  const list = doc.querySelectorAll('[data-omni-kingdom-auth]');
  assert.equal(list.length, 1);
  return list[0];
}

function anchorText(nav) {
  return nav.querySelectorAll('a').map((a) => a.textContent);
}

test('signed-out control is a Sign in link outside hidden navs', () => {
  const { document: doc } = load({
    href: 'https://intekspace.com/forge/mirror?door=intek#panel',
    build(doc) {
      const header = el(doc, 'header');
      const row = el(doc, 'div', { class: 'net-bar' });
      const actions = el(doc, 'div', { class: 'net-actions' });
      actions.appendChild(el(doc, 'nav', { class: 'net-nav-desktop' }, ['Philosophy']));
      actions.appendChild(el(doc, 'button', { id: 'net-nav-toggle', class: 'net-nav-toggle' }));
      row.appendChild(el(doc, 'a', { class: 'net-brand' }, ['Intek']));
      row.appendChild(actions);
      header.appendChild(row);
      header.appendChild(el(doc, 'div', { id: 'net-mobile-menu' }, ['Philosophy']));
      doc.body.appendChild(header);
    },
  });
  const nav = authNav(doc);
  assert.equal(nav.parentElement.className, 'net-actions');
  assert.equal(nav.nextSibling.id, 'net-nav-toggle');
  assert.equal(nav.closest('.net-nav-desktop'), null);
  assert.equal(nav.closest('#net-mobile-menu'), null);
  assert.equal(nav.getAttribute('aria-label'), 'Account');
  const link = nav.querySelector('a');
  assert.equal(link.textContent, 'Sign in');
  assert.equal(link.tagName, 'A');
  const back = 'https://intekspace.com/forge/mirror?door=intek';
  assert.equal(link.getAttribute('href'), HUB + '/api/kingdom/handoff/start?return=' + encodeURIComponent(back));
  assert.equal(link.getAttribute('href').includes('#'), false);
});

test('static header keeps Sign in visible beside the hamburger, not inside the desktop nav', () => {
  const { document: doc, sandbox } = load({
    build(doc) {
      const header = el(doc, 'header');
      const row = el(doc, 'div', { class: 'bar' });
      row.appendChild(el(doc, 'a', {}, ['Intek']));
      row.appendChild(el(doc, 'nav', { class: 'is-nav-desktop' }, ['Philosophy']));
      row.appendChild(el(doc, 'button', { id: 'is-nav-toggle', class: 'is-nav-toggle' }));
      header.appendChild(row);
      header.appendChild(el(doc, 'div', { id: 'is-mobile-menu' }, ['Philosophy']));
      doc.body.appendChild(header);
    },
  });
  const nav = authNav(doc);
  assert.equal(nav.parentElement.className, 'bar');
  assert.equal(nav.nextSibling.id, 'is-nav-toggle');
  assert.equal(nav.closest('.is-nav-desktop'), null);
  assert.equal(nav.closest('#is-mobile-menu'), null);

  const header = doc.body.querySelector('header');
  const actions = el(doc, 'div', { class: 'net-actions' });
  actions.appendChild(el(doc, 'nav', { class: 'net-nav-desktop' }));
  actions.appendChild(el(doc, 'button', { id: 'net-nav-toggle', class: 'net-nav-toggle' }));
  header.appendChild(actions);
  sandbox.omniKingdomAuth.paint();
  const moved = authNav(doc);
  assert.equal(moved.parentElement.className, 'net-actions');
  assert.equal(moved.closest('.net-nav-desktop'), null);
  assert.equal(moved.closest('#net-mobile-menu'), null);
});

test('mirror-style header with no nav still gets one Sign in control', () => {
  const { document: doc, sandbox } = load({
    href: 'https://www.intekspace.com/forge/mirror',
    build(doc) {
      const header = el(doc, 'header');
      header.appendChild(el(doc, 'div', {}, ['OMNI Mirror']));
      header.appendChild(el(doc, 'div', { class: 'chip-row' }));
      doc.body.appendChild(header);
    },
  });
  const nav = authNav(doc);
  assert.equal(nav.parentElement.tagName, 'HEADER');
  assert.equal(nav.nextSibling.className, 'chip-row');
  assert.equal(anchorText(nav).join('|'), 'Sign in');
  sandbox.omniKingdomAuth.paint();
  sandbox.omniKingdomAuth.paint();
  const again = authNav(doc);
  assert.equal(again.nextSibling.className, 'chip-row');
  assert.match(nav.querySelector('a').getAttribute('href'), /^https:\/\/onemissionnetworkandinstitute\.org\/api\/kingdom\/handoff\/start\?return=/);
});

test('page with no header gets a top account bar', () => {
  const { document: doc } = load({
    href: 'https://intekspace.com/tesla/callback',
    build(doc) {
      doc.body.appendChild(el(doc, 'main', {}, ['callback']));
    },
  });
  const nav = authNav(doc);
  const bar = nav.parentElement;
  assert.equal(bar.getAttribute('data-omni-kingdom-bar'), 'ready');
  assert.equal(bar.tagName, 'HEADER');
  assert.equal(doc.body.firstChild, bar);
  assert.equal(anchorText(nav).join('|'), 'Sign in');
});

test('signed-in session shows the first name and Sign out', () => {
  const exp = Date.now() + 60_000;
  const { document: doc, storage, sandbox } = load({
    href: 'https://intekspace.com/education',
    storage: [[
      'omni_kingdom_session',
      JSON.stringify({ name: 'Tim Harpster', prov: 'google', exp_local: exp }),
    ]],
    build(doc) {
      const header = el(doc, 'header');
      const actions = el(doc, 'div', { class: 'net-actions' });
      actions.appendChild(el(doc, 'button', { id: 'net-nav-toggle', class: 'net-nav-toggle' }));
      header.appendChild(actions);
      doc.body.appendChild(header);
    },
  });
  const nav = authNav(doc);
  const links = nav.querySelectorAll('a');
  assert.deepEqual(links.map((a) => a.textContent), ['Tim', 'Sign out']);
  assert.equal(links[0].getAttribute('href'), HUB + '/profile.html');
  assert.equal(links[0].getAttribute('title'), 'Tim Harpster');
  assert.equal(
    links[1].getAttribute('href'),
    HUB + '/api/kingdom/handoff/signout?return=' + encodeURIComponent('https://intekspace.com/education')
  );
  links[1].click();
  assert.equal(storage.getItem('omni_kingdom_session'), null);
  assert.equal(sandbox.omniKingdomAuth.readSession(), null);
});

test('sign-out revokes a preview session without blocking the existing sign-out', () => {
  const { document: doc, storage, session, fetchCalls } = load({
    href: 'http://127.0.0.1:5500/education?OMNI_MEMBERSHIP_PREVIEW=1',
    storage: [[
      'omni_kingdom_session',
      JSON.stringify({ name: 'Tim Harpster', prov: 'google', exp_local: Date.now() + 60_000 }),
    ]],
    sessionStorage: [[
      'omni_membership_preview_session',
      JSON.stringify({ token: 'preview_member_test', expires_at: '2026-12-30T16:00:00Z', exp: Date.now() + 60_000 }),
    ]],
    build: signedInHeader,
    fetch() {
      return new Promise(() => {});
    },
  });
  const links = authNav(doc).querySelectorAll('a');
  assert.equal(
    links[1].getAttribute('href'),
    HUB + '/api/kingdom/handoff/signout?return=' + encodeURIComponent('http://127.0.0.1:5500/education?OMNI_MEMBERSHIP_PREVIEW=1')
  );
  links[1].click();
  assert.equal(storage.getItem('omni_kingdom_session'), null);
  assert.equal(session.getItem('omni_membership_preview_session'), null);
  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0].url, 'https://onemission-omni-chat.azurewebsites.net/api/membership-preview/session/revoke');
  assert.equal(fetchCalls[0].opts.method, 'POST');
  assert.equal(fetchCalls[0].opts.headers.Authorization, 'Bearer preview_member_test');
  assert.equal(fetchCalls[0].opts.keepalive, true);
});

test('expired, corrupt, and email-shaped sessions stay signed out', () => {
  const expired = load({
    storage: [[
      'omni_kingdom_session',
      JSON.stringify({ name: 'Tim', prov: 'aad', exp_local: Date.now() - 1000 }),
    ]],
    build(doc) {
      doc.body.appendChild(el(doc, 'header'));
    },
  });
  assert.equal(anchorText(authNav(expired.document)).join('|'), 'Sign in');
  assert.equal(expired.storage.getItem('omni_kingdom_session'), null);

  const email = load({
    storage: [[
      'omni_kingdom_session',
      JSON.stringify({ name: 'tim@example.com', prov: 'google', exp_local: Date.now() + 60_000 }),
    ]],
    build(doc) {
      doc.body.appendChild(el(doc, 'header'));
    },
  });
  assert.deepEqual(anchorText(authNav(email.document)), ['Sign out']);
});

test('handoff token verifies, stores a 14-day display session, and leaves the hash', async () => {
  const before = Date.now();
  const page = load({
    href: 'https://intekspace.com/store?from=nav#contact&omni_handoff=' + encodeURIComponent('abc+def/g=='),
    build(doc) {
      doc.body.appendChild(el(doc, 'header'));
    },
    fetch(_url, opts) {
      assert.equal(opts.method, 'POST');
      assert.equal(opts.credentials, 'omit');
      assert.equal(opts.headers['Content-Type'], 'text/plain');
      assert.equal(opts.headers['Accept'], 'application/json');
      assert.deepEqual(JSON.parse(opts.body), { token: 'abc+def/g==' });
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ ok: true, name: 'Ada Lovelace', prov: 'aad', exp: 1 }),
      });
    },
  });
  const body = await page.sandbox.omniKingdomAuth.ready;
  assert.equal(body.ok, true);
  assert.equal(page.loc.hash, '#contact');
  const saved = JSON.parse(page.storage.getItem('omni_kingdom_session'));
  assert.equal(saved.name, 'Ada Lovelace');
  assert.equal(saved.prov, 'aad');
  assert.equal(saved.exp, undefined);
  const day = 24 * 60 * 60 * 1000;
  assert.ok(saved.exp_local >= before + 14 * day - 1000);
  assert.ok(saved.exp_local <= Date.now() + 14 * day + 1000);
  assert.deepEqual(anchorText(authNav(page.document)), ['Ada', 'Sign out']);
  assert.equal(page.logs.join(' ').includes('abc+def'), false);
  assert.equal(page.fetchCalls.length, 1);
  assert.equal(page.fetchCalls[0].url, HUB + '/api/kingdom/handoff/verify');
});

test('a raw plus in the token is not turned into a space', async () => {
  const page = load({
    href: 'https://intekspace.com/#omni_handoff=abc+def',
    build(doc) {
      doc.body.appendChild(el(doc, 'header'));
    },
    fetch(_url, opts) {
      assert.equal(JSON.parse(opts.body).token, 'abc+def');
      return Promise.resolve({ ok: false, status: 401, json: () => Promise.resolve({ ok: false }) });
    },
  });
  await page.sandbox.omniKingdomAuth.ready;
  assert.equal(page.loc.hash, '');
  assert.equal(page.storage.getItem('omni_kingdom_session'), null);
  assert.equal(anchorText(authNav(page.document)).join('|'), 'Sign in');
});

test('verify errors and a dead hub still show Sign in and do not keep the token in the URL', async () => {
  const denied = load({
    href: 'https://intekspace.com/philosophy#omni_handoff=secret-token',
    build(doc) {
      doc.body.appendChild(el(doc, 'header'));
    },
    fetch() {
      return Promise.resolve({ ok: false, status: 401, json: () => Promise.resolve({ ok: false }) });
    },
  });
  await denied.sandbox.omniKingdomAuth.ready;
  assert.equal(denied.loc.hash, '');
  assert.equal(denied.storage.getItem('omni_kingdom_session'), null);
  assert.equal(anchorText(authNav(denied.document)).join('|'), 'Sign in');
  assert.equal(denied.logs.join(' ').includes('secret-token'), false);

  const offline = load({
    href: 'https://intekspace.com/projects#omni_handoff=other-token',
    storage: [[
      'omni_kingdom_session',
      JSON.stringify({ name: 'Tim', prov: 'x', exp_local: Date.now() + 60_000 }),
    ]],
    build(doc) {
      doc.body.appendChild(el(doc, 'header'));
    },
    fetch() {
      return Promise.reject(new Error('offline'));
    },
  });
  await offline.sandbox.omniKingdomAuth.ready;
  assert.equal(offline.loc.hash, '');
  assert.equal(JSON.parse(offline.storage.getItem('omni_kingdom_session')).name, 'Tim');
  assert.deepEqual(anchorText(authNav(offline.document)), ['Tim', 'Sign out']);
  assert.equal(offline.logs.join(' ').includes('other-token'), false);

  const misconfigured = load({
    href: 'https://intekspace.com/launch#omni_handoff_error=not_configured',
    build(doc) {
      doc.body.appendChild(el(doc, 'header'));
    },
  });
  await misconfigured.sandbox.omniKingdomAuth.ready;
  assert.equal(misconfigured.fetchCalls.length, 0);
  assert.equal(misconfigured.loc.hash, '');
  assert.equal(anchorText(authNav(misconfigured.document)).join('|'), 'Sign in');
});

test('stylesheet keeps a 44px target at phone width and never hides the control', () => {
  const { document: doc } = load({
    build(doc) {
      doc.body.appendChild(el(doc, 'header'));
    },
  });
  const css = doc.getElementById('omni-kingdom-auth-css').textContent;
  assert.match(css, /min-height:44px/);
  assert.match(css, /min-width:44px/);
  assert.match(css, /@media \(max-width:767px\)\{\[data-omni-kingdom-auth\]\{display:inline-flex !important/);
  assert.doesNotMatch(css, /display:\s*none/);
});

test('every html page loads kingdom auth, and /forge/mirror is served here', () => {
  function walk(dir, out) {
    for (const name of fs.readdirSync(dir)) {
      if (name === 'node_modules' || name === '.git') continue;
      const full = path.join(dir, name);
      const stat = fs.statSync(full);
      if (stat.isDirectory()) walk(full, out);
      else if (name.endsWith('.html')) out.push(full);
    }
    return out;
  }
  const html = walk(root, []);
  assert.ok(html.length >= 18);
  const chrome = fs.readFileSync(path.join(root, 'js/site-chrome.js'), 'utf8');
  assert.match(chrome, /function ensureKingdomAuth/);
  assert.match(chrome, /omni-kingdom-auth\.js/);
  const boot = chrome.slice(chrome.indexOf('function boot'));
  const skipAt = boot.indexOf("data-site-chrome') === 'skip'");
  const kickAt = boot.indexOf('ensureKingdomAuth()');
  assert.ok(kickAt !== -1 && kickAt < skipAt);
  assert.match(chrome.slice(chrome.indexOf('function apply')), /ensureKingdomAuth\(\)/);

  for (const file of html) {
    const text = fs.readFileSync(file, 'utf8');
    const rel = path.relative(root, file);
    const hasChrome = text.includes('site-chrome.js');
    const hasAuth = text.includes('omni-kingdom-auth.js');
    assert.ok(hasChrome || hasAuth, rel + ' loads neither site-chrome nor kingdom auth');
  }

  const mirror = fs.readFileSync(path.join(root, 'forge/mirror.html'), 'utf8');
  assert.match(mirror, /\/js\/omni-kingdom-auth\.js/);
  assert.equal(mirror.includes('site-chrome.js'), false);
  const callback = fs.readFileSync(path.join(root, 'tesla/callback.html'), 'utf8');
  assert.match(callback, /\/js\/omni-kingdom-auth\.js/);
  assert.match(fs.readFileSync(path.join(root, 'store.html'), 'utf8'), /site-chrome\.js/);

  const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  const rewrite = (vercel.rewrites || []).find((r) => r.source === '/forge/mirror');
  assert.equal(rewrite.destination, '/forge/mirror.html');
  const cspBlocks = [];
  for (const block of vercel.headers || []) {
    for (const header of block.headers || []) {
      if (!/content-security-policy/i.test(header.key)) continue;
      cspBlocks.push({ source: block.source, value: header.value });
      assert.match(header.value, /onemissionnetworkandinstitute\.org/);
      if (/connect-src/i.test(header.value)) {
        assert.match(header.value, /connect-src[^;]*onemissionnetworkandinstitute\.org/);
      }
    }
  }
  assert.equal(cspBlocks.length, 1);
  assert.equal(cspBlocks[0].source, '/(.*)');
  assert.match(cspBlocks[0].value, /script-src[^;]*cdn\.jsdelivr\.net/);
  assert.match(cspBlocks[0].value, /script-src[^;]*cdn\.tailwindcss\.com/);
  assert.match(cspBlocks[0].value, /style-src[^;]*fonts\.googleapis\.com/);
  assert.match(cspBlocks[0].value, /font-src[^;]*fonts\.gstatic\.com/);
  assert.match(cspBlocks[0].value, /connect-src[^;]*stats\.g\.doubleclick\.net/);
});

test('handoff verify uses a CORS-simple text/plain JSON body', () => {
  assert.match(scriptSource, /Content-Type': 'text\/plain'/);
  assert.doesNotMatch(scriptSource, /Content-Type': 'application\/json'/);
});

function signedInHeader(doc) {
  const header = el(doc, 'header');
  const actions = el(doc, 'div', { class: 'net-actions' });
  actions.appendChild(el(doc, 'button', { id: 'net-nav-toggle', class: 'net-nav-toggle' }));
  header.appendChild(actions);
  doc.body.appendChild(header);
}

const signedInSession = [[
  'omni_kingdom_session',
  JSON.stringify({ name: 'Tim Harpster', prov: 'google', exp_local: Date.now() + 60_000 }),
]];

test('membership preview stays off on production even with the flag query', () => {
  const { document: doc, sandbox, fetchCalls } = load({
    href: 'https://intekspace.com/education?OMNI_MEMBERSHIP_PREVIEW=1',
    storage: signedInSession,
    build: signedInHeader,
  });
  assert.equal(sandbox.omniKingdomAuth.previewEnabled(), false);
  assert.deepEqual(anchorText(authNav(doc)), ['Tim', 'Sign out']);
  assert.equal(authNav(doc).querySelectorAll('a')[0].getAttribute('href'), HUB + '/profile.html');
  assert.equal(fetchCalls.length, 0);
});

test('local flag off keeps the signed-in profile handoff unchanged', () => {
  const { document: doc, sandbox } = load({
    href: 'http://127.0.0.1:5500/education',
    storage: signedInSession,
    build: signedInHeader,
  });
  assert.equal(sandbox.omniKingdomAuth.previewEnabled(), false);
  assert.deepEqual(anchorText(authNav(doc)), ['Tim', 'Sign out']);
  assert.equal(sandbox.omniKingdomAuth.USAGE_URL, HUB + '/profile.html#my-usage');
});

test('local flag on keeps Sign out and does not add a My usage nav link', () => {
  const { document: doc, sandbox, session, fetchCalls } = load({
    href: 'http://127.0.0.1:5500/forge/mirror?door=intek&OMNI_MEMBERSHIP_PREVIEW=1',
    storage: signedInSession,
    build(doc) {
      const header = el(doc, 'header');
      header.appendChild(el(doc, 'div', {}, ['OMNI Mirror']));
      header.appendChild(el(doc, 'div', { class: 'chip-row' }));
      doc.body.appendChild(header);
    },
  });
  assert.equal(sandbox.omniKingdomAuth.previewEnabled(), true);
  assert.equal(session.getItem('OMNI_MEMBERSHIP_PREVIEW'), '1');
  const links = authNav(doc).querySelectorAll('a');
  assert.deepEqual(links.map((a) => a.textContent), ['Tim', 'Sign out']);
  assert.equal(links[0].getAttribute('href'), HUB + '/profile.html');
  assert.equal(
    links[1].getAttribute('href'),
    HUB + '/api/kingdom/handoff/signout?return=' + encodeURIComponent('http://127.0.0.1:5500/forge/mirror?door=intek&OMNI_MEMBERSHIP_PREVIEW=1')
  );
  assert.equal(fetchCalls.length, 0);
});

test('signed-out local preview still shows only Sign in', () => {
  const { document: doc } = load({
    href: 'http://localhost:5500/?OMNI_MEMBERSHIP_PREVIEW=1',
    build: signedInHeader,
  });
  assert.deepEqual(anchorText(authNav(doc)), ['Sign in']);
});

test('preview flag persists for local review and stays off when turned back off', () => {
  const on = load({
    href: 'http://127.0.0.1:5500/projects',
    storage: signedInSession,
    sessionStorage: [['OMNI_MEMBERSHIP_PREVIEW', '1']],
    build: signedInHeader,
  });
  assert.equal(on.sandbox.omniKingdomAuth.previewEnabled(), true);
  assert.deepEqual(anchorText(authNav(on.document)), ['Tim', 'Sign out']);

  const off = load({
    href: 'http://127.0.0.1:5500/projects?OMNI_MEMBERSHIP_PREVIEW=0',
    storage: signedInSession,
    sessionStorage: [['OMNI_MEMBERSHIP_PREVIEW', '1']],
    build: signedInHeader,
  });
  assert.equal(off.sandbox.omniKingdomAuth.previewEnabled(), false);
  assert.equal(off.session.getItem('OMNI_MEMBERSHIP_PREVIEW'), null);
  assert.deepEqual(anchorText(authNav(off.document)), ['Tim', 'Sign out']);
});

test('preview flag does not embed secrets and keeps the hub usage history link', () => {
  assert.doesNotMatch(scriptSource, /X-OMNI-Admin-Secret/);
  assert.doesNotMatch(scriptSource, /OMNI_ADMIN_SECRET/);
  assert.match(scriptSource, /PROFILE_URL \+ '#my-usage'/);
  assert.match(scriptSource, /omni-membership-status\.js/);
  assert.match(scriptSource, /exchangeMemberSession/);
});
