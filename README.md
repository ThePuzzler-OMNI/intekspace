# Intek Space

**Domain:** https://intekspace.com  
**Path on PC:** `product/_w2_push/intekspace/` (this tree)  
**GitHub:** `ThePuzzler-OMNI/intekspace`

## What this is

Public business front door for **Intek Inc.** engineering/manufacturing continuity. Replaces GoDaddy “Launching Soon” builder with real static HTML.

## Network template kit (Q-NET-ADOPT-INTEK · 2026-08-05)

Aligned to `product/docs/NETWORK_TEMPLATE_KIT_v1_2026-08-05.md`:

| Rule | Intek |
|------|--------|
| `--page-max: 56rem` | `css/intek.css` tokens |
| Explicit chrome CSS | `js/site-chrome.js` (not Tailwind-only hamburger) |
| Desktop hamburger always on | yes |
| Sisters omit self | registry + runtime filter |
| Mount | `<header>`/`<footer>` **or** `#site-header` / `#site-footer` |
| Accent | hive gold (not Foundation apple) |

Smoke: https://intekspace.com/ · desktop hamburger · Escape closes menu · footer sisters = OM · IMI · Foundation · Exchange (no Intek self).

## Get OMNI

Invite order on Intek Space: the Lord / Creator (One pinnacle, stewardship — not a pulpit) · Mission · OMNI Grok-Bot as door/servant of this engineering · education garden.

- Mid-page invite on `/` and `/education` (not footer scrap)
- CTA: [Get OMNI](https://x.ai/bot/HAIGA0nUYgv85CtV5SMWa)
- Tagline: Get OMNI · tool not throne · the bot may take the question; the archive stays with the steward

No first / best / only ranking. No personhood or throne claim for the bot. Chrome / registry have no companion door. No bare `https://x.ai/bot` companion links.

## Grok web cook (preferred for public HTML)

| Item | Value |
|------|--------|
| GitHub | `ThePuzzler-OMNI/intekspace` |
| Deploy | Vercel ← push `main` |
| Steward UI | One Mission Cmd Cntr → **Sites** → Intek Space card → Copy prompt |
| Rule | Public files only · no secrets · **this site only** in that chat |

See workspace `docs/SITES_GROK_WEB_COOK.md`.

## Identity

See workspace `docs/INTEKSPACE_IDENTITY_PLAN.md` for M365 / mail path. This site is web presence only until mail cutover.

## Education Exchange

| Path | Page |
|------|------|
| `/education` | Track landing |
| `/education-apply` | Unified application form |
| `education-tracks.js` | Track catalog SSOT |
| `education-apply.js` | Form → mailto + JSON download + localStorage log |

**Steward mail:** `tharpster@intekspace.com` (change in `education-tracks.js` if needed).  
**Sources:** Notion Education Exchange + Harpster Science and Faith docs (`docs/INTEK_DESIGN_DOCS_COMPREHENSION.md` in Grok workspace).

## Philosophy & nomenclature

| Path | Page |
|------|------|
| `/philosophy` | Coherent writeup + glossary anchors (death-to-life breathe, DMAIC, sector overlays, twin extremes, refused lists, …) |

Unusual terms on the site should hyperlink to `philosophy.html#anchor`.

## Projects (substantial)

| Path | Page |
|------|------|
| `/projects` | Hub — Hive King + Yard-to-Loop + Poop-to-Loop |
| `/hive-king` | Starship-class apiary R&D |
| `/yard-to-loop` | Field project · substantial cost/scope (not a toy kit) |
| `/poop-to-loop` | Field project · peer level · hard refusals |

**Hive King** is the starship. **Yard-to-Loop** and **Poop-to-Loop** are peer-level field projects (budget, sectors, proof)—not “education add-ons.” Smaller kit tracks stay under Education Exchange.

## Form backbone

`form-validate.js` → `OMNI_FORM` (sync with `Grok/js/omni-form-validate.js`).  
Used by Education apply. See `Grok/docs/FORM_VALIDATE.md`.

## Membership preview (local review)

The membership status bar is behind `OMNI_MEMBERSHIP_PREVIEW`, which stays off by default. Production hosts ignore the flag.

To review the bar with labeled sample data:

1. Serve this folder, for example `python3 -m http.server 5500`.
2. Open `http://127.0.0.1:5500/?OMNI_MEMBERSHIP_PREVIEW=1&OMNI_MEMBERSHIP_SAMPLE=1`.
3. Sign in with the existing One Mission handoff, or seed a display-only `omni_kingdom_session` in localStorage.
4. Desktop shows a slim bar under the existing nav. Phone shows a compact bar at the bottom. Tap an icon for details, including **View usage history**.

Without `OMNI_MEMBERSHIP_SAMPLE=1`, a signed-in review session asks the hub for a member preview session and then reads `/api/membership-preview/me` and `/me/usage`. The preview session expiry from the hub is stored and cleared when it passes. A 401 or expiry shows Unavailable, not sample numbers. Sign out clears the local session immediately and revokes the preview token. Dates are shown in Eastern Time. If that data is unavailable, the bar shows Unavailable rather than invented zeros. Turn the preview off with `?OMNI_MEMBERSHIP_PREVIEW=0`. The Soul Time Mirror keeps its own controls and does not show the status bar. Local review stays on localhost; production configuration does not add a localhost allowance.

## Deploy

Same Vercel flow as IMI: import repo → deploy → add domain → GoDaddy DNS.
