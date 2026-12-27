import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'js/omni-membership-status.js'), 'utf8');

function loadStatus(href, fetchImpl) {
  const sandbox = {
    console,
    URL,
    URLSearchParams,
    Date,
    JSON,
    Promise,
    Object,
    Math,
    Number,
    isFinite,
    isNaN,
    setTimeout,
    clearTimeout,
    document: {
      readyState: 'complete',
      head: { appendChild() {} },
      body: { classList: { add() {}, remove() {} } },
      getElementById() { return null; },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      createElement() { return { setAttribute() {}, appendChild() {}, style: {} }; },
      addEventListener() {},
    },
    location: new URL(href),
    sessionStorage: {
      store: new Map(),
      getItem(k) { return this.store.has(k) ? this.store.get(k) : null; },
      setItem(k, v) { this.store.set(k, String(v)); },
      removeItem(k) { this.store.delete(k); },
    },
    fetch: fetchImpl || function () {
      return Promise.resolve({ ok: false, json: () => Promise.resolve({}) });
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox, { filename: 'omni-membership-status.js' });
  return sandbox;
}

test('status mapper uses API values and does not invent zeros', () => {
  const sandbox = loadStatus('http://127.0.0.1:5500/?OMNI_MEMBERSHIP_PREVIEW=1');
  const mapped = sandbox.omniMembershipStatus.mapView(
    {
      member: {
        plan: 'free_temp',
        plan_status: 'free_active',
        free_ends_at: '2026-12-30T19:00:00.000Z',
        allowance_left_cents: 94,
        allowance_left_usd: '0.94',
        prepaid_credits: 0,
      },
    },
    {
      this_period: { ai_usage_count: 4, sms_segments: 2, equivalent_cost_usd: '0.06' },
      settings: { free_allowance_cents: 100 },
    },
    { sample: true }
  );
  assert.equal(mapped.membership.value, 'Free');
  assert.equal(mapped.allowance.value, '$0.94');
  assert.equal(mapped.credits.value, '0');
  assert.equal(mapped.usage.value, '$0.06');
  assert.equal(mapped.sample, true);
  assert.match(mapped.details.chargeNote, /No automatic charge/);
  assert.match(mapped.details.freeEnd, /E[SD]T/);
});

test('missing API fields stay unavailable instead of becoming zero', () => {
  const sandbox = loadStatus('http://127.0.0.1:5500/?OMNI_MEMBERSHIP_PREVIEW=1');
  const mapped = sandbox.omniMembershipStatus.mapView({ member: { plan: 'free', plan_status: 'existing', live_overlay: true } }, {}, {});
  assert.equal(mapped.credits.value, '—');
  assert.equal(mapped.usage.value, '—');
  assert.equal(mapped.allowance.value, '—');
  assert.equal(mapped.details.existing, true);
  assert.equal(mapped.details.tempFree, false);
});

test('stripe trial is not described as having no automatic charge', () => {
  const sandbox = loadStatus('http://127.0.0.1:5500/?OMNI_MEMBERSHIP_PREVIEW=1');
  const mapped = sandbox.omniMembershipStatus.mapView(
    {
      member: {
        plan: 'mem_basic_monthly',
        plan_status: 'trialing',
        renewal_at: '2027-01-15T12:00:00.000Z',
        prepaid_credits: 50,
        live_overlay: true,
        existing_membership: { stripe_subscription_status: 'trialing', plan_tier: 'basic' },
      },
    },
    { this_period: { equivalent_cost_usd: '0.10', ai_usage_count: 1, sms_segments: 0 } },
    {}
  );
  assert.equal(mapped.membership.value, 'Trial');
  assert.match(mapped.membership.sub, /Trial ends Jan 15/);
  assert.match(mapped.details.renewal, /E[SD]T/);
  assert.match(mapped.details.chargeNote, /Stripe trial charges/);
  assert.doesNotMatch(mapped.details.chargeNote, /No automatic charge/);
});

test('existing members are not shown as newly enrolled in the temporary free level', () => {
  const sandbox = loadStatus('http://127.0.0.1:5500/?OMNI_MEMBERSHIP_PREVIEW=1');
  const mapped = sandbox.omniMembershipStatus.mapView(
    {
      member: {
        plan: 'basic',
        plan_status: 'existing',
        live_overlay: true,
        prepaid_credits: 12,
        allowance_left_cents: 0,
      },
    },
    { this_period: { equivalent_cost_usd: '0.00' } },
    {}
  );
  assert.equal(mapped.details.tempFree, false);
  assert.equal(mapped.membership.value, 'basic');
  assert.doesNotMatch(mapped.membership.sub, /days left/);
});

test('sample mode stays off on production hosts', () => {
  const sandbox = loadStatus('https://intekspace.com/?OMNI_MEMBERSHIP_PREVIEW=1&OMNI_MEMBERSHIP_SAMPLE=1');
  assert.equal(sandbox.omniMembershipStatus.previewEnabled(), false);
  assert.equal(sandbox.omniMembershipStatus.sampleEnabled(), false);
});

test('status bar skips the Soul Time Mirror and never records usage', () => {
  assert.match(source, /\/forge\/mirror/);
  assert.doesNotMatch(source, /usage\/record/);
  assert.match(source, /View usage history/);
  assert.match(source, /profile\.html#my-usage/);
});

test('allowance details include the thin progress meter and mobile keeps companion doors reachable', () => {
  assert.match(source, /kind === 'allowance' && view.allowance && view.allowance.meter != null/);
  assert.match(source, /omni-status-doors/);
  assert.match(source, /omni-status-dock/);
  assert.match(source, /background:#0b1424/);
  assert.match(source, /body\.omni-status-on \.companion-bar\{display:none !important;\}/);
  assert.match(source, />Sample</);
});

test('member-session exchange uses a CORS-simple text/plain JSON body', async () => {
  const calls = [];
  const sandbox = loadStatus('http://127.0.0.1:5500/?OMNI_MEMBERSHIP_PREVIEW=1', (url, opts) => {
    calls.push({ url, opts });
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        ok: true,
        session_token: 'preview-session',
        expires_at: '2026-12-30T16:00:00Z',
        ttl_sec: 259200,
      }),
    });
  });
  const result = await sandbox.omniMembershipStatus.exchangeHandoff('handoff-token');
  assert.equal(result.ok, true);
  const saved = JSON.parse(sandbox.sessionStorage.getItem('omni_membership_preview_session'));
  assert.equal(saved.token, 'preview-session');
  assert.equal(saved.expires_at, '2026-12-30T16:00:00Z');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://onemissionnetworkandinstitute.org/api/kingdom/handoff/member-session');
  assert.equal(calls[0].opts.method, 'POST');
  assert.equal(calls[0].opts.headers['Content-Type'], 'text/plain');
  assert.equal(calls[0].opts.headers.Accept, 'application/json');
  assert.deepEqual(Object.keys(calls[0].opts.headers).sort(), ['Accept', 'Content-Type']);
  assert.deepEqual(JSON.parse(calls[0].opts.body), { token: 'handoff-token' });
  assert.doesNotMatch(source, /member-session[\s\S]{0,240}application\/json/);
  assert.match(source, /Content-Type': 'text\/plain'/);
});

