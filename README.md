# MIS INFRA FORM

The centralized IT/MIS portal for Sharp Electronics Indonesia: digital IT service forms
(**DMR / MIS-FORM-006**, **Wi-Fi access**, **Share Folder access**), the admin-only
**Accident Report** incident log, full **Hardware Asset Management (HAM)** with a
procurement goods-receipt ledger, **CSV bulk sync** as Active Directory preparation, and an
**osTicket 1.17.x integration** that opens a job ticket for every submission — wrapped in an
Apple-style UI with role-scoped navigation.

## Default accounts (development seed)

| Username   | Password      | Role     | Capabilities |
|------------|---------------|----------|--------------|
| `admin`    | `admin123`    | ADMIN    | Everything: users, settings, bulk CSV/sync, accident reports, delete |
| `engineer` | `engineer123` | ENGINEER | Dashboard, MIS completion, service queue, history progress |
| `procurement` | `procure123` | PROCUREMENT | Goods-receipt register (Procurement page) |
| `user`     | `user123`     | USER     | File Wi-Fi / Share Folder / DMR requests, follow own status |

Change these immediately in **Settings › User Management** for any real deployment.

## Stack

| Layer    | Choice                                              |
|----------|-----------------------------------------------------|
| Frontend | React 18 (Vite) + Tailwind CSS 4 + react-hook-form + framer-motion |
| Backend  | Node.js + Express (TypeScript)                      |
| Database | PostgreSQL 16 via Prisma ORM                        |
| CSV      | `csv-parser` (server import/sync), `papaparse` (client preview & server-safe parsing) |
| AD/LDAP  | `ldapjs` ready (stub service, attribute map defined) |
| Helpdesk | osTicket 1.17.x REST API (`X-API-Key`, `/api/tickets.json`) |

## Repository layout

```
server/               Express API + Prisma schema
  prisma/schema.prisma   Branch / User / Asset / DmrRequest models (MIS-FORM-006 fields)
  prisma/seed.ts         Branch reference data (form "Support" sheet) + demo asset
  src/lib/               csv column mapping, zod validators, error handling
  src/services/          asset, dmr, csvImport (bulk upsert), sync (AD-prep upsert), csvExport,
                         ad (stub), ham, assetEvents, mail, osticket (helpdesk API client)
  src/routes/            /api/assets, /api/dmr, /api/csv, /api/sync, /api/forms, /api/branches, /api/ad, /api/ham
web/                  Vite React app (portal with DMR/Wi-Fi/Share Folder steps, service queue,
                      accident register, my-requests, dashboard, CSV bulk upload + sync, HAM, labels)
docker-compose.yml    Local PostgreSQL
```

## Quick start

```bash
# 1. Database
docker compose up -d

# 2. Backend
cd server
npm install
cp .env.example .env
npx prisma migrate dev --name init   # creates tables
npm run seed                         # branches + demo asset
npm run dev                          # http://localhost:4000

# 3. Frontend (new terminal)
cd web
npm install
npm run dev                          # http://localhost:5173 (proxies /api to :4000)
```

## Network access & deployment

Both tiers bind **every interface** (`0.0.0.0`), so the app is reachable on whatever network
the machine is currently on — not just localhost:

- Dev web (Vite): `http://<this-machine-ip>:5173` — e.g. `http://192.168.186.254:5173` on the
  office LAN. Vite proxies `/api` to Express, so LAN clients need only this one port.
- Dev API (Express): `http://<this-machine-ip>:4000`; the startup log prints every network
  URL. `HOST` env narrows the bind (e.g. `HOST=127.0.0.1` for this machine only).
- QR label payloads encode `window.location.origin`, so a label printed while browsing the
  LAN URL points at the LAN URL, and one printed on the production host points there.

Windows Firewall blocks inbound connections until a rule exists (needs an Administrator
terminal, once per port):

```powershell
netsh advfirewall firewall add rule name="DMR Digitalized web (5173)" dir=in action=allow protocol=TCP localport=5173
```

**Production (single port).** Build the web once, then let Express serve it next to the API:

```bash
cd web  && npm run build             # web/dist
cd ../server
npm run build                        # server/dist
NODE_ENV=production npm start        # UI + API on http://<server>:4000
```

