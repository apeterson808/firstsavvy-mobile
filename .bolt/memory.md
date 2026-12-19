# Project memory

## Product intent & audience

- Family finance/chores app: parents manage kids, tasks, and rewards; kids earn and spend via transactions.
- Two user roles: parent (admin/dashboard) and child (limited view).
- Live database (Supabase) in use; accounts, login, approval flows, and reset logic are functional.
- Expo mobile app is a companion to an existing web app built in a separate Bolt project; both share the same Supabase backend, but project files and screens are separate.

## Brand personality & voice

- Family-friendly, approachable, kid-safe tone.
- Parent-facing screens clear and administrative; child-facing screens playful and simple.

## Visual design & UX direction

- Expo (React Native); mobile layout is the priority, desktop only where it fits larger screens.
- Design references come from user-provided screenshots (Figma canvas couldn't be parsed; screens from the companion web app also aren't visible from this project — screenshots are the reliable source).
- **Dashboard design direction (from screenshot):** light, airy style replacing the prior dark navy dashboard.
  - Soft light blue-gray background; white rounded cards with subtle shadows and light borders.
  - Accents: bright sky-blue, teal, coral, pale blue.
  - Smaller text, compact spacing, rounded buttons, circular icons, narrow mobile proportions.
  - Section order: net worth card (line chart + time-range controls), spending/income summaries, recent activity, budget progress, goals & planning, household/family, calendar.
- **Bottom navigation:** white bar, compact height, distinct selected/unselected states; wired to existing screens (accounts, transactions, family members, rewards, dashboard).
- Mobile match first; desktop adaptation only after mobile matches.
- **Profiles page:** user wants a page from the companion web app's Profiles screen used as a design reference; awaiting a screenshot or link since it can't be accessed from this project.

## Decisions, constraints & rationale

- Keep existing backend/auth/database and app logic; visual restyle must preserve all data wiring (balances, transactions, family members, stars, pending tasks, navigation, sign-out, Google sign-in).
- Agreed approach: replicate reference designs closely first, then refine. User reviews in preview each iteration; reconnect visible data and verify navigation when applying designs. Use empty/setup messaging for cards lacking saved data.
- Fixed pre-existing type errors (child-screen scroll ref typing; missing local Deno declarations in a Supabase function) — type-only fixes.
- Deployed child-data Supabase function; registered as protected (signed-in access only).
- Auth model: parent sign-in via email/password plus Google OAuth; child login via username/PIN, kept separate. No credentials/PINs stored in memory.
- Google OAuth configured on the shared Supabase project; no Supabase-side setup needed. "Continue with Google" on parent login screen only; session-based routing to dashboard.
- **Google sign-in limitation:** OAuth cannot complete inside the Bolt embedded preview ("Supabase refused to connect"); test on the published site in a separate tab.
- Pending fix (plan mode, not applied): correct web sign-in redirect so Google returns to the app's real public login address instead of the preview frame; then verify mobile return path and success/cancel flows.

## Open questions & assumptions

- Assumed: dashboard design is the shared visual system for remaining screens; unknown whether other screens get their own designs or inherit dashboard components.
- Unknown: whether child-facing designs differ significantly in navigation structure.
- Awaiting: screenshot/link for the web app's Profiles page, plus designs for accounts, transactions, rewards, kids, and child view.
- Open: confirm Google sign-in works on the published site; if not, apply the pending redirect fix (Plan → Build) and verify mobile flow.
- Open: which refinements to make after the initial close copy is approved.