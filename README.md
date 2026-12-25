# Tender Babu setup

You need a GitHub account and a Supabase account. Use a **new** Supabase project, separate from TF-Tracker.

## Part 1: Supabase

1. Create a new project. Choose the Mumbai region if it is offered. Keep the database password safe.
2. Open **SQL Editor > New query**. Paste the whole of `supabase/setup.sql` and press **Run**.
3. Open **Edge Functions > Deploy a new function > Via editor**. Name the function exactly `tb-admin`. Keep the file in the editor named `index.ts`; do not rename it or add another file. Remove the example code, paste the whole of `supabase/functions/tb-admin/index.ts`, and deploy.
4. In the settings of `tb-admin`, turn **off** the "Verify JWT" option if it is on. The function checks the login itself.
5. Open **Authentication > Sign In / Providers**. Keep Email on. Turn **off** "Allow new users to sign up".
6. Open **Authentication > Users > Add user > Create new user**.
   - Email: `se.workshop@puvvnl.in`
   - Password: choose a strong one
   - Tick **Auto Confirm User**
7. Open a new query in **SQL Editor**, paste the whole of `supabase/make-admin.sql` and press **Run**.

   The answer should be "Administrator is ready".

## Part 2: GitHub

1. `config.js` already has your project URL and publishable key. Never put a secret key (`sb_secret_...`) there.
2. Create a new GitHub repository. Upload everything in this folder, with `index.html` at the top level.
3. Open **Settings > Pages**. Choose **Deploy from a branch**, branch `main`, folder `/ (root)`, and save.
4. After a few minutes, open the link GitHub shows.

## Part 3: First login

1. Log in with `se.workshop@puvvnl.in` and the password from Part 1. Everyone else logs in with the short user ID you create for them.
2. **Users > Add division** for each division.
3. **Users > Create user ID** for each person. Type a password or press **Make one**, then give both to the user. They must change it at first login.
4. Log in as the tender cell or the division, then open **Bills > Running tenders > Upload previous list** to add your PDF.

## Who can do what

| Works as | Can do |
|---|---|
| Administrator | Create, stop and reset user IDs. Add divisions. Remove records. All tender cell work, except approvals |
| Tender cell | Add tenders, conditions, bidders, prices, award and agreement. Upload previous tenders |
| Evaluation committee | Approve or send back technical and financial results |
| Division | See only its own tenders. Enter bills, period, JE and previous tenders |
| Accounts | Pass, return and pay bills |

The database checks these rules on every save, not only the screen.

## If something goes wrong

| Message | What to do |
|---|---|
| Supabase is not connected yet | Fill in `config.js` |
| The database is not set up | Run `setup.sql` again |
| Entrypoint path does not exist | The file in the function editor must be named `index.ts` |
| User IDs cannot be created yet | Check that the function is named `tb-admin`, is deployed, and has Verify JWT off |
| Your user ID is not active | The administrator should set the user to Active |
| User ID or password is wrong | Administrator: Users > Edit > Set new password |

## Keep safe

- Never put tender lists, bid papers, passwords or secret keys in the GitHub repository. A public repository can be read by anyone. All real data belongs in Supabase.
- Check the backups included in your Supabase plan, and download the tender and bill registers regularly.
- Get your office's approval before entering live tender data.
