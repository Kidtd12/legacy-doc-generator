import { z } from "zod";

export const exportFormatSchema = z.enum(["markdown", "pdf", "zip"]);

export const exportSectionKeySchema = z.enum([
  "projectOverview",
  "architecture",
  "files",
  "functions",
  "classes",
  "interfaces",
  "apiReference",
  "dependencies",
  "relationships",
]);

export const createExportBodySchema = z.object({
  documentationRunId: z.string().uuid("Invalid documentation run ID.").optional(),
  format: exportFormatSchema,
  sections: z
    .array(exportSectionKeySchema)
    .min(1, "Select at least one documentation section to export.")
    .max(9)
    .optional(),
  includeDiagrams: z.boolean().optional().default(true),
});

export const exportPublicIdSchema = z.string().uuid("Invalid export ID.");

export type CreateExportBody = z.infer<typeof createExportBodySchema>;
