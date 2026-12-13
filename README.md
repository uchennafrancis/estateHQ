# estateHQ(ptms)

A property and tenancy management system for a residential portfolio in Lagos, FCT Abuja, Rivers, Oyo and Enugu. It records which units exist, who holds them, what is owed, and proof of every payment.

Its central idea is that one unit can carry **two tenures at once**: a 100-year owner, and a tenant who sublets from them. Registering, renewing or ending a sublet never touches the owner's record.

## What each role can do

| Role | Sees | Can do |
|---|---|---|
| Property Manager | Everything | Add buildings and units, import units from a spreadsheet, assign officers, approve staff, void receipts, write off arrears, and everything an officer can do |
| Tenancy Officer | Buildings assigned to them | Register, renew and end leases, log payments, upload photos, reply to messages |
| 100-Year Owner | Their own units | Follow both balances and any sublet, download receipts, send messages. Photos are hidden while the unit is sublet |
| Tenant | Their own active lease | See balances, download receipts, upload condition photos, send messages |

The server enforces these rules on every request. Hiding a button is only a courtesy.

## Try it in your browser (GitHub Codespaces)

Nothing to install. You need a GitHub account; personal accounts include free Codespaces hours each month.

1. On this repository's GitHub page, press **Code > Codespaces > Create codespace on main**.
2. Wait for the first build (about 3 to 5 minutes). Later starts are quicker.
3. estateHQ opens in a new tab. If it does not, open the **Ports** tab and click the globe next to **5173**.
4. On the sign-in page, choose a demo role, or sign in with password `estatehq-demo`.

Each codespace has its own demo database, so you can try anything. Stop it from https://github.com/codespaces when you are done, so it does not use your free hours.

## Run it on your computer

You need Python 3.12 and Node 24. You do not need Docker or a PostgreSQL installation: development uses a real PostgreSQL 16 that comes as a Python package.

**In VS Code:** open this folder, then choose **Terminal > Run Task**.

1. `estateHQ: first-time setup` (once)
2. `estateHQ: run everything` (or press Ctrl+Shift+B)
3. Open http://localhost:5173

To start everything and open Chrome in one step, press F5.

**In PowerShell:**

```powershell
py -3.12 -m venv "$env:LOCALAPPDATA\estatehq\venv"
$py = "$env:LOCALAPPDATA\estatehq\venv\Scripts\python.exe"
& $py -m pip install -r backend/requirements-dev.txt
npm --prefix frontend ci

& $py backend/scripts/dev.py      # terminal 1: database, API and worker
npm --prefix frontend run dev     # terminal 2: web app
```

`dev.py --reset` restores the original demo data. `dev.py --reset --portfolio` loads all 50 buildings and 850 units.

### Demo accounts

The local sign-in page has one-click buttons for each role. The password for all of them is `estatehq-demo`.

| Role | Email |
|---|---|
| Manager | admin@estatehq.com |
| Officers | a.bello@estatehq.com, k.musa@estatehq.com |
| Owners | s.okafor@estatehq.com, z.mansoor@estatehq.com |
| Tenants | k.murphy@estatehq.com (direct), l.alexander@estatehq.com (sublet) |

The demo data matches the project report: $1,050 rent and $315 maintenance outstanding.

### Importing units from a spreadsheet

A manager can add up to 1,000 units at once: **Properties & units > Import units**, then download the template.

| Column | Needed | Notes |
|---|---|---|
| `building_code`, `unit_number` | Always | A code looks like `EHQ-109` |
| `unit_type` | Always | `2 Bedroom` or `3 Bedroom` |
| `tenure` | Always | `Company rental`, `Owner-occupied` or `Owner sublet` |
| `building_name`, `state`, `address`, `caretaker` | First row of a new building | Later rows may be blank |
| `officer_email` | Optional | An approved Tenancy Officer |
| `monthly_maintenance` | Optional | 45.00 if blank |
| `owner_name`, `owner_email`, `owner_lease_start` | 100-year owners only | The email identifies the owner, so the name is only needed once |

