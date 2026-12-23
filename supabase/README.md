# Supabase

SQL migrations for Echo's database go in `supabase/migrations/`. To apply one, paste it into Supabase Dashboard > SQL Editor and run it. Migrations are written to be safe to re-run.

## Migrations

For a new Supabase project, apply these migrations in order. For an existing project, check which migrations have already been applied before applying the remaining ones in order:

1. `20261005000000_initial_schema.sql`: tables, policies, functions and the seeded Echo+ plans (below).
2. `20261010000000_subscription_password_confirmation.sql` (US-24): `start_subscription()` only works on a session that signed in with a password in the last 5 minutes, so the password confirmation in the subscribe dialog can't be skipped by calling the function directly.
3. `20261011000000_subscription_management.sql` (US-26 to US-29): upgrade, switch to monthly, downgrade, cancel, subscribe again, automatic renewal and the `subscription_events` history table. The app needs this one: the account page reads the columns it adds.
4. `20261024000000_watchlist.sql` (US-36 to US-40): ensures the existing `watchlist` table and owner-only policies exist, and adds an index for each user's date-ordered collection in Cave. It preserves existing entries and does not create a second watchlist table.
5. `20261024010000_watchlist_echo_plus.sql`: requires Echo+ for all watchlist reads, additions and removals, in addition to ownership. Uses the existing `has_active_subscription()` entitlement rules; no subscription tables or functions are changed and no saved titles are deleted.
6. `20261024020000_viewing_status_echo_plus.sql` (US-41–US-44): requires Echo+ for all viewing-status operations, including reads and clears, and indexes each user's recently updated activity. Reuses the existing table, uniqueness constraint, timestamps and update trigger.
7. `20261024030000_echo_wave_ratings.sql` (US-45–US-48): requires Echo+ for every ratings operation, alongside existing ownership policies, and indexes the user's recently rated titles. Reuses the initial `ratings` table, 1–5 range constraint, unique key, timestamps and update trigger. Existing ratings are preserved.
8. `20261107000000_admin_role_guard.sql` (US-49): refuses role changes made through the API. See [Admins](#admins-us-49).
9. `20261108000000_plan_management.sql` (US-58 to US-60): plan availability, editable benefits and prices, the Free plan row and subscription price snapshots. The app needs this one. See [Plan management](#plan-management-us-58-to-us-60).
10. `20261109000000_content_management.sql` (US-50 to US-57): managed titles, seasons and episodes with admin edits and hidden status. See [Content management](#content-management-us-50-to-us-57).
11. `20261110000000_user_management.sql` (US-61 to US-65): account deactivation and the admin-only account functions. See [User management](#user-management-us-61-to-us-65).
12. `20261223000000_viewing_progress.sql`: movie and episode playback progress, owner-only Echo+ policies, and `save_viewing_progress()` so older writes cannot overwrite newer ones. Existing `viewing_status` rows are preserved.

### Echo Wave Ratings verification

After applying the migrations in the order above, verify Echo Wave Ratings as described below. No additional credentials, environment variables or subscription setup are needed.

Personal ratings remain integers from 1 to 5 in `ratings.rating`. TMDB's public rating fields are unchanged. Updating a rating uses the same user/movie-or-TV/TMDB-ID record; clearing deletes only that rating. Echo+ expiry hides personal ratings without deleting them. Recently/oldest rated sorting uses `updated_at`, so changing a rating counts as new rating activity. The existing public aggregate function still exposes only averages/counts, never individual ratings or owners.

Manually verify:

- Rate a movie and a TV show, update the score, clear it, then refresh and log out/in. Movies and shows with the same TMDB ID must retain separate ratings. Watchlist and Viewing Status must remain unchanged.
- In **Cave > My Ratings**, check personal wave scores, title search, all six sorts, empty/no-match states and editing/clearing from cards. A missing TMDB title must leave its rating clearable.
- Hover to preview; use Tab and arrow keys (Home/End also work) to move between levels, then Enter or Space to save. Check visible focus and reduced-motion behavior. A failed write must leave the saved score unchanged and display an error.
- Check Monthly/Annual access, cancellation through the paid period, expiry, resubscription restoring ratings, Free-user upgrade prompts and guest login redirects.
- With publishable-key clients authenticated as two different users, verify each can only read/change their own ratings. Free users must not read/write/delete personal ratings; invalid IDs, media types and out-of-range ratings must be rejected. Use authenticated clients for RLS checks: SQL Editor's privileged role bypasses these policies.

### Viewing Status verification

After applying the migrations in the order above, verify Viewing Status as described below. No additional environment variables or subscription setup are needed.

The UI's **Completed** label maps to the existing database value `completed`; **Watching** maps to `watching`. Clear status deletes only that user's `viewing_status` row, leaving Watchlist untouched. Opening the simulated viewer does not write a status; after one second of playback, progress tracking may mark the title Watching or Completed. Manual status changes still work. Rows remain stored after Echo+ expiry and become accessible again on resubscription. Existing TV episode/season fields are preserved when updating a title's status.

Manually verify movie and TV status changes on detail pages and Viewing Activity cards; the Viewing Status tab's All/Watching/Completed counts and search; direct Completed marking; clear without changing Watchlist; refresh/relogin persistence; Free/expired-account denial and two-account isolation. Using authenticated clients with the publishable key, also verify RLS denies Free users' reads/writes/clears and rejects another user's IDs. SQL Editor's privileged role bypasses these policies and is not a valid isolation test.

### Watchlist verification

Apply the watchlist migrations as part of the ordered setup above before verifying this feature. The Echo+ policy must be applied for database-level enforcement; application checks alone do not protect direct Supabase requests. No service-role key or subscription changes are required.

Watchlist entries store only a UUID, authenticated user ID, TMDB ID, media type and creation timestamp. Current poster/title/year metadata comes from TMDB using the existing public-metadata cache; private watchlist queries are request-specific and never placed in that cache. Search and sorting run only over the current user's loaded entries. Missing or temporarily unavailable TMDB metadata leaves a removable placeholder rather than hiding the saved entry.

After applying, verify manually:

- As an Echo Free user, verify Cave shows the Echo+ upgrade state and detail pages offer plans rather than save/remove actions. Direct watchlist reads must return no rows, inserts must fail RLS, and deletes must affect no rows. Repeat while signed out: Cave must invite sign-in.
- With Monthly or Annual Echo+, add a movie and TV show. Repeat the addition or click rapidly: each should appear once, with its original added date. Cancel: access continues until the paid period ends, then the collection becomes inaccessible. Resubscribe: saved entries must reappear. Expired and legacy immediately-cancelled subscriptions must not grant access; automatic renewals follow the existing subscription rules.
- Open **Cave** in the navigation. Check posters, title/year/type, detail links, partial and case-insensitive search, clear search, and all six sorts together with search. Empty lists and searches with no matches have different messages; unknown years sort last.
- Remove entries in Cave and on detail pages; navigate back, refresh, then log out and back in to verify persistence and saved state.
- Use a second account: the first account's collection must not appear. Log out: Cave must invite sign-in and detail pages must offer login to save.
- In a client authenticated as Echo+ user B (using the publishable key, never SQL Editor's privileged role), try selecting/deleting a known row owned by user A and inserting a row with A's `user_id`. Reads/deletes must affect no A rows; insertion must fail RLS. Updates must be denied. Anonymous clients must not read or write any rows. Run these checks against your Supabase project after applying the migrations.
- Simulate a failed database request: adding/removing must show an error without claiming success or hiding the item. A failed list load must show retry rather than an empty collection. A TMDB outage or deleted title must leave its entry removable.
- Account deletion must cascade to its watchlist entries (test with a disposable account).

Run `npm run lint`, `npx tsc --noEmit` and `npm run build` for local checks.

## Schema

Schema after applying all migrations:

| Table | Purpose | Who can access |
| --- | --- | --- |
| `profiles` | Name and role for each auth user (created automatically on sign-up) | Owner reads and updates `full_name` only; admins read all |
| `subscription_plans` | The Free plan and the Echo+ plans (Monthly and Annual) | Anyone reads active plans; admins update price, benefits and availability (after `20261108000000_plan_management.sql`) |
| `subscriptions` | Simulated Echo+ subscriptions | Owner reads; changes only via functions below |
| `watchlist` | Saved titles | Echo+ owner reads, adds, removes (after `20261024010000_watchlist_echo_plus.sql`) |
| `viewing_status` | Watching / Completed titles | Echo+ owner only after `20261024020000_viewing_status_echo_plus.sql` |
| `viewing_progress` | Playback position and completion for movies and individual episodes | Echo+ owner only after `20261223000000_viewing_progress.sql` |
| `ratings` | Personal 1–5 Echo Wave rating per title | Echo+ owner only after `20261024030000_echo_wave_ratings.sql`; public aggregates via `get_rating_summary` |

Database functions (call with `supabase.rpc(...)`):

- `start_subscription(p_plan_id, p_expected_price_cents)`: simulated subscribe (or subscribe again); dates are set server-side
- `upgrade_subscription(p_plan_id, p_expected_price_cents)`: monthly to annual, effective immediately
- `switch_subscription_plan(p_plan_id, p_expected_price_cents)`: annual to monthly, from the next renewal

These three refuse plans that are unavailable (`ES004`) or whose price differs from `p_expected_price_cents`, the price the member was shown (`ES005`).
- `cancel_subscription()` / `downgrade_subscription()`: turn off renewal; Echo+ ends when the current period does (the app only offers cancel)
- `resume_subscription()`: undo a pending switch, cancellation or downgrade
- `sync_my_subscription()`: apply any renewal or expiry that's due on the current user's subscription
- `has_active_subscription()`: whether the current user has Echo+
- `save_viewing_progress(...)`: upserts one movie or episode progress row and ignores a write older than the stored `client_updated_at`
- `get_rating_summary(p_tmdb_id, p_media_type)`: average rating and count, without exposing who rated
- `delete_own_account()`: deletes the current user and all their data
- `is_admin()`: whether the current user is an admin

To pass a name at sign-up, use `supabase.auth.signUp({ email, password, options: { data: { full_name } } })`.

### Admins (US-49)

`profiles.role` is `user` for everyone by default. Setting it to `admin` shows **Admin Panel** in the account menu and opens `/admin`; both are checked on the server through `is_admin()` on every request, so a change applies on the user's next page load. Users can't change roles: only `full_name` is granted for update, and `20261107000000_admin_role_guard.sql` refuses any role change made through the API. Run that migration in the SQL Editor once (safe to re-run).

To grant admin access:

1. **Authentication > Users**: find the user and copy their **User UID**.
2. **Table Editor > profiles**: find the row whose `id` is that UID (filter on `id` if needed).
3. Double-click the `role` cell, change `user` to `admin`, and save.

To remove it, set the same `role` cell back to `user`. Or in the SQL Editor:

```sql
update public.profiles set role = 'admin' where id = '<User UID>';  -- grant
update public.profiles set role = 'user'  where id = '<User UID>';  -- remove
```

### Plan management (US-58 to US-60)

Admins manage plans at `/admin/plans`. Include `20261108000000_plan_management.sql` in the ordered database setup above. It's safe to re-run.

What it changes:

- `subscription_plans` gets `is_available` (whether new members can choose a paid plan) and `is_free`, and a Free row (`echo-free`, named Echo) so all three plans and their benefits live in one table. The Free row must stay at $0, with no billing period, and available; only one can exist. Plan IDs are kept.
- `features` holds each plan's ordered benefits: 1 to 12, each trimmed, up to 120 characters, with no duplicates. They're display text only and never decide what a member can access. Echo+ benefits that still match the original seed are replaced with the three Echo+ benefits shown on the Plans page; edited ones are left alone.
- Prices stay in `price_cents` (integer cents, up to $999.99).
- Admins (`is_admin()`) can update only `price_cents`, `features` and `is_available`. Nobody can create or delete plans through the API, and the checks above apply to every update.
- `subscriptions` gets `price_cents`, the price the member pays, and `scheduled_price_cents`, the price captured when a switch to monthly is scheduled. Only the subscription functions set them; members can't.

Prices: a new subscription, a resubscription or an upgrade captures the plan's current price, and renewals charge that captured price. A scheduled switch captures the new plan's price when it's scheduled. Changing a plan's price only affects members who subscribe, upgrade or switch afterwards.

Availability: an unavailable plan stays on the Plans page, labelled unavailable, but no one can subscribe, upgrade or switch to it. Its existing subscribers keep it, renew on it at their price and can still cancel. A switch scheduled before the plan was disabled still happens at the next renewal.

Existing subscriptions: the migration copies each active subscription's price from its latest recorded charge on its current plan (`subscription_events`). When there's no such record, `price_cents` stays empty rather than guessed: the app shows the plan's current price, and the next renewal charges it and records it. The app had no way to change plan prices before this migration, so unless a price was edited directly in the database, that's what those members were paying. To see which rows have no recorded price before or after applying:

```sql
select s.id, s.user_id, p.name, p.price_cents as plan_price
from public.subscriptions s
join public.subscription_plans p on p.id = s.plan_id
where s.status = 'active'
  and not exists (
    select 1 from public.subscription_events e
    where e.subscription_id = s.id
      and e.plan_id = s.plan_id
      and e.event_type in ('subscribed', 'resubscribed', 'upgraded', 'renewed')
      and e.amount_cents is not null
  );
```

### Content management (US-50 to US-57)

Admins manage content at `/admin/content`. Include `20261109000000_content_management.sql` in the ordered database setup above. It's safe to re-run, and it doesn't change any existing table. Without this migration, Echo shows TMDB's catalogue unchanged (nothing can be hidden yet) and the admin content pages report that content can't be loaded. With it applied, if Echo can't check which content is hidden, it shows an unavailable or error state rather than risk showing hidden content.

TMDB stays the catalogue. Echo only stores the titles an admin has added, edited or hidden:

| Table | Holds |
| --- | --- |
| `managed_titles` | One row per movie or show (`media_type`, `tmdb_id`, unique together), a TMDB snapshot for admin lists (title, year, poster), `overrides` and `is_hidden` |
| `managed_seasons` | Imported seasons of a managed show (unique per show and `season_number`) and `is_hidden` |
| `managed_episodes` | Imported episodes of a season (unique per season and `episode_number`), a TMDB snapshot (name, air date), `overrides` and `is_hidden` |

- `overrides` holds only the fields an admin changed. A key that's present replaces TMDB's value, including an empty string for a field cleared on purpose; a missing key means TMDB's value is used, so TMDB updates keep flowing into unedited fields. Allowed keys, lengths, dates and image paths are checked by the database on every write.
- Every TMDB title is on Echo unless it's hidden; a record is created automatically the first time an admin edits or hides a title, season or episode, so nothing has to be imported first. **Add Content** also accepts a TMDB movie, show, season or episode link and creates its records (plus any missing parent show or season) without touching existing ones. Echo only reads the IDs from the link; it never fetches the link itself.
- Hiding never deletes anything. A hidden show hides its seasons and episodes, and a hidden season hides its episodes; restoring a show or season leaves items hidden on their own hidden. Members' watchlists, ratings and viewing status are kept.
- RLS: only admins (`is_admin()`) can read, add or update these rows. Nobody can delete them through the API, and updates can only change the snapshot, `overrides` and `is_hidden`, never a TMDB ID or season or episode number.
- `admin_save_title` and `admin_import_tv_content` (admin only) add or update a title, and import a show's seasons and episodes in one transaction. Imports skip anything already imported, so retrying never creates duplicates or overwrites edits.
- `get_title_rules` and `get_show_rules` are what members and visitors use. They return only which titles, seasons and episodes are hidden, plus the edited fields of visible ones; nothing else in these tables is readable outside admin.

### User management (US-61 to US-65)

Admins manage accounts at `/admin/users`. Include `20261110000000_user_management.sql` in the ordered database setup above. It's safe to re-run and adds `profiles.deactivated_at` (null = active), deactivation enforcement and admin-only account functions without changing existing account data. Without this migration, nobody can be deactivated and the page reports that accounts can't be loaded.

- `admin_list_users`, `admin_get_user` and `admin_set_user_active` are the only way in. Each checks `is_admin()` and runs with the admin's own session. Emails are read from `auth.users` inside these functions, so no service role key is used and no other account data is exposed. Search (name or email, case-insensitive), the status filter and pagination (20 per page, newest first) all run in the database.
- Admin accounts can't be deactivated by anyone, including themselves. `admin_set_user_active` checks the role while holding a lock on the profile, so a concurrent role change can't slip past. `deactivated_at` can't be changed any other way through the API.
- A deactivated account keeps its sign-in, profile, subscription (and its schedule and recorded price), watchlist, ratings and viewing history. While deactivated, the database refuses every insert, update or delete made with that account's session, including through the subscription and account functions, and hides its rows from direct reads. Scheduled renewals and Dashboard edits aren't affected.
- On subsequent server checks, accounts confirmed as deactivated are redirected to the Account Deactivated screen (with Log Out). Already-rendered pages do not update automatically. Reactivated accounts regain access on subsequent checks; Echo+ then follows the subscription's current state, so an expired subscription means Free. Failed account-status lookups currently leave the account treated as active by the application; database policies and write triggers enforce deactivation separately.
- Supabase Auth's own ban isn't used, so a deactivated member can still sign in (and then sees the deactivation screen) or reset their password.

## Subscriptions

- Echo Free is the default: a user is on Free whenever they have no active row in `subscriptions`. There is never a Free subscription row, so there's one source of truth. (The Free row in `subscription_plans` only holds the plan's name and benefits for display.)
- Each row is one continuous Echo+ subscription: `plan_id` gives the current plan (monthly or annual) and price, `status` is `active` or `expired` (`cancelled` only appears on rows cancelled before US-28, which ended immediately), `started_at` is when it began, and `current_period_end` is the next renewal date. `scheduled_change` is `null` when it renews as it is, `cancel` / `downgrade` when it ends at `current_period_end`, or `switch_plan` when it renews on `scheduled_plan_id` instead. Cancelling replaces a pending switch. Ended rows are kept, so subscribing again creates a new row.
- Echo+ access: an active row whose period hasn't ended, or that renews automatically. Cancelling or downgrading keeps Echo+ until the period ends, then the member is back on Free.
- `subscriptions_one_active_per_user` allows only one active subscription per user, so duplicates are impossible even with simultaneous requests. Repeated switch, cancel, downgrade or resume requests are refused.
- Subscribing and upgrading need a password sign-in from the last 5 minutes (the app confirms the password on a separate session first). Switching to monthly doesn't, since nothing is charged until the next renewal. Every function acts only on the caller's own subscription (`auth.uid()`); there are no insert, update or delete grants on `subscriptions` or `subscription_events`.
- `subscription_events` records every change (`subscribed`, `resubscribed`, `upgraded`, `renewed`, `cancellation_scheduled`, `downgrade_scheduled`, `reactivated`, `switch_scheduled`, `switch_cancelled`, `switched`, `ended`) with the plan, any simulated charge and the period end, for the subscription history in US-31. Members read their own events; admins read all, so the app's history query (`getSubscriptionHistory()`) also filters by the signed-in user. Only database functions write events, so the history reflects real changes.
- The app reads Echo+ access through `hasEchoPlus()` in `src/lib/subscriptions/queries.ts`, which applies the same rule as `has_active_subscription()`.

### Renewals

Payments are simulated, so renewals always succeed. When a period ends, `settle_subscription()` advances it by one calendar month or year (counted from the plan's start, so Jan 31 renews on Feb 28, then Mar 31) and records one `renewed` event per period. If a cancellation or downgrade was scheduled, it marks the subscription `expired` instead. If a switch was scheduled, it moves to the new plan (a `switched` event) and renews on it from that date. A unique index allows only one renewal per period, so running it again changes nothing.

This runs automatically, without a scheduled job, whenever a member opens a page that checks their plan (`sync_my_subscription()`), and inside every subscription function. Access never depends on it having run.

To also keep everyone's dates and history current (for example, for admin reports), schedule the batch function. Enable **Integrations > Cron** (`pg_cron`) in the Supabase Dashboard, then run once in the SQL Editor:

```sql
select cron.schedule(
  'echo-subscription-renewals',
  '0 * * * *', -- hourly
  $$select public.process_subscription_renewals()$$
);
```

`process_subscription_renewals()` can't be called by app users. Remove the job with `select cron.unschedule('echo-subscription-renewals');`.

## Data rules

- Movie and TV metadata stays in TMDB. Echo tables reference content with `tmdb_id` and `media_type` (`'movie'` or `'tv'`) only.
- Auth users live in `auth.users`. Echo tables reference them with `user_id uuid references auth.users (id) on delete cascade`.

## Row Level Security

Every user-owned or private table must enable RLS in the same migration that creates it, with policies scoped to the owner. Only add the operations the feature needs. Never use `using (true)` on private data.

```sql
alter table public.example enable row level security;

create policy "Users can view their own rows"
  on public.example for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert their own rows"
  on public.example for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own rows"
  on public.example for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own rows"
  on public.example for delete
  to authenticated
  using ((select auth.uid()) = user_id);
```

## Keys

- The publishable key (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) is public and relies on RLS.
- The service role / secret key bypasses RLS. It must never be committed, used in client code, or given a `NEXT_PUBLIC_` prefix. Admin features enforce server-side authorization and database policies.
