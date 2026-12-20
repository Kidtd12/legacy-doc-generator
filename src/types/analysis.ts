import type { ParameterInfo, ParserErrorItem } from "@/lib/analyzer/types";

export type AnalysisSessionStatus =
  | "queued"
  | "running"
  | "completed"
  | "partial"
  | "failed";

export interface AnalysisMetrics {
  totalFiles: number;
  analyzedFiles: number;
  partialFiles: number;
  unsupportedFiles: number;
  failedFiles: number;
  functionsCount: number;
  methodsCount: number;
  classesCount: number;
  interfacesCount: number;
  propertiesCount: number;
  enumsCount: number;
  typeAliasesCount: number;
  namespacesCount: number;
  dependenciesCount: number;
  apiEndpointsCount: number;
  relationshipsCount: number;
  errorsCount: number;
}

export interface AnalysisSessionSummary {
  id: number;
  publicId: string;
  projectPublicId: string;
  projectName: string;
  status: AnalysisSessionStatus;
  progressPercent: number;
  totalFiles: number;
  analyzedFiles: number;
  failedFiles: number;
  errorSummary: string | null;
  metrics: AnalysisMetrics;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface StoredComponentItem {
  id: number;
  sourceFileId: number;
  filePath: string;
  parentComponentId: number | null;
  nestingPath: string[];
  componentType:
    | "class"
    | "interface"
    | "type_alias"
    | "enum"
    | "namespace"
    | "property"
    | "function"
    | "method"
    | "constructor"
    | "arrow_function"
    | "function_expression";
  name: string;
  signature: string | null;
  visibility: "public" | "protected" | "private" | "internal";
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

export interface StoredDependencyItem {
  id: number;
  sourceFileId: number;
  sourceFilePath: string;
  targetFileId: number | null;
  targetFilePath: string | null;
  sourceSpecifier: string;
  resolvedType: "internal" | "external" | "builtin" | "unresolved";
  dependencyKind: "import" | "require" | "export_from" | "dynamic_import";
  importedSymbols: Array<{
    local: string;
    imported: string;
    style: "default" | "named" | "namespace" | "side_effect";
  }>;
  isTypeOnly: boolean;
  lineNumber: number;
}

export interface StoredApiEndpointItem {
  id: number;
  sourceFileId: number;
  filePath: string;
  handlerComponentId: number | null;
  handlerName: string | null;
  framework: "nextjs_app_router" | "express" | "generic";
  httpMethod: string;
  routePath: string;
  isDynamic: boolean;
  parameters: ParameterInfo[];
  middlewares: string[];
  startLine: number;
  endLine: number;
}

export interface StoredRelationshipItem {
  id: number;
  sourceComponentId: number | null;
  sourceName: string;
  sourceKind: string;
  targetComponentId: number | null;
  targetName: string;
  relationshipType: string;
  isResolved: boolean;
  lineNumber: number;
}

export interface AnalysisSessionDetail {
  session: AnalysisSessionSummary;
  components: StoredComponentItem[];
  dependencies: StoredDependencyItem[];
  apiEndpoints: StoredApiEndpointItem[];
  relationships: StoredRelationshipItem[];
  errors: ParserErrorItem[];
}
