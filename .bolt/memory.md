# Project memory

## Product intent & audience

- Family finance/chores app: parents manage kids, tasks, and rewards; kids earn and spend via transactions.
- Two user roles: parent (admin/dashboard) and child (limited view).
- Live database (Supabase) in use; accounts, login, approval flows, and reset logic are functional.
- This Expo mobile app is a companion to an existing web app sharing the same Supabase backend; no separate database or account system is needed.

## Brand personality & voice

- Family-friendly, approachable, kid-safe tone.
- Parent-facing screens feel clear and administrative; child-facing screens playful and simple.

## Visual design & UX direction

- Framework: Expo (React Native).
- Savvy design system established via parent dashboard frame: dark navy theme, blue navigation, branded header, welcome area, rounded cards, family avatars, compact finance summaries (net worth card, income/spending summaries, accounts, recent activity, family progress).
- Restyling happens screen-by-screen via Figma frame imports, preserving existing functionality/data wiring.
- Frame links (specific node) for exact appearance; prototype link for flows/taps/states/pop-ups.
- Priority order: parent dashboard ✅, then accounts, transactions, rewards, kids, and child view.

## Decisions, constraints & rationale

- Keep the existing project: backend, auth, database, and app logic are significant working investment.
- Dashboard frame replaced only the parent home screen's appearance; other screens stay untouched until their frames arrive.
- Iterative approach: one frame per iteration, user reviews in preview before next screen.
- When applying designs, reconnect visible data to existing app state and verify buttons/navigation; no wholesale rebuilds.
- Figma canvas was not directly readable in-workspace; implemented from bundled visual references — screenshot may be needed to fine-tune spacing/visuals.
- Fixed pre-existing type errors outside dashboard to keep project green: child-screen scroll ref typing and missing local Deno declarations in a Supabase function (type-only fixes).
- Deployed the pending child-data Supabase function; registered it as a protected function (signed-in access only).
- Auth model: parent sign-in via email/password plus Google OAuth; child login uses username/PIN and stays separate. PINs/credentials are never stored in memory.
- **Verified (turn):** Google OAuth provider is fully configured and active on the shared Supabase project — real Google sign-ins exist (12 accounts, most recent Nov 16, team fusionsyncsolutions.com emails). No Supabase-side setup needed.
- **Verified:** this app currently has zero Google sign-in code; login screen only has parent email/password and kid username/PIN forms. Adding Google login is a purely app-side change.
- Preferred next step: add a "Continue with Google" button for parents on the login screen, reusing the existing provider config.

## Open questions & assumptions

- Assumed: dashboard design is the shared visual system for remaining screens.
- Unknown: whether remaining screens get their own frames or inherit dashboard components/styles.
- Unknown: whether child-facing designs differ significantly in navigation structure.
- Awaiting: frame links for accounts, transactions, rewards, kids, and child view.
- Open: exact details of the web app's Google sign-in return/redirect handling (redirect URLs, deep-link flow) needed to wire it into mobile — user asked to confirm before building; awaiting go-ahead to implement the login button.