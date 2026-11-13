# DMR Digitalized

Digitization of **MIS-FORM-006 – DMR (Data Maintenance Request)** for PC / Notebook / Printer
new-installation, repair and replacement workflows: a public user portal, a staff asset
dashboard, DMR history & progress tracking, CSV bulk maintenance, runtime-configurable
Active Directory sync, full **Hardware Asset Management (HAM)** and an Apple-style UI.

## Default staff accounts (development seed)

| Username   | Password      | Role     | Capabilities |
|------------|---------------|----------|--------------|
| `admin`    | `admin123`    | ADMIN    | Everything: users, settings, bulk CSV, delete |
| `engineer` | `engineer123` | ENGINEER | Dashboard, MIS completion, history progress |
| `procurement` | `procure123` | PROCUREMENT | Goods-receipt register (Procurement page) |

Change these immediately in **Settings › User Management** for any real deployment.

## Stack

| Layer    | Choice                                              |
|----------|-----------------------------------------------------|
| Frontend | React 18 (Vite) + Tailwind CSS 4 + react-hook-form  |
| Backend  | Node.js + Express (TypeScript)                      |
| Database | PostgreSQL 16 via Prisma ORM                        |
| CSV      | `csv-parser` (server import), `papaparse` (client preview & server-safe parsing) |
| AD/LDAP  | `ldapjs` ready (stub service, attribute map defined) |

## Repository layout

```
server/               Express API + Prisma schema
  prisma/schema.prisma   Branch / User / Asset / DmrRequest models (MIS-FORM-006 fields)
  prisma/seed.ts         Branch reference data (form "Support" sheet) + demo asset
  src/lib/               csv column mapping, zod validators, error handling
  src/services/          asset, dmr, csvImport (bulk upsert), csvExport, ad (stub), ham, assetEvents
  src/routes/            /api/assets, /api/dmr, /api/csv, /api/branches, /api/ad, /api/ham
web/                  Vite React app (dashboard, DMR form, CSV bulk upload, HAM overview/profile/labels)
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
| GET    | `/api/branches`       | Branch dropdown (Support-sheet reference data)     |
| GET    | `/api/ad/status`      | AD configuration probe                             |
| POST   | `/api/ad/sync`        | 501 until LDAP credentials are provisioned         |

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
the true-scale label, pull the QR's corner handle to resize it, or type exact X/Y millimetres.
Positions snap to 0.5 mm and are clamped to the stock; the fit audit warns when a box would
clip or a text line sits on the QR. QR is the only symbology on the label.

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

| Screen | Route | Access |
|--------|-------|--------|
| Hardware overview dashboard | `/ham` | staff |
| Procurement register (goods receipts: PO, invoice, supplier, cost, warranty) | `/procurement` | staff read · PROCUREMENT/ADMIN write |
| Asset profile (Overview · Custody · Maintenance · Finance · Timeline · Components) | `/assets/:id` | staff |
| QR label sheet (A4 sticker or 62 mm label printer; QR opens the profile) | `/labels?ids=…` | staff |
| Label & QR profiles (stock size, dpi, QR geometry, drag layout, text sizes) | `/labels/settings` | `ADMIN` |

## Security model & roles

The paper form's two halves are separated in the app:

| Area | Route | Access |
|------|-------|--------|
| DMR portal — “Filled By User” band (requester, user & branch, PC/NoteBook, computer name, IP, printers, problem, **special request for applications**) | `/portal` | public, no login; hidden from the nav once staff sign in |
| Asset dashboard, MIS completion tabs (hardware, network, OS, security, software) | `/`, `/assets/:id/edit` | staff login (`ENGINEER` or `ADMIN`) |
| DMR history & progress (status stepper + timeline, advance/reopen) | `/history` | staff login |
| Procurement register (goods receipts) | `/procurement` | staff read; write: `PROCUREMENT` / `ADMIN` |
| CSV bulk import / export (AD maintenance) | `/import` | `ADMIN` only |
| User management (add / edit role / remove logins) | `/users` | `ADMIN` only |
| Settings (AD sync + SMTP, stored in DB at runtime) | `/settings` | `ADMIN` only |
| Login | `/login` | seeded dev accounts (see table above) |

On submission the portal sends **two e-mails**: a job ticket to the MIS Helpdesk
inbox (`mail.helpdesk` setting, default `helpdesk@sharp.co.id`, Reply-To the requester so the
helpdesk mail system opens the ticket with all form details) and a relay confirmation
(request number + summary) to whoever filled the form — `requesterEmail`, falling back to the
user e-mail. The success screen tells the submitter about both mails and their send state.
Configure `SMTP_*` in `server/.env` for a real mail server; without it, mails
are captured in the dev outbox `GET /api/dev/outbox` (disabled in production).

Sessions are stateless HMAC-signed bearer tokens (`AUTH_SECRET`); delete is
ADMIN-only, import is ADMIN-only, asset completion is ENGINEER+ADMIN. The
paper form's “Password GAY” field is intentionally **not** collected by the
web app — credentials belong in AD/SSO, not a plaintext column.

### Computer Name convention

`SEID-<lc><DEPT><suffix>` — the portal and MIS hardware tab generate it automatically
from branch + dept code + IP:

- `lc` = 2-digit location code from the branch reference (Karawang 81, MoI 82, Swadaya 83, Bandung 13, …)
- `DEPT` = department code in caps (MIS, FIN, SAL, SVC, WHS, …)
- `suffix` = last two digits of the 3rd IP octet (VLAN) + 4th octet zero-padded to 3 digits:
  `192.168.186.254 → 86 + 254 = 86254` → e.g. `SEID-81MIS86254`

The branch reference (44 sites: lc, code, site type such as WAREHOUSE / SLS & SVC / SALES /
SERVICE / SDSS, plus gateway-subnet-DNS where known) is seeded from `server/prisma/seed.ts`.

The department-code vocabulary (100 departments → ranked 3/4-letter codes, e.g.
ACCOUNTING→FAC, TV→TPR/TMC/TDE) is parsed from the real asset list into
`server/src/lib/deptCodes.ts` and served at `GET /api/reference/dept-codes`; the
generator's department picker pre-fills each department's most-used code.

## Active Directory roadmap

1. Open **Settings › Active Directory sync** (admin): enable, set LDAP URL, bind DN,
   bind password and base DN — saved to the `SystemSetting` table, no redeploy needed
   (`.env` values remain the fallback).
2. Use **Test connection** for a live ldapjs bind, then **Sync users now** to pull
   `sAMAccountName → Global ID`, `cn → User name`, `mail → Email`,
   `department → Department`, `physicalDeliveryOfficeName → Branch` into `User` rows
   (branches auto-provision; `adLastSyncedAt` stamped).
3. The CSV import path stays available for directories that cannot be reached from
   the server; it upserts the same identity fields.

## Security notes

- `loginPassword` and `productKey` mirror paper-form fields; encrypt at rest (or vault)
  and drop `loginPassword` once AD authentication goes live.
- No auth layer yet — add SSO/AD-backed auth before production exposure.
