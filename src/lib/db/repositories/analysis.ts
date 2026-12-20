import crypto from "node:crypto";
import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { executeSql, queryRows, withTransaction } from "@/lib/db/pool";
import type { FileAnalysisResult, ParameterInfo, ParserErrorItem } from "@/lib/analyzer/types";
import type {
  AnalysisMetrics,
  AnalysisSessionDetail,
  AnalysisSessionStatus,
  AnalysisSessionSummary,
  StoredApiEndpointItem,
  StoredComponentItem,
  StoredDependencyItem,
} from "@/types/analysis";

interface SessionRow extends RowDataPacket {
  id: number;
  public_id: string;
  project_public_id: string;
  project_name: string;
  status: AnalysisSessionStatus;
  progress_percent: number;
  total_files: number;
  analyzed_files: number;
  failed_files: number;
  error_summary: string | null;
  errors_json: string | ParserErrorItem[] | null;
  metrics_json: string | AnalysisMetrics | null;
  started_at: Date | null;
  completed_at: Date | null;
  created_at: Date;
}

interface ComponentRow extends RowDataPacket {
  id: number;
  source_file_id: number;
  file_path: string;
  parent_component_id: number | null;
  nesting_path_json: string | string[] | null;
  component_type: StoredComponentItem["componentType"];
  name: string;
  signature: string | null;
  visibility: StoredComponentItem["visibility"];
  is_exported: number | boolean;
  is_async: number | boolean;
  is_generator: number | boolean;
  is_static: number | boolean;
  is_abstract: number | boolean;
  parameters_json: string | ParameterInfo[] | null;
  return_type: string | null;
  extends_name: string | null;
  implements_json: string | string[] | null;
  existing_docblock: string | null;
  complexity_score: number;
  start_line: number;
  start_column: number;
  end_line: number;
  end_column: number;
}

interface DependencyRow extends RowDataPacket {
  id: number;
  source_file_id: number;
  source_file_path: string;
  target_file_id: number | null;
  target_file_path: string | null;
  source_specifier: string;
  resolved_type: StoredDependencyItem["resolvedType"];
  dependency_kind: StoredDependencyItem["dependencyKind"];
  imported_symbols_json: string | StoredDependencyItem["importedSymbols"] | null;
  is_type_only: number | boolean;
  line_number: number;
}

interface ApiEndpointRow extends RowDataPacket {
  id: number;
  source_file_id: number;
  file_path: string;
  handler_component_id: number | null;
  handler_name: string | null;
  framework: StoredApiEndpointItem["framework"];
  http_method: string;
  route_path: string;
  is_dynamic: number | boolean;
  params_json: string | ParameterInfo[] | null;
  middlewares_json: string | string[] | null;
  start_line: number;
  end_line: number;
}

interface RelationshipRow extends RowDataPacket {
  id: number;
  source_component_id: number | null;
  source_name: string | null;
  source_kind: string | null;
  target_component_id: number | null;
  target_name: string;
  relationship_type: string;
  is_resolved: number | boolean;
  line_number: number;
}