- The file is checked first, and every problem is listed with its row number.
- It is saved all or nothing. One bad row stops the whole file, and importing the same file twice is refused.
- It only adds. It never changes a building, unit or owner that is already there.
- Write dates as `2018-01-31`. Excel may rewrite them as `31/1/2018`, which is accepted, but `3/4/2018` is refused because it could mean two different days.

### Tests

| What | Command |
|---|---|
| Backend, on real PostgreSQL | `cd backend`, then `& $py -m pytest --cov=app` |
| Frontend units | `npm --prefix frontend test` |
| Browser journeys, accessibility (axe) and layout at 320, 768, 1024 and 1440 px | `npm --prefix frontend run e2e`, with the backend running and Chrome installed |

The browser tests add real rows, so run `dev.py --reset` afterwards.

## How it is built

```
Browser ── HTTPS ── Caddy ─┬─ web app (React, TypeScript, Vite, Tailwind)
   │                       └─ /api ── FastAPI ── PostgreSQL 16
   └── photos ── Cloudflare R2            │
                                     worker (alerts, monthly charges, email)
```

| Folder | Contents |
|---|---|
| `backend/app/routers` | One file per area of the API |
| `backend/app/services` | Business rules: ledger, alerts, receipts, storage, email |
| `backend/app/scoping.py` | Who may see which rows. Every query starts here |
| `backend/alembic` | Database migrations |
| `frontend/src/views` | One file per page |
| `frontend/src/components/forms` | The dialogs that change data |
| `deploy` | Web server and backup configuration |
| `legacy-prototype` | The earlier front-end-only prototype, kept for reference |

### Changing the interface

Read [PRODUCT.md](PRODUCT.md) (who it is for and what the project document requires) and [DESIGN.md](DESIGN.md) (colours, type and components) first.

