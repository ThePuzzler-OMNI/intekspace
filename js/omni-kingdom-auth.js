/**
 * One Mission kingdom handoff — sister side for intekspace.com.
 * Shared member profile lives on the hub. This page only shows it.
 *
 * Contract names (keep exactly):
 *   localStorage "omni_kingdom_session"
 *   hash omni_handoff / omni_handoff_error
 *   hub /api/kingdom/handoff/start|verify|signout
 *   nav words "Sign in" / "Sign out"
 *
 * Membership preview (flag OMNI_MEMBERSHIP_PREVIEW, off by default):
 *   signed-in members get the status bar from omni-membership-status.js.
 *   Full usage history stays at PROFILE_URL + "#my-usage".
 *   Production hosts never enable the flag.
 *   Local review: http://127.0.0.1:5500/?OMNI_MEMBERSHIP_PREVIEW=1&OMNI_MEMBERSHIP_SAMPLE=1
 *   Flag off makes no preview requests.
 *
 * No token is written to the DOM, storage, or the console.
 */
(function () {
  if (window.__omniKingdomAuthLoaded) {
    if (window.omniKingdomAuth && window.omniKingdomAuth.paint) window.omniKingdomAuth.paint();
    return;
  }
  window.__omniKingdomAuthLoaded = true;

  var HUB = 'https://onemissionnetworkandinstitute.org';
  var SESSION_KEY = 'omni_kingdom_session';
  var PROFILE_URL = HUB + '/profile.html';
  var USAGE_URL = PROFILE_URL + '#my-usage';
  var VERIFY_URL = HUB + '/api/kingdom/handoff/verify';
  var FOURTEEN_DAYS = 14 * 24 * 60 * 60 * 1000;
  var SIGN_IN = 'Sign in';
  var SIGN_OUT = 'Sign out';
  var PREVIEW_FLAG = 'OMNI_MEMBERSHIP_PREVIEW';
  var PREVIEW_SESSION_KEY = 'omni_membership_preview_session';
  var PRODUCTION_HOSTS = {
    'intekspace.com': true,
    'www.intekspace.com': true,
    'intekspace.vercel.app': true,
    'intekspace-intekspace.vercel.app': true,
    'intekspace-git-main-intekspace.vercel.app': true
  };

  var memorySession = null;
  var painting = false;

  var CSS =
    '[data-omni-kingdom-auth]{display:inline-flex !important;align-items:center;gap:0.15rem;flex:0 0 auto;visibility:visible !important;}' +
    '.omni-kingdom-bar{display:flex;justify-content:flex-end;align-items:center;padding:0 0.75rem;}' +
    '[data-omni-kingdom-auth] a{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-height:44px;min-width:44px;padding:0 0.65rem;font:inherit;font-size:0.875rem;font-weight:600;line-height:1;color:inherit;text-decoration:none;white-space:nowrap;border-radius:999px;}' +
    '[data-omni-kingdom-auth] a:hover{text-decoration:underline;text-underline-offset:3px;}' +
    '[data-omni-kingdom-auth] a:focus-visible{outline:2px solid rgba(212,176,86,0.85);outline-offset:2px;}' +
    'header [data-omni-kingdom-auth] a,.net-actions [data-omni-kingdom-auth] a{color:rgba(154,173,200,0.95);}' +
    'header [data-omni-kingdom-auth] a:hover,.net-actions [data-omni-kingdom-auth] a:hover{color:#eaf0fa;}' +
    '[data-omni-kingdom-auth] a.omni-kingdom-name{display:inline-block;max-width:6.5rem;overflow:hidden;text-overflow:ellipsis;line-height:44px;color:#eaf0fa;}' +
    'header.omni-kingdom-bar [data-omni-kingdom-auth] a,header.omni-kingdom-bar [data-omni-kingdom-auth] a.omni-kingdom-name{color:inherit;}' +
    'header > [data-omni-kingdom-auth]{margin-left:auto;align-self:center;}' +
    '@media (max-width:767px){[data-omni-kingdom-auth]{display:inline-flex !important;visibility:visible !important;}}';

  function ensureCss() {
    if (!document.head || document.getElementById('omni-kingdom-auth-css')) return;
    var s = document.createElement('style');
    s.id = 'omni-kingdom-auth-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function currentReturnUrl() {
    return location.origin + location.pathname + location.search;
  }

  function hostName() {
    return String(location.hostname || '').toLowerCase();
  }

  function isProductionHost(host) {
    return !!PRODUCTION_HOSTS[host];
  }

  function isLocalReviewHost(host) {
    if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return true;
    if (host.slice(-11) === '.vercel.app' && !isProductionHost(host)) return true;
    return false;
  }

  function flagValue(raw) {
    var v = String(raw || '').toLowerCase();
    if (v === '1' || v === 'true' || v === 'yes' || v === 'on') return true;
    if (v === '0' || v === 'false' || v === 'no' || v === 'off') return false;
    return null;
  }

  function queryFlag() {
    try {
      return new URLSearchParams(location.search || '').get(PREVIEW_FLAG);
    } catch (e) {
      return null;
    }
  }

  function previewEnabled() {
    var host = hostName();
    if (isProductionHost(host) || !isLocalReviewHost(host)) return false;
    var asked = flagValue(queryFlag());
    try {
      if (asked === true) sessionStorage.setItem(PREVIEW_FLAG, '1');
      if (asked === false) sessionStorage.removeItem(PREVIEW_FLAG);
      if (asked === true) return true;
      if (asked === false) return false;
      return sessionStorage.getItem(PREVIEW_FLAG) === '1';
    } catch (e2) {
      return asked === true;
    }
  }

  function signInUrl() {
    return HUB + '/api/kingdom/handoff/start?return=' + encodeURIComponent(currentReturnUrl());
  }

  function signOutUrl() {
    return HUB + '/api/kingdom/handoff/signout?return=' + encodeURIComponent(currentReturnUrl());
  }

  function hashParam(name) {
    var h = String(location.hash || '');
    if (h.charAt(0) === '#') h = h.slice(1);
    if (!h) return '';
    var parts = h.split('&');
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      var eq = part.indexOf('=');
      var key = eq === -1 ? part : part.slice(0, eq);
      var val = eq === -1 ? '' : part.slice(eq + 1);
      try { key = decodeURIComponent(key); } catch (e1) {}
      if (key !== name) continue;
      try { return decodeURIComponent(val); } catch (e2) { return val; }
    }
    return '';
  }

  function stripHandoffHash() {
    var h = String(location.hash || '');
    if (h.charAt(0) === '#') h = h.slice(1);
    if (!h || h.indexOf('omni_handoff') === -1) return;
    var kept = [];
    var parts = h.split('&');
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      var eq = part.indexOf('=');
      var key = eq === -1 ? part : part.slice(0, eq);
      try { key = decodeURIComponent(key); } catch (e1) {}
      if (key === 'omni_handoff' || key === 'omni_handoff_error') continue;
      kept.push(part);
    }
    var next = kept.join('&');
    var path = location.pathname + location.search + (next ? '#' + next : '');
    try { history.replaceState(history.state, '', path); } catch (e2) {}
  }

  function normalize(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var exp = Number(raw.exp_local);
    if (!isFinite(exp) || exp <= Date.now()) return null;
    return {
      name: typeof raw.name === 'string' ? raw.name : '',
      prov: typeof raw.prov === 'string' ? raw.prov : '',
      exp_local: exp
    };
  }

  function readSession() {
    var raw = null;
    try { raw = localStorage.getItem(SESSION_KEY); } catch (e) { raw = null; }
    if (raw) {
      try {
        var parsed = normalize(JSON.parse(raw));
        if (parsed) {
          memorySession = parsed;
          return parsed;
        }
      } catch (e2) {}
      clearSession();
      return null;
    }
    if (memorySession && memorySession.exp_local > Date.now()) return memorySession;
    return null;
  }

  function writeSession(session) {
    memorySession = session;
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); } catch (e) {}
  }

  function readPreviewToken() {
    try {
      var raw = sessionStorage.getItem(PREVIEW_SESSION_KEY);
      if (!raw) return '';
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed.token === 'string' ? parsed.token : '';
    } catch (e) {
      return '';
    }
  }

  function isPreviewMemberToken(token) {
    return typeof token === 'string' && token.indexOf('preview_') === 0 && token.indexOf('preview_steward_') !== 0;
  }

  function revokePreviewSession(token) {
    if (!isPreviewMemberToken(token) || typeof fetch !== 'function') return;
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () {
      if (ctrl) ctrl.abort();
    }, 1200);
    try {
      fetch('https://onemission-omni-chat.azurewebsites.net/api/membership-preview/session/revoke', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + token,
          Accept: 'application/json'
        },
        credentials: 'omit',
        mode: 'cors',
        cache: 'no-store',
        keepalive: true,
        signal: ctrl ? ctrl.signal : undefined
      }).then(function () { clearTimeout(timer); }, function () { clearTimeout(timer); });
    } catch (e) {
      clearTimeout(timer);
    }
  }

  function clearPreviewSession() {
    var token = readPreviewToken();
    try { sessionStorage.removeItem(PREVIEW_SESSION_KEY); } catch (e) {}
    try {
      if (window.omniMembershipStatus && typeof window.omniMembershipStatus.clearPreviewSession === 'function') {
        window.omniMembershipStatus.clearPreviewSession();
      }
    } catch (e2) {}
    revokePreviewSession(token);
  }

  function clearSession() {
    memorySession = null;
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
    clearPreviewSession();
  }

  function statusSrc() {
    if (typeof document.getElementsByTagName === 'function') {
      var scripts = document.getElementsByTagName('script');
      for (var i = scripts.length - 1; i >= 0; i--) {
        var src = scripts[i].getAttribute('src') || '';
        if (src.indexOf('omni-kingdom-auth.js') !== -1) {
          return src.replace(/omni-kingdom-auth\.js(?:\?.*)?$/, 'omni-membership-status.js');
        }
      }
    }
    return '/js/omni-membership-status.js';
  }

  function refreshStatus() {
    if (!previewEnabled()) {
      try {
        if (window.omniMembershipStatus && window.omniMembershipStatus.hide) window.omniMembershipStatus.hide();
      } catch (e) {}
      return;
    }
    if (window.omniMembershipStatus && typeof window.omniMembershipStatus.refresh === 'function') {
      window.omniMembershipStatus.refresh();
      return;
    }
    if (document.querySelector && document.querySelector('script[src*="omni-membership-status.js"]')) return;
    if (!document.createElement || !document.head) return;
    var s = document.createElement('script');
    s.src = statusSrc();
    s.async = false;
    document.head.appendChild(s);
  }

  function exchangeMemberSession(token) {
    if (!previewEnabled() || !token) return Promise.resolve(null);
    if (window.omniMembershipStatus && typeof window.omniMembershipStatus.exchangeHandoff === 'function') {
      return window.omniMembershipStatus.exchangeHandoff(token);
    }
    return new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = statusSrc();
      s.async = false;
      s.onload = function () {
        if (window.omniMembershipStatus && window.omniMembershipStatus.exchangeHandoff) {
          window.omniMembershipStatus.exchangeHandoff(token).then(resolve, function () { resolve(null); });
        } else resolve(null);
      };
      s.onerror = function () { resolve(null); };
      document.head.appendChild(s);
    });
  }

  function shortName(name) {
    var n = String(name || '').replace(/\s+/g, ' ').trim();
    if (!n || n.indexOf('@') !== -1) return '';
    var first = n.split(' ')[0];
    if (first.length > 12) first = first.slice(0, 12);
    return first;
  }

  function verify(token) {
    return fetch(VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain', 'Accept': 'application/json' },
      credentials: 'omit',
      mode: 'cors',
      cache: 'no-store',
      body: JSON.stringify({ token: token })
    }).then(function (res) {
      return res.json().then(function (body) {
        if (!res.ok || !body || body.ok !== true) return { ok: false };
        return body;
      }, function () { return { ok: false }; });
    });
  }

  function consumeHash() {
    var err = hashParam('omni_handoff_error');
    var token = hashParam('omni_handoff');
    if (err) {
      stripHandoffHash();
      paint();
      return Promise.resolve({ ok: false, error: err });
    }
    if (!token) return Promise.resolve(null);
    var memberExchange = previewEnabled() ? exchangeMemberSession(token) : Promise.resolve(null);
    return verify(token).then(function (body) {
      if (body && body.ok === true) {
        writeSession({
          name: typeof body.name === 'string' ? body.name : '',
          prov: typeof body.prov === 'string' ? body.prov : '',
          exp_local: Date.now() + FOURTEEN_DAYS
        });
      }
      return memberExchange.then(function () {
        stripHandoffHash();
        paint();
        return body || { ok: false };
      }, function () {
        stripHandoffHash();
        paint();
        return body || { ok: false };
      });
    }, function () {
      return memberExchange.then(function () {
        stripHandoffHash();
        paint();
        return { ok: false };
      }, function () {
        stripHandoffHash();
        paint();
        return { ok: false };
      });
    });
  }

  function qsa(sel, root) {
    var list = (root || document).querySelectorAll(sel);
    var out = [];
    for (var i = 0; i < list.length; i++) out.push(list[i]);
    return out;
  }

  function isCollapsedNav(el) {
    if (!el || el.nodeType !== 1) return false;
    var id = el.id || '';
    if (id === 'net-mobile-menu' || id === 'is-mobile-menu') return true;
    var cls = ' ' + String(el.className || '') + ' ';
    if (cls.indexOf(' net-nav-desktop ') !== -1 || cls.indexOf(' is-nav-desktop ') !== -1) return true;
    return false;
  }

  function topHeader() {
    var list = qsa('header');
    var fallback = null;
    for (var i = 0; i < list.length; i++) {
      var h = list[i];
      if (h.closest && h.closest('footer')) continue;
      if (h.getAttribute('data-site-chrome') === 'skip') continue;
      if (h.getAttribute('data-omni-kingdom-bar') === 'ready') {
        if (!fallback) fallback = h;
        continue;
      }
      return h;
    }
    return fallback;
  }

  function locate() {
    var actions = qsa('.net-actions');
    for (var i = 0; i < actions.length; i++) {
      var row = actions[i];
      if (isCollapsedNav(row)) continue;
      if (row.closest && row.closest('#net-mobile-menu, #is-mobile-menu, footer')) continue;
      return { parent: row, before: row.querySelector('.net-nav-toggle, #net-nav-toggle') };
    }
    var header = topHeader();
    if (!header) return null;
    var toggles = qsa('.is-nav-toggle, #is-nav-toggle, .net-nav-toggle, #net-nav-toggle', header);
    for (var j = 0; j < toggles.length; j++) {
      var parent = toggles[j].parentElement;
      if (!parent || isCollapsedNav(parent)) continue;
      if (parent.closest && parent.closest('#net-mobile-menu, #is-mobile-menu')) continue;
      return { parent: parent, before: toggles[j] };
    }
    var kids = header.childNodes || [];
    var first = null;
    for (var k = 0; k < kids.length; k++) {
      if (kids[k].nodeType !== 1) continue;
      if (kids[k].getAttribute && kids[k].getAttribute('data-omni-kingdom-auth')) continue;
      first = kids[k];
      break;
    }
    if (!first) return { parent: header, before: null };
    var before = first.nextSibling;
    while (before && before.getAttribute && before.getAttribute('data-omni-kingdom-auth')) {
      before = before.nextSibling;
    }
    return { parent: header, before: before };
  }

  function ensureTopNav() {
    var header = document.createElement('header');
    header.setAttribute('data-omni-kingdom-bar', 'ready');
    header.className = 'omni-kingdom-bar';
    document.body.insertBefore(header, document.body.firstChild);
    return header;
  }

  function dropEmptyBar() {
    var bars = qsa('[data-omni-kingdom-bar]');
    for (var i = 0; i < bars.length; i++) {
      if (!bars[i].querySelector('[data-omni-kingdom-auth]') && bars[i].parentNode) {
        bars[i].parentNode.removeChild(bars[i]);
      }
    }
  }

  function place(nav, slot) {
    var before = slot.before || null;
    if (nav.parentElement === slot.parent && nav.nextSibling === before) return;
    slot.parent.insertBefore(nav, before);
  }

  function link(className, href, text) {
    var a = document.createElement('a');
    a.className = className;
    a.href = href;
    a.textContent = text;
    return a;
  }

  function render(nav, session) {
    while (nav.firstChild) nav.removeChild(nav.firstChild);
    if (session) {
      var label = shortName(session.name);
      if (label) {
        var profile = link('omni-kingdom-name', PROFILE_URL, label);
        if (session.name && session.name !== label) profile.title = session.name;
        nav.appendChild(profile);
      }
      var out = link('omni-kingdom-action', signOutUrl(), SIGN_OUT);
      out.addEventListener('click', function () { clearSession(); });
      nav.appendChild(out);
      return;
    }
    nav.appendChild(link('omni-kingdom-action', signInUrl(), SIGN_IN));
  }

  function paint() {
    if (painting || !document.body) return;
    painting = true;
    try {
      ensureCss();
      var slot = locate();
      if (!slot) slot = { parent: ensureTopNav(), before: null };
      var nav = document.querySelector('[data-omni-kingdom-auth]');
      if (!nav || !nav.isConnected) {
        nav = document.createElement('nav');
        nav.setAttribute('data-omni-kingdom-auth', 'ready');
        nav.setAttribute('aria-label', 'Account');
        nav.className = 'omni-kingdom-auth';
      }
      place(nav, slot);
      render(nav, readSession());
      dropEmptyBar();
      refreshStatus();
    } finally {
      painting = false;
    }
  }

  function watch() {
    if (window.__omniKingdomAuthWatch || typeof MutationObserver !== 'function' || !document.body) return;
    window.__omniKingdomAuthWatch = true;
    var queued = false;
    var obs = new MutationObserver(function () {
      if (painting || queued) return;
      queued = true;
      var flush = function () {
        queued = false;
        if (painting) return;
        var nav = document.querySelector('[data-omni-kingdom-auth]');
        var slot = locate();
        if (!nav || !nav.isConnected || (slot && nav.parentElement !== slot.parent)) paint();
      };
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(flush);
      else setTimeout(flush, 0);
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  window.omniKingdomAuth = {
    paint: paint,
    consumeHash: consumeHash,
    signInUrl: signInUrl,
    signOutUrl: signOutUrl,
    readSession: readSession,
    clearSession: clearSession,
    ready: Promise.resolve(null),
    SESSION_KEY: SESSION_KEY,
    HUB: HUB,
    PROFILE_URL: PROFILE_URL,
    USAGE_URL: USAGE_URL,
    previewEnabled: previewEnabled,
    clearPreviewSession: clearPreviewSession
  };

  function boot() {
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', boot);
      return;
    }
    ensureCss();
    paint();
    window.omniKingdomAuth.ready = consumeHash();
    watch();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