`NODE_ENV=production` (or `SERVE_WEB=true`) serves `web/dist` with SPA fallback; `WEB_DIST`
overrides the directory. Put nginx/IIS in front for TLS and use `PORT`/`HOST` to match.
Before go-live also: change `AUTH_SECRET`, run `npx prisma migrate deploy`, set `SMTP_*` and
`HELPDESK_MAIL` (job-ticket inbox, default `helpdesk@sharp.co.id`), and set `CORS_ORIGIN`
only if the UI will live on a different host than the API (same-origin needs nothing).

## API overview

| Method | Path                  | Purpose                                            |
|--------|-----------------------|----------------------------------------------------|
| POST   | `/api/dmr`            | Public portal submission; emails confirmation to requester |
| GET    | `/api/assets`         | Staff: paginated list (`page`, `pageSize`, `search`, `branch`, `status`) |
| GET    | `/api/assets/:id`     | Detail incl. user, branch, DMR history             |
| POST   | `/api/assets`         | Create asset                                       |
| PUT    | `/api/assets/:id`     | Update asset + nested user block                   |
| DELETE | `/api/assets/:id`     | Delete (DMR history detached, not lost)            |
| POST   | `/api/auth/login`     | Staff login → bearer token                                |
| GET    | `/api/auth/me`        | Resolve current session                                  |
| GET    | `/api/csv/export`     | Staff CSV export (auth header; UI downloads via blob)    |
| GET    | `/api/csv/template`   | Import template with example row                   |
| POST   | `/api/csv/import`     | Bulk upsert; multipart `file` + `mode=upsert\|update\|create` |
| POST   | `/api/sync/csv`       | AD-prep sync (ADMIN): one CSV upserts users **and** assets |
| POST   | `/api/forms/wifi`     | MIS-FORM-010 Wi-Fi request (open); opens an osTicket job ticket |
| POST   | `/api/forms/share-folder` | MIS-FORM-027 share-folder permission (single or bulk list); osTicket ticket |
| POST   | `/api/forms/net`      | MIS-FORM-012 network connection for non-SEID users; osTicket ticket |
| POST   | `/api/forms/vpn`      | MIS-FORM-024 FortiClient create/activate ID; osTicket ticket |
| POST   | `/api/forms/accident` | MIS-FORM-28 incident report (ADMIN); osTicket ticket |
| GET    | `/api/forms/wifi` · `/share-folder` · `/net` · `/vpn` | MIS queues (ENGINEER/ADMIN) |
| GET    | `/api/forms/accident` | Incident register (ADMIN) |
| PATCH  | `/api/forms/{wifi,share-folder,net,vpn}/:id/status` | Pending → In Progress → Done / Rejected + MIS receipt block (assigned IP, issued password, approved permission, MAC register/delete) |
| PATCH  | `/api/forms/accident/:id` | Incident state Open → In Progress → Resolved → Closed, checklist ticks, narrative edits (ADMIN) |
| GET    | `/api/forms/mine`     | Signed-in user's own DMR + all four access-form requests |
| PUT    | `/api/settings/osticket` | Save osTicket base URL + API key (ADMIN) |
| POST   | `/api/settings/osticket/test` | Push one probe ticket with the saved credentials (ADMIN) |
| GET    | `/api/branches`       | Branch dropdown (Support-sheet reference data)     |
| GET    | `/api/ad/status`      | AD configuration probe (includes the 5-minute auto-sync cadence) |
| GET    | `/api/ad/users`       | Directory users matched by Global ID (GAY) + the assets bound to each (ADMIN) |
| POST   | `/api/settings/ad/sync` | Pull AD users now (manual "Sync AD now")          |

`GET /api/assets` also accepts `category` (device type) and `warranty=expiring|expired`.

### Hardware Asset Management (`/api/ham`, staff login)

