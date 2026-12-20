import type { RowDataPacket } from "mysql2/promise";
import { queryRows } from "@/lib/db/pool";
import {
  getAnalysisSessionDetailForUser,
  listAnalysisSessionsForProject,
} from "@/lib/db/repositories/analysis";
import {
  getDocRunDetailForUser,
  persistDocumentationRunTransactional,
} from "@/lib/db/repositories/documentation";
import { recordActivity } from "@/lib/db/repositories/activity";
import { generateDocumentation } from "@/lib/documentation/generator";
import type {
  DocSectionSelection,
  DocumentationSourceFileMeta,
} from "@/lib/documentation/types";
import { AppError } from "@/lib/errors";
import type { DocumentationRunDetail } from "@/types/documentation";
import type { ProjectSummary } from "@/types/domain";

interface FileWithContentRow extends RowDataPacket {
  id: number;
  relative_path: string;
  filename: string;
  extension: string;
  language: string;
  size_bytes: number;
  line_count: number;
  parse_status: string;
  parse_error: string | null;
  content: string;
}

function parsePackageJsonSummary(files: ReadonlyArray<FileWithContentRow>) {
  const pkg = files.find((f) => {
    const p = f.relative_path.replaceAll("\\", "/").toLowerCase();
    return p === "package.json" || p.endsWith("/package.json");
  });
  if (!pkg) return null;

  try {
    const json = JSON.parse(pkg.content) as Record<string, unknown>;
    const deps =
      json.dependencies && typeof json.dependencies === "object"
        ? Object.keys(json.dependencies)
        : [];
    const devDeps =
      json.devDependencies && typeof json.devDependencies === "object"
        ? Object.keys(json.devDependencies)
        : [];
    return {
      name: typeof json.name === "string" ? json.name : null,
      version: typeof json.version === "string" ? json.version : null,
      dependencies: deps,
      devDependencies: devDeps,
    };
  } catch {
    return null;
  }
}

/**
 * Generates technical documentation & Mermaid diagrams strictly from a real,
 * ownership-verified Phase 4 analysis session and persists them transactionally in MySQL.
 */
export async function generateAndPersistDocumentation(input: {
  project: ProjectSummary;
  userId: number;
  analysisSessionPublicId?: string;
  sections?: Partial<DocSectionSelection>;
}): Promise<DocumentationRunDetail> {
  const sessions = await listAnalysisSessionsForProject(input.project.id, input.userId);
  const targetSession = input.analysisSessionPublicId
    ? sessions.find((s) => s.publicId === input.analysisSessionPublicId)
    : sessions.find((s) => s.status === "completed" || s.status === "partial");

  if (!targetSession) {
    throw new AppError(
      "Run Phase 4 AST analysis first (no completed or partial analysis session found for this project).",
      400,
      "NO_ANALYSIS_SESSION"
    );
  }

  if (targetSession.status === "failed") {
    throw new AppError(
      "Cannot generate documentation from a failed analysis session. Fix source errors or re-run analysis.",
      400,
      "ANALYSIS_FAILED"
    );
  }

  const analysis = await getAnalysisSessionDetailForUser(
    input.project.id,
    targetSession.publicId,
    input.userId
  );
  if (!analysis) {
    throw new AppError("Analysis session not found.", 404, "SESSION_NOT_FOUND");
  }

  // Ownership-scoped read of source files & contents (used for file docs + static CFG flowcharts)
  const fileRows = await queryRows<FileWithContentRow>(
    `SELECT
       sf.id, sf.relative_path, sf.filename, sf.extension, sf.language,
       sf.size_bytes, sf.line_count, sf.parse_status, sf.parse_error, sfc.content
     FROM source_files sf
     INNER JOIN projects p ON p.id = sf.project_id
     INNER JOIN source_file_contents sfc ON sfc.source_file_id = sf.id
     WHERE sf.project_id = ? AND p.user_id = ?
     ORDER BY sf.relative_path ASC`,
    [input.project.id, input.userId]
  );

  const sourceFiles: DocumentationSourceFileMeta[] = fileRows.map((row) => ({
    id: Number(row.id),
    relativePath: row.relative_path,
    filename: row.filename,
    extension: row.extension,
    language: row.language,
    sizeBytes: Number(row.size_bytes),
    lineCount: Number(row.line_count),
    parseStatus: row.parse_status,
    parseError: row.parse_error,
    content: row.content,
  }));

  const genResult = generateDocumentation({
    project: {
      id: input.project.id,
      publicId: input.project.publicId,
      name: input.project.name,
      description: input.project.description,
      primaryLanguage: input.project.primaryLanguage,
      projectType: input.project.projectType,
      techStack: input.project.techStack,
      versionLabel: input.project.versionLabel,
    },
    analysis,
    sourceFiles,
    packageJsonSummary: parsePackageJsonSummary(fileRows),
    sections: input.sections,
  });

  const runPublicId = await persistDocumentationRunTransactional({
    projectId: input.project.id,
    analysisSessionId: analysis.session.id,
    triggeredBy: input.userId,
    selectedSections: input.sections ?? {},
    result: genResult,
  });

  await recordActivity({
    userId: input.userId,
    projectId: input.project.id,
    action: "docs_generated",
    description: `Generated ${genResult.docs.length} doc(s) and ${genResult.diagrams.length} diagram(s) for ${input.project.name}`,
    metadata: {
      runPublicId,
      analysisSessionPublicId: analysis.session.publicId,
      status: genResult.status,
    },
  }).catch(() => undefined);

  const detail = await getDocRunDetailForUser(input.project.id, runPublicId, input.userId);
  if (!detail) {
    throw new AppError("Failed to load generated documentation run.", 500, "DOC_LOAD_FAILED");
  }
  return detail;
}
