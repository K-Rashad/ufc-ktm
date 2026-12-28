# UFC Kuthiradam Arts & Sports Club

A responsive club website featuring the 2026–27 committee and a monthly membership-subscription tracker.

## Features

- Club colors and branding based on the updated crest.
- Committee names and roles shown alongside the supplied committee poster.
- Add members as they physically register with the club.
- Track subscriptions from January 2027 onward, set a monthly subscription amount, and mark members as paid.
- Record monthly expenses in manager mode.
- The submit button stays disabled until at least one payment checkbox changes.
- Monthly and overall collected, expense, and remaining balances are calculated from the shared Supabase ledger.
- The base website URL is read-only; the manager URL enables roster and payment editing without sign-in.
- Local storage is used as a browser cache; Supabase is the source of truth.

## Subscription tracker

Open the manager URL by adding `?manage=subscriptions` to the site’s base URL. Then add physically registered members, select a month from January 2027 onward, set the subscription amount per member, enter that month’s expenses, check members who have paid (or uncheck a correction), and submit the monthly record. Overall totals sum saved monthly records from January 2027 onward; the selected-month totals show that month’s collections, expenses, and remaining balance.

**Security note:** the manager URL is a convenience, not a password. Anonymous Supabase read/write access is required for this no-sign-in workflow, so anyone with the project URL/key can potentially change records. See [SUPABASE_SETUP.md](SUPABASE_SETUP.md). Local browser cache is not a backup; Supabase holds the shared record.

The initial roster is based on the committee poster. The manager can add other club members in the subscriptions section as they register.

See [SUPABASE_SETUP.md](SUPABASE_SETUP.md) for table creation, access policies, and account setup.

## Deploy with GitHub Pages

1. Upload the contents of this folder to the repository, keeping `index.html` at the root.
2. Open **Settings → Pages**.
3. Choose **Deploy from a branch**, select `main` and `/ (root)`, then save.

The club crest and committee poster are `IMG_8296.jpg` and `IMG_8297.jpg` in the repository root.
