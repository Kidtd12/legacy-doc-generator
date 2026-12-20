# Developer Guide

This guide describes the internal architecture, conventions, and extension points for **LegacyDoc**.

## Architecture Principles
- **Separation of Concerns:** UI components (`src/components/`), HTTP route handlers (`src/app/api/`), business services (`src/lib/{uploads,analyzer,documentation,export}/`), database access (`src/lib/db/repositories/`), security helpers (`src/lib/security/`), and validation (`src/lib/validation/`) are strictly separated.
- **Direct MySQL Access:** All persistence uses `mysql2/promise` with parameterized queries and transactions via `src/lib/db/pool.ts`. Do **not** introduce Prisma, Drizzle, Sequelize, or another ORM.
- **Next.js 16 Conventions:** Route interception lives in `src/proxy.ts` (replacing deprecated `middleware.ts`). Dynamic route `params`, `searchParams`, `cookies()`, and `headers()` are awaited Promises.
- **Static-Only Analysis:** Uploaded source files are treated as untrusted text and are never executed or imported at runtime.

## Key Subsystems

### 1. Database Pool & Repositories (`src/lib/db/`)
- `pool.ts` exports `getPool`, `queryRows`, `executeSql`, `withTransaction`, `pingDatabase`, and the `SqlParam` union type.
- Repositories enforce user ownership in SQL `WHERE` clauses (`p.user_id = ?`).
- Binary payloads live in isolated 1:1 tables (`source_file_contents`, `documentation_export_files`) so list queries stay fast and `ON DELETE CASCADE` handles cleanup atomically.

### 2. Adding a New Language Parser (`src/lib/analyzer/`)
1. Update `language-detector.ts` to recognize the new file extension(s) and mark them supported.
2. Create an adapter implementing the normalized parser interface under `src/lib/analyzer/adapters/<lang>/`.
3. Register the adapter in `src/lib/analyzer/registry.ts`.
4. Add unit tests under `src/lib/analyzer/__tests__/` covering syntax error isolation, functions, classes, imports, and resource limits.

### 3. Documentation & Mermaid Generators (`src/lib/documentation/`)
- `generator.ts` coordinates modular section generators (`project-overview.ts`, `architecture-generator.ts`, `file-documentation.ts`, `function-documentation.ts`, `class-documentation.ts`, `api-documentation.ts`, `dependency-documentation.ts`) and diagram generators under `diagrams/`.
- Always generate Mermaid IDs/labels through `utils/mermaid.ts` to prevent syntax errors and injection.
- Never fabricate code explanations or relationships that are absent from the Phase 4 AST output.

### 4. Export Engine (`src/lib/export/`)
- `markdown.ts`: Produces both `buildMarkdownFolderBundle()` (folder tree reused by ZIP) and `generateConsolidatedMarkdownExport()` (single `.md` file).
- `pdf.ts`: Server-side PDFKit renderer (`serverExternalPackages: ["pdfkit"]` in `next.config.ts`). Uses `bufferPages: true` to populate the Table of Contents and running headers/footers after laying out content.
- `zip.ts`: Reuses `jszip` to bundle the Markdown folder tree, standalone `.mmd` files, `metadata.json`, and the generated PDF. Validates every path via `sanitizeArchivePath()`.
- `service.ts`: Orchestrates ownership verification, run loading, artifact generation, SHA-256 hashing, size checks, DB persistence, and activity logging.

### 5. Running Tests & Verification
```powershell
# All unit tests (Phases 4, 5, and 6)
npx tsx --test src/lib/analyzer/__tests__/milestone-4-*.test.ts src/lib/documentation/__tests__/milestone-5-*.test.ts src/lib/export/__tests__/milestone-6-*.test.ts src/lib/security/__tests__/milestone-6-*.test.ts

# Static checks & production build
npx tsc --noEmit
npm run lint
npm run build
```

## Coding & Security Checklist for PRs
- Validate every request body, query param, and route ID with Zod.
- Call `enforceSameOrigin(request)` and `enforceRateLimit(...)` on state-changing API routes.
- Use `requireApiSession()` inside Route Handlers and `requirePageUser()` inside protected Server Components.
- Never use `dangerouslySetInnerHTML` with unvalidated HTML/SVG.
- Never return raw stack traces, internal filesystem paths, or environment values in API responses.
