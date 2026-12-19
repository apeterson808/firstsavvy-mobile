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

- Expo (React Native); mobile layout is the priority for design matching, with desktop arrangement only where it fits larger screens.
- Figma-driven restyling screen-by-screen; priority order: dashboard (in progress), then accounts, transactions, rewards, kids, child view.
- **Dashboard issue (user report):** the implemented dashboard doesn't match the provided Figma frame. The Figma canvas itself couldn't be read reliably, so earlier styling used partial visual references — colors/layout are only approximate. User wants the frame's exact design layout and colors.
- Rebuild approach agreed: match background, nav style, header, card arrangement, spacing, typography, icons, button colors, rounded corners, borders, shadows, and section order from the frame (especially the mobile version); desktop follows naturally.

## Decisions, constraints & rationale

- Keep existing backend/auth/database and app logic; no wholesale rebuilds. Visual restyle must preserve all data wiring (balances, transactions, family members, stars, pending tasks, navigation, sign-out, Google sign-in).
- Iterative approach: one design frame per iteration; user reviews in preview before next screen. Frame links for appearance plus prototype links for flows/taps/states. When applying designs, reconnect visible data to existing app state and verify navigation.
- User may need to provide a screenshot/exported image of the Figma frame since the canvas can't be read directly — that's the reliable visual reference going forward.
- Fixed pre-existing type errors (child-screen scroll ref typing; missing local Deno declarations in a Supabase function) — type-only fixes.
- Deployed child-data Supabase function; registered as protected (signed-in access only).
- Auth model: parent sign-in via email/password plus Google OAuth; child login via username/PIN, kept separate. No credentials/PINs stored in memory.
- Verified: Google OAuth provider fully configured on the shared Supabase project; real Google sign-ins exist there. No Supabase-side setup needed.
- Implemented: "Continue with Google" on parent login screen only (kid login untouched); white button with official Google logo, "or" divider, error display in existing red error area, session-based routing to dashboard.
- **Google sign-in limitation (confirmed via user report + screenshot):** OAuth cannot complete inside the Bolt embedded preview — Google blocks auth pages in embedded frames ("Supabase refused to connect"). First troubleshooting step: test on the published site in a separate browser tab. Documented at https://support.bolt.new/bolt-cloud/database/authentication#google-authentication.
- Pending fix (plan mode, not yet applied): correct web sign-in redirect so Google returns to the app's real public login address instead of loading inside the preview frame; keep cancel/error messaging and session-based dashboard routing; then verify mobile return path and both success/cancel flows.

## Open questions & assumptions

- Awaiting from user: screenshot/exported image of the full dashboard Figma frame (mobile version especially), and whether to match mobile only or mobile + desktop simultaneously.
- Assumed: dashboard design is the shared visual system for remaining screens; unknown whether remaining screens get their own frames or inherit dashboard components.
- Unknown: whether child-facing designs differ significantly in navigation structure.
- Awaiting: frame links for accounts, transactions, rewards, kids, and child view.
- Open: confirm Google sign-in works on the published site; if not, apply the pending redirect fix (requires switching from Plan to Build mode) and verify mobile flow with an existing Google account.
- Open: whether Figma frames can be read directly in future iterations or screenshots will be needed for each screen.