test('fictional preview data is labeled sample, and a live overlay member is not', () => {
  const sandbox = loadStatus('http://127.0.0.1:5500/?OMNI_MEMBERSHIP_PREVIEW=1');
  const fictional = sandbox.omniMembershipStatus.mapView(
    {
      sample: true,
      member: {
        sample: true,
        live_overlay: false,
        plan: 'free_temp',
        plan_status: 'free_active',
        allowance_left_cents: 94,
        prepaid_credits: 0,
      },
    },
    {
      sample: true,
      this_period: { equivalent_cost_usd: '0.06', ai_usage_count: 4, sms_segments: 2 },
      settings: { free_allowance_cents: 100 },
    },
    {}
  );
  assert.equal(fictional.sample, true);

  const own = sandbox.omniMembershipStatus.mapView(
    {
      sample: true,
      member: {
        sample: true,
        live_overlay: true,
        plan: 'basic',
        plan_status: 'existing',
        prepaid_credits: 12,
      },
    },
    {
      sample: true,
      member: {
        sample: true,
        live_overlay: true,
        plan: 'basic',
        plan_status: 'existing',
        prepaid_credits: 12,
      },
      this_period: { equivalent_cost_usd: '0.10' },
    },
    {}
  );
  assert.equal(own.sample, false);
  assert.equal(own.details.existing, true);
});

