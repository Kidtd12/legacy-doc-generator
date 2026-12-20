import type { RowDataPacket } from "mysql2/promise";
import { queryRows } from "@/lib/db/pool";
import { analyzeSourceFiles } from "@/lib/analyzer/service";
import type { ParserErrorItem, SourceInput } from "@/lib/analyzer/types";
import {
  createAnalysisSessionRow,
  getAnalysisSessionDetailForUser,
  persistAnalysisResultsTransactional,
} from "@/lib/db/repositories/analysis";
import { recordActivity } from "@/lib/db/repositories/activity";
import { AppError } from "@/lib/errors";
import type { AnalysisMetrics, AnalysisSessionDetail, AnalysisSessionStatus } from "@/types/analysis";
import type { ProjectSummary } from "@/types/domain";

interface ProjectFileWithContentRow extends RowDataPacket {
  id: number;
  relative_path: string;
  filename: string;
  language: string;
  content: string;
}

/**
 * Runs real AST static analysis across all uploaded source files belonging to
 * an authenticated user's project, persists results transactionally in MySQL,
 * and returns the complete stored analysis session detail.
 */
export async function runProjectAnalysis(
  project: ProjectSummary,
  userId: number
): Promise<AnalysisSessionDetail> {
  // Always enforce project ownership in the content read query.
  const fileRows = await queryRows<ProjectFileWithContentRow>(
    `SELECT sf.id, sf.relative_path, sf.filename, sf.language, sfc.content
     FROM source_files sf
     INNER JOIN projects p ON p.id = sf.project_id
     INNER JOIN source_file_contents sfc ON sfc.source_file_id = sf.id
     WHERE sf.project_id = ? AND p.user_id = ?
     ORDER BY sf.relative_path ASC`,
    [project.id, userId]
  );

  if (fileRows.length === 0) {
    throw new AppError(
      "Upload at least one source file before running AST analysis.",
      400,
      "EMPTY_PROJECT"
    );
  }

  const fileIdByPath = new Map<string, number>();
  const inputs: SourceInput[] = fileRows.map((row) => {
    fileIdByPath.set(row.relative_path, Number(row.id));
    return {
      fileId: Number(row.id),
      filePath: row.relative_path,
      fileName: row.filename,
      content: row.content,
      declaredLanguage: row.language,
    };
  });

  const session = await createAnalysisSessionRow({
    projectId: project.id,
    triggeredBy: userId,
    totalFiles: inputs.length,
  });

  const batch = analyzeSourceFiles(inputs);
  const allErrors: ParserErrorItem[] = [];

  let functionsCount = 0;
  let methodsCount = 0;
  let classesCount = 0;
  let interfacesCount = 0;
  let propertiesCount = 0;
  let enumsCount = 0;
  let typeAliasesCount = 0;
  let namespacesCount = 0;
  let dependenciesCount = 0;
  let apiEndpointsCount = 0;
  let relationshipsCount = 0;

  for (const res of batch.results) {
    functionsCount += res.functions.length;
    methodsCount += res.methods.length;
    classesCount += res.classes.length;
    interfacesCount += res.interfaces.length;
    propertiesCount += res.classes.reduce((sum, c) => sum + c.properties.length, 0);
    enumsCount += res.enums.length;
    typeAliasesCount += res.typeAliases.length;
    namespacesCount += res.namespaces.length;
    dependenciesCount += res.dependencies.length;
    apiEndpointsCount += res.apiEndpoints.length;
    relationshipsCount += res.relationships.length;
    allErrors.push(...res.errors);
  }

  const metrics: AnalysisMetrics = {
    totalFiles: batch.totalFiles,
    analyzedFiles: batch.parsedFiles,
    partialFiles: batch.partialFiles,
    unsupportedFiles: batch.unsupportedFiles,
    failedFiles: batch.errorFiles,
    functionsCount,
    methodsCount,
    classesCount,
    interfacesCount,
    propertiesCount,
    enumsCount,
    typeAliasesCount,
    namespacesCount,
    dependenciesCount,
    apiEndpointsCount,
    relationshipsCount,
    errorsCount: allErrors.length,
  };

  let status: AnalysisSessionStatus = "completed";
  if (batch.parsedFiles === 0 && batch.partialFiles === 0 && batch.errorFiles > 0) {
    status = "failed";
  } else if (batch.partialFiles > 0 || batch.errorFiles > 0 || batch.unsupportedFiles > 0) {
    status = "partial";
  }

  await persistAnalysisResultsTransactional({
    projectId: project.id,
    sessionId: session.id,
    results: batch.results,
    fileIdByPath,
    metrics,
    status,
    errors: allErrors,
  });

  await recordActivity({
    userId,
    projectId: project.id,
    action: status === "failed" ? "analysis_failed" : "analysis_completed",
    description: `Analyzed ${project.name}: ${batch.parsedFiles + batch.partialFiles}/${batch.totalFiles} file(s) parsed, ${functionsCount} functions, ${classesCount} classes`,
    metadata: {
      sessionPublicId: session.publicId,
      status,
      apiEndpointsCount,
      dependenciesCount,
    },
  }).catch(() => undefined);

  const detail = await getAnalysisSessionDetailForUser(project.id, session.publicId, userId);
  if (!detail) {
    throw new AppError("Failed to load completed analysis session.", 500, "ANALYSIS_LOAD_FAILED");
  }
  return detail;
}
