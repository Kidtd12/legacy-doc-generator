# Automated Legacy Code Documentation Generator (LegacyDoc)

## 1. Project Title
**Automated Legacy Code Documentation Generator** (`LegacyDoc`)

## 2. Project Description
`LegacyDoc` is a full-stack, web-based static code analysis and automated technical documentation platform built with Next.js (App Router), TypeScript, Tailwind CSS, MySQL 8.4 (`mysql2/promise`), Babel AST parsing, and Mermaid.js. Developers can upload undocumented JavaScript/TypeScript projects, inspect them in a built-in IDE-style explorer, analyze them statically via Abstract Syntax Trees (AST), automatically generate structured technical documentation and Mermaid diagrams, and export the results as Markdown, PDF, or complete ZIP archives.

## 3. Problem Statement
Legacy software repositories frequently lack accurate, up-to-date technical documentation. Reading every source file manually to map functions, classes, API routes, dependencies, and module relationships is slow and error-prone. Teams need a safe, repeatable platform that extracts factual code structures directly from source files without executing untrusted code.

## 4. Project Objectives
- Provide secure, session-based multi-user project management for legacy codebases.
- Accept single files, multiple files, folders, and ZIP archives safely without executing uploaded code.
- Parse JavaScript, JSX, TypeScript, and TSX source code using real AST analysis (not regex-only parsing).
- Persist extracted code components, API endpoints, dependencies, and static relationships in a normalized MySQL database.
- Automatically generate factual technical documentation and interactive Mermaid diagrams from analysis results.
- Export complete or section-filtered documentation in Markdown, PDF, and self-contained ZIP formats with persistent export history.

## 5. Main Features
- **Authentication & Account Management:** Registration, login, logout, `crypto.scrypt` password hashing, DB-backed SHA-256 hashed session tokens, profile/password/account management.
- **Project Management:** Full CRUD, search, language/status filters, sorting, pagination, card & table views, deletion confirmations, strict per-user ownership isolation.
- **Secure Source Code Upload:** Single files, multiple files, nested folder uploads, and ZIP archives with size caps, allowlisted types, binary detection, duplicate strategies, and ZIP Slip/bomb protection.
- **IDE-Style Explorer & Code Preview:** Collapsible folder tree, file search, multi-tab code viewer, syntax highlighting via `lowlight`, line numbers, copy/delete actions, and file metadata sidebar.
- **AST-Based Static Analysis Engine:** Modular adapter architecture using `@babel/parser`, `@babel/traverse`, and `@babel/types` to extract functions, methods, classes, interfaces, enums, type aliases, namespaces, imports/dependencies (`package.json`-aware), Next.js App Router & Express API routes, and static relationships (`CALLS`, `IMPORTS`, `EXTENDS`, `IMPLEMENTS`, `USES`, `CONTAINS`).
- **Automated Documentation Generator:** Generates Project Overview, Architecture, File-by-file, Function/Method, Class, Interface, API Reference, Dependency, and Relationship documentation with version history (`documentation_runs`).
- **Interactive Mermaid Diagram Viewer:** Generates Class, Dependency, Architecture, Function Relationship, and static Function Flowchart diagrams rendered with `securityLevel: "strict"`, SVG sanitization, zoom, copy source, and SVG download.
- **Documentation Export & History:** Export consolidated Markdown (`.md`), formatted server-side A4 PDF (`.pdf` via PDFKit), or complete ZIP packages (`.zip` with organized folders, `README.md`, `index.md`, PDF, `.mmd` files, and `metadata.json`), plus a cross-project `/exports` management hub.
- **Light & Dark Themes:** Lavender-white light theme, midnight dark theme, deep navy sidebar, indigo-violet accents, and persistent always-dark code viewer surface.

## 6. Technology Stack
| Layer | Technology |
| :--- | :--- |
| Framework | Next.js `16.5.3` (App Router, `src/proxy.ts`) |
| UI Library | React `19.3.1`, Lucide React |
| Language | TypeScript (strict mode) |
| Styling | Tailwind CSS `4.3.3` |
| Database | MySQL `8.4 LTS` (InnoDB, `utf8mb4_unicode_ci`) |
| DB Driver | `mysql2/promise` (direct parameterized SQL, **no ORM**) |
| Validation | Zod `4.6.7` |
| AST Analysis | `@babel/parser`, `@babel/traverse`, `@babel/types` |
| Code Highlighting | `lowlight` `3.3.0` |
| Markdown Rendering | `react-markdown`, `remark-gfm` (`skipHtml`, zero `dangerouslySetInnerHTML`) |
| Diagrams | Mermaid `13.0.0` |
| PDF Generation | `pdfkit` (server-side, listed in `serverExternalPackages`) |
| ZIP Handling | `jszip` `3.10.2` |
| Testing | Node.js built-in test runner via `tsx --test` |

