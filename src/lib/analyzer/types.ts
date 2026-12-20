export type SupportedLanguage = "javascript" | "jsx" | "typescript" | "tsx";

export type DetectedLanguage =
  | SupportedLanguage
  | "python"
  | "java"
  | "csharp"
  | "php"
  | "c"
  | "cpp"
  | "html"
  | "css"
  | "json"
  | "sql"
  | "markdown"
  | "xml"
  | "yaml"
  | "bash"
  | "plaintext"
  | "unknown";

export interface SourceInput {
  fileId?: number;
  filePath: string;
  fileName: string;
  content: string;
  /** Optional hint from DB metadata (never trusted blindly over file path/content). */
  declaredLanguage?: string | null;
}

export interface LanguageDetectionResult {
  language: DetectedLanguage;
  supported: boolean;
  confidence: "high" | "medium" | "low";
  reason: string;
}

export interface ParserErrorItem {
  filePath: string;
  errorType:
    | "syntax_error"
    | "unsupported_language"
    | "file_too_large"
    | "ast_depth_exceeded"
    | "parse_timeout"
    | "internal_error";
  message: string;
  line: number | null;
  column: number | null;
  recoverable: boolean;
}

export interface ParameterInfo {
  name: string;
  type: string | null;
  defaultValue: string | null;
  isOptional: boolean;
  isRest: boolean;
}

export interface FunctionInfo {
  name: string;
  kind: "function" | "arrow_function" | "function_expression" | "method" | "constructor";
  parentName: string | null;
  nestingPath: string[];
  parameters: ParameterInfo[];
  returnType: string | null;
  isAsync: boolean;
  isGenerator: boolean;
  isExported: boolean;
  isDefaultExport: boolean;
  isStatic: boolean;
  visibility: "public" | "protected" | "private" | "internal";
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
  docblock: string | null;
  complexityScore: number;
}

export interface ClassPropertyInfo {
  name: string;
  type: string | null;
  visibility: "public" | "protected" | "private";
  isStatic: boolean;
  isReadonly: boolean;
  isOptional: boolean;
  startLine: number;
}

export interface ClassInfo {
  name: string;
  isExported: boolean;
  isDefaultExport: boolean;
  isAbstract: boolean;
  extendsName: string | null;
  implementsNames: string[];
  decorators: string[];
  properties: ClassPropertyInfo[];
  methods: FunctionInfo[];
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
  docblock: string | null;
}

export interface InterfaceInfo {
  name: string;
  isExported: boolean;
  extendsNames: string[];
  properties: Array<{ name: string; type: string | null; isOptional: boolean; startLine: number }>;
  methods: Array<{ name: string; parameters: ParameterInfo[]; returnType: string | null; startLine: number }>;
  startLine: number;
  endLine: number;
  docblock: string | null;
}

export interface TypeAliasInfo {
  name: string;
  definition: string | null;
  isExported: boolean;
  startLine: number;
  endLine: number;
}

export interface EnumInfo {
  name: string;
  isExported: boolean;
  members: Array<{ name: string; value: string | null }>;
  startLine: number;
  endLine: number;
}

export interface NamespaceInfo {
  name: string;
  isExported: boolean;
  startLine: number;
  endLine: number;
}

export interface DependencyInfo {
  specifier: string;
  kind: "import" | "require" | "export_from" | "dynamic_import";
  classification: "internal" | "external" | "builtin" | "unresolved";
  importedSymbols: Array<{ local: string; imported: string; style: "default" | "named" | "namespace" | "side_effect" }>;
  isTypeOnly: boolean;
  resolvedFilePath: string | null;
  line: number;
}

export interface ApiEndpointInfo {
  framework: "nextjs_app_router" | "express" | "generic";
  httpMethod: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS" | "ALL";
  routePath: string;
  isDynamic: boolean;
  handlerName: string | null;
  middlewares: string[];
  parameters: ParameterInfo[];
  startLine: number;
  endLine: number;
}

export type RelationshipType =
  | "CALLS"
  | "IMPORTS"
  | "EXTENDS"
  | "IMPLEMENTS"
  | "USES"
  | "CONTAINS";

export interface RelationshipInfo {
  sourceName: string;
  sourceKind: "file" | "class" | "interface" | "function" | "method" | "constructor";
  targetName: string;
  relationshipType: RelationshipType;
  isResolved: boolean;
  line: number;
}

export interface AnalysisMetadata {
  parserName: string;
  parserVersion: string;
  parseDurationMs: number;
  lineCount: number;
  sizeBytes: number;
  astNodeCount: number;
  astMaxDepth: number;
  sourceType: "module" | "script" | "unknown";
  recoveredFromErrors: boolean;
}

export interface FileAnalysisResult {
  language: DetectedLanguage;
  supported: boolean;
  status: "parsed" | "partial" | "unsupported" | "error";
  filePath: string;
  fileName: string;
  functions: FunctionInfo[];
  methods: FunctionInfo[];
  classes: ClassInfo[];
  interfaces: InterfaceInfo[];
  typeAliases: TypeAliasInfo[];
  enums: EnumInfo[];
  namespaces: NamespaceInfo[];
  imports: DependencyInfo[];
  dependencies: DependencyInfo[];
  apiEndpoints: ApiEndpointInfo[];
  relationships: RelationshipInfo[];
  errors: ParserErrorItem[];
  metadata: AnalysisMetadata;
}

export interface LanguageAnalyzer {
  readonly id: string;
  readonly displayName: string;
  readonly supportedLanguages: ReadonlyArray<SupportedLanguage>;
  analyze(input: SourceInput, detectedLanguage: SupportedLanguage): FileAnalysisResult;
}

export function createEmptyFileAnalysisResult(
  input: SourceInput,
  language: DetectedLanguage,
  supported: boolean,
  status: FileAnalysisResult["status"],
  parserName: string,
  parserVersion: string
): FileAnalysisResult {
  return {
    language,
    supported,
    status,
    filePath: input.filePath,
    fileName: input.fileName,
    functions: [],
    methods: [],
    classes: [],
    interfaces: [],
    typeAliases: [],
    enums: [],
    namespaces: [],
    imports: [],
    dependencies: [],
    apiEndpoints: [],
    relationships: [],
    errors: [],
    metadata: {
      parserName,
      parserVersion,
      parseDurationMs: 0,
      lineCount: input.content.length === 0 ? 0 : input.content.split(/\r\n|\r|\n/).length,
      sizeBytes: Buffer.byteLength(input.content, "utf8"),
      astNodeCount: 0,
      astMaxDepth: 0,
      sourceType: "unknown",
      recoveredFromErrors: false,
    },
  };
}
