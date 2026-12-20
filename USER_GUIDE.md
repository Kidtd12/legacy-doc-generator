# User Guide

Welcome to **LegacyDoc (Automated Legacy Code Documentation Generator)**. This guide walks through every workflow supported by the application.

## 1. Register and Sign In
1. Visit `/register` to create an account with your name, email, and a strong password.
2. Sign in anytime at `/login`. Sessions are stored securely using HTTP-only cookies backed by MySQL.
3. Manage your profile, password, theme (Light / Dark), or account deletion from **Settings** (`/settings`).

## 2. Create and Manage Projects
1. Open **My Projects** (`/projects`) and click **New Project**.
2. Enter the project name, optional description, primary language, project type, version label, and tech stack.
3. Use search, language filter, status filter, sorting, pagination, and Grid/Table toggles to organize projects.
4. Open any project to enter its dedicated **Project Workspace** (`/projects/[projectId]`).

## 3. Upload Legacy Source Code
Inside a project workspace, click **Upload Files** (or navigate to **Files**). Supported methods:
- **Single or multiple files** (drag-and-drop or Browse Files)
- **Entire folders** (preserves nested directory paths)
- **ZIP archives** (safely extracted with ZIP Slip, size, and secret-file validation)

Duplicate handling lets you skip or replace existing paths cleanly.

## 4. Explore & Preview Source Code
Open the **Files** tab to use the 3-column IDE workspace:
- **File Explorer:** Expand/collapse nested folders, search files by name/path, select files, or delete files with confirmation.
- **Code Viewer:** Always-dark syntax-highlighted preview (`lowlight`) with line numbers, open file tabs, and copy button.
- **File Info & Quick Actions:** Inspect language, size, line count, and last modified date.

## 5. Run AST Static Analysis
1. Click **Analyze Project** in the workspace header or open the **Analysis** tab.
2. Wait for the static Babel AST parser to inspect all supported JavaScript, JSX, TypeScript, and TSX files.
3. Review extracted data across 7 tabs:
   - **Overview:** Summary metrics and analysis session selector.
   - **Functions:** Parameters, return types, async/generator/export status, locations, search/filter.
   - **Classes:** Properties, constructors, methods, inheritance, interfaces, enums, types.
   - **Dependencies:** Internal, external, built-in, and unresolved imports.
   - **API Endpoints:** Detected Next.js App Router and Express routes with HTTP methods and handlers.
   - **Relationships:** Static `CALLS`, `IMPORTS`, `EXTENDS`, `IMPLEMENTS`, `USES`, and `CONTAINS` links.
   - **Errors:** File path, line/column, and parser error details for malformed or unsupported files.
4. View all past runs across projects on **Analysis History** (`/analysis-history`).

## 6. Generate & Explore Documentation and Diagrams
1. Open the **Documentation** tab and click **Generate Documentation**.
2. Select an analysis session and the documentation sections you want to generate.
3. Browse 9 structured sections: Project Overview, Architecture, File Documentation, Functions, Classes & Interfaces, API Reference, Dependencies, Relationships, and Diagrams.
4. Use the version dropdown to switch between historical documentation runs.
5. In the **Diagrams** section, inspect interactive Mermaid diagrams with zoom controls, copy Mermaid source, or download sanitized `.svg` files.
6. Browse documentation runs across all projects on **Documentation** (`/documentation`).

## 7. Export Documentation (Markdown, PDF, ZIP)
Open the **Export** tab inside a project workspace:
1. Choose an export format:
   - **Markdown (`.md`):** Consolidated portable Markdown file with TOC, metadata, and Mermaid code fences.
   - **PDF (`.pdf`):** Server-generated A4 PDF with cover page, table of contents, page numbers, headers/footers, styled tables, and code blocks.
     - _Note: Mermaid diagrams are embedded as formatted Mermaid source specifications in PDF exports (headless browser rasterization is not bundled on the server)._
   - **Complete ZIP (`.zip`):** Self-contained archive containing `README.md`, `index.md`, categorized Markdown folders, `project-documentation.pdf`, standalone `.mmd` files (+ `.md` companions), and `metadata.json`.
2. Choose a documentation run version, toggle **Include Mermaid diagrams**, and pick which sections to export.
3. Click **Generate Export**. Once completed, click **Download** directly or revisit it anytime in the project's **Export History** table.

## 8. Manage Export History Across Projects
Visit **Exports** (`/exports`) in the sidebar to:
- View summary counts for Markdown, PDF, and ZIP exports.
- Filter exports by format.
- Jump back to the source project workspace.
- Download completed artifacts or permanently delete export records (with confirmation).
