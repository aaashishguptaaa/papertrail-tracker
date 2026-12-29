# PaperTrail Order Tracker

An operations order-tracking app and customer status page built for the Globeia engineering internship take-home task.

**Stack:** Next.js (App Router, TypeScript), **Prisma ORM** (SQLite), Zod, Tailwind CSS, Vitest.

**Live demo:** [https://papertrail-tracker.onrender.com](https://papertrail-tracker.onrender.com)  
*(Hosted on Render's free tier—it may take ~30–50s to wake from sleep, and the sample SQLite database resets cleanly on restart.)*

---

## Run the App & Tests (3 Commands After Cloning)

```bash
npm install
npm run setup
npm run dev
```

Open `http://localhost:3000` for the **Operations Dashboard** and `http://localhost:3000/track` for the **Customer Status Page**.

To run the automated tests:

```bash
npm test
```

> **Windows PowerShell note:** If PowerShell blocks `npm.ps1`, run `npm.cmd install`, `npm.cmd run setup`, `npm.cmd run dev`, and `npm.cmd test` (or use Command Prompt / Git Bash).

### Changing "Today"

The reference date (**Monday 11 January 2027**) lives in one place: `DEFAULT_TODAY` in [`src/lib/config.ts`](src/lib/config.ts). You can also override it with an `APP_TODAY="YYYY-MM-DD"` environment variable.

---

## Decisions Made Where Rules or Data Were Unclear

1. **Email normalization (`PT-1003`: `"Mei.Tanaka@Example.com "`)**
   - Stored trimmed original email for display and a separate lowercase + trimmed `emailNorm` field for customer lookups and duplicate detection.
2. **Weekend `receivedOn` date (`PT-1006`: Saturday `2027-01-02`)**
   - Followed the spec strictly: *Day 1 is the first working day after receipt*, so Day 1 is Monday `2027-01-04`, making the 10-working-day due date Friday `2027-01-15`.
3. **Public holidays (`PT-1001`, `PT-1005`, `PT-1009`)**
   - Dec 25 and Jan 1 are counted as normal Mon–Fri working days per spec (*"ignore public holidays"*).
4. **Calendar dates stored as ISO `YYYY-MM-DD` strings**
   - Avoids timezone off-by-one bugs (e.g., IST `+05:30` vs UTC shifting a date by a day). All date math runs in UTC midnight inside [`src/lib/domain/workingDays.ts`](src/lib/domain/workingDays.ts).
5. **Possible duplicate orders (`PT-1007` & `PT-1008`)**
   - Same customer, email, service, `receivedOn`, and `neededBy`. Rather than silently deleting one (it could be a second copy or family member), both are imported and flagged in the Ops UI as `Possible dupe`.
6. **`ON_HOLD` orders with missing reason (`PT-1009`)**
   - Legacy spreadsheet data has `holdReason: null`. The seed imports it cleanly and flags `"No reason recorded"` in the Ops UI. All **new** holds created in the app strictly require a non-empty reason (enforced server-side).
7. **Does the SLA clock pause while `ON_HOLD`?**
   - **Choice: No — keep counting from `receivedOn`.** Pausing automatically would hide stuck legacy holds like `PT-1009` from the Late filter. Instead, held orders stay visible with both their SLA status and an `On hold` badge.
8. **Customer `neededBy` earlier than SLA (`PT-1007`, `PT-1008`, `PT-1011`)**
   - `PT-1011` is requested for `2027-01-14`, six working days before its 10-wd SLA (`2027-01-22`). SLA status stays strictly tied to the target working days, while the Ops UI highlights `"before SLA!"` and Part 2 factors `neededBy` into urgency.
9. **Delivered orders (`PT-1005`)**
   - Never marked `LATE` or `AT_RISK` even when their SLA due date has passed.
10. **What customers should not see on `/track`**
    - [`src/lib/domain/customerView.ts`](src/lib/domain/customerView.ts) uses an explicit allow-list. Customers never see internal staff names, audit history logs, internal hold wording, `LATE`/`AT_RISK` SLA flags, or duplicate warnings. Lookups return the same generic 404 whether the reference doesn't exist or the email doesn't match (prevents order enumeration).

---

## Part 2: "Which 10 Orders Should I Pick at 9 AM?"

**How it picks orders and why:** In **Today's Top 10**, I exclude `DELIVERED` orders and rank active (non-`ON_HOLD`) orders ahead of held ones, because staff can immediately progress active orders while holds often wait on customers. Active orders are grouped using the *earlier* of the SLA due date and the customer's `neededBy` date—so tight promises like `PT-1011` (`neededBy` 6 working days before SLA) aren't missed. Tiers run: SLA overdue, customer `neededBy` passed, SLA due within 2 working days, `neededBy` within 2 working days, then on track. Ties break by earliest effective deadline, then oldest `stageSince` so nothing starves. If fewer than 10 active orders exist, overdue held orders (like `PT-1009`) fill remaining slots for follow-up.

**One case where it picks badly:** It assumes every order takes equal effort and ignores external bottlenecks. A 5-minute fingerprinting check due tomorrow could sit behind an overdue police certificate stuck with a government agency.

**What I'd ask her before building more:** Which on-hold reasons need *our* team versus waiting on the customer? Do stages take meaningfully different staff time? Which customer deadlines are truly hard?

---

## API Overview (Server-Enforced Rules)

| Method & Path | Purpose |
|---|---|
| `GET /api/orders?stage=&risk=&q=&view=` | List, search, and filter orders, or pass `view=priority` for Part 2 Top 10 |
| `GET /api/orders/:reference` | Order detail + audit history |
| `POST /api/orders/:reference/transition` | Advance one stage (`{ actorName, targetStage? }`). Rejects skips, backwards moves, `ON_HOLD`, and `DELIVERED`. |
| `POST /api/orders/:reference/hold` | Put on hold (`{ actorName, reason }`). Rejects empty reason, `ON_HOLD`, and `DELIVERED`. |
| `POST /api/orders/:reference/resume` | Take off hold (`{ actorName }`). Returns order to exact `heldFrom` stage. |
| `POST /api/track` | Customer status lookup (`{ reference, email }`). Case-insensitive trimmed email match; allow-listed safe response. |

All mutations run inside `prisma.$transaction` with a conditional `updateMany` guard on the current stage (prevents concurrent double-advances) and write an `OrderHistory` record atomically.

---

## Tool That Was New to Me: Prisma ORM

- **Why I picked it:** Globeia uses Prisma, and I wanted to learn a type-safe ORM instead of writing raw SQL strings.
- **How I learned it:** Read the Prisma SQLite quickstart and transactions docs, designed `Order` + `OrderHistory` in `prisma/schema.prisma`, built an idempotent seed script (`prisma/seed.ts`), and inspected the generated SQLite database with `npm run db:studio`.
- **One thing that confused me:** Initially I tried to decide between Prisma `enum`s and `String` columns for `stage`/`service`, and learned SQLite has stricter limitations around enums and `DateTime` timezone handling. I also got tripped up by Next.js dev hot-reloading creating multiple `PrismaClient` instances until I added the `globalThis` singleton in `src/lib/db.ts`.

---

## How I Used AI

- **What it did:** Helped scaffold the Next.js + Prisma project structure, write pure domain helpers and Vitest test cases, and generate Tailwind UI components cleanly.
- **What I checked:** Verified every working-day due date across Dec 2026 / Jan 2027 against a calendar (including weekend `PT-1006` and Dec 25 / Jan 1), verified invalid API calls directly return `400`/`409`, verified duplicate `npm run db:seed` runs don't create duplicates, and confirmed `/api/track` never leaks internal fields.
- **One thing it got wrong or I changed:** Early planning suggested storing `receivedOn` / `stageSince` as database `DateTime` columns, which risks timezone shifts between UTC and IST (`+05:30`). I changed them to `YYYY-MM-DD` strings and parsed dates strictly in UTC midnight. Also ensured `PT-1009` (missing legacy `holdReason`) imports cleanly instead of failing validation while keeping the required-reason rule strict for new holds.

---

## What Is Unfinished, What I'd Do Next, & Time Spent

- **Unfinished / limitations:**
  - No authentication for operations staff (typed name only, per spec).
  - No public holiday calendar table (ignored per spec).
  - No ability to create/edit new orders or attach notes/documents from the UI.
  - No email notifications when an order changes stage or goes on hold.
  - No rate limiting on `/api/track` (would add Redis-backed rate limiting in production).
- **What I'd do next:**
  1. Switch Prisma datasource from SQLite to PostgreSQL for production concurrency.
  2. Add structured `holdCategory` (e.g., `WAITING_ON_CUSTOMER` vs `INTERNAL_ISSUE`) so Part 2 ranking distinguishes actionable holds from external waits.
  3. Add end-to-end API integration tests against a temporary SQLite test database.
  4. Add basic auth + RBAC for ops staff and rate limiting on customer lookups.
- **Rough time spent:** ~5 hours total.
