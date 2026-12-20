# Project memory

## Product intent & audience

- Family finance/chores app: parents manage kids, tasks, and rewards; kids earn and spend via transactions.
- Two user roles: parent (admin/dashboard) and child (limited view).
- Live database (Supabase) in use; accounts, login, approval flows, and reset logic are functional.
- Expo mobile app is a companion to an existing web app built in a separate Bolt project; both share the same Supabase backend, but project files and screens are separate.
- User's goal: give this project full context of what was already built (web app source), rather than recreate behavior from screenshots; awaiting the source files.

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
  - Section order: net worth card (line chart + time-range controls), spending/income summaries, recent activity, budget progress, goals & planning, household/family, calendar.
- **Net worth card (new direction, inspired by Wealthfront):**
  - Graph should answer "how am I doing for retirement?" first, balance history second; ties net worth into retirement projections.
  - Solid line for actual history; dashed projection from a Today marker through retirement; retirement age marker; softer gray "needed"/target line; soft shaded area behind the forecast.
  - Compact summary: prominent current net worth + % change, then projected-at-retirement and target-at-retirement figures; plan status (on track / close / needs attention).
  - Top view tabs (Net Worth, Spending, Money In/Out, Cash Balance); history range controls (1Y/3Y/5Y/All) apply to history only — projection stays visible.
  - Touch/drag scrub to reveal age/date/value; few y-axis labels; "Adjust plan" action opens retirement assumptions (age, savings, spending, growth) in a separate view rather than cluttering the chart.
  - Keep retirement projection inside the Net Worth view; do not build a separate retirement screen yet.
- **Bottom navigation:** white bar, compact height, distinct selected/unselected states; wired to existing screens (accounts, transactions, family members, rewards, dashboard).
- **Profiles canvas design (from screenshot):** node-based family canvas, not a list view.
  - White header with Savvy logo and "Profiles" title; grid/web view controls and Household Settings.
  - Large dotted-background canvas; central household card for parents; connected child profile cards with photo, name, role label, and star balance; pale blue connection lines; "Add Profile" node; zoom controls.
- **Profiles canvas interaction (decided):** automatic arrangement only — manual card dragging and position-saving removed for mobile.
  - Layout: household center; children in balanced row below; other adults/invitations left; businesses above; Add Profile right.
  - Shared branch connections from household to children (and adults, businesses); dashed lines for invitations; ownership percentages visible.
  - Keep one-finger panning, pinch-to-zoom, zoom controls, optional Rearrange button; layout recalculates only when family data changes so it stays stable.
  - Leave existing saved-position records untouched so the web app is unaffected.
- Open decision: whether the Profiles canvas replaces the current Contacts/Kids bottom-nav screen or is a separate destination.

## Decisions, constraints & rationale

- Keep existing backend/auth/database and app logic; visual restyle must preserve all data wiring (balances, transactions, family members, stars, pending tasks, navigation, sign-out, Google sign-in).
- Agreed approach: replicate reference designs closely first, then refine; user reviews in preview each iteration; reconnect visible data and verify navigation when applying designs. Use empty/setup messaging for cards lacking saved data.
- Fixed pre-existing type errors (child-screen scroll ref typing; missing local Deno declarations in a Supabase function) — type-only fixes.
- Deployed child-data Supabase function; registered as protected (signed-in access only).
- Auth model: parent sign-in via email/password plus Google OAuth; child login via username/PIN, kept separate. No credentials stored in memory.
- Google OAuth configured on the shared Supabase project; "Continue with Google" on parent login screen only; session-based routing to dashboard.
- **Google sign-in limitation:** OAuth cannot complete inside the Bolt embedded preview ("Supabase refused to connect"); test on the published site in a separate tab.
- Pending fix (plan mode, not applied): correct web sign-in redirect so Google returns to the app's real public login address instead of the preview frame; then verify mobile return path and success/cancel flows.
- **Credentials handling (established with user):** never accept login info via chat, even if offered. To review private/companion-app content, prefer screenshots, recordings, sanitized source export, Bolt project sharing, or a temporary fake-data account.
- **Sharing web app context (agreed with user):** attach/copy web app source files (secrets excluded) into this project; reuse existing Supabase profiles/memberships/invitations behavior instead of building a second system; keep Contacts separate from financial profiles; keep the two Bolt projects separate (web stays source of truth for Profiles/workspace experience; mobile receives matching screens). Profiles/workspace screens prioritized if full source is too large.

## Open questions & assumptions

- Assumed: dashboard design is the shared visual system for remaining screens; unknown whether other screens get their own designs or inherit dashboard components.
- Unknown: whether child-facing designs differ significantly in navigation structure.
- Awaiting user decision: Profiles canvas as replacement for Contacts/Kids tab vs. separate screen (blocking build).
- Net worth card: retirement data sources/assumptions not yet defined — need to confirm where projected-at-retirement, target, and plan-status values come from (existing backend data vs. new calculation).
- Awaiting designs/screenshots or source for accounts, transactions, rewards, kids, and child view; also for Profiles invitation/co-owner/settings and empty states.
- Awaiting user to provide web app source files (secrets excluded) so Profiles/workspace behavior can be ported accurately.
- Open: confirm Google sign-in works on the published site; if not, apply the pending redirect fix (Plan → Build) and verify mobile flow.
- Open: which refinements to make after the initial close copy is approved.