The [Impeccable](https://impeccable.style) design skill is included in `.claude/skills`, so it is ready in Claude Code: try `/impeccable audit` or `/impeccable polish`. Run `npx impeccable install` once on a new computer to add its automatic checks.

### Rules worth knowing

- **Rent and maintenance are separate.** Rent belongs to the lease. Maintenance and sewage belong to the unit and are paid in whole months.
- **A payment is recorded once.** Each form carries a unique key, so a double click or a retry cannot charge twice.
- **Nothing financial is deleted.** A wrong receipt is voided with a reason, and the balance returns. Renewing creates a new lease and leaves the old one intact.
- **The audit trail is append-only.** A database trigger rejects edits and deletions.
- **A missed day corrects itself.** If the worker was off, the next run charges every month since the last one, once.
- **Photos keep their history.** A new inspection never replaces an older one. The browser shrinks photos and removes location data before upload.

## Differences from the original specification

| Specification | Built | Why |
|---|---|---|
| Clerk for sign-in | Argon2 passwords and an HttpOnly session cookie | Allowed by the specification, with no outside account needed |
| Anyone can sign up as staff | A manager must approve staff | Otherwise a stranger could register as a manager and read every tenant's records |
| `tenant_id` on units | Read from the active lease | Two copies can disagree |
| Cascading deletes | Deletes are refused | A deleted building would take its receipts with it |
| Scheduler inside the API | Its own process | Several API processes would each send the same alert |
| Separate web and proxy containers | Caddy serves the web app itself | One fewer part to run |
| Trend percentages and an expenses series | Left out | The prototype's numbers were invented, and no expense data exists |
| "Live, TLS active" badge | Shows and copies the real address | It claimed something the page could not know |

Also added: lease renewal, move-out with deposit refund, receipt voiding, password links, and email preferences.

**Still open from the project document** (MVP-01 to MVP-05 are built):

- Phase 4 and the data migration gate: the spreadsheet import covers buildings, units and 100-year owners, but not existing leases, deposits or arrears.
- The 2-page staff guide and the 1-page guide for owners and tenants.
- Anything that needs the live server: HTTPS, Cloudflare, a practised backup restore, the Lagos pilot and user acceptance sign-off.

**Outside the document, not built:** a caretaker login, online card payment, and copying backups off the server.

## Showing it online with Cloudflare Pages

Cloudflare Pages serves the web app and passes `/api` through a tunnel to the backend on your computer. The demo is online only while your computer and the script are running. It is for showing the project, not for real tenants.

```powershell
npx wrangler login                      # once
& $py backend/scripts/public_demo.py    # Ctrl+C takes it offline
```

It uses its own database, signing key and password. The password is in `%LOCALAPPDATA%\estatehq\public\private.json`, and the published demo password does not work there.

## Going live

You need four things that only you can arrange:

1. **A domain you own.** `estateHQ.com` has been registered to someone else since 2006, so either buy it from its owner or choose another. The domain is a single setting.
2. **A Linux server** (2 GB of memory is enough) with Docker and the Compose plugin, and ports 80 and 443 open.
3. **A Cloudflare R2 bucket** for photos. This is optional: without it, photos stay on the server's disk.
4. **An SMTP account** for email. This is also optional: without it, managers copy password links from the screen.

### Turning email on

Email is built in but stays off until a mail account is given. Without one, nothing is sent and managers copy password links from the screen. To switch it on, set these in `.env` (or in the environment before `scripts/dev.py`) and restart the API and the worker:

```bash
SMTP_HOST=smtp.gmail.com        # or your provider's server: Zoho, Brevo, Microsoft 365...
SMTP_PORT=587                   # the server must offer STARTTLS on this port
SMTP_USER=office@your-domain.example
SMTP_PASSWORD=...               # for Gmail, an app password, which needs 2-step verification
SMTP_FROM=office@your-domain.example   # most providers insist this matches SMTP_USER
```

Then it sends set-password and reset links, receipts with their PDF, and lease, arrears and photo alerts. The worker sends queued mail every 30 seconds and retries a failed message five more times over about an hour. Settings tells each user whether email is on. Addresses on `estatehq.com` (the demo records) are never emailed; change that with `EMAIL_BLOCKED_DOMAINS`.

Docker was not available where this was built, so **the containers and the Caddyfile have not been run yet**. Allow time for a trial run before you announce the site.

### Steps

1. Point DNS `A` records for `your-domain` and `www.your-domain` at the server. If you use Cloudflare, keep the records on "DNS only" until HTTPS works, then turn the proxy on with SSL mode **Full (strict)**.
2. Copy the project to the server and configure it:

   ```bash
   cp .env.example .env
   chmod 600 .env
   openssl rand -hex 32   # run twice: POSTGRES_PASSWORD and JWT_SECRET_KEY
   nano .env
   ```

3. Start it. Migrations run first, and Caddy obtains the HTTPS certificate by itself.

   ```bash
   docker compose up -d --build
   docker compose ps
   curl https://your-domain/api/health   # {"status":"ok"}
   ```

4. Create the first manager, who approves everyone else:

   ```bash
   docker compose exec backend python -m app.cli create-manager --name "Full Name" --email you@your-domain
   ```

5. If you use R2, allow the site to upload. In the bucket's CORS settings:

   ```json
   [{"AllowedOrigins": ["https://your-domain"], "AllowedMethods": ["GET", "PUT"], "AllowedHeaders": ["Content-Type"], "MaxAgeSeconds": 3600}]
   ```

6. Sign in, add a building, register a lease, record a payment, download its receipt and upload a photo.

Never load the demo data on the live site: its accounts share a published password.

### Backups

A dump is written to `./backups` every day and kept for 14 days. **These sit on the same server**, so copy them somewhere else as well. Photos kept on the server are copied to `./backups/photos`. Photos in R2 are not copied.

To restore one, which replaces the current data:

```bash
docker compose stop backend worker
docker compose exec -T db pg_restore -U estatehq_admin -d estatehq_ptms --clean --if-exists < backups/FILE.dump
docker compose start backend worker
```

Practise this once before you need it.

### Updating and checking

```bash
docker compose up -d --build            # after copying a new version
docker compose logs -f backend worker   # watch for problems
```