## 7. System Architecture
```text
Browser / UI (React 19 + Tailwind CSS 4)
        │
        ▼
Next.js 16 App Router (Server Components, Route Handlers, src/proxy.ts)
        ├── Security Layer (CSRF Origin check, sliding-window rate limiter, Zod, SVG/filename sanitizers)
        ├── Auth Layer (scrypt passwords, DB-backed hashed session tokens, DAL)
        ├── Upload Service (validation, ZIP Slip/bomb checks, UTF-8 check)
        ├── AST Analysis Engine (language detection, Babel adapter registry, resolver, orchestrator)
        ├── Documentation Engine (section generators, Mermaid generators, templates)
        └── Export Engine (Markdown folder/single builder, PDFKit generator, JSZip packager)
        │
        ▼
Repository Layer (parameterized SQL, transactions, ownership scoping)
        │
        ▼
MySQL 8.4 LTS (16 normalized tables via mysql2/promise connection pool)
```

## 8. Database Overview
Schema file: [`database/schema.sql`](./database/schema.sql)

Core tables (`16` total, InnoDB, `utf8mb4_unicode_ci`):
1. `users` — Developer accounts and `scrypt` password hashes.
2. `sessions` — DB-backed opaque session token SHA-256 hashes and expirations.
3. `projects` — User-owned projects, metadata, language, type, tech stack, and status.
4. `source_files` — Uploaded file metadata, relative path, MIME type, size, hash, and parse status.
5. `source_file_contents` — Isolated 1:1 raw UTF-8 source contents (never stored in `public/`).
6. `analysis_sessions` — AST analysis execution history, status, progress, metrics, and error payloads.
7. `code_components` — Extracted classes, interfaces, functions, methods, constructors, enums, types, namespaces, and properties.
8. `component_relationships` — Static relationships (`extends`, `implements`, `calls`, `imports`, `uses`, `contains`, `instantiates`, `references`).
9. `api_endpoints` — Detected HTTP endpoints, methods, route paths, framework, handlers, middlewares, and dynamic flags.
10. `dependencies` — File-level imports, requires, re-exports, and dynamic imports.
11. `generated_docs` — Stored Markdown documents linked to analysis sessions and generation runs.
12. `generated_diagrams` — Stored Mermaid source code linked to analysis sessions and generation runs.
13. `documentation_runs` — Tracks documentation generation runs and preserves version history.
14. `activity_logs` — Audit/activity feed for dashboard events.
15. `documentation_exports` — Export history records, format, selected sections, status, SHA-256 hash, size, warnings, and errors.
16. `documentation_export_files` — Isolated 1:1 binary export artifact storage (`LONGBLOB`, protected download only).

## 9. Project Structure
```text
legacy-doc-generator/
├── database/
│   ├── schema.sql
│   └── scripts/
│       ├── init-db.ts
│       ├── migrate-phase3.ts
│       ├── migrate-phase4.ts
│       ├── migrate-phase5.ts
│       └── migrate-phase6.ts
├── src/
│   ├── proxy.ts
│   ├── app/
│   │   ├── (auth)/             # /login, /register
│   │   ├── (dashboard)/        # /dashboard, /projects, /projects/[projectId], /documentation, /analysis-history, /exports, /settings
│   │   └── api/                # health, auth, projects, files, analysis, documentation, exports
│   ├── components/
│   │   ├── analysis/
│   │   ├── auth/
│   │   ├── documentation/
│   │   ├── export/
│   │   ├── files/
│   │   ├── layout/
│   │   ├── projects/
│   │   └── ui/
│   ├── lib/
│   │   ├── analyzer/           # Phase 4 AST engine + adapters/js-ts + unit tests
│   │   ├── auth/               # password, session, dal
│   │   ├── db/                 # pool.ts + repositories/
│   │   ├── documentation/      # Phase 5 doc & Mermaid generators + unit tests
│   │   ├── export/             # Phase 6 Markdown, PDF, ZIP exporters + service + unit tests
│   │   ├── security/           # csrf, rate-limit, sanitize + unit tests
│   │   ├── uploads/            # validator, service
│   │   └── validation/         # Zod schemas
│   └── types/                  # domain.ts, analysis.ts, documentation.ts, export.ts
├── INSTALLATION.md
├── USER_GUIDE.md
├── DEVELOPER_GUIDE.md
├── SECURITY.md
└── README.md
```

