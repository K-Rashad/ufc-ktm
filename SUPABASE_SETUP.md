# Supabase setup — club subscription ledger

The site stores the member roster and each month’s subscription record in Supabase. No email or password sign-in is used. The base URL is read-only; add `?manage=subscriptions` to the URL to show the manager controls. Browser local storage remains a cache only.

## 1. Configure the Supabase project

`supabase-config.js` contains this project’s URL and browser-safe publishable key. These are intended for frontend use; never put a `service_role` or secret key in this file.

If you use a different Supabase project, replace the URL and publishable/anon key in that file.

## 2. Create the ledger table and access policies

In the Supabase dashboard, open **SQL Editor** and run:

```sql
create table if not exists public.club_ledgers (
  ledger_id text primary key,
  data jsonb not null default '{"members":[],"payments":{}}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint club_ledgers_single_club check (ledger_id = 'ufc-kuthiradam-main')
);

alter table public.club_ledgers enable row level security;

grant select, insert, update on public.club_ledgers to anon, authenticated;

drop policy if exists "club users can read ledger" on public.club_ledgers;
drop policy if exists "club users can create ledger" on public.club_ledgers;
drop policy if exists "club users can update ledger" on public.club_ledgers;
drop policy if exists "public ledger can read" on public.club_ledgers;
drop policy if exists "public ledger can create" on public.club_ledgers;
drop policy if exists "public ledger can update" on public.club_ledgers;

create policy "public ledger can read"
on public.club_ledgers for select to anon, authenticated
using (ledger_id = 'ufc-kuthiradam-main');

create policy "public ledger can create"
on public.club_ledgers for insert to anon, authenticated
with check (ledger_id = 'ufc-kuthiradam-main');

create policy "public ledger can update"
on public.club_ledgers for update to anon, authenticated
using (ledger_id = 'ufc-kuthiradam-main')
with check (ledger_id = 'ufc-kuthiradam-main');
```

The app needs no delete policy. Anonymous clients can read and write this one ledger row so the manager link works without sign-in.

## 3. Share the manager URL

The manager URL is the website’s base URL plus `?manage=subscriptions`, for example:

`https://ufc-ktm.in/?manage=subscriptions`

Open the base URL without the query to see the read-only view. In manager mode, use **Copy manager link** to copy the current site URL with the manager parameter.

**Security warning:** this URL parameter only switches the interface into manager mode; it is not authentication. Because anonymous Supabase access is enabled, anyone who knows the Supabase project URL and publishable key can read or modify the ledger, and anyone can add the manager query to the website URL. Do not store sensitive or confidential information with this setup. Real access control requires Supabase Auth or a server-side protected endpoint.

## 4. Deploy

Deploy the repository root with GitHub Pages as usual. The website loads the shared ledger on page refresh and writes roster, payment, and monthly expense updates to Supabase in manager mode. The tracker starts in January 2027. Selecting a month loads its saved paid members, subscription amount, and expense; the dashboard calculates that month’s collected amount and remaining balance. Overall collected and expense totals sum saved monthly records from January 2027 onward, and overall remaining is collected minus expenses. Older records without an `expense` value are treated as having ₹0 expenses.

If you previously used the tournament table, it is no longer referenced by the website. This setup does not delete that old table or its data.
