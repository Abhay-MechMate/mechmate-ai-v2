# MechMate v2: Hardening for real users (Phase 6)

**Status:** design draft awaiting owner sign-off.
**Repo facts checked:** 2026-12-10 against `main` at `d3cce10`.
**Roadmap slot:** Phase 6 in `docs/ROADMAP.md`. No code has been written yet.

Plainer terms used in this doc, once each:

- **Server action:** a function that runs on the server when you submit a form. Every place the app spends AI money is one of these.
- **RLS (row level security):** a rule enforced by the database that says a user can only see and change their own rows.
- **Cron job:** a command that runs on a schedule without a person pressing anything.
- **ntfy:** the free push notification service already used for the email alerts on your Proxmox box.

---

## 1. Why this phase, and what it is for

Phases 0 through 4 made the product work for one knowledgeable owner. Phase 6 makes it safe to hand to strangers: it caps what a stranger can cost you, makes failures readable instead of blank, tells you when the site breaks, and fixes the one place the layout does not work on a phone.

This is the gate to public launch. Nothing in it adds a car feature; every item in it is about not getting hurt.

---

## 2. Verified current state (2026-12-10)

| Area | What exists today | Gap that Phase 6 closes |
|---|---|---|
| Per-user AI cap, diagnosis | `AI_DAILY_LIMIT_PER_USER = 20` in `src/app/diagnose/data.ts:18`, counts AI sessions in a rolling 24h | No burst limit. One user can spend all 20 in a minute |
| Per-user AI cap, assistant | `AI_ASSISTANT_DAILY_LIMIT = 24` in `src/lib/diagnosis/assistant-types.ts:18`, overridable by `ASSISTANT_DAILY_LIMIT` | Same. Also no hourly smoothing |
| Account-wide spend cap | None in the app. The only backstop is the OpenRouter account cap you set | No aggregate guard, so a signup wave multiplies cost silently |
| Cost records | `cost_usd`, `prompt_tokens`, `completion_tokens`, `latency_ms` on `diagnostic_sessions` and `diagnostic_turns` (migrations 0002, 0003) | Data is recorded but never summed anywhere |
| Signup | `src/app/auth/actions.ts` calls `signUp` with no gate. Whether confirmation email is required depends on a Supabase dashboard setting, not on code | Anyone with a script can create accounts and burn the AI budget |
| Error handling | One page-level `src/app/diagnose/not-found.tsx`. No `error.tsx`, no `global-error.tsx`, no root `not-found.tsx` | A server error shows Next.js's default developer-looking page |
| Logging | Two `console.warn` calls in `src/lib/diagnosis/openrouter.ts` (validation failure, attempt failure). Nothing else | No uptime check, no alert, no way to learn the database is asleep except by trying to log in |
| Mobile navigation | `src/components/app-sidebar-nav.tsx` renders a 64px icon rail at every width; labels are screen-reader-only until hover or focus, and the expand button is `hidden lg:flex` | On a phone there is no hover, so navigation is unlabeled icons |
| Disclaimer | One line on the landing page (`src/app/page.tsx:52`) and a footer paragraph on the diagnosis report (`src/app/diagnose/[id]/page.tsx:371`). Nothing on the assistant conversation page. | Conversation pages give safety advice with no note at all |
| Feedback | None | No way for a user to tell you something is wrong |

---

## 3. Scope

**In scope**

1. Burst throttling on the two AI-calling actions.
2. An account-wide monthly AI spend guard with a graceful fallback to the rules engine.
3. Error boundaries and a friendly failure page in the existing design language.
4. An external monitor and alert path that also catches the paused-database failure.
5. Mobile navigation and layout pass at phone widths.
6. Disclaimer on the pages that give safety advice.
7. A feedback channel.

**Out of scope (explicitly not this phase)**

- Part warranty tracker, fuel and mileage tracker, proactive AI outreach. Owner sequenced these after Phase 6 as Phases 7 to 9.
- OBD-II dongle (roadmap Phase 5, unstarted).
- Live parts availability, part numbers, monetization.
- Paid error tracking, CAPTCHA, marketing site, launch announcement.

---

## 4. Workstreams

### 4.1 Burst protection and signup abuse

Facts: the daily caps are generous enough that a single account can spend a day's budget in two minutes. Signup has no gate in code.

Plan:

- **Turn on email confirmation** in Supabase Auth (dashboard setting, no code change). This is the cheapest abuse wall: a throwaway address cannot finish signup. Supabase also applies its own per-address auth rate limits at the edge.
- **Add hourly ceilings** next to the daily ones, reusing the existing indexes (`diagnostic_sessions_user_created_idx`, `diagnostic_turns_user_created_idx` both lead with `user_id, created_at desc`, so an hourly count is the same query with a shorter window).
  - AI diagnoses: 8 per hour per user (daily stays 20).
  - Assistant turns: 12 per hour per user (daily stays 24).
- Exceeding an hourly ceiling returns the same honest message the daily cap already produces, so no new UI state.
- CAPTCHA (Supabase supports hCaptcha and Turnstile) is parked. It is only worth the friction if a real abuse signal appears.

### 4.2 Account-wide monthly spend guard

The app already records the cost of every AI call. Nothing sums it. This workstream makes the sum authoritative and cheap to read.

- New SQL function `public.ai_month_spend(p_since timestamptz) returns numeric`, `security definer`, `set search_path = ''`. It returns one aggregate number and no rows, so other users' data never leaves the database. Execute is granted to `authenticated` only.
- New env var `AI_MONTHLY_CAP_USD`, default `15`. The OpenRouter account cap remains the hard backstop; this guard exists so the app degrades politely before hitting that wall.
- Checked once per AI-calling action, in the same place the daily cap is checked today: `src/app/diagnose/actions.ts` and both entry points in `src/app/diagnose/assistant-actions.ts`.
- When month-to-date spend is at or above the cap, the action passes `aiAllowed: false`. The rules engine answers, the report is still complete, and the site keeps working with zero AI cost.
- New `FallbackReason` value `budget_exhausted` with its own label in `src/app/diagnose/display.ts` so the recorded data says why, instead of reusing the misleading `daily_limit`.
- A one-minute race window exists (two simultaneous requests can both pass the check). Accepted: worst case is one extra call, and the real cap is upstream at OpenRouter.

### 4.3 Error boundaries and honest failure pages

- New files: `src/app/error.tsx` (client component, catches render and server errors inside the app), `src/app/global-error.tsx` (last resort, catches failures in the root layout), `src/app/not-found.tsx` (root 404).
- Copy rules: no stack traces, no environment names, no emoji. A short line of what happened, one retry button, one link home. Log `error.digest` with `console.error` so the Vercel logs keep a trace of what the user saw.
- Styling must use the existing design tokens (`bg-canvas`, `text-fg`, `border-line`, emerald only for the action). The design-rule gate in `src/__tests__/design-rules.test.ts` fails the build on raw palette classes; see `references/ui-gates.md`.

### 4.4 Monitoring that catches the real failure

A plain "is the site up" check is not good enough here. During the December 10 outage the site returned 200 the whole time while every login failed, because the paused database stopped resolving. The monitor has to test the database path too.

Two layers:

1. **External monitor, every 15 minutes.** It runs as its own docker service (`mechmon`) on the docker VM, in `/containers/mechmon`, files versioned in `scripts/mechmon/`. Each run does three checks:
   - `https://mechmate-ai-v2.vercel.app/signin` returns 200.
   - The Supabase API host resolves in DNS.
   - `https://<ref>.storage.supabase.co/storage/v1/bucket` does not return 540 (paused) or 410 (removed). Without a key it answers 400, which is healthy.
   On any failure it pushes one ntfy message naming which check failed, then at most one more per hour while it stays broken, plus one recovery message. Being its own container means it survives the other stacks being rebuilt, and `restart: unless-stopped` brings it back after a reboot.
2. **A daily budget line.** Deferred. `ai_month_spend()` is granted to signed-in users only, deliberately, so the monitor cannot read it with the public key and the code stays silent instead of nagging. Options when it matters: grant the aggregate to `anon` (accepting that the monthly total becomes public), or add a token-gated read.

Alternative if you would rather keep this off the homelab: a Vercel cron route protected by `CRON_SECRET` plus the same ntfy push. Functionally identical, one more secret to manage, and it cannot check the database while Vercel itself is the thing that is down.

Paid error tracking (Sentry) stays parked. The AI failure logs already land in Vercel's log viewer, and one user does not justify the setup yet.

### 4.5 Mobile pass

