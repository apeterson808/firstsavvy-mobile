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

- Expo (React Native).
- Design system from parent dashboard frame: dark navy theme, blue navigation, branded header, rounded cards, family avatars, compact finance summaries.
- Restyling is screen-by-screen via Figma frame imports, preserving existing functionality/data wiring. Priority: dashboard ✅, then accounts, transactions, rewards, kids, child view.

## Decisions, constraints & rationale

- Keep existing backend/auth/database and app logic; no wholesale rebuilds.
- Iterative approach: one design frame per iteration; user reviews in preview before next screen. Frame links for appearance plus prototype links for flows/taps/states.
- When applying designs, reconnect visible data to existing app state and verify navigation.
- Fixed pre-existing type errors (child-screen scroll ref typing; missing local Deno declarations in a Supabase function) — type-only fixes.
- Deployed child-data Supabase function; registered as protected (signed-in access only).
- Auth model: parent sign-in via email/password plus Google OAuth; child login via username/PIN, kept separate. No credentials/PINs stored in memory.
- Verified: Google OAuth provider fully configured on the shared Supabase project; real Google sign-ins exist there. No Supabase-side setup needed.
- Implemented: "Continue with Google" button on parent login screen only (kid login untouched); white button with official Google logo below Sign In with "or" divider; session pickup routes to dashboard via existing session-based routing; errors surface in the existing red error area.
- **Google sign-in limitation (confirmed via user report + screenshot):** OAuth cannot complete inside the Bolt embedded preview — Google blocks auth pages in embedded frames ("Supabase refused to connect"). First troubleshooting step: test on the published site in a separate browser tab. Documented at https://support.bolt.new/bolt-cloud/database/authentication#google-authentication.
- Pending fix (plan mode, not yet applied): correct web sign-in redirect so Google returns to the app's real public login address instead of loading inside the preview frame; keep cancel/error messaging and session-based dashboard routing; then verify mobile return path and both success/cancel flows.

## Open questions & assumptions

- Assumed: dashboard design is the shared visual system for remaining screens; unknown whether remaining screens get their own frames or inherit dashboard components.
- Unknown: whether child-facing designs differ significantly in navigation structure.
- Awaiting: frame links for accounts, transactions, rewards, kids, and child view.
- Open: confirm Google sign-in works on the published site; if not, apply the pending redirect fix (requires switching from Plan to Build mode) and verify mobile flow with an existing Google account.