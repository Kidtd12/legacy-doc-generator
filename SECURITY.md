# Security Policy & Architecture

**Automated Legacy Code Documentation Generator (LegacyDoc)** processes untrusted user-uploaded source code and generates shareable documentation exports. Security controls are enforced server-side across every layer.

## Security Controls Implemented

### Authentication & Session Security
- Passwords hashed using Node.js `crypto.scrypt` with per-user random salts and constant-time verification (`crypto.timingSafeEqual`).
- Opaque random session tokens stored in HTTP-only, `SameSite=Lax` cookies; only the SHA-256 token hash is stored in MySQL (`sessions.token_hash`).
- `src/proxy.ts` provides optimistic cookie-presence redirects on protected routes (`/dashboard`, `/projects`, `/documentation`, `/analysis-history`, `/exports`, `/settings`), while authoritative session validation runs against MySQL in Server Components and Route Handlers.

### Authorization & IDOR Prevention
- Every project, source file, analysis session, documentation run, and export record enforces ownership checks on the server (`WHERE p.user_id = ?`, and `e.user_id = ?` for exports).
- Public UUIDs (`public_id`) are used in URLs and validated strictly via Zod before querying MySQL.
- Cross-user lookups return `404` without revealing whether another user's resource exists.

### SQL Injection Prevention
- All database access uses `mysql2/promise` parameterized prepared statements (`?` placeholders).
- Dynamic `LIMIT` clauses are clamped strictly to finite integers in repository helpers.
- No string interpolation of user input occurs in SQL statements.

### CSRF, Rate Limiting & HTTP Headers
- State-changing API routes (`POST`, `PATCH`, `DELETE`) verify same-origin `Origin`/`Referer` headers against `Host`/`X-Forwarded-Host` (`src/lib/security/csrf.ts`).
- Sliding-window rate limiting (`src/lib/security/rate-limit.ts`) protects authentication, file uploads, AST analysis, documentation generation, and export creation routes.
- Global HTTP response headers configured in `next.config.ts`:
  - `Content-Security-Policy`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy`
  - `X-DNS-Prefetch-Control: off`

### Upload & Static Analysis Safety
- Uploaded source files are **never executed**, compiled, installed, or evaluated.
- Uploads enforce allowlisted extensions, file count/size caps, UTF-8 text checks, binary rejection, and safe relative path normalization.
- ZIP uploads enforce extraction size limits (ZIP bomb protection) and block `..`, absolute paths, and drive letters (ZIP Slip protection).
- AST analysis enforces file size caps, nesting depth limits, and fault isolation per file.

### Safe Rendering (Markdown, Mermaid, SVG)
- `MarkdownViewer` uses `react-markdown` with `remark-gfm` and `skipHtml` (zero `dangerouslySetInnerHTML`), syntax-highlights via `lowlight` HAST → React nodes, and allowlists only `http://`, `https://`, and `#` links.
- `MermaidDiagramCard` initializes Mermaid with `securityLevel: "strict"` and passes rendered SVG markup through `sanitizeSvgForInlineRender()` (strips `<script>`, `<iframe>`, `<object>`, `<embed>`, `<applet>`, `on*` event attributes, `javascript:`/`vbscript:`/`data:text/html` URIs, XML DOCTYPEs, and CSS `expression()`).

### Export & Download Protection
- Export artifacts are stored in the isolated `documentation_export_files` MySQL `LONGBLOB` table — never inside `public/` or arbitrary disk paths.
- Archive builders validate every entry path via `sanitizeArchivePath()`, blocking traversal, Windows reserved names, and secret filenames (`.env*`, `id_rsa`, `*.pem`, `*.key`, `credentials.json`, `.npmrc`, etc.).
- Download responses verify ownership, set `Content-Disposition: attachment` (RFC-5987 safe, CRLF stripped), `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store, max-age=0`, and `X-Export-SHA256`.
- Hard caps limit artifact sizes (25 MB), ZIP entry counts (2,000), PDF document counts (500), and diagram counts (150).

### Secret & Error Handling
- Credentials and session settings reside strictly in `.env.local` (gitignored).
- API error responses (`src/lib/errors.ts`) never expose stack traces, internal filesystem paths, SQL queries, or environment variables; full diagnostic details stay in server logs.

## Known Production Considerations
- Rotate database credentials immediately if ever pasted in chat, terminals, or shared logs.
- Use HTTPS (`Secure` cookie flag) and a reverse proxy / distributed Redis rate limiter for multi-instance production deployments.
