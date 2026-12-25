# Mobile Child View Guide — Handoff to Expo Project

This explains everything the mobile app needs to rebuild the child profiles / child view
experience. It pairs with `docs/mobile-canvas-guide.md` (Profiles canvas),
`docs/mobile-banking-guide.md` (Banking), and `PROFILE_ISOLATION.md` (profile rules).
All source files referenced live in this repository, so the mobile team can pull them
directly from the GitHub repo.

---

## 1. The big picture

A child profile lives in its own table (`child_profiles`), separate from the adult
`profiles` table. There are two ways the child experience appears:

1. **A parent opens the child's view** (parent-selected) — the parent picks the child from
   the profile tab bar, and the app shows the child's world while staying logged in as
   the parent.
2. **A child signs in themselves** (direct) — the child logs in with a username + 4-digit
   PIN and lands on the kid dashboard, a simplified, chromeless screen with no sidebar.

The kid-facing screen is `src/components/children/BeginnerProfileView.jsx` (rendered by
`src/components/dashboard/ChildDashboard.jsx`). The parent's child-management screens
(tasks, goals, activity, settings for a specific child) live at
`/Contacts/family/{childProfileId}` in `src/pages/ConnectionDetail.jsx`.

---

## 2. Files to share with the mobile project

All paths relative to `src/`:

### API layer (must port, these are the data contracts)
- `api/childProfiles.js` — child profile CRUD, PIN hashing/verification, login attempts,
  account lockout, avatar uploads, consent records.
- `api/tasks.js` — task definitions, assignments, approvals, star awarding.
- `api/rewards.js` — goals, redemptions, cash-ins, spend tracking.
- `api/taskCompletions.js` — completion submissions, approval, star balance reads.
- `api/trips.js` — "Trip Stars" (a second, parallel star ledger per child per trip).

### Components (reference for behavior + visuals)
- `components/children/BeginnerProfileView.jsx` — the kid screen (the big one).
- `components/children/TaskCard.jsx`, `TaskDialog.jsx`, `TasksTab.jsx` — task cards,
  parent task editor, parent tasks tab.
- `components/children/RewardCard.jsx`, `RewardDialog.jsx`, `RewardsTab.jsx` — goals.
- `components/children/ActivityTab.jsx` — merged activity feed.
- `components/children/SettingsTab.jsx` — parent child-settings form (30 KB, includes
  PIN set/reset, avatar picker, spending limits, delete profile).
- `components/children/CashInStarsDialog.jsx`, `AwardStarsDialog.jsx`,
  `SpendStarsDialog.jsx`, `TripStarsCelebration.jsx` — money interactions.
- `components/children/ChildLogin.jsx`, `PinVerificationDialog.jsx`,
  `PINManagementDialog.jsx`, `ChildProfileSelector.jsx` — sign-in + PIN flows.
- `components/children/ChildHeader.jsx`, `SimpleProfileHeader.jsx` — headers.
- `components/dashboard/ChildDashboard.jsx` — wrapper that decides which child screen to show.

### Contexts
- `contexts/ProfileContext.jsx` — `selectChildAsParent`, `exitChildView`,
  `viewingChildProfile`, `isPageAllowedForProfile`.

### Edge functions (server side, already deployed — do NOT rewrite)
- `supabase/functions/verify-child-pin` — compares PIN to stored hash.
- `supabase/functions/hash-child-pin` — hashes a PIN.
- `supabase/functions/create-child-user` — creates the child's auth account.
- `supabase/functions/get-child-data` — one-shot fetch of child + tasks + completions + rewards.

---

## 3. Data model

### Tables
- `child_profiles` — the child row itself. Key fields: `id`, `parent_profile_id`,
  `owned_by_profile_id`, `first_name`, `last_name`, `child_name`, `display_name`,
  `date_of_birth`, `gender`, `avatar_url`, `current_permission_level` (tier, int),
  `points_balance`, `cash_balance`, `stars_balance`, `stars_pending`,
  `daily_spending_limit`, `weekly_spending_limit`, `monthly_spending_limit`,
  `notes`, `username` (lowercase), `email`, `login_enabled`, `user_id` (auth user,
  null until `create-child-user` runs), `pin_hash`, `pin_plaintext`, `pin_last_changed`,
  `pin_length`, `failed_login_attempts`, `account_locked`, `last_login_at`,
  `family_role`, `is_active`.
