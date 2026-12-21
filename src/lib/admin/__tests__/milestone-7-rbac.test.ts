import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  adminUserIdSchema,
  listAdminAuditLogsQuerySchema,
  listAdminProjectsQuerySchema,
  listAdminUsersQuerySchema,
  updateAdminUserBodySchema,
} from "@/lib/validation/admin";
import { registerSchema, updateProfileSchema } from "@/lib/validation/auth";

describe("Phase 7 — RBAC & Admin Validation Security", () => {
  it("strips any role or isActive privilege-escalation fields during registration", () => {
    const parsed = registerSchema.parse({
      name: "Regular Dev",
      email: "DEV@Example.com",
      password: "Password123",
      role: "admin",
      isActive: true,
    }) as Record<string, unknown>;

    assert.equal(parsed.email, "dev@example.com");
    assert.equal("role" in parsed, false);
    assert.equal("isActive" in parsed, false);
  });

  it("strips any role or isActive privilege-escalation fields during profile updates", () => {
    const parsed = updateProfileSchema.parse({
      name: "Updated Name",
      email: "updated@example.com",
      role: "admin",
      isActive: false,
    }) as Record<string, unknown>;

    assert.equal("role" in parsed, false);
    assert.equal("isActive" in parsed, false);
  });

  it("rejects SQLi, negative, zero, and malformed admin user IDs", () => {
    assert.equal(adminUserIdSchema.safeParse("1 OR 1=1").success, false);
    assert.equal(adminUserIdSchema.safeParse("0").success, false);
    assert.equal(adminUserIdSchema.safeParse("-5").success, false);
    assert.equal(adminUserIdSchema.safeParse("abc").success, false);
    assert.equal(adminUserIdSchema.safeParse("42").success, true);
  });

  it("validates admin user updates strictly", () => {
    assert.equal(updateAdminUserBodySchema.safeParse({}).success, false);
    assert.equal(updateAdminUserBodySchema.safeParse({ role: "superadmin" }).success, false);
    assert.equal(updateAdminUserBodySchema.safeParse({ role: "admin" }).success, true);
    assert.equal(updateAdminUserBodySchema.safeParse({ isActive: false }).success, true);
    assert.equal(
      updateAdminUserBodySchema.safeParse({ role: "user", isActive: true }).success,
      true
    );
  });

  it("clamps and validates admin list query filters", () => {
    const usersQ = listAdminUsersQuerySchema.parse({ role: "admin", status: "active", page: "2" });
    assert.equal(usersQ.role, "admin");
    assert.equal(usersQ.status, "active");
    assert.equal(usersQ.page, 2);

    assert.equal(listAdminUsersQuerySchema.safeParse({ role: "root" }).success, false);
    assert.equal(listAdminUsersQuerySchema.safeParse({ pageSize: "9999" }).success, false);

    const projQ = listAdminProjectsQuerySchema.parse({ status: "documented", page: "1" });
    assert.equal(projQ.status, "documented");
    assert.equal(listAdminProjectsQuerySchema.safeParse({ status: "hacked" }).success, false);

    const auditQ = listAdminAuditLogsQuerySchema.parse({ action: "user_role_changed" });
    assert.equal(auditQ.action, "user_role_changed");
  });
});