function parseJson<T>(raw: string | T | null | undefined, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const EMPTY_METRICS: AnalysisMetrics = {
  totalFiles: 0,
  analyzedFiles: 0,
  partialFiles: 0,
  unsupportedFiles: 0,
  failedFiles: 0,
  functionsCount: 0,
  methodsCount: 0,
  classesCount: 0,
  interfacesCount: 0,
  propertiesCount: 0,
  enumsCount: 0,
  typeAliasesCount: 0,
  namespacesCount: 0,
  dependenciesCount: 0,
  apiEndpointsCount: 0,
  relationshipsCount: 0,
  errorsCount: 0,
};

function mapSessionRow(row: SessionRow): AnalysisSessionSummary {
  return {
    id: Number(row.id),
    publicId: row.public_id,
    projectPublicId: row.project_public_id,
    projectName: row.project_name,
    status: row.status,
    progressPercent: Number(row.progress_percent),
    totalFiles: Number(row.total_files),
    analyzedFiles: Number(row.analyzed_files),
    failedFiles: Number(row.failed_files),
    errorSummary: row.error_summary,
    metrics: parseJson<AnalysisMetrics>(row.metrics_json, EMPTY_METRICS),
    startedAt: row.started_at ? new Date(row.started_at).toISOString() : null,
    completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function createAnalysisSessionRow(input: {
  projectId: number;
  triggeredBy: number;
  totalFiles: number;
}): Promise<{ id: number; publicId: string }> {
  const publicId = crypto.randomUUID();
  const res = await executeSql(
    `INSERT INTO analysis_sessions
       (public_id, project_id, triggered_by, status, progress_percent, total_files, started_at)
     VALUES (?, ?, ?, 'running', 5, ?, UTC_TIMESTAMP())`,
    [publicId, input.projectId, input.triggeredBy, input.totalFiles]
  );
  return { id: Number(res.insertId), publicId };
}

function buildSignature(
  name: string,
  params: ReadonlyArray<ParameterInfo>,
  returnType: string | null,
  isAsync: boolean
): string {
  const formattedParams = params
    .map((p) => {
      const opt = p.isOptional && !p.defaultValue ? "?" : "";
      const typePart = p.type ? `: ${p.type}` : "";
      const defPart = p.defaultValue ? ` = ${p.defaultValue}` : "";
      return `${p.name}${opt}${typePart}${defPart}`;
    })
    .join(", ");
  const retPart = returnType ? `: ${returnType}` : "";
  return `${isAsync ? "async " : ""}${name}(${formattedParams})${retPart}`.slice(0, 1000);
}

async function insertComponent(
  conn: PoolConnection,
  input: {
    projectId: number;
    sessionId: number;
    fileId: number;
    parentComponentId: number | null;
    nestingPath: string[];
    componentType: StoredComponentItem["componentType"];
    name: string;
    signature: string | null;
    visibility: StoredComponentItem["visibility"];
    isExported: boolean;
    isAsync: boolean;
    isGenerator: boolean;
    isStatic: boolean;
    isAbstract: boolean;
    parameters: ParameterInfo[];
    returnType: string | null;
    extendsName: string | null;
    implementsNames: string[];
    docblock: string | null;
    complexityScore: number;
    startLine: number;
    startColumn: number;
    endLine: number;
    endColumn: number;
  }
): Promise<number> {
  const [res] = await conn.execute<ResultSetHeader>(
    `INSERT INTO code_components
       (project_id, analysis_session_id, source_file_id, parent_component_id, nesting_path_json,
        component_type, name, signature, visibility, is_exported, is_async, is_generator,
        is_static, is_abstract, parameters_json, return_type, extends_name, implements_json,
        existing_docblock, complexity_score, start_line, start_column, end_line, end_column)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.projectId,
      input.sessionId,
      input.fileId,
      input.parentComponentId,
      input.nestingPath.length > 0 ? JSON.stringify(input.nestingPath) : null,
      input.componentType,
      input.name.slice(0, 255),
      input.signature,
      input.visibility,
      input.isExported ? 1 : 0,
      input.isAsync ? 1 : 0,
      input.isGenerator ? 1 : 0,
      input.isStatic ? 1 : 0,
      input.isAbstract ? 1 : 0,
      JSON.stringify(input.parameters),
      input.returnType ? input.returnType.slice(0, 512) : null,
      input.extendsName ? input.extendsName.slice(0, 255) : null,
      input.implementsNames.length > 0 ? JSON.stringify(input.implementsNames) : null,
      input.docblock,
      input.complexityScore,
      input.startLine,
      input.startColumn,
      input.endLine,
      input.endColumn,
    ]
  );
  return Number(res.insertId);
}

/**
 * Persists all extracted AST structures for a session inside a single MySQL transaction.
 */
export async function persistAnalysisResultsTransactional(input: {
  projectId: number;
  sessionId: number;
  results: FileAnalysisResult[];
  fileIdByPath: Map<string, number>;
  metrics: AnalysisMetrics;
  status: AnalysisSessionStatus;
  errors: ParserErrorItem[];
}): Promise<void> {
  await withTransaction(async (conn) => {
    // Map symbol names (per file AND globally in session) -> inserted DB component ID
    const fileSymbolIds = new Map<string, number>(); // key: `${fileId}:${name}`
    const globalSymbolIds = new Map<string, number>(); // key: name (first exported/declared match)

    const registerSymbol = (fileId: number, name: string, id: number, isExported: boolean) => {
      if (!name || name === "<anonymous>") return;
      fileSymbolIds.set(`${fileId}:${name}`, id);
      if (isExported || !globalSymbolIds.has(name)) {
        globalSymbolIds.set(name, id);
      }
    };

    for (const fileRes of input.results) {
      const fileId = input.fileIdByPath.get(fileRes.filePath);
      if (!fileId) continue;

      // Update source_files.parse_status and parse_error honestly
      const dbParseStatus =
        fileRes.status === "parsed" || fileRes.status === "partial"
          ? "parsed"
          : fileRes.status === "unsupported"
            ? "unsupported"
            : "error";
      const firstErr = fileRes.errors[0];
      const errText = firstErr
        ? `${firstErr.errorType}${firstErr.line ? ` (line ${firstErr.line}${firstErr.column ? `:${firstErr.column}` : ""})` : ""}: ${firstErr.message}`
        : null;

      await conn.execute(
        `UPDATE source_files SET parse_status = ?, parse_error = ? WHERE id = ? AND project_id = ?`,
        [dbParseStatus, errText, fileId, input.projectId]
      );

      // 1. Insert classes + their properties + methods (with parent_component_id)
      for (const cls of fileRes.classes) {
        const classId = await insertComponent(conn, {
          projectId: input.projectId,
          sessionId: input.sessionId,
          fileId,
          parentComponentId: null,
          nestingPath: [],
          componentType: "class",
          name: cls.name,
          signature: `${cls.isAbstract ? "abstract " : ""}class ${cls.name}${cls.extendsName ? ` extends ${cls.extendsName}` : ""}`,
          visibility: cls.isExported ? "public" : "internal",
          isExported: cls.isExported,
          isAsync: false,
          isGenerator: false,
          isStatic: false,
          isAbstract: cls.isAbstract,
          parameters: [],
          returnType: null,
          extendsName: cls.extendsName,
          implementsNames: cls.implementsNames,
          docblock: cls.docblock,
          complexityScore: 1,
          startLine: cls.startLine,
          startColumn: cls.startColumn,
          endLine: cls.endLine,
          endColumn: cls.endColumn,
        });
        registerSymbol(fileId, cls.name, classId, cls.isExported);

        for (const prop of cls.properties) {
          await insertComponent(conn, {
            projectId: input.projectId,
            sessionId: input.sessionId,
            fileId,
            parentComponentId: classId,
            nestingPath: [cls.name],
            componentType: "property",
            name: prop.name,
            signature: `${prop.visibility} ${prop.isStatic ? "static " : ""}${prop.isReadonly ? "readonly " : ""}${prop.name}${prop.type ? `: ${prop.type}` : ""}`,
            visibility: prop.visibility,
            isExported: false,
            isAsync: false,
            isGenerator: false,
            isStatic: prop.isStatic,
            isAbstract: false,
            parameters: [],
            returnType: prop.type,
            extendsName: null,
            implementsNames: [],
            docblock: null,
            complexityScore: 1,
            startLine: prop.startLine,
            startColumn: 1,
            endLine: prop.startLine,
            endColumn: 1,
          });
        }

        for (const method of cls.methods) {
          const methodId = await insertComponent(conn, {
            projectId: input.projectId,
            sessionId: input.sessionId,
            fileId,
            parentComponentId: classId,
            nestingPath: method.nestingPath,
            componentType: method.kind === "constructor" ? "constructor" : "method",
            name: method.name,
            signature: buildSignature(
              method.name,
              method.parameters,
              method.returnType,
              method.isAsync
            ),
            visibility: method.visibility,
            isExported: false,
            isAsync: method.isAsync,
            isGenerator: method.isGenerator,
            isStatic: method.isStatic,
            isAbstract: false,
            parameters: method.parameters,
            returnType: method.returnType,
            extendsName: null,
            implementsNames: [],
            docblock: method.docblock,
            complexityScore: method.complexityScore,
            startLine: method.startLine,
            startColumn: method.startColumn,
            endLine: method.endLine,
            endColumn: method.endColumn,
          });
          registerSymbol(fileId, `${cls.name}.${method.name}`, methodId, false);
          registerSymbol(fileId, method.name, methodId, false);
        }
      }

      // 2. Insert interfaces, type aliases, enums, namespaces
      for (const iface of fileRes.interfaces) {
        const ifaceId = await insertComponent(conn, {
          projectId: input.projectId,
          sessionId: input.sessionId,
          fileId,
          parentComponentId: null,
          nestingPath: [],
          componentType: "interface",
          name: iface.name,
          signature: `interface ${iface.name}${iface.extendsNames.length ? ` extends ${iface.extendsNames.join(", ")}` : ""}`,
          visibility: iface.isExported ? "public" : "internal",
          isExported: iface.isExported,
          isAsync: false,
          isGenerator: false,
          isStatic: false,
          isAbstract: false,
          parameters: [],
          returnType: null,
          extendsName: iface.extendsNames[0] ?? null,
          implementsNames: iface.extendsNames,
          docblock: iface.docblock,
          complexityScore: 1,
          startLine: iface.startLine,
          startColumn: 1,
          endLine: iface.endLine,
          endColumn: 1,
        });
        registerSymbol(fileId, iface.name, ifaceId, iface.isExported);
      }

      for (const ta of fileRes.typeAliases) {
        const taId = await insertComponent(conn, {
          projectId: input.projectId,
          sessionId: input.sessionId,
          fileId,
          parentComponentId: null,
          nestingPath: [],
          componentType: "type_alias",
          name: ta.name,
          signature: `type ${ta.name} = ${ta.definition ?? "unknown"}`.slice(0, 1000),
          visibility: ta.isExported ? "public" : "internal",
          isExported: ta.isExported,
          isAsync: false,
          isGenerator: false,
          isStatic: false,
          isAbstract: false,
          parameters: [],
          returnType: ta.definition,
          extendsName: null,
          implementsNames: [],
          docblock: null,
          complexityScore: 1,
          startLine: ta.startLine,
          startColumn: 1,
          endLine: ta.endLine,
          endColumn: 1,
        });
        registerSymbol(fileId, ta.name, taId, ta.isExported);
      }

      for (const en of fileRes.enums) {
        await insertComponent(conn, {
          projectId: input.projectId,
          sessionId: input.sessionId,
          fileId,
          parentComponentId: null,
          nestingPath: [],
          componentType: "enum",
          name: en.name,
          signature: `enum ${en.name} { ${en.members.map((m) => m.name).join(", ")} }`.slice(0, 1000),
          visibility: en.isExported ? "public" : "internal",
          isExported: en.isExported,
          isAsync: false,
          isGenerator: false,
          isStatic: false,
          isAbstract: false,
          parameters: [],
          returnType: null,
          extendsName: null,
          implementsNames: [],
          docblock: null,
          complexityScore: 1,
          startLine: en.startLine,
          startColumn: 1,
          endLine: en.endLine,
          endColumn: 1,
        });
      }

      for (const ns of fileRes.namespaces) {
        await insertComponent(conn, {
          projectId: input.projectId,
          sessionId: input.sessionId,
          fileId,
          parentComponentId: null,
          nestingPath: [],
          componentType: "namespace",
          name: ns.name,
          signature: `namespace ${ns.name}`,
          visibility: ns.isExported ? "public" : "internal",
          isExported: ns.isExported,
          isAsync: false,
          isGenerator: false,
          isStatic: false,
          isAbstract: false,
          parameters: [],
          returnType: null,
          extendsName: null,
          implementsNames: [],
          docblock: null,
          complexityScore: 1,
          startLine: ns.startLine,
          startColumn: 1,
          endLine: ns.endLine,
          endColumn: 1,
        });
      }

      // 3. Insert standalone & nested functions (top-level first so parent IDs link cleanly)
      const sortedFns = [...fileRes.functions].sort(
        (a, b) => a.nestingPath.length - b.nestingPath.length
      );
      for (const fn of sortedFns) {
        const parentId =
          fn.parentName && fn.parentName !== "<anonymous>"
            ? fileSymbolIds.get(`${fileId}:${fn.parentName}`) ?? null
            : null;
        const fnId = await insertComponent(conn, {
          projectId: input.projectId,
          sessionId: input.sessionId,
          fileId,
          parentComponentId: parentId,
          nestingPath: fn.nestingPath,
          componentType:
            fn.kind === "arrow_function"
              ? "arrow_function"
              : fn.kind === "function_expression"
                ? "function_expression"
                : "function",
          name: fn.name,
          signature: buildSignature(fn.name, fn.parameters, fn.returnType, fn.isAsync),
          visibility: fn.visibility,
          isExported: fn.isExported,
          isAsync: fn.isAsync,
          isGenerator: fn.isGenerator,
          isStatic: false,
          isAbstract: false,
          parameters: fn.parameters,
          returnType: fn.returnType,
          extendsName: null,
          implementsNames: [],
          docblock: fn.docblock,
          complexityScore: fn.complexityScore,
          startLine: fn.startLine,
          startColumn: fn.startColumn,
          endLine: fn.endLine,
          endColumn: fn.endColumn,
        });
        registerSymbol(fileId, fn.name, fnId, fn.isExported);
      }

      // 4. Insert dependencies
      for (const dep of fileRes.dependencies) {
        const targetFileId = dep.resolvedFilePath
          ? input.fileIdByPath.get(dep.resolvedFilePath) ?? null
          : null;
        await conn.execute(
          `INSERT INTO dependencies
             (project_id, analysis_session_id, source_file_id, target_file_id,
              source_specifier, resolved_type, dependency_kind, imported_symbols_json,
              is_type_only, line_number)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            input.projectId,
            input.sessionId,
            fileId,
            targetFileId,
            dep.specifier.slice(0, 512),
            dep.classification,
            dep.kind,
            JSON.stringify(dep.importedSymbols),
            dep.isTypeOnly ? 1 : 0,
            dep.line,
          ]
        );
      }

      // 5. Insert API endpoints
      for (const ep of fileRes.apiEndpoints) {
        const handlerId = ep.handlerName
          ? fileSymbolIds.get(`${fileId}:${ep.handlerName}`) ?? null
          : null;
        await conn.execute(
          `INSERT INTO api_endpoints
             (project_id, analysis_session_id, source_file_id, handler_component_id,
              handler_name, framework, http_method, route_path, is_dynamic,
              params_json, middlewares_json, start_line, end_line)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            input.projectId,
            input.sessionId,
            fileId,
            handlerId,
            ep.handlerName ? ep.handlerName.slice(0, 255) : null,
            ep.framework,
            ep.httpMethod,
            ep.routePath.slice(0, 512),
            ep.isDynamic ? 1 : 0,
            JSON.stringify(ep.parameters),
            ep.middlewares.length > 0 ? JSON.stringify(ep.middlewares) : null,
            ep.startLine,
            ep.endLine,
          ]
        );
      }
    }

    // 6. Insert component relationships (second pass so cross-file targetComponentId resolves!)
    for (const fileRes of input.results) {
      const fileId = input.fileIdByPath.get(fileRes.filePath);
      if (!fileId) continue;

      for (const rel of fileRes.relationships) {
        const srcId =
          rel.sourceKind === "file"
            ? null
            : fileSymbolIds.get(`${fileId}:${rel.sourceName}`) ?? null;
        const cleanTarget = rel.targetName.startsWith("this.")
          ? rel.targetName.slice(5)
          : rel.targetName.split("<")[0].trim();
        const tgtId =
          fileSymbolIds.get(`${fileId}:${cleanTarget}`) ??
          globalSymbolIds.get(cleanTarget) ??
          null;

        const dbRelType = rel.relationshipType.toLowerCase();
        await conn.execute(
          `INSERT INTO component_relationships
             (project_id, analysis_session_id, source_component_id, source_name,
              source_kind, target_component_id, target_name, relationship_type,
              is_resolved, line_number)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            input.projectId,
            input.sessionId,
            srcId,
            rel.sourceName.slice(0, 255),
            rel.sourceKind,
            tgtId,
            rel.targetName.slice(0, 255),
            dbRelType,
            rel.isResolved || tgtId !== null ? 1 : 0,
            rel.line,
          ]
        );
      }
    }

    // 7. Finalize session record
    const errSummary =
      input.errors.length > 0
        ? `${input.errors.length} diagnostic(s) across ${input.metrics.failedFiles + input.metrics.partialFiles + input.metrics.unsupportedFiles} file(s).`
        : null;

    await conn.execute(
      `UPDATE analysis_sessions
       SET status = ?, progress_percent = 100,
           analyzed_files = ?, failed_files = ?,
           error_summary = ?, errors_json = ?, metrics_json = ?,
           completed_at = UTC_TIMESTAMP()
       WHERE id = ?`,
      [
        input.status,
        input.metrics.analyzedFiles + input.metrics.partialFiles,
        input.metrics.failedFiles,
        errSummary,
        input.errors.length > 0 ? JSON.stringify(input.errors.slice(0, 200)) : null,
        JSON.stringify(input.metrics),
        input.sessionId,
      ]
    );

    // 8. Update project last_analyzed_at (preserve uploaded status; Phase 5 sets 'documented')
    await conn.execute(
      `UPDATE projects
       SET last_analyzed_at = UTC_TIMESTAMP(),
           status = CASE WHEN ? = 'failed' THEN 'error' ELSE status END
       WHERE id = ?`,
      [input.status, input.projectId]
    );
  });
}