- `parent_access_grants` — grants a co-owner access to a child
  (`parent_profile_id`, `child_profile_id`, `is_active`, `revoked_at`).
- `child_achievements`, `child_login_audit_log`, `parental_consent_records`.
- Storage bucket `child-avatars` — path `{parentProfileId}/{timestamp}.{ext}`.
- `profiles`, `profile_memberships`, `profile_tabs` — same as adult profiles (see canvas guide).

### The dual-ID system (most important concept)
- `child_profiles.id` — the real row ID. Used for tasks, rewards, completions, PIN, etc.
- `child_profiles.owned_by_profile_id` — set equal to `parent_profile_id` at creation.
  On the client, this is what shows up as the profile's "id".
- `profile.child_profile_id` — a **client-side alias**, not a database column. When the
  app builds a profile object from a child row, it looks like:
  `{ id: child.owned_by_profile_id, child_profile_id: child.id, is_child_profile: true, profile_type: 'child', ... }`
- **Rule:** profile-level things (tabs, navigation, profile list) use `profile.id`;
  child-data queries (tasks, rewards, completions) use `child_profile_id`. Mixing them up
  silently returns empty lists.
- `is_child_profile` is also client-side only, used for navigation gating and icon rendering.

### The tier system
Stored as `current_permission_level` on `child_profiles`:
- **1 = Basic access**
- **2 = Goals**
- **3 = Money**

Displayed in the profile picker as `Tier {n} ({name}) - Age {age}`. Important reality
check: the web child UI does **not** currently branch on tier — `ChildDashboard` always
renders `BeginnerProfileView` regardless of tier. The field is stored and shown but not
yet enforced. Mobile should store and display it the same way, and not invent gating yet.

---

## 4. Child sign-in (username + PIN)

Web flow (from `ChildLogin.jsx`, reached via a "Kid Sign In" toggle on the parent login page):

1. Child enters **username + PIN**. Look up `child_profiles` by
   `username = username.toLowerCase()`.
2. Reject if the row has no `user_id` yet ("account has not been set up yet").
3. Call edge function `verify-child-pin` with `{ pin, pinHash }` → `{ matches }`.
   Hashing is plain SHA-256 (not bcrypt) done in the edge function.
4. On success, **sign in to Supabase Auth with a synthetic email**:
   `child_{childProfileId}@firstsavvy.internal`, password = the PIN. This creates a real
   Supabase JWT session — there is no separate token scheme. Mobile must replicate
   `signIn(childEmail, pin)` exactly.
5. First-ever login shows a privacy notice dialog, then navigates to the dashboard.
6. Login attempts are logged to `child_login_audit_log`.

### Lockout rules (client-enforced)
- `verifyChildPinForParent` checks `is_active`, `login_enabled`, `!account_locked`,
  `pin_hash` present, before even checking the PIN.
- Wrong PIN increments `failed_login_attempts`. At **5 failed attempts** the account is
  locked (`account_locked = true`). Parents unlock via `unlockChildAccount`.
- Successful login resets `failed_login_attempts` and sets `last_login_at`.
- Note for mobile: the web has an off-by-one display bug in "attempts remaining"
  (it reads a stale count). Reproduce the *behavior* (5 strikes → locked), not the bug.

### Parent-side PIN entry
`PinVerificationDialog` is also used when a parent picks a child profile from the
`ChildProfileSelector` — the parent types the child's PIN to enter the child's view.
`PINManagementDialog` is how a parent sets or changes a PIN (enter + confirm + optional
random generator).

---

## 5. Parent entering / leaving the child view

Handled in `ProfileContext.jsx`:

- **`selectChildAsParent(childProfile)`** — sets `viewingChildProfile` =
  `{ childProfileId, profileId, childName, display_name, loginType: 'parent-selected' }`
  and overwrites `activeProfile` with the child profile. Does NOT touch `profile_tabs`
  (child profiles are skipped in tab persistence) and does not write to the DB.
  `ChildProfileSelector` also mirrors this into `sessionStorage['viewingChildProfile']`.
- **`exitChildView()`** — clears `viewingChildProfile` and session storage. Note: it does
  NOT restore `activeProfile` by itself — callers follow it with `switchProfile(parent)`
  to restore the parent context and navigate back to the parent's saved path.
