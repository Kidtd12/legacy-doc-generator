# Installation Guide

This guide explains how to install, configure, and run **Automated Legacy Code Documentation Generator (LegacyDoc)** locally.

## Prerequisites

- **Node.js** `22.x` LTS (verified on `22.17.1`) and **npm** `10.x`
- **MySQL Server** `8.0+` or `8.4 LTS` (verified on Oracle MySQL Server `8.4.9`)
- **Git** (optional, for cloning)

> **Windows note:** If XAMPP/MariaDB is also installed on your machine, ensure only one database server listens on port `3306`, or configure MySQL on a dedicated port and match `DB_PORT` in `.env.local`.

## 1. Install Dependencies

```powershell
cd path\to\legacy-doc-generator
npm install
```

## 2. Configure Environment Variables

Create `.env.local` in the project root (copied from `.env.example`):

```env
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password_here
DB_NAME=legacy_doc_generator
SESSION_COOKIE_NAME=ldg_session
SESSION_TTL_DAYS=7
```

Never commit `.env.local` to version control (it is excluded by `.gitignore`).

## 3. Initialize & Migrate MySQL Database

Ensure the MySQL Windows/system service is running, then execute:

```powershell
npm run db:init
npm run db:migrate:phase3
npm run db:migrate:phase4
npm run db:migrate:phase5
npm run db:migrate:phase6
```

All migration scripts are idempotent and preserve existing records.

After running all scripts, `legacy_doc_generator` will contain `16` InnoDB tables using `utf8mb4_unicode_ci`.

## 4. Run in Development

```powershell
npm run dev
```

Verify the database connection:
- Visit `http://localhost:3000/api/health`
- Expected response: HTTP `200` with healthy MySQL connectivity status.

## 5. Run Quality Checks & Production Build

```powershell
npx tsc --noEmit
npm run lint
npm run build
npm run start
```

> **Note:** `next/font/google` downloads font metadata during `npm run build`, so outbound internet access is required on first build.

## Troubleshooting

- **`ER_ACCESS_DENIED_ERROR`:** Double-check `DB_USER` and `DB_PASSWORD` in `.env.local`. If your password contains special characters, avoid adding extra quotes unless required by your shell.
- **`ECONNREFUSED` on `127.0.0.1:3306`:** Verify the MySQL service is running (Windows Services → `MySQL84`).
- **Missing tables or columns:** Re-run the idempotent migration commands in order (`db:init` through `db:migrate:phase6`).
- **PDFKit build issues:** Confirm `serverExternalPackages: ["pdfkit"]` remains configured in `next.config.ts`.
