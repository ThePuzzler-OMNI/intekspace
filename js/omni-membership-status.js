/**
 * OMNI membership status bar for Intek Space.
 * Off unless OMNI_MEMBERSHIP_PREVIEW is on for local or private preview review.
 * Reads GET /api/membership-preview/me and /me/usage with a tab-only preview session.
 * Never writes preview usage, never sends member IDs as proof, never logs tokens.
 */
(function () {
  if (window.__omniMembershipStatusLoaded) {
    if (window.omniMembershipStatus && window.omniMembershipStatus.refresh) {
      window.omniMembershipStatus.refresh();
    }
    return;
  }
  window.__omniMembershipStatusLoaded = true;

  var HUB = 'https://onemissionnetworkandinstitute.org';
  var USAGE_URL = HUB + '/profile.html#my-usage';
  var MEMBER_SESSION_URL = HUB + '/api/kingdom/handoff/member-session';
  var API_BASE = 'https://onemission-omni-chat.azurewebsites.net';
  var SESSION_KEY = 'omni_membership_preview_session';
  var SAMPLE_FLAG = 'OMNI_MEMBERSHIP_SAMPLE';
  var PREVIEW_FLAG = 'OMNI_MEMBERSHIP_PREVIEW';
  var PRODUCTION_HOSTS = {
    'intekspace.com': true,
    'www.intekspace.com': true,
    'intekspace.vercel.app': true,
    'intekspace-intekspace.vercel.app': true,
    'intekspace-git-main-intekspace.vercel.app': true
  };

  var state = {
    open: '',
    view: null,
    loading: false
  };

  function hostName() {
    return String(location.hostname || '').toLowerCase();
  }

  function isProductionHost(host) {
    return !!PRODUCTION_HOSTS[host];
  }

  function isReviewHost(host) {
    if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return true;
    if (host.slice(-11) === '.vercel.app' && !isProductionHost(host)) return true;
    return false;
  }

  function flagOn(name) {
    try {
      var q = new URLSearchParams(location.search || '').get(name);
      var v = String(q || '').toLowerCase();
      if (v === '1' || v === 'true' || v === 'yes' || v === 'on') {
        sessionStorage.setItem(name, '1');
        return true;
      }
      if (v === '0' || v === 'false' || v === 'no' || v === 'off') {
        sessionStorage.removeItem(name);
        return false;
      }
      return sessionStorage.getItem(name) === '1';
    } catch (e) {
      return false;
    }
  }

  function previewEnabled() {
    if (window.omniKingdomAuth && typeof window.omniKingdomAuth.previewEnabled === 'function') {
      return !!window.omniKingdomAuth.previewEnabled();
    }
    var host = hostName();
    if (isProductionHost(host) || !isReviewHost(host)) return false;
    return flagOn(PREVIEW_FLAG);
  }

  function sampleEnabled() {
    var host = hostName();
    if (isProductionHost(host) || !isReviewHost(host)) return false;
    if (!previewEnabled()) return false;
    return flagOn(SAMPLE_FLAG);
  }

  function isImmersivePage() {
    var path = String(location.pathname || '');
    return path.indexOf('/forge/mirror') !== -1 || path.indexOf('/tesla/callback') !== -1;
  }

  function readDisplaySession() {
    try {
      if (window.omniKingdomAuth && typeof window.omniKingdomAuth.readSession === 'function') {
        return window.omniKingdomAuth.readSession();
      }
    } catch (e) {}
    return null;
  }

  function previewExpiryMs(expiresAt, ttlSec) {
    if (expiresAt) {
      var parsed = Date.parse(expiresAt);
      if (isFinite(parsed)) return parsed;
    }
    var ttl = Number(ttlSec);
    if (isFinite(ttl) && ttl > 0) return Date.now() + ttl * 1000;
    return Date.now() + 72 * 60 * 60 * 1000;
  }

  function readPreviewSession() {
    try {
      var raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return '';
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.token !== 'string' || !parsed.token) return '';
      var exp = parsed.exp;
      if (parsed.expires_at) {
        var fromIso = Date.parse(parsed.expires_at);
        if (isFinite(fromIso)) exp = fromIso;
      }
      if (!exp || Number(exp) <= Date.now()) {
        clearPreviewSession();
        return '';
      }
      return parsed.token;
    } catch (e) {
      return '';
    }
  }

  function writePreviewSession(token, expiresAt, ttlSec) {
    if (!token) return;
    var exp = previewExpiryMs(expiresAt, ttlSec);
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({
        token: String(token),
        expires_at: expiresAt || new Date(exp).toISOString(),
        exp: exp
      }));
    } catch (e) {}
  }

  function clearPreviewSession() {
    try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
  }

  function apiBase() {
    try {
      if (window.OMNI_SITE && window.OMNI_SITE.apiBase) return String(window.OMNI_SITE.apiBase).replace(/\/$/, '');
    } catch (e) {}
    return API_BASE;
  }

  function money(usd) {
    if (usd == null || usd === '') return null;
    var n = Number(usd);
    if (!isFinite(n)) return null;
    return n.toFixed(2);
  }

  function moneyFromCents(cents) {
    if (cents == null || cents === '') return null;
    var n = Number(cents);
    if (!isFinite(n)) return null;
    return (n / 100).toFixed(2);
  }

  function formatWhen(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try {
      return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'America/New_York',
        timeZoneName: 'short'
      });
    } catch (e) {
      return d.toISOString();
    }
  }

  function formatDay(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try {
      return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'America/New_York'
      });
    } catch (e) {
      return '';
    }
  }

  function daysLeft(iso) {
    if (!iso) return null;
    var end = new Date(iso).getTime();
    if (!isFinite(end)) return null;
    var ms = end - Date.now();
    if (ms <= 0) return 0;
    return Math.ceil(ms / (24 * 60 * 60 * 1000));
  }

  function planLabel(plan, status) {
    var p = String(plan || '');
    var s = String(status || '');
    if (s === 'trialing') return 'Trial';
    if (p === 'free_temp' || s === 'free_active') return 'Free';
    if (s === 'free_ended') return 'Free ended';
    if (p === 'mem_basic_monthly' || p === 'basic_monthly') return 'Basic monthly';
    if (p === 'mem_basic_annual' || p === 'basic_annual') return 'Basic annual';
    if (p === 'payg') return 'Pay as you go';
    if (p && p !== 'none' && p !== 'joined' && p !== 'free') return p.replace(/_/g, ' ');
    if (s === 'existing' || p === 'free') return 'Member';
    if (!p || p === 'none' || p === 'joined') return 'Member';
    return p.replace(/_/g, ' ');
  }

  function isTempFree(member) {
    if (!member) return false;
    if (member.live_overlay && member.plan !== 'free_temp' && member.plan_status !== 'free_active' && member.plan_status !== 'free_ended') {
      return false;
    }
    return member.plan === 'free_temp' || member.plan_status === 'free_active' || member.plan_status === 'free_ended';
  }

  function isStripeTrial(member) {
    if (!member) return false;
    var existing = member.existing_membership || {};
    return member.plan_status === 'trialing' || existing.stripe_subscription_status === 'trialing';
  }

  function unavailableView(reason) {
    return {
      kind: 'unavailable',
      sample: false,
      reason: reason || 'Membership details are unavailable.',
      membership: { value: '—', sub: 'Unavailable', title: 'Membership' },
      allowance: { value: '—', sub: 'Unavailable', title: 'Free allowance', meter: null },
      credits: { value: '—', sub: 'Unavailable', title: 'Credits' },
      usage: { value: '—', sub: 'Unavailable', title: 'Usage' }
    };
  }

  function samplePayload() {
    var ends = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000 - 60 * 60 * 1000);
    ends.setMinutes(0, 0, 0);
    return {
      me: {
        ok: true,
        member: {
          sample: true,
          plan: 'free_temp',
          plan_status: 'free_active',
          free_ends_at: ends.toISOString(),
          allowance_left_cents: 94,
          allowance_left_usd: '0.94',
          prepaid_credits: 0,
          live_overlay: false
        }
      },
      usage: {
        ok: true,
        sample: true,
        estimated: true,
        member: {
          sample: true,
          plan: 'free_temp',
          plan_status: 'free_active',
          free_ends_at: ends.toISOString(),
          allowance_left_cents: 94,
          prepaid_credits: 0
        },
        this_period: {
          ai_usage_count: 4,
          sms_segments: 2,
          equivalent_cost_usd: '0.06',
          equivalent_cost_cents: 6
        },
        allowance_left_cents: 94,
        prepaid_credits: 0,
        plan: 'free_temp',
        plan_status: 'free_active',
        free_period_end: ends.toISOString(),
        settings: { free_allowance_cents: 100 }
      }
    };
  }

  function mapView(meBody, usageBody, options) {
    options = options || {};
    var member = (usageBody && usageBody.member) || (meBody && meBody.member) || null;
    if (!member) return unavailableView('Membership details are unavailable.');

    var liveOverlay = !!(
      member.live_overlay ||
      (meBody && meBody.member && meBody.member.live_overlay) ||
      (usageBody && usageBody.member && usageBody.member.live_overlay)
    );
    var sampleFlag = !!(
      options.sample ||
      member.sample ||
      (meBody && (meBody.sample || (meBody.member && meBody.member.sample))) ||
      (usageBody && (usageBody.sample || (usageBody.member && usageBody.member.sample)))
    );
    var sample = !liveOverlay && sampleFlag;
    var plan = member.plan || (usageBody && usageBody.plan);
    var status = member.plan_status || (usageBody && usageBody.plan_status);
    var freeEnd = member.free_ends_at || (usageBody && usageBody.free_period_end);
    var renewal = member.renewal_at || (usageBody && usageBody.renewal_at);
    var allowanceCents = member.allowance_left_cents;
    if (allowanceCents == null && usageBody) allowanceCents = usageBody.allowance_left_cents;
    var allowanceUsd = member.allowance_left_usd || moneyFromCents(allowanceCents);
    var credits = member.prepaid_credits;
    if (credits == null && usageBody) credits = usageBody.prepaid_credits;
    var creditLabel = member.prepaid_balance_label || (usageBody && usageBody.prepaid_balance_label) || '';
    var creditUsd = member.prepaid_balance_usd || (usageBody && usageBody.prepaid_balance_usd) || '';
    var period = (usageBody && usageBody.this_period) || {};
    var usedUsd = period.equivalent_cost_usd || moneyFromCents(period.equivalent_cost_cents);
    var lastSeven = !!(liveOverlay || period.period_days === 7);
    var settings = (usageBody && usageBody.settings) || {};
    var grantUsd = moneyFromCents(settings.free_allowance_cents);
    var tempFree = isTempFree(member);
    var trial = isStripeTrial(member);
    var existing = !!member.live_overlay || status === 'existing';
    var leftDays = daysLeft(freeEnd);
    var label = planLabel(plan, status);

    var membershipSub = 'Membership';
    if (tempFree && status === 'free_active' && leftDays != null) membershipSub = leftDays + ' days left';
    else if (tempFree && status === 'free_ended') membershipSub = 'Period ended';
    else if (trial && renewal) membershipSub = 'Trial ends ' + formatDay(renewal);
    else if (renewal) membershipSub = 'Renews ' + formatDay(renewal);
    else if (existing) membershipSub = 'Current plan';

    var allowanceValue = '—';
    var allowanceSub = 'No free allowance';
    var meter = null;
    if (tempFree && allowanceUsd != null) {
      allowanceValue = '$' + allowanceUsd;
      allowanceSub = 'Free left';
      var grant = Number(settings.free_allowance_cents);
      var left = Number(allowanceCents);
      if (isFinite(grant) && grant > 0 && isFinite(left)) meter = Math.max(0, Math.min(100, Math.round((left / grant) * 100)));
    } else if (allowanceUsd == null && tempFree) {
      allowanceSub = 'Unavailable';
    }

    var creditsValue = credits == null || credits === '' ? '—' : String(credits);
    var usageValue = usedUsd == null ? '—' : '$' + usedUsd;

    var chargeNote = '';
    if (tempFree) chargeNote = 'No automatic charge when your free period ends.';
    else if (trial) chargeNote = 'This Stripe trial charges when it ends unless you cancel.';
    else if (plan === 'mem_basic_monthly' || plan === 'mem_basic_annual') chargeNote = 'Paid membership renews on the date shown unless you cancel.';
    else if (existing) chargeNote = 'Your existing plan, credits, and access stay as they are.';

    return {
      kind: 'ready',
      sample: sample,
      membership: { value: label, sub: membershipSub, title: 'Membership' },
      allowance: { value: allowanceValue, sub: allowanceSub, title: 'Free allowance', meter: meter, grantUsd: grantUsd },
      credits: { value: creditsValue, sub: 'Credits', title: 'Credits' },
      usage: { value: usageValue, sub: lastSeven ? 'Last 7 days' : 'Used this period', title: 'Usage' },
      details: {
        plan: label,
        status: status,
        freeEnd: formatWhen(freeEnd),
        renewal: formatWhen(renewal),
        allowanceUsd: allowanceUsd,
        grantUsd: grantUsd,
        credits: credits,
        creditUsd: creditUsd,
        creditLabel: creditLabel || (credits == null || credits === ''
          ? ''
          : 'Estimated credit value, which may include free credits.'),
        usedUsd: usedUsd,
        ai: period.ai_usage_count,
        sms: period.sms_segments,
        periodLabel: lastSeven ? 'Last 7 days' : 'This period',
        lastSeven: lastSeven,
        chargeNote: chargeNote,
        existing: existing,
        tempFree: tempFree,
        trial: trial
      }
    };
  }

  var CSS =
    '[data-omni-status]{box-sizing:border-box;font-family:inherit;color:#eaf0fa;}' +
    '[data-omni-status] *,[data-omni-status] *::before,[data-omni-status] *::after{box-sizing:border-box;}' +
    '.omni-status-desktop{display:none;}' +
    '.omni-status-mobile{display:none;}' +
    '.omni-status-pill{display:flex;align-items:stretch;justify-content:space-between;gap:0.15rem;width:min(44rem,calc(100% - 1.5rem));margin:0.7rem auto 0;padding:0.35rem 0.45rem;border:1px solid rgba(100,150,220,0.22);border-radius:999px;background:rgba(10,18,34,0.92);box-shadow:0 10px 30px rgba(0,0,0,0.28);}' +
    '.omni-status-item{flex:1 1 0;min-width:0;display:flex;align-items:center;gap:0.4rem;margin:0;padding:0.35rem 0.45rem;border:0;border-radius:999px;background:transparent;color:inherit;cursor:pointer;text-align:left;}' +
    '.omni-status-item:hover,.omni-status-item[aria-expanded="true"]{background:rgba(74,168,255,0.1);}' +
    '.omni-status-item:focus-visible{outline:2px solid rgba(212,176,86,0.85);outline-offset:2px;}' +
    '.omni-status-ico{flex:0 0 auto;width:1.15rem;height:1.15rem;}' +
    '.omni-status-copy{min-width:0;display:flex;flex-direction:column;gap:0.05rem;}' +
    '.omni-status-value{font-size:0.82rem;font-weight:700;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
    '.omni-status-sub{font-size:0.62rem;line-height:1.15;color:#9aadc8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
    '.omni-status-meter{display:block;width:100%;height:0.22rem;margin-top:0.12rem;border-radius:999px;background:rgba(255,255,255,0.08);overflow:hidden;}' +
    '.omni-status-meter > span{display:block;height:100%;background:#3dcf8e;}' +
    '.omni-status-sample{display:block;width:min(44rem,calc(100% - 1.5rem));margin:0.22rem auto 0;font-size:0.72rem;letter-spacing:0.04em;color:#c5d0e2;text-align:center;}' +
    '.omni-status-panel{position:absolute;z-index:60;width:min(22rem,calc(100vw - 1.5rem));padding:0.95rem 1rem 1rem;border:1px solid rgba(100,150,220,0.28);border-radius:1rem;background:#101a2e;box-shadow:0 18px 40px rgba(0,0,0,0.4);}' +
    '.omni-status-desktop .omni-status-panel{top:calc(100% + 0.45rem);}' +
    '.omni-status-panel h2{margin:0 1.6rem 0.45rem 0;font-size:1rem;}' +
    '.omni-status-panel .big{margin:0;font-size:1.55rem;font-weight:750;color:#3dcf8e;}' +
    '.omni-status-panel .muted{margin:0.2rem 0 0.45rem;color:#9aadc8;font-size:0.8rem;}' +
    '.omni-status-panel .omni-status-meter{height:0.38rem;margin:0 0 0.75rem;}' +
    '.omni-status-doors{display:none;}' +
    '.omni-status-sample-badge{display:none;}' +
    '.omni-status-dock{display:contents;}' +
    '.omni-status-panel dl{margin:0;}' +
    '.omni-status-panel dl div{display:flex;justify-content:space-between;gap:0.75rem;padding:0.38rem 0;border-top:1px solid rgba(255,255,255,0.06);font-size:0.82rem;}' +
    '.omni-status-panel dt{color:#9aadc8;}' +
    '.omni-status-panel dd{margin:0;font-weight:650;}' +
    '.omni-status-close{position:absolute;top:0.55rem;right:0.55rem;width:2rem;height:2rem;border:0;border-radius:999px;background:transparent;color:#eaf0fa;cursor:pointer;font-size:1.1rem;}' +
    '.omni-status-history,.omni-status-refresh{display:block;width:100%;margin-top:0.8rem;padding:0.65rem 0.8rem;border:0;border-radius:0.7rem;background:#24344f;color:#eaf0fa;font:650 0.85rem inherit;text-align:center;text-decoration:none;cursor:pointer;}' +
    '.omni-status-note{margin:0.7rem 0 0;color:#c5d0e2;font-size:0.78rem;line-height:1.4;}' +
    '@media (min-width:768px){.omni-status-desktop{display:block;position:relative;}}' +
    '@media (max-width:767px){' +
    '.omni-status-mobile{display:block;position:fixed;left:0;right:0;bottom:0;z-index:45;padding:0.28rem 0.55rem calc(0.4rem + env(safe-area-inset-bottom,0px));background:#070b14;}' +
    'body.omni-status-on .companion-bar{display:none !important;}' +
    '.omni-status-dock{display:flex;flex-direction:column;gap:0.28rem;padding:0.38rem 0.42rem 0.42rem;border:1px solid rgba(100,150,220,0.28);border-radius:1.1rem;background:#0b1424;box-shadow:0 12px 28px rgba(0,0,0,0.42);}' +
    '.omni-status-mobile .omni-status-pill{width:100%;margin:0;padding:0;border:0;border-radius:0;background:transparent;box-shadow:none;}' +
    '.omni-status-mobile .omni-status-item{flex-direction:column;align-items:center;text-align:center;gap:0.12rem;padding:0.28rem 0.1rem;}' +
    '.omni-status-mobile .omni-status-copy{align-items:center;}' +
    '.omni-status-mobile .omni-status-sample{display:none;}' +
    '.omni-status-sample-badge{display:block;margin:0;padding:0 0.28rem;font-size:0.68rem;line-height:1.2;letter-spacing:0.04em;color:#c5d0e2;text-align:right;}' +
    '.omni-status-doors{display:flex;justify-content:center;gap:0.4rem;margin:0;padding-top:0.28rem;border-top:1px solid rgba(100,150,220,0.16);}' +
    '.omni-status-doors a{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0.2rem 0.75rem;border-radius:999px;border:1px solid rgba(212,176,86,0.45);background:#132033;color:#eaf0fa;text-decoration:none;font-size:0.72rem;font-weight:650;}' +
    'body.omni-status-on{padding-bottom:calc(6.8rem + env(safe-area-inset-bottom,0px));}' +
    'body.omni-status-on.has-companion-bar{padding-bottom:calc(9.6rem + env(safe-area-inset-bottom,0px));}' +
    'body.omni-status-on #omni-fb-btn{bottom:calc(7.2rem + env(safe-area-inset-bottom,0px));}' +
    'body.omni-status-on.has-companion-bar #omni-fb-btn{bottom:calc(9.8rem + env(safe-area-inset-bottom,0px));}' +
    'body.omni-status-open #omni-fb-btn{visibility:hidden;}' +
    '.omni-status-panel.sheet{left:0.55rem;right:0.55rem;width:auto;bottom:calc(100% + 0.15rem);}' +
    '}';

  function ensureCss() {
    if (document.getElementById('omni-status-css')) return;
    var s = document.createElement('style');
    s.id = 'omni-status-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function icon(kind) {
    if (kind === 'membership') {
      return '<svg class="omni-status-ico" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3l7 3v5c0 5-3.2 8.4-7 10-3.8-1.6-7-5-7-10V6l7-3z" stroke="#b9a6ff" stroke-width="1.8"/></svg>';
    }
    if (kind === 'allowance') {
      return '<svg class="omni-status-ico" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="8" width="16" height="8" rx="2" stroke="#3dcf8e" stroke-width="1.8"/><path d="M19 10.5h2v3h-2" stroke="#3dcf8e" stroke-width="1.8"/><rect x="5" y="10" width="9" height="4" rx="1" fill="#3dcf8e"/></svg>';
    }
    if (kind === 'credits') {
      return '<svg class="omni-status-ico" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8" stroke="#e0b84c" stroke-width="1.8"/><path d="M12 8v8M9.5 10.2c.6-.8 4.4-.8 5 0s-.6 1.8-2.5 1.8-3.2.9-2.5 1.8 4.4.8 5 0" stroke="#e0b84c" stroke-width="1.6"/></svg>';
    }
    return '<svg class="omni-status-ico" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 16v3M10 12v7M15 9v10M20 6v13" stroke="#5aa7ff" stroke-width="1.8" stroke-linecap="round"/></svg>';
  }

  function itemButton(kind, data) {
    var meter = '';
    if (kind === 'allowance' && data.meter != null) {
      meter = '<span class="omni-status-meter" aria-hidden="true"><span style="width:' + data.meter + '%"></span></span>';
    }
    return (
      '<button type="button" class="omni-status-item" data-kind="' + kind + '" aria-expanded="false" aria-haspopup="dialog">' +
      icon(kind) +
      '<span class="omni-status-copy"><span class="omni-status-value">' + escapeHtml(data.value) + '</span>' +
      '<span class="omni-status-sub">' + escapeHtml(data.sub) + '</span>' + meter + '</span></button>'
    );
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/"/g, '&quot;');
  }

  function sampleNote(view) {
    if (view.sample) return '<p class="omni-status-sample">Sample</p>';
    if (view.kind === 'unavailable') return '<p class="omni-status-sample">' + escapeHtml(view.reason) + '</p>';
    return '';
  }

  function companionDoorsHtml() {
    var bar = document.querySelector('.companion-bar');
    if (!bar) return '';
    var get = bar.querySelector('.companion-cta-bar, a.companion-cta');
    var mirror = bar.querySelector('.companion-mirror-bar, a.companion-mirror');
    if (!get && !mirror) return '';
    var html = '<div class="omni-status-doors" aria-label="Get OMNI">';
    if (get) {
      html += '<a href="' + escapeHtml(get.getAttribute('href') || '#') + '" rel="noopener noreferrer">Get OMNI</a>';
    }
    if (mirror) {
      html += '<a href="' + escapeHtml(mirror.getAttribute('href') || '/forge/mirror?door=intek') + '" target="_blank" rel="noopener noreferrer">Mirror</a>';
    }
    return html + '</div>';
  }

  function barHtml(view) {
    return (
      '<div class="omni-status-pill" role="toolbar" aria-label="Membership status">' +
      itemButton('membership', view.membership) +
      itemButton('allowance', view.allowance) +
      itemButton('credits', view.credits) +
      itemButton('usage', view.usage) +
      '</div>' +
      sampleNote(view)
    );
  }

  function mobileHtml(view) {
    return (
      '<div class="omni-status-dock">' +
      (view.sample ? '<p class="omni-status-sample-badge">Sample</p>' : '') +
      barHtml(view).replace(/<p class="omni-status-sample">Sample<\/p>/, '') +
      companionDoorsHtml() +
      '</div>'
    );
  }

  function detailHtml(view, kind) {
    var d = view.details || {};
    var title = 'Membership';
    var big = view.membership.value;
    var muted = view.membership.sub;
    var rows = '';
    if (kind === 'allowance') {
      title = 'Free allowance';
      big = view.allowance.value === '—' ? 'Unavailable' : view.allowance.value + ' left';
      muted = d.grantUsd ? 'of your $' + d.grantUsd + (view.sample ? ' sample' : '') + ' free allowance' : view.allowance.sub;
      rows =
        row('AI usage', d.ai == null ? 'Unavailable' : d.ai + ' uses') +
        row('Text messages', d.sms == null ? 'Unavailable' : d.sms + ' segments') +
        row('Free period ends', d.freeEnd || 'Unavailable');
    } else if (kind === 'credits') {
      title = 'Credits';
      big = view.credits.value === '—' ? 'Unavailable' : view.credits.value;
      muted = d.creditLabel || 'Estimated credit value, which may include free credits.';
      rows = row('Credits left', view.credits.value);
      if (d.creditUsd) rows += row('Estimated value', '$' + d.creditUsd);
    } else if (kind === 'usage') {
      title = 'Usage';
      big = view.usage.value === '—' ? 'Unavailable' : view.usage.value;
      muted = d.lastSeven ? 'Estimated cost for the last 7 days' : 'Estimated cost for this period';
      rows =
        row('Period', d.periodLabel || 'This period') +
        row('AI usage', d.ai == null ? 'Unavailable' : d.ai + ' uses') +
        row('Text messages', d.sms == null ? 'Unavailable' : d.sms + ' segments') +
        row('Estimated total', view.usage.value);
    } else if (kind === 'membership') {
      title = 'Membership';
      big = view.membership.value;
      muted = view.membership.sub;
      rows =
        row('Plan', d.plan || 'Unavailable') +
        row(d.tempFree ? 'Free period ends' : 'Renewal', d.tempFree ? (d.freeEnd || 'Unavailable') : (d.renewal || 'Unavailable'));
    }
    if (view.kind === 'unavailable') {
      title = 'Membership';
      big = 'Unavailable';
      muted = view.reason;
      rows = '';
    }
    var refresh = '';
    if (view.kind === 'unavailable' && window.omniKingdomAuth && window.omniKingdomAuth.signInUrl) {
      refresh = '<a class="omni-status-refresh" href="' + escapeHtml(window.omniKingdomAuth.signInUrl()) + '">Refresh sign-in</a>';
    }
    return (
      '<div class="omni-status-panel' + (window.matchMedia && window.matchMedia('(max-width:767px)').matches ? ' sheet' : '') + '" role="dialog" aria-modal="true" aria-label="' + escapeHtml(title) + '">' +
      '<button type="button" class="omni-status-close" aria-label="Close">×</button>' +
      '<h2>' + escapeHtml(title) + '</h2>' +
      '<p class="big">' + escapeHtml(big) + '</p>' +
      '<p class="muted">' + escapeHtml(muted) + '</p>' +
      (kind === 'allowance' && view.allowance && view.allowance.meter != null
        ? '<span class="omni-status-meter" aria-hidden="true"><span style="width:' + view.allowance.meter + '%"></span></span>'
        : '') +
      (rows ? '<dl>' + rows + '</dl>' : '') +
      (d.chargeNote ? '<p class="omni-status-note">' + escapeHtml(d.chargeNote) + '</p>' : '') +
      (view.sample ? '<p class="omni-status-note">Sample</p>' : '') +
      refresh +
      '<a class="omni-status-history" href="' + USAGE_URL + '">View usage history</a>' +
      '</div>'
    );
  }

  function row(label, value) {
    return '<div><dt>' + escapeHtml(label) + '</dt><dd>' + escapeHtml(value) + '</dd></div>';
  }

  function roots() {
    return {
      desktop: document.querySelector('[data-omni-status="desktop"]'),
      mobile: document.querySelector('[data-omni-status="mobile"]')
    };
  }

  function ensureMounts() {
    var header = document.querySelector('header[data-site-chrome="ready"], body > header');
    var desktop = document.querySelector('[data-omni-status="desktop"]');
    if (!desktop) {
      desktop = document.createElement('div');
      desktop.setAttribute('data-omni-status', 'desktop');
      desktop.className = 'omni-status-desktop';
      if (header && header.parentNode) header.parentNode.insertBefore(desktop, header.nextSibling);
      else document.body.insertBefore(desktop, document.body.firstChild);
    }
    var mobile = document.querySelector('[data-omni-status="mobile"]');
    if (!mobile) {
      mobile = document.createElement('div');
      mobile.setAttribute('data-omni-status', 'mobile');
      mobile.className = 'omni-status-mobile';
      document.body.appendChild(mobile);
    }
    return { desktop: desktop, mobile: mobile };
  }

  function closePanel() {
    state.open = '';
    if (document.body) document.body.classList.remove('omni-status-open');
    var panels = document.querySelectorAll('.omni-status-panel');
    for (var i = 0; i < panels.length; i++) panels[i].parentNode.removeChild(panels[i]);
    var buttons = document.querySelectorAll('.omni-status-item');
    for (var j = 0; j < buttons.length; j++) buttons[j].setAttribute('aria-expanded', 'false');
  }

  function openPanel(kind, anchor) {
    if (state.open === kind) {
      closePanel();
      return;
    }
    closePanel();
    state.open = kind;
    if (document.body) document.body.classList.add('omni-status-open');
    var host = anchor.closest('[data-omni-status]');
    if (!host || !state.view) return;
    host.insertAdjacentHTML('beforeend', detailHtml(state.view, kind));
    anchor.setAttribute('aria-expanded', 'true');
    var panel = host.querySelector('.omni-status-panel');
    if (panel && host.getAttribute('data-omni-status') === 'desktop') {
      var hostRect = host.getBoundingClientRect();
      var btnRect = anchor.getBoundingClientRect();
      var left = btnRect.left - hostRect.left + btnRect.width / 2 - panel.offsetWidth / 2;
      var maxLeft = Math.max(12, hostRect.width - panel.offsetWidth - 12);
      panel.style.left = Math.max(12, Math.min(left, maxLeft)) + 'px';
    }
    var close = host.querySelector('.omni-status-close');
    if (close) close.addEventListener('click', closePanel);
  }

  function bind(root) {
    root.addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('.omni-status-item') : null;
      if (!btn) return;
      openPanel(btn.getAttribute('data-kind'), btn);
    });
  }

  function hide() {
    closePanel();
    var nodes = document.querySelectorAll('[data-omni-status]');
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].parentNode) nodes[i].parentNode.removeChild(nodes[i]);
    }
    if (document.body) document.body.classList.remove('omni-status-on');
  }

  function render(view) {
    state.view = view;
    ensureCss();
    var mounts = ensureMounts();
    mounts.desktop.innerHTML = barHtml(view);
    mounts.mobile.innerHTML = mobileHtml(view);
    document.body.classList.add('omni-status-on');
    if (!mounts.desktop.getAttribute('data-bound')) {
      bind(mounts.desktop);
      bind(mounts.mobile);
      mounts.desktop.setAttribute('data-bound', '1');
      mounts.mobile.setAttribute('data-bound', '1');
    }
    if (state.open) {
      var btn = mounts.desktop.querySelector('[data-kind="' + state.open + '"]') || mounts.mobile.querySelector('[data-kind="' + state.open + '"]');
      var kind = state.open;
      state.open = '';
      if (btn) openPanel(kind, btn);
    }
  }

  function fetchJson(url, token) {
    return fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: 'Bearer ' + token
      },
      credentials: 'omit',
      mode: 'cors',
      cache: 'no-store'
    }).then(function (res) {
      return res.json().then(function (body) {
        return { status: res.status, ok: !!res.ok, body: res.ok ? body : null };
      }, function () {
        return { status: res.status, ok: false, body: null };
      });
    }, function () {
      return { status: 0, ok: false, body: null };
    });
  }

  function loadLive() {
    var token = readPreviewSession();
    if (!token) return Promise.resolve(unavailableView('Refresh sign-in to load your membership details.'));
    var base = apiBase();
    return Promise.all([
      fetchJson(base + '/api/membership-preview/me', token),
      fetchJson(base + '/api/membership-preview/me/usage', token)
    ]).then(function (pair) {
      if (pair[0].status === 401 || pair[1].status === 401) {
        clearPreviewSession();
        return unavailableView('Refresh sign-in to load your membership details.');
      }
      if (!pair[0].body && !pair[1].body) return unavailableView('Membership details are unavailable.');
      return mapView(pair[0].body, pair[1].body, {});
    });
  }

  function refresh() {
    if (!document.body) return Promise.resolve(null);
    if (!previewEnabled() || isImmersivePage() || !readDisplaySession()) {
      hide();
      if (!readDisplaySession()) clearPreviewSession();
      return Promise.resolve(null);
    }
    if (sampleEnabled()) {
      var sample = samplePayload();
      render(mapView(sample.me, sample.usage, { sample: true }));
      return Promise.resolve(state.view);
    }
    state.loading = true;
    render(unavailableView('Loading membership details…'));
    return loadLive().then(function (view) {
      state.loading = false;
      render(view);
      return view;
    });
  }

  function exchangeHandoff(token) {
    if (!previewEnabled() || !token) return Promise.resolve(null);
    return fetch(MEMBER_SESSION_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain', 'Accept': 'application/json' },
      credentials: 'omit',
      mode: 'cors',
      cache: 'no-store',
      body: JSON.stringify({ token: token })
    }).then(function (res) {
      return res.json().then(function (body) {
        if (!res.ok || !body || body.ok !== true || !body.session_token) return null;
        writePreviewSession(body.session_token, body.expires_at, body.ttl_sec);
        return { ok: true };
      }, function () { return null; });
    }, function () { return null; });
  }

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') closePanel();
  });
  document.addEventListener('click', function (ev) {
    if (!state.open) return;
    var t = ev.target;
    if (t.closest && (t.closest('.omni-status-panel') || t.closest('.omni-status-item'))) return;
    closePanel();
  });

  window.omniMembershipStatus = {
    refresh: refresh,
    hide: hide,
    clearPreviewSession: clearPreviewSession,
    exchangeHandoff: exchangeHandoff,
    mapView: mapView,
    samplePayload: samplePayload,
    previewEnabled: previewEnabled,
    sampleEnabled: sampleEnabled,
    readPreviewSession: readPreviewSession,
    writePreviewSession: writePreviewSession,
    loadLive: loadLive
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refresh);
  else refresh();
})();