- **`viewingChildProfile.loginType`** distinguishes `'parent-selected'` (parent browsing)
  from `'direct'` (the child themselves is logged in, detected when
  `child_profiles.user_id === user.id`). Mobile should keep this distinction — it decides
  whether the child screen shows management controls.
- **Where this lands:** `ChildDashboard` redirects parent-selected views to the child's
  management page (`/Contacts/family/{childProfileId}`); direct-login children get the
  kid screen `BeginnerProfileView`.

---

## 6. What the child actually sees and does

### Design direction (BeginnerProfileView)
- Light sky/blue gradient page background, single centered column.
- **Amber** star-balance pill (big white star, big number, animated counter, small rose
  gift pip for cash-in). Active tab pill = blue. Badges = amber.
- Celebration animation when stars are awarded (floating "+N stars").
- Loading state: "Loading your adventure..." with a spinning star.
- Note: an older purple color scheme was deliberately removed during the last mobile sync
  (see `.claude/mobile-sync.md`) — do not reintroduce purple here.

### Tabs
Three tabs, all child-friendly: **Tasks** (Trophy icon), **Rewards/Goals** (Gift),
**Activity**. Tasks sorted with locked ones last; rewards split into available vs
"Redeemed" section.

### What the child can do
- **Complete a task** — opens a dialog with an optional note, "Submit for Approval".
- **Redeem a goal** — only if the child has enough stars; goes through RPC `redeem_reward`.
- **Cash in stars** — open CashInStarsDialog to "spend" stars at the store (creates a
  pending redemption the parent approves).
- **Claim trip stars** — if a family trip has unclaimed stars.
- **View activity** — read-only feed (child view hides all approve/reject buttons).

### Task locking (client-side logic, must match exactly)
A task is locked based on the child's last non-rejected completion and the task's `frequency`:
- `daily` → locked until the next local midnight
- `weekly` → locked for 7 days from submission
- `one_time` → locked while the last completion is pending or approved
- `always_available` → never locked
Rejected completions never lock. Lock windows are computed locally from `submitted_at` —
mobile must match this or tasks will appear locked/unlocked differently than web.

### Trip Stars (parallel star ledger)
`trip_star_awards` is a **second** star source. A child's spendable stars for cash-ins =
`stars_balance` + sum of unbanked trip awards (`banked_at IS NULL`). When spending,
normal stars go first, then trip awards are banked oldest-first, and any surplus is
refunded to `stars_balance`. There's a "Trip is over — Mark Complete" action for parents.

---

## 7. Star economy — exact rules

### Field names (must match)
- Balances on `child_profiles`: `stars_balance`, `stars_pending` (plus legacy
  `points_balance`, `cash_balance` — secondary, do not remove).
- Task fields: `star_reward`, `requires_approval`, `reset_mode`
  (`'instant'` | `'daily'` | `'weekly'`), `repeatable` (bool), `frequency`
  (`'always_available'` | `'daily'` | `'weekly'` | `'one_time'`).
- Completion fields: `status` (`pending`/`approved`/`rejected`), `stars_earned`, `note`,
  `submission_notes` (⚠️ web writes BOTH `note` and `submission_notes` — keep doing that),
  `submitted_at`, `reviewed_at`, `reviewed_by`.

### Flows
1. **Child submits task** → `taskCompletionsAPI.submitCompletion` inserts a
   `task_completions` row (`status: 'pending'`, `stars_earned = task.star_reward`) and
   bumps `stars_pending` by that amount.
2. **Parent approves or rejects** → must use RPCs
   `approve_task_completion(p_completion_id, p_review_notes)` /
   `reject_task_completion(...)` — approval is what actually moves stars from
   `stars_pending` to `stars_balance`. Do NOT reimplement this math client-side; call the
   same RPCs so both apps stay consistent.
3. **Redeem a goal** → use RPC `redeem_reward(p_reward_id, p_child_profile_id)`. Web also
   has an older non-RPC path (`rewards.js redeemReward`) that's still around — mobile
   should prefer the RPC.
4. **Direct star award** (parent "Award Stars" button) — currently a client-side write
   that adds to `stars_balance` and inserts an `approved` completion row with
   `task_id: null` (shows as "Direct star award" in activity).

