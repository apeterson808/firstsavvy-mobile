# Project memory

## Product intent & audience

- Family finance/chores app: parents manage kids, tasks, and rewards; kids earn and spend via transactions.
- Two user roles: parent (admin/dashboard) and child (limited view).
- Live database (Supabase) in use; accounts, login, approval flows, and reset logic are functional.
- Expo mobile app is a companion to an existing web app sharing the same Supabase backend; no separate database or account system.

## Brand personality & voice

- Family-friendly, approachable, kid-safe tone.
- Parent-facing screens clear and administrative; child-facing screens playful and simple.

## Visual design & UX direction

- Expo (React Native); mobile layout is the priority, desktop only where it fits larger screens.
- Figma-driven restyle screen-by-screen; priority order: dashboard (in progress), then accounts, transactions, rewards, kids, child view.
- Figma canvas couldn't be read directly; user-provided screenshots are the reliable visual references. Bottom navigation node link (node-id=453-1618) exists but couldn't be parsed; screenshot covers it.
- **Dashboard design direction (from screenshot):** light, airy style replacing the prior dark navy dashboard.
  - Soft light blue-gray background; white rounded cards with subtle shadows and light borders.
  - Accents: bright sky-blue, teal, coral, pale blue.
  - Smaller text, compact spacing, rounded buttons, circular icons, narrow mobile proportions.
  - Top area: Savvy logo, profile controls, compact navigation.
  - Section order: net worth card (line chart + time-range controls), spending/income summaries, recent activity list, budget progress, goals & planning, household/family, calendar.
- **Bottom navigation (from screenshot):** white bar, compact height, icon style/spacing/labels per design, distinct selected/unselected states; wired to existing screens (accounts, transactions, family members, rewards, dashboard).
- Mobile match first; desktop adaptation only after mobile matches.

## Decisions, constraints & rationale

- Keep existing backend/auth/database and app logic; visual restyle must preserve all data wiring (balances, transactions, family members, stars, pending tasks, navigation, sign-out, Google sign-in).
- **Agreed approach:** replicate the Savvy design as closely as possible first (all screenshot sections plus bottom navigation), then edit/refine afterward. User reviews in preview each iteration; reconnect visible data to existing app state and verify navigation when applying designs. Use empty/setup messaging for cards lacking saved data.
- Fixed pre-existing type errors (child-screen scroll ref typing; missing local Deno declarations in a Supabase function) — type-only fixes.
- Deployed child-data Supabase function; registered as protected (signed-in access only).
- Auth model: parent sign-in via email/password plus Google OAuth; child login via username/PIN, kept separate. No credentials/PINs stored in memory.
- Google OAuth fully configured on the shared Supabase project; no Supabase-side setup needed.
- "Continue with Google" implemented on parent login screen only (kid login untouched); session-based routing to dashboard.
- **Google sign-in limitation (confirmed):** OAuth cannot complete inside the Bolt embedded preview ("Supabase refused to connect"). First test on the published site in a separate tab. Documented at https://support.bolt.new/bolt-cloud/database/authentication#google-authentication.
- Pending fix (plan mode, not applied): correct web sign-in redirect so Google returns to the app's real public login address instead of the preview frame; keep cancel/error messaging and session-based routing; then verify mobile return path and success/cancel flows.

## Open questions & assumptions

- Assumed: dashboard design is the shared visual system for remaining screens; unknown whether remaining screens get their own frames or inherit dashboard components.
- Unknown: whether child-facing designs differ significantly in navigation structure.
- Awaiting: frame links/screenshots for accounts, transactions, rewards, kids, and child view.
- Open: confirm Google sign-in works on the published site; if not, apply the pending redirect fix (switch Plan → Build) and verify mobile flow with an existing Google account.
- Open: which refinements to make after the initial close copy is approved.