import { z } from "zod";

export const adminUserIdSchema = z.coerce
  .number()
  .int()
  .positive("Invalid user ID.");

export const listAdminUsersQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(""),
  role: z.enum(["all", "user", "admin"]).optional().default("all"),
  status: z.enum(["all", "active", "inactive"]).optional().default("all"),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  pageSize: z.coerce.number().int().min(5).max(100).optional().default(15),
});

export const updateAdminUserBodySchema = z
  .object({
    role: z.enum(["user", "admin"]).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((val) => val.role !== undefined || val.isActive !== undefined, {
    message: "Provide either role or isActive to update.",
  });

export const listAdminProjectsQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(""),
  language: z.string().trim().max(40).optional().default("all"),
  status: z
    .enum(["all", "empty", "uploaded", "analyzing", "documented", "error"])
    .optional()
    .default("all"),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  pageSize: z.coerce.number().int().min(5).max(100).optional().default(15),
});

export const listAdminAuditLogsQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(""),
  action: z.string().trim().max(80).optional().default("all"),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  pageSize: z.coerce.number().int().min(5).max(100).optional().default(20),
});