### Parent-side task/goal management
- Tasks tab: weekly view of completions, inline Approve/Reject on pending rows,
  "Award Stars" dialog, "Manage Tasks" sheet for creating/editing tasks, multi-child
  assignment via `task_assignments`.
- Rewards tab: add/edit/delete goals, claim on the child's behalf.
- Activity tab: merged feed from `task_completions` + `reward_redemptions` +
  `trip_star_awards`, color-coded by type (pending = amber "Needs Review", cash-in
  pending = rose, approved = green, rejected = red, stars awarded = yellow,
  goal claimed = blue, spent = rose, trip stars = sky). Reviewer names come from RPC
  `get_reviewer_names`. Child view hides the action buttons.

### Two ways tasks link to children (know this!)
- **New way:** `task_assignments` junction table (`task_id`, `child_profile_id`, unique
  pair, `is_active`). Web UI uses this.
- **Legacy:** `tasks.assigned_to_child_id` column. The `get-child-data` edge function
  still filters on this. The two can disagree.
- Mobile: prefer `task_assignments` for anything new, but be aware `get-child-data`
  returns the legacy view.

---

## 8. What a child can and cannot access

- **Signed-in child:** can ONLY reach `/dashboard` (kid view). Every other page shows
  "Access Restricted" and redirects. The layout for a logged-in child is completely
  chromeless — no sidebar, just a simple header with a Log Out button.
- **Parent viewing a child:** full sidebar shows, but every nav item except Dashboard is
  disabled (Banking, Budgeting, Calendar, etc.), with a tooltip "Switch to your profile to
  access {name}".
- Mobile equivalent: a signed-in child account should land directly on the kid screen with
  no parent navigation at all; a parent in child-view mode should see the kid screen plus a
  clear way to exit back to their own profile.

---

## 9. Age handling

There is no stored age. Age is always computed from `date_of_birth`
(`differenceInYears(today, dob)`). Displayed in the profile picker ("Tier N (name) - Age X"),
child creation previews, Profiles page cards. Handle a missing/null `date_of_birth`
gracefully (web sorts children with no DOB last in the profile list).

---

## 10. Gotchas and fragility (read this twice)

1. **PIN is the auth password** and is also stored in `pin_plaintext` in the database
   (used by `create-child-user` to create the auth account). The PIN hash is plain SHA-256
   computed in an edge function with no rate limiting. Mobile must keep the exact same
   synthetic-email format and sign-in mechanics or children won't be able to log in.
2. **Dual IDs** — `id` vs `owned_by_profile_id` vs client alias `child_profile_id`.
   Getting this wrong returns empty data, not an error.
3. **RPCs are the source of truth** for star movement
   (`approve_task_completion`, `reject_task_completion`, `redeem_reward`). Their SQL is
   not in this repo's migration files (they live in the database itself) — call them,
   don't reimplement.
4. **Both `note` and `submission_notes`** get written on submission — keep writing both.
5. **Lock windows are client-computed** from `submitted_at` — match the web logic
   (local midnight for daily, +7 days for weekly, etc.).
6. **Lockout state is client-managed** on the row (5 failed attempts → `account_locked`).
7. **Trip stars** are a second ledger; cash-ins draw from both.
8. **Tiers are stored but not enforced** — don't gate features on tier yet.
9. **Realtime:** the web child view refreshes itself via Supabase realtime on
   `task_completions` (insert/update) and `child_profiles` (update) filtered to this
   child. Mobile should subscribe to the same channels (or poll) for parity.

---

## 11. Suggested build order for mobile

1. Data layer: port `childProfiles.js`, `tasks.js`, `rewards.js`, `taskCompletions.js`,
   `trips.js` (with the RPC names unchanged).
2. Parent side: child profile list on Profiles canvas (already covered by the canvas
   guide), then the per-child management screens (tasks, goals, activity, settings) —
   these are bottom-sheet/list patterns on mobile, not desktop tables.
3. PIN flows: PINManagementDialog equivalent for parents, then child sign-in.
4. Kid screen: BeginnerProfileView equivalent (tabs + star balance + task cards), using
   the native Plaid-style native patterns (bottom sheets instead of dialogs).
5. Realtime subscription for the child screen.
6. Direct child login (chromeless mode) last — it's a separate navigation branch.