export async function listAnalysisSessionsForProject(
  projectId: number,
  userId: number
): Promise<AnalysisSessionSummary[]> {
  const rows = await queryRows<SessionRow>(
    `SELECT
       a.id, a.public_id, p.public_id AS project_public_id, p.name AS project_name,
       a.status, a.progress_percent, a.total_files, a.analyzed_files, a.failed_files,
       a.error_summary, a.errors_json, a.metrics_json, a.started_at, a.completed_at, a.created_at
     FROM analysis_sessions a
     INNER JOIN projects p ON p.id = a.project_id
     WHERE a.project_id = ? AND p.user_id = ?
     ORDER BY a.created_at DESC
     LIMIT 30`,
    [projectId, userId]
  );
  return rows.map(mapSessionRow);
}

export async function listAnalysisSessionsForUser(
  userId: number,
  limit = 50
): Promise<AnalysisSessionSummary[]> {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const rows = await queryRows<SessionRow>(
    `SELECT
       a.id, a.public_id, p.public_id AS project_public_id, p.name AS project_name,
       a.status, a.progress_percent, a.total_files, a.analyzed_files, a.failed_files,
       a.error_summary, a.errors_json, a.metrics_json, a.started_at, a.completed_at, a.created_at
     FROM analysis_sessions a
     INNER JOIN projects p ON p.id = a.project_id
     WHERE p.user_id = ?
     ORDER BY a.created_at DESC
     LIMIT ${safeLimit}`,
    [userId]
  );
  return rows.map(mapSessionRow);
}

