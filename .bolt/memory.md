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
- Current UI is a working placeholder — user plans to replace visuals with designs from their developers' Figma file.
- Two Figma link types agreed: **frame links** (specific screen) for exact appearance, and a **prototype link** for overall flow/navigation (screen connections, taps, menus, parent vs child screens, states, pop-ups).
- Restyling happens screen-by-screen via Figma frame imports, preserving existing functionality/data wiring.
- Priority order agreed: parent dashboard (home) first to set colors/typography/layout, then accounts, transactions, rewards, kids, and child view.
- Prefer patterns that keep existing logic intact when applying new designs; avoid wholesale rebuilds.

## Decisions, constraints & rationale

- Keep the current project rather than starting fresh: backend, auth, database, and app logic represent significant working investment that designs don't replace.
- Iterative approach: one Figma frame per iteration, user reviews in preview and requests adjustments before the next screen.
- Figma frame links must point to a specific frame, not the whole file.
- Prototype link supplements frame links for navigation/flow context; non-obvious behaviors should be supplied as user notes.

## Open questions & assumptions

- Assumed: Figma designs cover the same screens already built (parent dashboard, accounts, transactions, rewards, kids, child view).
- Unknown: final brand colors, fonts, layout system — to be established from the first imported dashboard frame.
- Unknown: whether child-facing designs differ significantly from parent-facing ones in navigation structure.
- Awaiting: user to send the prototype link and first dashboard frame link.