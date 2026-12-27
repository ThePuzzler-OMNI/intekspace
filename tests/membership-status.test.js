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
      json: () => Promise.resolve({ ok: true, session_token: 'preview-session' }),
    });
  });
  const result = await sandbox.omniMembershipStatus.exchangeHandoff('handoff-token');
  assert.equal(result.ok, true);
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
