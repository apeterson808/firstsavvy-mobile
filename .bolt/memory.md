# Project memory

## Product intent & audience

- Family finance/chores app: parents manage kids, tasks, and rewards; kids earn and spend via transactions.
- Two user roles: parent (admin/dashboard) and child (limited view).
- Live Supabase backend in use; accounts, login, approval flows, and reset logic are functional.
- Expo mobile app is a companion to an existing web app built in a separate Bolt project; both share the same Supabase backend, but project files and screens are separate.
- App is centered on the household/family; user wants profile identity and switching to be prominent on the dashboard (calendar is lower priority).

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
  - Section order (per latest plan): header, compact family switcher with household name + avatars, net worth card, spending/income summaries, recent activity, budget progress, goals & planning, household/family, calendar (later).
- **Family switcher (planned, not yet built):** compact household section near top with household name ("The Petersons"), parent/household avatar first then child avatars, soft blue family background, lighter than the current large family panel. Selected profile gets stronger outline/larger avatar with name + role; household is default selection. Tapping a child opens their family view (tasks, rewards, approvals); does not silently switch financial context. "Add Family" as dashed final avatar; pending-task indicator badge on child avatars. Rejected alternatives: top-right profile button, dedicated Family tab, multi-household switcher.
- **Card treatment standard:** subtle outline + soft shadow is the app-wide standard for all normal cards (consistent border, shadow, radius). Exceptions: colored budget/progress cards, warning/status cards, empty-state panels, modal controls/form fields, Net Worth card (more spacious, same treatment). Other screens may still need the standard applied.
- **Net worth card (Wealthfront-inspired direction):**
  - Answers "how am I doing for retirement?" first, balance history second.
  - Age-based timeline from earliest real financial date to Age 90; Today placed by age via saved birth date (defaults to middle if missing).
  - Projection: contributions + growth before retirement; after retirement contributions stop, withdrawals rise with inflation, more conservative returns — curve peaks then declines, never below zero.
  - Single shared vertical scale; dashed Today line with labeled net worth; even dollar gridlines; darker retirement-age marker; touch scrub to reveal age/date/value.
  - Planned refinement: extra gridline at projected value at retirement-age marker with dollar label; "Projected" heading removed for now.
  - Range pills removed from Net Worth view only; still on Spending, Money In/Out, Cash Balance tabs.
  - "Adjust plan" opens retirement assumptions in a separate view; projection stays inside Net Worth view.
- **Bottom navigation:** white bar, compact height, distinct selected/unselected states; wired to existing screens.
- **Profiles canvas design:** node-based family canvas — white header with Savvy logo; dotted-background canvas; central household card for parents; connected child cards with photo, name, role, star balance; pale blue connection lines; "Add Profile" node; zoom controls. Automatic arrangement only (no manual dragging): household center, children in balanced row below, other adults/invitations left, businesses above, Add Profile right; dashed lines for invitations; ownership percentages visible. One-finger panning, pinch-to-zoom, optional Rearrange button; layout recalculates only on family data changes; saved-position records untouched so the web app is unaffected.

## Decisions, constraints & rationale

- Keep existing backend/auth/database and app logic; visual restyle must preserve all data wiring (balances, transactions, family members, stars, pending tasks, navigation, sign-out, Google sign-in).
- Approach: replicate reference designs closely first, then refine; user reviews in preview each iteration; reconnect data and verify navigation when applying designs. Use empty/setup messaging for cards lacking saved data.
- Fixed pre-existing type errors (child-screen scroll ref typing; missing local Deno declarations in a Supabase function) — type-only fixes.
- Deployed child-data Supabase function; registered as protected (signed-in access only).
- Auth model: parent sign-in via email/password plus Google OAuth; child login via username/PIN, kept separate. No credentials stored in memory or accepted via chat.
- Google OAuth configured on shared Supabase project; "Continue with Google" on parent login only; session-based routing to dashboard. Cannot be tested in Bolt embedded preview — test on published site in a separate tab.
- Pending fix (plan mode, not applied): correct web sign-in redirect so Google returns to the app's real public login address instead of the preview frame; then verify mobile return path and success/cancel flows.
- Sharing web app context (agreed): attach/copy web app source files (secrets excluded) into this project; reuse existing Supabase profiles/memberships/invitations behavior; keep Contacts separate from financial profiles; keep the two Bolt projects separate (web stays source of truth).
- Net worth chart rewrite completed; chart-only, no database changes. Card treatment applied to dashboard cards (typecheck, web build, diagnostics passed).
- Plan accepted (not yet built): family switcher section near top of dashboard, promoted above net worth card; Petersons household section stays as a larger family-management area lower down.

## Open questions & assumptions

- Assumed: dashboard design is the shared visual system for remaining screens; unknown whether other screens get their own designs.
- Unknown: whether child-facing designs differ significantly in navigation structure.
- Awaiting user decision: Profiles canvas as replacement for Contacts/Kids tab vs. separate screen (blocking build).
- Blocking decision before implementing the family switcher: does tapping a child avatar open their task-and-reward view, or change the dashboard's financial context?
- Net worth card: confirm sources of projected-at-retirement, target, and plan-status values (existing backend data vs. client-side calculation); current projection uses client-side assumptions.
- Birth date must be saved in settings for age-based Today placement; otherwise Today defaults to chart middle — may need prompt/fallback UX.
- Awaiting designs/source for accounts, transactions, rewards, kids, child view, and Profiles invitation/co-owner/settings/empty states.
- Awaiting web app source files (secrets excluded) so Profiles/workspace behavior can be ported accurately.
- Open: confirm Google sign-in works on the published site; if not, apply pending redirect fix and verify mobile flow.
- Open: whether the removed "Projected" heading returns later; confirm final chart label set after user reviews the retirement-value line.