export async function getAnalysisSessionDetailForUser(
  projectId: number,
  sessionPublicId: string,
  userId: number
): Promise<AnalysisSessionDetail | null> {
  const sessionRows = await queryRows<SessionRow>(
    `SELECT
       a.id, a.public_id, p.public_id AS project_public_id, p.name AS project_name,
       a.status, a.progress_percent, a.total_files, a.analyzed_files, a.failed_files,
       a.error_summary, a.errors_json, a.metrics_json, a.started_at, a.completed_at, a.created_at
     FROM analysis_sessions a
     INNER JOIN projects p ON p.id = a.project_id
     WHERE a.public_id = ? AND a.project_id = ? AND p.user_id = ?
     LIMIT 1`,
    [sessionPublicId, projectId, userId]
  );

  if (sessionRows.length === 0) return null;
  const sessionRow = sessionRows[0];
  const sessionId = Number(sessionRow.id);

  const [compRows, depRows, apiRows, relRows] = await Promise.all([
    queryRows<ComponentRow>(
      `SELECT
         cc.id, cc.source_file_id, sf.relative_path AS file_path,
         cc.parent_component_id, cc.nesting_path_json, cc.component_type,
         cc.name, cc.signature, cc.visibility, cc.is_exported, cc.is_async,
         cc.is_generator, cc.is_static, cc.is_abstract, cc.parameters_json,
         cc.return_type, cc.extends_name, cc.implements_json, cc.existing_docblock,
         cc.complexity_score, cc.start_line, cc.start_column, cc.end_line, cc.end_column
       FROM code_components cc
       INNER JOIN source_files sf ON sf.id = cc.source_file_id
       WHERE cc.analysis_session_id = ? AND cc.project_id = ?
       ORDER BY sf.relative_path ASC, cc.start_line ASC`,
      [sessionId, projectId]
    ),
    queryRows<DependencyRow>(
      `SELECT
         d.id, d.source_file_id, sf.relative_path AS source_file_path,
         d.target_file_id, tf.relative_path AS target_file_path,
         d.source_specifier, d.resolved_type, d.dependency_kind,
         d.imported_symbols_json, d.is_type_only, d.line_number
       FROM dependencies d
       INNER JOIN source_files sf ON sf.id = d.source_file_id
       LEFT JOIN source_files tf ON tf.id = d.target_file_id
       WHERE d.analysis_session_id = ? AND d.project_id = ?
       ORDER BY sf.relative_path ASC, d.line_number ASC`,
      [sessionId, projectId]
    ),
    queryRows<ApiEndpointRow>(
      `SELECT
         ae.id, ae.source_file_id, sf.relative_path AS file_path,
         ae.handler_component_id, ae.handler_name, ae.framework,
         ae.http_method, ae.route_path, ae.is_dynamic,
         ae.params_json, ae.middlewares_json, ae.start_line, ae.end_line
       FROM api_endpoints ae
       INNER JOIN source_files sf ON sf.id = ae.source_file_id
       WHERE ae.analysis_session_id = ? AND ae.project_id = ?
       ORDER BY ae.route_path ASC, ae.http_method ASC`,
      [sessionId, projectId]
    ),
    queryRows<RelationshipRow>(
      `SELECT
         r.id, r.source_component_id, r.source_name, r.source_kind,
         r.target_component_id, r.target_name, r.relationship_type,
         r.is_resolved, r.line_number
       FROM component_relationships r
       WHERE r.analysis_session_id = ? AND r.project_id = ?
       ORDER BY r.relationship_type ASC, r.line_number ASC
       LIMIT 500`,
      [sessionId, projectId]
    ),
  ]);

  return {
    session: mapSessionRow(sessionRow),
    components: compRows.map((c) => ({
      id: Number(c.id),
      sourceFileId: Number(c.source_file_id),
      filePath: c.file_path,
      parentComponentId: c.parent_component_id ? Number(c.parent_component_id) : null,
      nestingPath: parseJson<string[]>(c.nesting_path_json, []),
      componentType: c.component_type,
      name: c.name,
      signature: c.signature,
      visibility: c.visibility,
      isExported: Boolean(c.is_exported),
      isAsync: Boolean(c.is_async),
      isGenerator: Boolean(c.is_generator),
      isStatic: Boolean(c.is_static),
      isAbstract: Boolean(c.is_abstract),
      parameters: parseJson<ParameterInfo[]>(c.parameters_json, []),
      returnType: c.return_type,
      extendsName: c.extends_name,
      implementsNames: parseJson<string[]>(c.implements_json, []),
      docblock: c.existing_docblock,
      complexityScore: Number(c.complexity_score),
      startLine: Number(c.start_line),
      startColumn: Number(c.start_column),
      endLine: Number(c.end_line),
      endColumn: Number(c.end_column),
    })),
    dependencies: depRows.map((d) => ({
      id: Number(d.id),
      sourceFileId: Number(d.source_file_id),
      sourceFilePath: d.source_file_path,
      targetFileId: d.target_file_id ? Number(d.target_file_id) : null,
      targetFilePath: d.target_file_path,
      sourceSpecifier: d.source_specifier,
      resolvedType: d.resolved_type,
      dependencyKind: d.dependency_kind,
      importedSymbols: parseJson<StoredDependencyItem["importedSymbols"]>(
        d.imported_symbols_json,
        []
      ),
      isTypeOnly: Boolean(d.is_type_only),
      lineNumber: Number(d.line_number),
    })),
    apiEndpoints: apiRows.map((a) => ({
      id: Number(a.id),
      sourceFileId: Number(a.source_file_id),
      filePath: a.file_path,
      handlerComponentId: a.handler_component_id ? Number(a.handler_component_id) : null,
      handlerName: a.handler_name,
      framework: a.framework,
      httpMethod: a.http_method,
      routePath: a.route_path,
      isDynamic: Boolean(a.is_dynamic),
      parameters: parseJson<ParameterInfo[]>(a.params_json, []),
      middlewares: parseJson<string[]>(a.middlewares_json, []),
      startLine: Number(a.start_line),
      endLine: Number(a.end_line),
    })),
    relationships: relRows.map((r) => ({
      id: Number(r.id),
      sourceComponentId: r.source_component_id ? Number(r.source_component_id) : null,
      sourceName: r.source_name ?? "unknown",
      sourceKind: r.source_kind ?? "file",
      targetComponentId: r.target_component_id ? Number(r.target_component_id) : null,
      targetName: r.target_name,
      relationshipType: r.relationship_type.toUpperCase(),
      isResolved: Boolean(r.is_resolved),
      lineNumber: Number(r.line_number),
    })),
    errors: parseJson<ParserErrorItem[]>(sessionRow.errors_json, []),
  };
}
