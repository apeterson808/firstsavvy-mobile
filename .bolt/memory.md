# Project memory

## Product intent & audience

- Family finance/chores app: parents manage kids, tasks, and rewards; kids earn and spend via transactions.
- Two user roles: parent (admin/dashboard) and child (limited view).
- Live Supabase backend in use; accounts, login, approval flows, and reset logic are functional.
- Expo mobile app is a companion to an existing web app built in a separate Bolt project; both share the same Supabase backend, but project files and screens are separate.
- User's goal: give this project full context of the web app source rather than recreate behavior from screenshots; awaiting the source files.

## Brand personality & voice

- Family-friendly, approachable, kid-safe tone.
- Parent-facing screens clear and administrative; child-facing screens playful and simple.

## Visual design & UX direction

- Expo (React Native); mobile layout is the priority, desktop only where it fits larger screens.
- Screenshots are the reliable design source until source files are shared.
- **Dashboard design direction:** light, airy style replacing the prior dark navy dashboard.
  - Soft light blue-gray background; white rounded cards with subtle shadows and light borders.
  - Accents: bright sky-blue, teal, coral, pale blue.
  - Smaller text, compact spacing, rounded buttons, circular icons, narrow mobile proportions.
  - Section order: net worth card, spending/income summaries, recent activity, budget progress, goals & planning, household/family, calendar.
- **Card treatment inconsistency (user spotted):** Recent Transactions card has a clearly visible thin gray-blue outline (tighter corners) vs. the Net Worth card's floating-panel style (subtle shadow, larger radius, no obvious outline). Recommended direction: shared subtle outline + shadow on both, keeping the Net Worth card visually larger as the main feature; alternative is both floating. Not yet applied — pending user choice.
- **Net worth card (Wealthfront-inspired direction):**
  - Answers "how am I doing for retirement?" first, balance history second.
  - Age-based timeline from earliest real financial date to Age 90; Today placed by age via saved birth date (defaults to middle if missing); no flat zero lead-in.
  - Projection: contributions + growth before retirement; after retirement contributions stop, withdrawals rise with inflation, more conservative returns — curve peaks at retirement then declines, never below zero.
  - Single shared vertical scale across both halves; dashed Today line across full chart with labeled current net worth; even dollar gridlines; darker/thicker retirement-age marker; bottom labels flush to axis; touch scrub to reveal age/date/value.
  - Planned refinement: add one extra horizontal gridline on the Projected side at the projected value at the retirement-age marker, with dollar label at the right edge; remove the "Projected" text heading for now. Keep separate Actual/Projected scales, Today line as the only shared line, and projected shading.
  - Range pills removed from Net Worth view only; still shown on Spending, Money In/Out, Cash Balance tabs.
  - "Adjust plan" action opens retirement assumptions in a separate view; keep retirement projection inside Net Worth view, no separate retirement screen.
- **Bottom navigation:** white bar, compact height, distinct selected/unselected states; wired to existing screens (accounts, transactions, family members, rewards, dashboard).
- **Profiles canvas design (from screenshot):** node-based family canvas — white header with Savvy logo and "Profiles" title; grid/web view controls and Household Settings; dotted-background canvas; central household card for parents; connected child cards with photo, name, role label, star balance; pale blue connection lines; "Add Profile" node; zoom controls.
- **Profiles canvas interaction (decided):** automatic arrangement only — no manual dragging or position-saving on mobile.
  - Household center; children in balanced row below; other adults/invitations left; businesses above; Add Profile right.
  - Shared branch connections; dashed lines for invitations; ownership percentages visible.
  - One-finger panning, pinch-to-zoom, zoom controls, optional Rearrange button; layout recalculates only on family data changes.
  - Leave existing saved-position records untouched so the web app is unaffected.
- Open decision: whether the Profiles canvas replaces the Contacts/Kids bottom-nav screen or is a separate destination.

## Decisions, constraints & rationale

- Keep existing backend/auth/database and app logic; visual restyle must preserve all data wiring (balances, transactions, family members, stars, pending tasks, navigation, sign-out, Google sign-in).
- Approach: replicate reference designs closely first, then refine; user reviews in preview each iteration; reconnect visible data and verify navigation when applying designs. Use empty/setup messaging for cards lacking saved data.
- Fixed pre-existing type errors (child-screen scroll ref typing; missing local Deno declarations in a Supabase function) — type-only fixes.
- Deployed child-data Supabase function; registered as protected (signed-in access only).
- Auth model: parent sign-in via email/password plus Google OAuth; child login via username/PIN, kept separate. No credentials stored in memory or accepted via chat.
- Google OAuth configured on the shared Supabase project; "Continue with Google" on parent login screen only; session-based routing to dashboard. Cannot complete inside the Bolt embedded preview — test on the published site in a separate tab.
- Pending fix (plan mode, not applied): correct web sign-in redirect so Google returns to the app's real public login address instead of the preview frame; then verify mobile return path and success/cancel flows.
- Sharing web app context (agreed): attach/copy web app source files (secrets excluded) into this project; reuse existing Supabase profiles/memberships/invitations behavior instead of a second system; keep Contacts separate from financial profiles; keep the two Bolt projects separate (web stays source of truth; mobile receives matching screens). Profiles/workspace screens prioritized if full source is too large.
- Net worth chart rewrite completed (age-based timeline, two-phase projection, unified gridlines); typecheck and web build passed; chart-only, no database changes.

## Open questions & assumptions

- Assumed: dashboard design is the shared visual system for remaining screens; unknown whether other screens get their own designs or inherit dashboard components.
- Unknown: whether child-facing designs differ significantly in navigation structure.
- Awaiting user decision: card treatment — shared subtle outline+shadow vs. both floating (from Transactions vs. Net Worth card comparison).
- Awaiting user decision: Profiles canvas as replacement for Contacts/Kids tab vs. separate screen (blocking build).
- Net worth card: retirement data sources/assumptions not fully defined — confirm where projected-at-retirement, target, and plan-status values come from (existing backend data vs. new calculation); current projection uses client-side assumptions.
- Birth date must be saved in settings for age-based Today placement; otherwise Today defaults to chart middle — may need a prompt/fallback UX.
- Awaiting designs/screenshots or source for accounts, transactions, rewards, kids, and child view; also for Profiles invitation/co-owner/settings and empty states.
- Awaiting web app source files (secrets excluded) so Profiles/workspace behavior can be ported accurately.
- Open: confirm Google sign-in works on the published site; if not, apply the pending redirect fix and verify mobile flow.
- Open: whether the removed "Projected" heading returns later or is dropped permanently; confirm final chart label set after user reviews the new retirement-value line.