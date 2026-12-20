import { z } from "zod";

export const generateDocsBodySchema = z.object({
  analysisSessionId: z.string().uuid("Invalid analysis session ID.").optional(),
  sections: z
    .object({
      projectOverview: z.boolean().optional(),
      architecture: z.boolean().optional(),
      files: z.boolean().optional(),
      functions: z.boolean().optional(),
      classes: z.boolean().optional(),
      interfaces: z.boolean().optional(),
      apiReference: z.boolean().optional(),
      dependencies: z.boolean().optional(),
      relationships: z.boolean().optional(),
      diagrams: z.boolean().optional(),
    })
    .optional(),
});

export type GenerateDocsBody = z.infer<typeof generateDocsBodySchema>;