| Method | Path                                   | Purpose |
|--------|----------------------------------------|---------|
| GET    | `/api/ham/overview`                    | KPIs, category / lifecycle / branch breakdowns, warranty alerts, 12-month maintenance spend, upcoming service, recent activity |
| POST   | `/api/ham/assets`                      | Register (receive) hardware of any category; computer / display name is the identity |
| GET    | `/api/ham/assets/:id`                  | 360° profile: custody, maintenance, depreciation schedule, warranty state, audit events, components |
| POST   | `/api/ham/assets/:id/check-out`        | Hand over to an existing or new holder (condition, due-back for loaners) → `ACTIVE` |
| POST   | `/api/ham/assets/:id/check-in`         | Return; condition + next status (`IN_STOCK` / `IN_REPAIR` / `RETIRED`) |
| POST   | `/api/ham/assets/:id/transfer`         | Move to another branch / room |
| POST   | `/api/ham/assets/:id/status`           | Lifecycle change; `DISPOSED` / `LOST` are **ADMIN only** |
| POST   | `/api/ham/assets/:id/maintenance`      | Log repair / preventive / upgrade / inspection / cleaning (cost, downtime, vendor, next due) |
| DELETE | `/api/ham/assets/:id/maintenance/:log` | Remove a log entry (ADMIN) |
| POST   | `/api/ham/assets/:id/notes`            | Free-text note on the audit timeline |
| PUT    | `/api/ham/assets/:id/parent`           | Attach / detach a component (monitor, dock, UPS) to a parent asset |
| GET    | `/api/ham/holders?q=`                  | Holder lookup for check-out |
| GET    | `/api/ham/labels?ids=a,b`              | Data for printable QR labels |
| GET    | `/api/procurement` (`?unlinked=1`)     | Goods-receipt ledger (any staff read) |
| POST   | `/api/procurement`                     | Record a goods receipt (PROCUREMENT / ADMIN) |
| PUT    | `/api/procurement/:id`                 | Edit a receipt (PROCUREMENT / ADMIN) |
| DELETE | `/api/procurement/:id`                 | Delete a receipt (ADMIN) |
| GET    | `/api/label-profiles`                  | Label & barcode profiles (staff read) |
| PUT    | `/api/label-profiles`                  | Save profiles (ADMIN) |

Completing a **REPAIR** or **REPLACE** DMR automatically writes a maintenance log entry
linked back to the DMR number.

### Procurement register & auto-link

Procurement records every IT-equipment arrival once (category, serial, supplier, PO/invoice,
purchase date & cost, warranty, useful life, salvage). MIS then registers the asset with just
a computer / display name and the serial number: the matching unlinked receipt is attached
automatically (serial first, computer name as fallback) and its purchase values are copied
onto the asset, which shows them read-only under **Goods receipt (Procurement)**. Asset
writes never set purchase fields directly (`stripFinancials`), so the ledger stays the single
source of purchase truth; editing either side's serial re-runs or drops the link.

The register itself opens with received-goods KPIs (units received, purchase value, linked to
MIS assets, awaiting link — the last one jumps straight to the unlinked cards), a toolbar
(search, category filter, awaiting-link filter) and two views: a dense list table or receipt
cards, both with warranty state chips (valid / expiring ≤ 90 days / expired).

### CSV bulk update semantics

- Rows match existing assets by **Computer Name**, falling back to **Serial Number**
  (case-insensitive) — the two keys AD exports reliably provide.
- Only columns present and non-empty in the CSV are written; blanks never wipe data.
- Unmatched rows are inserted in `upsert`/`create` modes (Computer Name required).
- User identity columns (`Global ID`, `Email`, `User Name`, `Dept`, `Branch`) upsert the
  `User` record by Global ID then e-mail — the same path the future LDAP sync will use.
- Booleans accept `yes/y/true/1/x/✓` and `no/n/false/0/-`.
- The response is a per-row report: created / updated / skipped / failed with reasons.
- HAM columns are accepted too (EN or ID headers): `Category`, `Manufacturer`/`Merk`,
  `Location`/`Lokasi`, `Cost Center`, `Supplier`, `Purchase Date`,
  `Purchase Cost`/`Harga`, `Warranty Until`/`Garansi Sampai`,
  `Useful Life`/`Masa Manfaat`, `Salvage Value`/`Nilai Sisa`, `Notes`/`Keterangan`.
  The computer name is the asset's identity everywhere — there is no separate asset-tag column.

### Hardware Asset Management rules

