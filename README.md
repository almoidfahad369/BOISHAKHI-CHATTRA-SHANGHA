# বৈশাখী ছাত্র সংঘ (Boishakhi Chhatra Shangha)

Club management system for BCS, Purbadhala, Netrakona: public website, member portal, admin panel, live cricket scoring and player auction. Bengali by default, with an English toggle.

Built with Next.js (App Router), TypeScript, Tailwind CSS and Supabase (Postgres, Auth, Storage, Realtime).

## Run it locally

No Docker or Supabase account needed. A small local server (`supabase/local`) runs the real migrations on an embedded Postgres and loads fictional demo data.

```bash
npm install
cp supabase/local/env.local.example .env.local
npm run local:db        # terminal 1
npm run dev             # terminal 2, http://localhost:3000
```

The login page shows demo accounts (password `demo12345`). Delete `.local-db/` to start again with fresh data.

```bash
npm run typecheck && npm run lint && npm test
```

## Go live

1. Create a Supabase project and run the files in `supabase/migrations/` in order (`supabase db push`, or the SQL editor).
2. In Supabase, under Authentication, turn off public sign-ups. Accounts are only created by the membership form and by admins, on the server.
3. Import the repository in Vercel and set the variables from `.env.example`. Leave `NEXT_PUBLIC_DEMO` and `SUPABASE_INTERNAL_URL` unset.
4. Put the same Supabase values in a local `.env.local` and create the first Super Admin. The command prints a one-time password:

   ```bash
   npm run admin:create -- "Full Name" admin@example.com
   ```

5. Log in at `/login`, then fill in **ক্লাব পরিচিতি**, **কমিটি** and **চাঁদার ধরন**.

### SMS and email

Messages are always stored and shown in the portal. They are also sent by email once `RESEND_API_KEY` and `EMAIL_FROM` are set, and by SMS once `SMS_API_URL`, `SMS_API_KEY` and `SMS_SENDER_ID` are set. Until then they wait under **এসএমএস ও ইমেইল**.

`vercel.json` runs `/api/cron` once a day at 9:00 Dhaka time to queue match reminders and send waiting messages. It needs `CRON_SECRET`.

## Where things are

| Path | What it holds |
| --- | --- |
| `supabase/migrations` | Tables, workflows, scoring and auction functions, row level security, audit triggers |
| `src/app/(site)` | Public pages |
| `src/app/portal` | Approved members |
| `src/app/admin` | Admin panel, filtered by role |
| `src/actions` | Server Actions, the only way the app writes data |
| `src/lib/resources.ts` | Definitions behind the simple list-and-form admin pages |
| `tests` | Database rules (membership, scoring, auction, finance, BPL, security), offline scoring and fixture generation |

## BPL (Boishakhi Premier League)

`/admin/bpl` runs the league from member applications to the season report. It has its own `bpl_*` tables and links to `members` and `users`; the older Tournaments and Live scoring modules keep their own data.

| Role | Access |
| --- | --- |
| Super Admin | Everything, including Scorers and Settings |
| BPL Admin (`bpl_admin`) | Everything except Scorers, Settings and user management |
| Match Scorer (`match_scorer`) | `/admin/bpl/scoring`, assigned matches only |

A season goes like this:

1. **Settings** (Super Admin): points per win and tie, overs, players per side. **Seasons**: create one, open applications, make it active.
2. Approved members apply at `/portal/bpl`, once per season. **Applications**: approve or reject. Approval adds the member to **Players**.
3. **Teams**: create teams, add players within the squad size and budget. **Tournaments**: create one and generate its fixtures. Two matches never share a venue, a team or an umpire at the same time.
4. **Scorers** (Super Admin): assign one primary scorer per match, plus read-only ones.
5. Scoring updates the result, points table, net run rate and player statistics by itself. Walkovers, super overs and abandoned matches are entered under **Results**.