test('preview session stores hub expiry and clears when it has passed', () => {
  const sandbox = loadStatus('http://127.0.0.1:5500/?OMNI_MEMBERSHIP_PREVIEW=1');
  const expires = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();
  sandbox.omniMembershipStatus.writePreviewSession('preview_live', expires, 259200);
  const saved = JSON.parse(sandbox.sessionStorage.getItem('omni_membership_preview_session'));
  assert.equal(saved.token, 'preview_live');
  assert.equal(saved.expires_at, expires);
  assert.equal(sandbox.omniMembershipStatus.readPreviewSession(), 'preview_live');

  sandbox.omniMembershipStatus.writePreviewSession('preview_old', new Date(Date.now() - 1000).toISOString(), 1);
  assert.equal(sandbox.omniMembershipStatus.readPreviewSession(), '');
  assert.equal(sandbox.sessionStorage.getItem('omni_membership_preview_session'), null);
});

test('a 401 clears the preview session and does not show sample data', async () => {
  const sandbox = loadStatus('http://127.0.0.1:5500/?OMNI_MEMBERSHIP_PREVIEW=1', () => {
    return Promise.resolve({
      ok: false,
      status: 401,
      json: () => Promise.resolve({ ok: false }),
    });
  });
  sandbox.omniMembershipStatus.writePreviewSession(
    'preview_live',
    new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    3600
  );
  const view = await sandbox.omniMembershipStatus.loadLive();
  assert.equal(view.kind, 'unavailable');
  assert.equal(view.sample, false);
  assert.equal(view.membership.value, '—');
  assert.equal(sandbox.omniMembershipStatus.readPreviewSession(), '');
});

test('live overlay usage is labeled as the last 7 days and credits are an estimated value', () => {
  const sandbox = loadStatus('http://127.0.0.1:5500/?OMNI_MEMBERSHIP_PREVIEW=1');
  const mapped = sandbox.omniMembershipStatus.mapView(
    {
      sample: true,
      member: {
        sample: true,
        live_overlay: true,
        plan: 'basic',
        plan_status: 'existing',
        prepaid_credits: 12,
        prepaid_balance_usd: '1.20',
        prepaid_balance_label: 'Display equivalent of the remaining credit count at $0.10. This is not a purchased-dollar balance when free or promotional credits may be included.',
      },
    },
    {
      sample: true,
      member: { live_overlay: true, prepaid_credits: 12 },
      this_period: {
        ai_usage_count: 3,
        sms_segments: 1,
        equivalent_cost_usd: '0.18',
        period_days: 7,
        source: 'usage_events',
      },
      prepaid_balance_label: 'Display equivalent of the remaining credit count at $0.10. This is not a purchased-dollar balance when free or promotional credits may be included.',
    },
    {}
  );
  assert.equal(mapped.sample, false);
  assert.equal(mapped.usage.sub, 'Last 7 days');
  assert.equal(mapped.details.periodLabel, 'Last 7 days');
  assert.equal(mapped.details.lastSeven, true);
  assert.match(mapped.details.creditLabel, /not a purchased-dollar balance/);
  assert.doesNotMatch(mapped.details.creditLabel, /purchased money/);
  assert.equal(mapped.credits.value, '12');
});