- **Categories:** PC, Notebook, Monitor, Printer, UPS, Network, Server, Peripheral, Other.
- **Lifecycle:** `IN_STOCK → ACTIVE (deployed) ⇄ IN_REPAIR → RETIRED → DISPOSED`, plus `LOST`.
  Disposed / lost assets are read-only for custody, transfer and maintenance.
- **Depreciation:** straight line, `(purchase cost − salvage) ÷ useful life` per year;
  useful life defaults to 4 years, salvage to 0. Book value never drops below salvage.
- **Warranty:** *expiring* = ends within 90 days, *expired* = past end date.
- **Audit trail:** every register, check-out/in, transfer, status change, maintenance,
  attachment, note and spec edit is recorded with actor and timestamp.

### Label printing (Intermec PD43)

Label output is profile-driven (`/labels/settings`, admin). The shipped default targets the
MIS **Intermec PD43 on 60 × 35 mm die-cut stock at 203 dpi**; add more profiles per printer
or stock. Each profile stores media size and gap, head dpi, font family, QR geometry
(symbol size, ECC level, quiet zone, encoded payload: profile URL / computer name / template,
position) plus which text lines print, at what point size and **where each box sits**:
the settings page is a free-position layout editor — drag the QR or any text line straight on
the true-scale label, or type exact X/Y millimetres. Sizing is real and draggable: the QR has
a blue corner handle that grows the symbol (8–60 mm), and every text box carries a blue side
sizer on the edge the text grows from — pulling it scales the type live (4–24 pt, 0.5 pt
snap), rotation-aware, so centred and right-aligned lines scale around their anchor and a
90°-rotated line is pulled vertically. Text boxes also rotate around their anchor (any
angle, 90° quick button) and align left / centre / right on it; an align toolbar lines up
edges, centres or spreads the boxes evenly, and while dragging, magnetic guides snap edges
and centres to the other elements. Positions snap to 0.5 mm and are clamped to the stock; the
fit audit warns when a (rotated) box would clip or a text line sits on the QR. Saved sizes
are user-owned: loading a profile never resets a type size or symbol size back to defaults. QR is the only symbology on the label.

**Dynamic host in QR links.** Link payloads (`data: url` or `{url}` templates) resolve their
base address per profile, in one of three modes (Settings › QR › “Base URL in QR links”):

- **Auto** (default): the server's *current* network address, read live from
  `GET /api/net/host` on every page load and combined with the port you browse on
  (5173 in dev, 4000 single-port prod, 80/443 behind a proxy). Multi-NIC hosts pick the
  address in the caller's subnet. Moving the server to another network needs **no config
  change** — labels printed afterwards carry the new address.
- **This browser**: falls back to `window.location.origin` (fine when you always browse
  via the LAN URL; wrong from `localhost`).
- **Fixed**: a literal hostname, for deployments behind a reverse proxy / DNS name.

The settings page shows the URL the QR resolves to *right now*; the print sheet and the
settings page warn whenever the resolved address is localhost. The “Scan to open” QR on
each asset profile uses the same resolution and prints the address under the symbol.

Printing happens from the browser and stays sharp because:

- The QR is a **vector SVG generated in printer-dot space** (1 mm = dpi ÷ 25.4 dots)
  and displayed at exact millimetre CSS sizes — no rasterized bitmaps reach the driver;
- the label sheet injects `@page { size: 60mm 35mm; margin: 0 }` and prints **one label per
  page**, so the die-cut step is handled by the printer's media gap;
- the settings page shows a true-scale zoomable drag/resize layout editor and a fit audit
  that warns before a layout would clip on the stock.

Driver side (once per print server): stock 60 × 35 mm gap-sensed at 203 dpi, and in the
browser print dialog use scale 100 %, margins None, headers/footers off. Darkness and speed
stay on the PD43 panel/driver (≈12–18 darkness, 4–6 ips for transfer ribbon on paper).

## Navigation & reporting (apple.com-style)

The shell is a single slim frosted bar whose entries open **dropdown sheets** like apple.com:
*Requests* (portal, my requests), *Service* (queue, DMR history, reports), *Assets* (register,
hardware, procurement, labels), *Incidents* and *Admin* — each group and leaf is role-gated,
so an engineer sees one *Service* menu, procurement one link, and **admin every group,
including the queue and reports**. Handling of finished work is split in two:

