import { z } from "zod";

export const PROJECT_LANGUAGES = [
  { value: "typescript", label: "TypeScript" },
  { value: "javascript", label: "JavaScript" },
  { value: "python", label: "Python" },
  { value: "java", label: "Java" },
  { value: "csharp", label: "C#" },
  { value: "php", label: "PHP" },
  { value: "cpp", label: "C++" },
  { value: "c", label: "C" },
  { value: "mixed", label: "Mixed / Multi-language" },
] as const;

export const PROJECT_TYPES = [
  { value: "web_app", label: "Web Application" },
  { value: "api_service", label: "API / Backend Service" },
  { value: "library", label: "Library / Package" },
  { value: "cli_tool", label: "CLI Tool" },
  { value: "monorepo", label: "Monorepo" },
  { value: "legacy_system", label: "Legacy System" },
  { value: "other", label: "Other" },
] as const;

export const PROJECT_STATUSES = [
  "empty",
  "uploaded",
  "analyzing",
  "documented",
  "error",
] as const;

const languageEnum = z.enum([
  "typescript",
  "javascript",
  "python",
  "java",
  "csharp",
  "php",
  "cpp",
  "c",
  "mixed",
]);

const typeEnum = z.enum([
  "web_app",
  "api_service",
  "library",
  "cli_tool",
  "monorepo",
  "legacy_system",
  "other",
]);

export const createProjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Project name must be at least 2 characters.")
    .max(150, "Project name must be 150 characters or fewer."),
  description: z
    .string()
    .trim()
    .max(2000, "Description must be 2,000 characters or fewer.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  primaryLanguage: languageEnum.default("typescript"),
  projectType: typeEnum.default("web_app"),
  techStack: z
    .string()
    .trim()
    .max(255, "Technology info must be 255 characters or fewer.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  versionLabel: z
    .string()
    .trim()
    .max(64, "Version label must be 64 characters or fewer.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const updateProjectSchema = createProjectSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  "At least one field must be provided to update the project."
);

export const listProjectsQuerySchema = z.object({
  q: z.string().trim().max(150).optional().default(""),
  language: z.string().trim().max(40).optional().default(""),
  status: z.string().trim().max(32).optional().default(""),
  projectType: z.string().trim().max(40).optional().default(""),
  sort: z
    .enum(["updated_desc", "updated_asc", "created_desc", "name_asc", "name_desc", "files_desc"])
    .optional()
    .default("updated_desc"),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(50).optional().default(9),
});

export const projectPublicIdSchema = z
  .string()
  .uuid("Invalid project identifier.");

export const duplicateStrategySchema = z
  .enum(["skip", "replace", "error"])
  .default("skip");

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type ListProjectsQuery = z.infer<typeof listProjectsQuerySchema>;
export type DuplicateStrategy = z.infer<typeof duplicateStrategySchema>;