- Below `lg`, replace the icon rail with a fixed bottom tab bar: Home, Garage, Diagnose, Diagnoses, using the existing `src/components/nav-icons.tsx` glyphs. The rail and its expand toggle stay for `lg` and up.
- `<main>` gets bottom padding equal to the bar height so nothing is hidden behind it.
- Audit the three densest screens at 375x667 and 414x896: the report (likely causes, first checks), the conversation page (answer forms), and the parts section (chips and store rows).
- Form inputs get 16px text on mobile. Anything smaller makes iOS zoom the page on focus, which then breaks the layout underneath.
- Verify with real device screenshots, not a responsive browser window alone.

### 4.6 Disclaimer where the advice is

- The diagnosis report already carried a footer paragraph before this phase (`src/app/diagnose/[id]/page.tsx:371`). The landing page carries one line. What was missing is the assistant conversation page, which gives safety advice with no note at all.
- Add the same compact line to the conversation page. Keep it small and at the bottom of the content. No warning card, no repeated badge, nothing that reads like a lawyer's page.

### 4.7 Feedback channel

- New table `public.feedback` (migration 0004): `id`, `user_id` (references `auth.users` on delete cascade), `page` (short text), `message` (text, 10 to 2000 characters), `created_at`.
- RLS: insert only for your own rows, read only for your own rows. You read everything from the Supabase table editor.
- A compact feedback form sits in the dashboard footer and at the bottom of a report. One textarea, one button. No email field, no categories, no rating.
- Alternative if you prefer zero new tables: a `mailto:` link. Rejected as the default because it is unreliable on phones and it puts feedback outside the app.

---

## 5. Files to create or change

| File | Change |
|---|---|
| `supabase/migrations/0004_hardening.sql` | `feedback` table, `ai_month_spend()` function, hourly-count helper if needed |
| `src/lib/limits.ts` (new) | Pure functions: hourly and daily windows, budget comparison, single place every cap is defined |
| `src/app/diagnose/actions.ts` | Add hourly and budget checks before `runDiagnosis` |
| `src/app/diagnose/assistant-actions.ts` | Same, at both AI entry points |
| `src/lib/diagnosis/types.ts` | Add `budget_exhausted` to `FallbackReason` |
| `src/app/diagnose/display.ts` | Label for the new reason |
| `src/app/error.tsx`, `src/app/global-error.tsx`, `src/app/not-found.tsx` | New failure pages, token styled |
| `src/components/app-tab-bar.tsx` (new) | Bottom navigation below `lg` |
| `src/components/app-shell.tsx` | Render the tab bar, add bottom padding to `<main>` |
| `src/components/feedback-form.tsx` (new) | Feedback form plus its server action |
| `src/app/feedback/actions.ts` (new) | Validated insert |
| `src/app/diagnose/[id]/page.tsx`, `.../assistant/page.tsx`, `src/components/parts-section.tsx` | Disclaimer line |
| `scripts/mechmon/monitor.py`, `docker-compose.yml`, `README.md` (new) | The three checks, ntfy alerting, and the container definition, deployed to `/containers/mechmon` on the docker VM |
| `docs/ROADMAP.md` | Phase 6 marked done, Phases 7 to 9 added |

---

## 6. Edge cases to handle

- Two simultaneous AI requests both pass the budget check: allowed, one extra call.
- Rolling windows stay rolling (24 hours, 1 hour, 30 days), never midnight-reset, so behavior does not depend on timezone.
- Rules fallback must stay visibly honest: the report already records `result_source = 'rules'`; nothing in the UI may imply an AI produced it.
- An error boundary must not print `error.message` to the user. Digest only in the server log.
- The bottom bar must not overlap the parts chips, the retry button on a report, or the mobile keyboard.
- A monitor that only checks HTTP 200 will report healthy during a paused database. The 540 check is mandatory, not optional.
- Feedback rows must never be readable by other users, and must survive a deleted account only if you want them to. Default: cascade delete.
- If `AI_MONTHLY_CAP_USD` is unset or unparseable, the app must fall back to the default, never to unlimited.

---

## 7. Verification plan (before anything is called done)