- **Queues hold open work only** (`/services`): Pending + In Progress requests with the MIS
  approval block; the moment a task is marked Done (or Rejected) it leaves the queue.
- **Reports collect closed work** (`/reports`, engineer + admin): KPIs (open now, closed all
  time, closed this month, osTicket jobs pushed), one register of every completed / rejected
  request and resolved / closed incident across DMR, 010, 012, 024, 027 and 028 — finish
  date from the status timeline, closing engineer, osTicket number — with type & time-window
  filters, a CSV export of the current view, and a **Reopen** action that puts a task back
  into its queue. Clicking a row expands its **full history**: every create / status change
  with actor and exact timestamp.
- **Audit log** (second tab on `/reports`, also engineer + admin): the chronological feed of
  *every* event in the system — request created, status transitions, approvals, and for
  incidents each state change, checklist tick and field edit (`GET /api/forms/audit`,
  filterable by form + from/to dates, CSV exportable). Sources are append-only: status
  timelines and the incident `history` column are never rewritten, reopening only appends,
  so the feed answers "who changed what, when" for an audit. The Accident register shows the
  same trail per incident under **Audit trail**.

## Security model & roles

Every area is gated by role, in the nav **and** on the API:

| Area | Route | Access |
|------|-------|--------|
| Request portal — DMR “Filled By User” (4 steps), Wi-Fi (010), Share Folder (027, single or bulk list), Network non-SEID (012), FortiClient (024) | `/portal` | public, no login; `USER` accounts file under their own name |
| My requests — own submissions, live status, issued IP/password, granted permission | `/my-requests` | any signed-in account (`USER` included) |
| Service queue — the four access-form worklists, Pending → In Progress → Done + MIS approval block | `/services` | `ENGINEER` / `ADMIN` |
| DMR history & progress (status stepper + timeline, advance/reopen) | `/history` | `ENGINEER` / `ADMIN` |
| Procurement register (goods receipts: PO, invoice, supplier, cost, warranty) | `/procurement` | `PROCUREMENT` / `ADMIN` only |
| Accident Report — MIS-FORM-28 incident register (P1–P4, checklist, chronology, signatures, Open→Closed) | `/accident` | `ADMIN` only |
| Asset dashboard & 360° profile, MIS completion tabs, HAM overview, QR labels | `/`, `/assets/:id`, `/ham`, `/labels…` | `ADMIN` only |
| CSV bulk import / export + AD-prep sync | `/import` | `ADMIN` only |
| User management, Settings (AD, SMTP, osTicket) | `/users`, `/settings` | `ADMIN` only |
| Login | `/login` | seeded dev accounts (see table above) |

Role landings: admin → dashboard, engineer → service queue, procurement → its ledger,
user/guest → request portal. An `ENGINEER` token receives 403 on every asset/HAM/
procurement/label endpoint, `PROCUREMENT` 403 outside its ledger — verified per release.

On submission the portal sends **two e-mails**: a job ticket to the MIS Helpdesk
inbox (`mail.helpdesk` setting, default `helpdesk@sharp.co.id`, Reply-To the requester so the
helpdesk mail system opens the ticket with all form details) and a relay confirmation
(request number + summary) to whoever filled the form — `requesterEmail`, falling back to the
user e-mail. The success screen tells the submitter about both mails and their send state.
Configure `SMTP_*` in `server/.env` for a real mail server; without it, mails
are captured in the dev outbox `GET /api/dev/outbox` (disabled in production).

Sessions are stateless HMAC-signed bearer tokens (`AUTH_SECRET`); delete is
ADMIN-only, import/sync is ADMIN-only, asset completion is ENGINEER+ADMIN,
accident reports are ADMIN-only. The paper form's “Password GAY” field is
intentionally **not** collected by the web app — credentials belong in AD/SSO,
not a plaintext column.

### osTicket integration (1.17.x)

Every form submission (DMR, Wi-Fi 010, Share Folder 027, Network 012, FortiClient 024,
Accident 28) POSTs a ticket to the company osTicket instance right after the record is saved.
The URL and API key are edited at runtime in **Settings › osTicket helpdesk** (stored in the
`SystemSetting` table, masked like a password, with a “Send test ticket” probe); `.env`
values remain the fallback until overridden:

