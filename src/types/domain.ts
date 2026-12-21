export type UserRole = "user" | "admin";

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ProjectStatus = "empty" | "uploaded" | "analyzing" | "documented" | "error";

export type ProjectLanguage =
  | "typescript"
  | "javascript"
  | "python"
  | "java"
  | "csharp"
  | "php"
  | "cpp"
  | "c"
  | "mixed";

export type ProjectType =
  | "web_app"
  | "api_service"
  | "library"
  | "cli_tool"
  | "monorepo"
  | "legacy_system"
  | "other";

export interface ProjectSummary {
  id: number;
  publicId: string;
  name: string;
  description: string | null;
  primaryLanguage: string;
  projectType: string;
  techStack: string | null;
  versionLabel: string | null;
  status: ProjectStatus;
  fileCount: number;
  totalSizeBytes: number;
  lastAnalyzedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectListResult {
  items: ProjectSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export type ParseStatus = "pending" | "parsed" | "unsupported" | "error";

export interface SourceFileItem {
  id: number;
  relativePath: string;
  filename: string;
  extension: string;
  language: string;
  mimeType: string | null;
  sizeBytes: number;
  lineCount: number;
  sha256Hash: string;
  parseStatus: ParseStatus;
  parseError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SourceFileWithContent extends SourceFileItem {
  content: string;
}

export interface UploadResultSummary {
  uploaded: Array<{ path: string; sizeBytes: number; language: string }>;
  replaced: Array<{ path: string; sizeBytes: number; language: string }>;
  skipped: Array<{ path: string; reason: string }>;
  ignored: Array<{ path: string; reason: string }>;
  rejected: Array<{ path: string; reason: string }>;
  totalStored: number;
}

export interface ActivityLogItem {
  id: number;
  action: string;
  description: string;
  projectPublicId: string | null;
  projectName: string | null;
  createdAt: string;
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string[]>;
  };
}