1. Gates: `npx vitest run`, `npm run lint`, `npm run build` all pass.
2. Failure drill 1, budget: deploy a preview with `AI_MONTHLY_CAP_USD=0`, run a diagnosis, confirm the report renders from rules and the source says rules with the `budget_exhausted` reason recorded.
3. Failure drill 2, error page: throw deliberately in a preview route, confirm the friendly page appears with a retry button and no stack trace.
4. Failure drill 3, alert: point `scripts/monitor.mjs` at a known-bad host, confirm exactly one ntfy push arrives naming the failed check, then point it back and confirm silence.
5. Mobile: screenshots at 375x667 and 414x896 of dashboard, report, conversation, and parts. Tapping every tab target must land on the right page with no overlap.
6. Live: push, run `npm run reset:owner`, then sign in and repeat the parts check on the real site.
7. Confirm the production spend number matches the OpenRouter usage page for the same period, within a few cents.

---

## 8. Test plan (new tests, intent first)

- `src/lib/__tests__/limits.test.ts`: window math for hour and day, budget comparison at boundary values, unset or garbage env values defaulting safely.
- `src/lib/diagnosis/__tests__/types.test.ts` (extend): `budget_exhausted` is a valid reason and has a label.
- `src/app/diagnose/__tests__/actions.test.ts` (new, fake client): hourly ceiling blocks the 9th call and allows the 8th; budget at cap forces `aiAllowed: false`.
- `src/app/feedback/__tests__/validate.test.ts`: message length bounds, empty message rejected, page tag is one of the known set.
- `src/components/__tests__/tab-bar.test.ts`: exactly four destinations, all four routes resolve, hidden at `lg`.
- Design gates pick up every new component automatically through `design-rules.test.ts`.

---

## 9. Owner decisions (answered Dec 10, 2026)

1. **Monthly AI cap: $15, no fallback.** When the cap is hit, the diagnosis is refused outright with an honest message ("MechMate's AI budget is used up for this month, contact the owner") rather than quietly serving rules-engine output. The rules engine stays in the codebase for other paths, it is just not used as a budget fallback. Consequence accepted by the owner: a user at the cap gets no report, only the message.
2. **Monitor home: its own docker service on the existing docker VM** (Proxmox VM 101, `/containers/mechmon`), with alerts over ntfy. A brand-new LXC was the first choice but Proxmox cannot run commands inside an LXC without shell access, and the guest agent works only on VMs, so a container on the VM that already has working remote management was the reliable option. Same three checks as section 4.4.
3. **Feedback: in-app form saved to a `feedback` table.**
4. **Signup: email confirmation required before launch.**
5. **Mobile navigation: bottom tab bar below `lg`, rail on desktop.**

---

## 10. Build order once approved

1. Migration 0004 plus `src/lib/limits.ts` and its tests.
2. Wire the checks into the two action files. (No new fallback reason was needed: the budget refuses outright, and the assistant reuses the existing `credits_exhausted` message.)
3. Error boundaries.
4. Bottom tab bar and the mobile pass.
5. Disclaimer and feedback.
6. Monitor script, cron wiring, and the three failure drills.
7. Push, wipe, verify live, update roadmap.

---

## 11. Build status (2026-12-10)

Shipped to `main`:

- `src/lib/limits.ts` with 8 new unit tests, plus the budget refusal and hourly ceilings wired into the diagnosis action and both assistant actions.
- Error boundaries (`error.tsx`, `global-error.tsx`, root `not-found.tsx`). The 404 was verified live with curl. The error boundary was exercised with a deliberate throw in a local production build and read in a real browser: it rendered the friendly copy with a retry button, status 500, no stack trace. `global-error.tsx` is build-verified only.
- Phone tab bar below `lg`, desktop rail kept, all form inputs at 16px on phones so iOS does not zoom.
- `supabase/migrations/0004_hardening.sql` (feedback table, `ai_month_spend()`), the feedback form on the dashboard and the report, and the conversation disclaimer.
- Signup now lands on a "check your email" page when confirmation is pending, and a bad confirmation link reports the reason instead of bouncing silently.
- `mechmon` running on the docker VM, three checks green, failure drill verified with a real ntfy push.

Owner actions still outstanding:

1. Run `supabase/migrations/0004_hardening.sql` in the Supabase SQL editor. Until then the feedback form errors and the budget guard stays inactive (it fails open by design).
2. Supabase dashboard, Authentication, Sign In / Providers, Email: turn **Confirm email** on. The app now has the page for it.
3. Check the phone layout on a real device (dashboard, report, conversation, parts).

Deferred on purpose: daily spend push (section 4.4), Sentry, CAPTCHA, and the Phase 7 to 9 features.