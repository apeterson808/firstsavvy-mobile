# Project memory

## Product intent & audience

- Family finance/chores app: parents manage kids, tasks, and rewards; kids earn and spend via transactions.
- Two user roles: parent (admin/dashboard) and child (limited view).
- Live database in use; user accounts, login, approval flows, and reset logic are functional.

## Brand personality & voice

- Family-friendly, approachable, kid-safe tone (inferred from domain).
- Parent-facing screens should feel clear and administrative; child-facing screens playful and simple.

## Visual design & UX direction

- Framework: Expo (React Native).
- First real design received: Figma frame link for the parent dashboard ("First Savvy Ui" file, node 912-1672) — intended as the new parent home screen and visual foundation (colors, typography, layout, navigation styling) for the rest of the app.
- Design source is a developers' Figma file; restyling happens screen-by-screen via frame imports, preserving existing functionality/data wiring.
- Frame links (specific screen) for exact appearance; prototype link for overall flow/navigation (taps, menus, parent vs child screens, states, pop-ups).
- Priority order: parent dashboard (home) first, then accounts, transactions, rewards, kids, and child view.

## Decisions, constraints & rationale

- Keep the current project rather than starting fresh: backend, auth, database, and app logic represent significant working investment that designs don't replace.
- The dashboard frame replaces only the parent home screen's appearance — not the whole app; other screens stay untouched until their own frames arrive.
- Iterative approach: one Figma frame per iteration, user reviews in preview and requests adjustments before the next screen.
- When applying a new design, reconnect visible data to existing app state and verify buttons/navigation still work; avoid wholesale rebuilds.
- Figma frame links must point to a specific frame, not the whole file; non-obvious behaviors should be supplied as user notes.

## Open questions & assumptions

- Assumed: dashboard design establishes the shared visual system (colors, fonts, layout, menu/navigation style) to be reused across remaining screens.
- Unknown: whether remaining screens get their own frames or inherit the dashboard's components/styles.
- Unknown: whether child-facing designs differ significantly from parent-facing ones in navigation structure.
- Awaiting: prototype link and frame links for accounts, transactions, rewards, kids, and child view; user has not yet switched to Build mode for the dashboard implementation.