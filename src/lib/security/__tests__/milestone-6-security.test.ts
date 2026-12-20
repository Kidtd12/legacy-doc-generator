import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AppError } from "@/lib/errors";
import { enforceSameOrigin } from "@/lib/security/csrf";
import {
  __resetRateLimitBucketsForTests,
  checkRateLimit,
  enforceRateLimit,
} from "@/lib/security/rate-limit";
import {
  deduplicateArchivePath,
  isBlockedSecretPath,
  safeContentDispositionAttachment,
  sanitizeArchivePath,
  sanitizeFilenameSegment,
  sanitizeSvgForInlineRender,
} from "@/lib/security/sanitize";

describe("Milestone 6.6 — Security Utilities & Regression Tests", () => {
  it("sanitizes filenames against traversal, control chars, and Windows reserved names", () => {
    assert.equal(sanitizeFilenameSegment("../../etc/passwd"), "etc-passwd");
    assert.equal(sanitizeFilenameSegment("CON", "fallback"), "fallback");
    assert.equal(sanitizeFilenameSegment("nul.txt", "fallback"), "fallback");
    assert.equal(sanitizeFilenameSegment("my:project*name?"), "my-project-name");
  });

  it("blocks ZIP Slip, absolute paths, drive letters, null bytes, and secret files", () => {
    assert.equal(sanitizeArchivePath("../secret.txt"), null);
    assert.equal(sanitizeArchivePath("docs/../../evil.md"), null);
    assert.equal(sanitizeArchivePath("/etc/passwd"), null);
    assert.equal(sanitizeArchivePath("C:\\Windows\\system32\\cmd.exe"), null);
    assert.equal(sanitizeArchivePath("docs/file\0.md"), null);
    assert.equal(sanitizeArchivePath(".env"), null);
    assert.equal(sanitizeArchivePath("app/.env.local"), null);
    assert.equal(sanitizeArchivePath("keys/id_rsa"), null);
    assert.equal(sanitizeArchivePath("certs/server.pem"), null);
    assert.equal(sanitizeArchivePath("config/credentials.json"), null);

    assert.equal(isBlockedSecretPath("nested/.env.production"), true);
    assert.equal(isBlockedSecretPath("docs/overview.md"), false);
    assert.equal(sanitizeArchivePath("overview/project-overview.md"), "overview/project-overview.md");
  });

  it("deduplicates colliding archive paths case-insensitively", () => {
    const used = new Set<string>();
    assert.equal(deduplicateArchivePath("files/Index.md", used), "files/Index.md");
    assert.equal(deduplicateArchivePath("files/index.md", used), "files/index-2.md");
    assert.equal(deduplicateArchivePath("files/index.md", used), "files/index-3.md");
  });

  it("neutralizes CRLF injection in Content-Disposition headers", () => {
    const header = safeContentDispositionAttachment('report"\r\nX-Injected: yes.pdf');
    assert.ok(!header.includes("\r"));
    assert.ok(!header.includes("\n"));
    assert.match(header, /^attachment; filename="/);
    assert.match(header, /filename\*=UTF-8''/);
  });

  it("sanitizes malicious SVG markup", () => {
    const dirty =
      '<!DOCTYPE svg><svg onload="alert(1)"><script>alert(2)</script><iframe src="https://evil.test"></iframe><a href="javascript:alert(3)"><text onclick="evil()">Hi</text></a></svg>';
    const clean = sanitizeSvgForInlineRender(dirty);
    assert.ok(!/<script/i.test(clean));
    assert.ok(!/<iframe/i.test(clean));
    assert.ok(!/onload=/i.test(clean));
    assert.ok(!/onclick=/i.test(clean));
    assert.ok(!/javascript:/i.test(clean));
    assert.ok(!/<!DOCTYPE/i.test(clean));
    assert.ok(clean.includes("Hi"));
    assert.equal(sanitizeSvgForInlineRender("<div>not svg</div>"), "");
  });

  it("enforces sliding-window rate limits", () => {
    __resetRateLimitBucketsForTests();
    const req = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.10" },
    });
    const cfg = { name: "test:login", limit: 2, windowMs: 60_000 };
    assert.equal(checkRateLimit(req, cfg).allowed, true);
    assert.equal(checkRateLimit(req, cfg).allowed, true);
    const blocked = checkRateLimit(req, cfg);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds >= 1);

    assert.throws(
      () => enforceRateLimit(req, cfg),
      (err: unknown) => err instanceof AppError && err.statusCode === 429
    );
  });

  it("enforces same-origin CSRF checks on state-changing requests", () => {
    const crossOrigin = new Request("http://localhost:3000/api/projects", {
      method: "POST",
      headers: { host: "localhost:3000", origin: "https://evil.example" },
    });
    assert.throws(
      () => enforceSameOrigin(crossOrigin),
      (err: unknown) => err instanceof AppError && err.statusCode === 403
    );

    const sameOrigin = new Request("http://localhost:3000/api/projects", {
      method: "POST",
      headers: { host: "localhost:3000", origin: "http://localhost:3000" },
    });
    assert.doesNotThrow(() => enforceSameOrigin(sameOrigin));

    const getCross = new Request("http://localhost:3000/api/projects", {
      method: "GET",
      headers: { host: "localhost:3000", origin: "https://evil.example" },
    });
    assert.doesNotThrow(() => enforceSameOrigin(getCross));

    const cliNoOrigin = new Request("http://localhost:3000/api/projects", {
      method: "POST",
      headers: { host: "localhost:3000" },
    });
    assert.doesNotThrow(() => enforceSameOrigin(cliNoOrigin));
  });
});
