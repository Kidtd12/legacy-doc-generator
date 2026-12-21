import type { ProjectStatus, UserRole } from "@/types/domain";

export interface AdminDashboardStats {
  totalUsers: number;
  totalAdmins: number;
  activeUsers: number;
  inactiveUsers: number;
  totalProjects: number;
  totalSourceFiles: number;
  totalCodeBytes: number;
  totalAnalyses: number;
  completedAnalyses: number;
  failedAnalyses: number;
  totalDocs: number;
  totalDiagrams: number;
  totalExports: number;
}

export interface AdminUserItem {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt: string | null;
  projectCount: number;
  fileCount: number;
  analysisCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUserDetail extends AdminUserItem {
  docRunCount: number;
  exportCount: number;
  activeSessionCount: number;
  recentProjects: Array<{
    publicId: string;
    name: string;
    primaryLanguage: string;
    status: ProjectStatus;
    fileCount: number;
    updatedAt: string;
  }>;
}

export interface AdminProjectItem {
  id: number;
  publicId: string;
  name: string;
  description: string | null;
  primaryLanguage: string;
  projectType: string;
  techStack: string | null;
  versionLabel: string | null;
  status: ProjectStatus;
  ownerId: number;
  ownerName: string;
  ownerEmail: string;
  fileCount: number;
  totalSizeBytes: number;
  analysisCount: number;
  docRunCount: number;
  exportCount: number;
  lastAnalyzedAt: string | null;
  latestAnalysisStatus: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminProjectDetail extends AdminProjectItem {
  recentAnalyses: Array<{
    publicId: string;
    status: string;
    totalFiles: number;
    analyzedFiles: number;
    failedFiles: number;
    createdAt: string;
  }>;
  recentDocRuns: Array<{
    publicId: string;
    status: string;
    docCount: number;
    diagramCount: number;
    createdAt: string;
  }>;
  recentExports: Array<{
    publicId: string;
    exportFormat: string;
    status: string;
    sizeBytes: number;
    createdAt: string;
  }>;
}

export interface AdminAuditLogItem {
  id: number;
  adminUserId: number | null;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string | null;
  targetLabel: string | null;
  metadata: Record<string, unknown>;
  ipAddress: string | null;
  createdAt: string;
}

export interface AdminActivityItem {
  id: number;
  userId: number;
  userName: string;
  userEmail: string;
  action: string;
  description: string;
  projectName: string | null;
  createdAt: string;
}

export interface AdminMonitoringOverview {
  analysisStatusCounts: Array<{ status: string; count: number }>;
  docStatusCounts: Array<{ status: string; count: number }>;
  exportFormatCounts: Array<{ format: string; count: number }>;
  recentAnalyses: Array<{
    publicId: string;
    projectPublicId: string;
    projectName: string;
    ownerEmail: string;
    status: string;
    totalFiles: number;
    analyzedFiles: number;
    failedFiles: number;
    createdAt: string;
    completedAt: string | null;
  }>;
  recentDocRuns: Array<{
    publicId: string;
    projectPublicId: string;
    projectName: string;
    ownerEmail: string;
    status: string;
    docCount: number;
    diagramCount: number;
    createdAt: string;
    completedAt: string | null;
  }>;
  recentExports: Array<{
    publicId: string;
    projectPublicId: string;
    projectName: string;
    ownerEmail: string;
    exportFormat: string;
    status: string;
    sizeBytes: number;
    createdAt: string;
  }>;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