| Path | What it holds |
| --- | --- |
| `supabase/migrations/20261223010*_bpl_*.sql` | Tables, workflow, ball engine, access rules |
| `supabase/migrations/2026122505*_lottery_*.sql` | Player categories, the balanced draw, the public lottery views |
| `src/lib/bpl/access.ts` | Which permission each page and API path needs |
| `src/lib/bpl/{admin,scorer,public}-routes.ts` | Every API endpoint |
| `src/lib/bpl/{engine,outbox}.ts` | Scoring without a connection |
| `public/bpl-sw.js` | Keeps the scoring page on the scorer's phone |

**Scoring without internet.** Open the match once while connected. After that, balls are kept on the phone and sent in order when the connection returns, each counted once. Undo, ending an innings and changing the target need a connection. Only one phone should score a match at a time.

**API.** `/api/admin/bpl/*` and `/api/scorer/*` use the login cookie. `/api/bpl/public/{live/:matchId,points-table,fixtures,stats/leaders}` is open. A refusal is 401, 403, 409 (conflict), 422 (invalid input) or 423 (match locked).

## Live matches, tournaments and the lottery

- **Public pages:** `/live` lists every match in progress. Each match has one address, `/live/<slug>`, with scorecard, commentary and squads. `/live/<slug>/display` is the stadium screen (keys 1, 2, 3 choose the layout, Q the QR code, F full screen). `/live/<slug>/display?preset=broadcast` is an overlay for video streams; add `&bg=green` for a green screen. `/live/<slug>/embed` can be placed on another site.
- **One public tournament list:** `/tournaments` includes every inner BPL tournament alongside football, badminton and other sports. `/bpl?season=<seasonId>` is the season overview; adding `&tournament=<tournamentId>` opens one inner tournament with its own fixtures, table, squads and leaders. `/tournaments/<tournamentId>` also resolves that BPL address.
- **Public competition API:** `/api/public/competitions/<kind>` lists a sport, and `/api/public/competitions/<kind>/<id>` returns one tournament. Its `fixtures`, `standings`, `teams`, and `stats/leaders` subpaths use the same tournament or season identity.
- **Scoring:** `/admin/scoring`. A tournament admin assigns a scorer to each match. Football has a real clock, badminton has deuce and best of three, other sports count points or sets. Entries are kept on the phone without a connection and sent later, once only.
- **Rules per tournament:** minutes per half, points per game, sets, squad size, undo window, banner and rules text are on the tournament form.
- **Team Admin:** set on the team form. The member then has *My team* in the portal and can propose changes, which staff decide at `/admin/team-requests`.
- **Lottery (Super Admin runs it, every admin may watch):** `/admin/bpl/lottery` and the *Team lottery* button on a tournament. Every team needs a Team Admin and a captain first. The database draws from a secret seed and publishes its SHA-256 before the first name is shown. After confirmation the seed is shown too, so anyone can check that the result was not changed.
- **Balanced draw for BPL:** every player of the season carries one category (`A`, `B`, `C`…), and every team receives the set number of players from every category. The rest of the pool goes to the teams with the smallest squads, inside the squad cap. The draw cannot start while a player has no category or a category has too few players; the page names them. The Super Admin sets the number per category on the prepared lottery.
- **While it runs:** `/bpl/lottery/live` is the public screen, `/api/public/bpl/lottery/active` is the open answer it reads, and the home page shows the last name and the count of every team. The public section disappears the moment the last name is shown; the result waits on `/bpl/lottery/results/<id>` until the Super Admin confirms it.
- **By hand, never silently:** a player can be added, moved or removed, but only with a reason, and the reason and the name of the person stay in the audit trail.
- **Corrections:** an undone goal, point or ball is never lost. The record of it stays with the name of the person who undid it, and with the reason in every sport except cricket outside the BPL.

## Security

- Every permission is enforced three times: page guard, Server Action, and row level security in Postgres.
- Membership status, scores, bids and money move only through database functions that check the caller and the current state.
- NID files and member photos sit in a private bucket and open through links that expire after ten minutes.
- Audit log entries cannot be edited or deleted from the app. Finance entries are voided with a reason, never removed.
- `SUPABASE_SERVICE_ROLE_KEY` bypasses all of this. Keep it on the server only.