- endpoint `{OSTICKET_URL}/api/tickets.json` with the `X-API-Key: {OSTICKET_API_KEY}` header
  (key issued in osTicket *Admin → Manage → API keys*; enable “API ticket creation”);
- payload: `name` = requester, `email` = requester e-mail, `subject` = auto-generated per
  form type (e.g. `DMR Request - SEID-81MIS86254`, `Accident Report - Core switch SW-KWG-01`),
  `message` = an HTML table of every submitted field;
- the returned ticket number is stored on the record (`osTicketId`) and shown on the success
  screen, the service queue, My requests and the accident register;
- **graceful by design**: without `OSTICKET_URL` / `OSTICKET_API_KEY` (or if the helpdesk is
  unreachable) the submission still succeeds and the MIS helpdesk e-mail path carries the
  ticket instead — the UI reports `push failed` rather than losing the request.

```bash
# server/.env
OSTICKET_URL=https://helpdesk.seid.sharp-world.com
OSTICKET_API_KEY=<key from osTicket admin>
```

### Computer Name convention

`SEID-<lc><DEPT><suffix>` — the portal and MIS hardware tab generate it automatically
from branch + dept code + IP:

- `lc` = 2-digit location code from the branch reference (Karawang 81, MoI 82, Swadaya 83, Bandung 13, …)
- `DEPT` = official section code from the MIS master list (MIS, ACC, SVC, HPA, …)
- `suffix` = last two digits of the 3rd IP octet (VLAN) + 4th octet zero-padded to 3 digits:
  `192.168.186.254 → 86 + 254 = 86254` → e.g. `SEID-81MIS86254`

The branch reference (44 sites: lc, code, site type such as WAREHOUSE / SLS & SVC / SALES /
SERVICE / SDSS, plus gateway-subnet-DNS where known) is seeded from `server/prisma/seed.ts`.

The department-code vocabulary is the official MIS master list (76 departments /
93 section codes, e.g. Management Information Systems→MIS, Accounting→ACC/FAC)
kept in `server/src/lib/deptCodes.ts` and served at `GET /api/reference/dept-codes`.
The generator's department picker shows the official names (multi-code departments
list every code) and pre-fills the department's default code; the code field's
datalist offers the other official codes for that department.

## Active Directory roadmap

1. Open **Settings › Active Directory sync** (admin): enable, set LDAP URL, bind DN,
   bind password and base DN — saved to the `SystemSetting` table, no redeploy needed
   (`.env` values remain the fallback).
2. Use **Test connection** for a live ldapjs bind, then **Sync users now** to pull
   `sAMAccountName → Global ID`, `cn → User name`, `mail → Email`,
   `department → Department`, `physicalDeliveryOfficeName → Branch` into `User` rows
   (branches auto-provision; `adLastSyncedAt` stamped). Once configured, the server
   re-runs `syncFromAd()` **every 5 minutes** in the background (first pass 15 s after boot),
   so the directory list stays current without anyone pressing a button.
3. **Admin › AD users** (`/ad-users`) lists every directory user with their Global ID (GAY),
   AD name, department, site, last sync and the SEID asset(s) already bound to them —
   with All / Bound / Not bound filters and links into the asset detail. The page refreshes
   its view on the same 5-minute cadence (server: `GET /api/ad/users`). In the asset detail,
   the AD-sourced naming (computer object, user name, Global ID, DN) is shown greyed out and
   read-only — it mirrors the directory, not the form.
4. The CSV paths stay available for directories that cannot be reached from the server:
   **Bulk CSV / AD sync** (`/import`, `POST /api/sync/csv`) upserts users (Global ID / e-mail)
   and assets (Computer Name / Serial) in one pass with a created/updated/failed report —
   exactly the shape an AD export will produce; the older `/api/csv/import` remains for
   asset-only maintenance with mode control.

## Security notes

- `loginPassword` and `productKey` mirror paper-form fields; encrypt at rest (or vault)
  and drop `loginPassword` once AD authentication goes live.
- No auth layer yet — add SSO/AD-backed auth before production exposure.