## 10. Installation Requirements
- Node.js `22.x` LTS (tested on `22.17.1`) and npm `10.x`
- MySQL Server `8.0+` or `8.4 LTS`
- Git

See [`INSTALLATION.md`](./INSTALLATION.md) for step-by-step instructions.

## 11. Environment Configuration
Copy `.env.example` to `.env.local` (never commit `.env.local`):
```env
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password_here
DB_NAME=legacy_doc_generator
SESSION_COOKIE_NAME=ldg_session
SESSION_TTL_DAYS=7
```

## 12. MySQL Database Setup
Create the database (or allow `npm run db:init` to create it):
```sql
CREATE DATABASE IF NOT EXISTS legacy_doc_generator
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

## 13. Database Migration Instructions
Run idempotent initialization and migrations in order:
```powershell
npm run db:init
npm run db:migrate:phase3
npm run db:migrate:phase4
npm run db:migrate:phase5
npm run db:migrate:phase6
```

## 14. Development Instructions
```powershell
npm install
npm run dev
```
Open `http://localhost:3000` and verify `http://localhost:3000/api/health` reports a healthy MySQL connection.

## 15. Production Build Instructions
```powershell
npx tsc --noEmit
npm run lint
npm run build
npm run start
```

## 16. Testing Instructions
Run unit tests (Phases 4, 5, and 6):
```powershell
npx tsx --test src/lib/analyzer/__tests__/milestone-4-*.test.ts src/lib/documentation/__tests__/milestone-5-*.test.ts src/lib/export/__tests__/milestone-6-*.test.ts src/lib/security/__tests__/milestone-6-*.test.ts
```

## 17. User Guide
See [`USER_GUIDE.md`](./USER_GUIDE.md) for instructions on creating projects, uploading files, analyzing source code, exploring generated docs and diagrams, exporting archives, and managing export history.

## 18. Export Functionality
- **Markdown (`.md`):** Consolidated single-file download with metadata table, table of contents, selected sections, and fenced Mermaid code blocks.
- **PDF (`.pdf`):** Server-generated A4 report using `pdfkit` with cover page, dynamic table of contents with page numbers, running headers/footers, section page breaks, styled GFM tables, and formatted monospace code blocks.
- **Complete ZIP (`.zip`):** Organized self-contained package including `README.md`, `index.md`, categorized Markdown folders (`overview/`, `files/`, `functions/`, `classes/`, `apis/`, `dependencies/`, `relationships/`), `project-documentation.pdf`, Mermaid `.mmd` files + companion `.md` wrappers, and `metadata.json`.
- **Export History (`/exports` & Project Export Tab):** View, filter by format, download completed exports, inspect warnings/failures, and delete exports securely.

## 19. Security Considerations
See [`SECURITY.md`](./SECURITY.md) for full details. Key controls include:
- Parameterized SQL exclusively via `mysql2/promise`.
- Strict ownership checks on every project, file, analysis, documentation, and export endpoint.
- HTTP security headers (CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`).
- Same-origin CSRF enforcement and sliding-window rate limiting on state-changing API routes.
- ZIP Slip, path traversal, secret-file exclusion, and artifact size enforcement.
- Zero execution of uploaded source code; safe Markdown (`skipHtml`) and sanitized Mermaid SVG rendering.

## 20. Known Limitations
- **AST Language Support:** Full AST parsing currently supports JavaScript, JSX, TypeScript, and TSX. Other uploaded languages are stored and previewable with syntax highlighting, and marked unsupported during AST analysis.
- **Static Analysis Scope:** Runtime-generated functions, reflection, dynamic property dispatch, and arbitrary dynamic imports cannot be resolved statically and are flagged as unresolved rather than guessed.
- **PDF Diagram Rasterization:** Because a headless Chromium browser is not bundled in the server runtime, server-side PDF exports embed formatted Mermaid source specifications with an explicit note rather than rasterized PNG images. Standalone `.mmd` files are included in the ZIP package, and SVG downloads are available in the interactive Diagram Viewer.
- **In-Memory Rate Limiter:** Rate limiting uses an in-memory sliding-window store suitable for single-instance deployments; multi-instance production deployments should back rate limiting with Redis or an API gateway.

## 21. Future Improvements
- Add Tree-sitter or dedicated AST adapters for Python, Java, C#, and PHP.
- Add optional server-side Mermaid-to-PNG/SVG rendering (e.g., via headless browser worker queue) for embedded raster diagrams inside PDF reports.
- Support asynchronous background job queues for very large repositories and incremental per-file re-analysis.
- Add optional Git repository import (read-only shallow clone) and Redis-backed distributed rate limiting.
