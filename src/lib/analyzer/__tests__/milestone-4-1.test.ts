import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { detectLanguage } from "@/lib/analyzer/language-detector";
import { ANALYZER_LIMITS } from "@/lib/analyzer/limits";
import {
  AnalyzerRegistry,
  createDefaultAnalyzerRegistry,
} from "@/lib/analyzer/registry";
import { analyzeSourceFile, analyzeSourceFiles } from "@/lib/analyzer/service";
import type { LanguageAnalyzer, SourceInput } from "@/lib/analyzer/types";

describe("Milestone 4.1 — Language Detection", () => {
  it("detects JavaScript, TypeScript, JSX, and TSX extensions as supported", () => {
    assert.deepEqual(detectLanguage("src/index.js").language, "javascript");
    assert.equal(detectLanguage("src/index.js").supported, true);

    assert.equal(detectLanguage("src/server.cjs").language, "javascript");
    assert.equal(detectLanguage("src/module.mjs").language, "javascript");

    assert.equal(detectLanguage("src/Button.jsx").language, "jsx");
    assert.equal(detectLanguage("src/service.ts").language, "typescript");
    assert.equal(detectLanguage("src/Page.tsx").language, "tsx");
    assert.equal(detectLanguage("src/Page.tsx").supported, true);
  });

  it("upgrades .js files containing JSX hints cleanly", () => {
    const legacyReact = `export function Banner() { return (<div className="hero">Hi</div>); }`;
    const result = detectLanguage("legacy/Banner.js", legacyReact);
    assert.equal(result.language, "jsx");
    assert.equal(result.supported, true);
  });

  it("recognizes common unsupported languages without claiming AST support", () => {
    for (const [file, lang] of [
      ["app.py", "python"],
      ["Main.java", "java"],
      ["Program.cs", "csharp"],
      ["index.php", "php"],
      ["schema.sql", "sql"],
      ["package.json", "json"],
    ] as const) {
      const detected = detectLanguage(file);
      assert.equal(detected.language, lang);
      assert.equal(detected.supported, false);
    }
  });

  it("detects extensionless Node.js shebang scripts", () => {
    const detected = detectLanguage("bin/cli", "#!/usr/bin/env node\nconsole.log('hi');\n");
    assert.equal(detected.language, "javascript");
    assert.equal(detected.supported, true);
  });
});

describe("Milestone 4.1 — AST Parsing (JS, JSX, TS, TSX)", () => {
  it("parses legacy CommonJS JavaScript as script into real AST", () => {
    const result = analyzeSourceFile({
      filePath: "legacy/billing.js",
      fileName: "billing.js",
      content: `
        const tax = require('./tax');
        function calculateTotal(price, qty) {
          return tax.apply(price * qty);
        }
        module.exports = { calculateTotal };
      `,
    });

    assert.equal(result.status, "parsed");
    assert.equal(result.language, "javascript");
    assert.equal(result.metadata.sourceType, "script");
    assert.ok(result.metadata.astNodeCount > 15);
    assert.ok(result.metadata.astMaxDepth > 3);
    assert.equal(result.errors.length, 0);
  });

  it("parses modern TypeScript with interfaces, generics, async, and decorators", () => {
    const result = analyzeSourceFile({
      filePath: "src/services/userService.ts",
      fileName: "userService.ts",
      content: `
        interface User { id: number; name: string; }
        function Injectable() { return (target: unknown) => target; }

        @Injectable()
        export class UserService {
          async findById<T extends User>(id: number): Promise<T | null> {
            return id > 0 ? null : null;
          }
        }
      `,
    });

    assert.equal(result.status, "parsed");
    assert.equal(result.language, "typescript");
    assert.equal(result.metadata.sourceType, "module");
    assert.ok(result.metadata.astNodeCount > 25);
    assert.equal(result.errors.length, 0);
  });

  it("parses JSX saved in a .js file AND falls back cleanly if '<' was a comparison", () => {
    const jsxInJs = analyzeSourceFile({
      filePath: "src/OldWidget.js",
      fileName: "OldWidget.js",
      content: `export const OldWidget = () => (<section><span>Legacy</span></section>);`,
    });
    assert.equal(jsxInJs.status, "parsed");
    assert.equal(jsxInJs.language, "jsx");

    const comparisonInJs = analyzeSourceFile({
      filePath: "src/compare.js",
      fileName: "compare.js",
      content: `export function check(a, b, c) { return a < b && b > c; }`,
    });
    assert.equal(comparisonInJs.status, "parsed");
  });

  it("parses TSX React components cleanly", () => {
    const result = analyzeSourceFile({
      filePath: "src/components/Card.tsx",
      fileName: "Card.tsx",
      content: `
        import React from 'react';
        export function Card({ title }: { title: string }) {
          return <article className="card"><h2>{title}</h2></article>;
        }
      `,
    });

    assert.equal(result.status, "parsed");
    assert.equal(result.language, "tsx");
    assert.ok(result.metadata.astNodeCount > 20);
  });
});

describe("Milestone 4.1 — Error Handling, Guards & Fault Isolation", () => {
  it("reports file path, 1-based line, and 1-based column on invalid syntax", () => {
    const result = analyzeSourceFile({
      filePath: "src/broken/badSyntax.ts",
      fileName: "badSyntax.ts",
      content: `export function valid() { return 1; }\nexport const oops = (;\n`,
    });

    assert.ok(result.status === "partial" || result.status === "error");
    assert.ok(result.errors.length >= 1);
    const err = result.errors[0];
    assert.equal(err.filePath, "src/broken/badSyntax.ts");
    assert.equal(err.errorType, "syntax_error");
    assert.equal(err.line, 2);
    assert.ok(typeof err.column === "number" && err.column >= 1);
  });

  it("isolates errors across a batch so valid files still parse", () => {
    const inputs: SourceInput[] = [
      { filePath: "src/good.ts", fileName: "good.ts", content: "export const ok: number = 42;" },
      { filePath: "src/bad.js", fileName: "bad.js", content: "function broken( { return ;;;" },
      { filePath: "scripts/tool.py", fileName: "tool.py", content: "def run():\n    pass\n" },
    ];

    const summary = analyzeSourceFiles(inputs);
    assert.equal(summary.totalFiles, 3);
    assert.equal(summary.parsedFiles, 1);
    assert.equal(summary.unsupportedFiles, 1);
    assert.equal(summary.errorFiles + summary.partialFiles, 1);
  });

  it("rejects files exceeding MAX_SOURCE_FILE_BYTES cleanly", () => {
    const oversized = "a".repeat(ANALYZER_LIMITS.MAX_SOURCE_FILE_BYTES + 10);
    const result = analyzeSourceFile({
      filePath: "src/huge.js",
      fileName: "huge.js",
      content: oversized,
    });
    assert.equal(result.status, "error");
    assert.equal(result.errors[0]?.errorType, "file_too_large");
  });

  it("rejects deeply nested AST structures without crashing the stack", () => {
    const depth = ANALYZER_LIMITS.MAX_AST_DEPTH + 40;
    const content = `${"(".repeat(depth)}1${")".repeat(depth)}`;
    // Note: Babel flattens simple parens into extra.parenthesized, so use nested array literals.
    const nestedArrays = `${"[".repeat(depth)}1${"]".repeat(depth)}`;
    const result = analyzeSourceFile({
      filePath: "src/deep.js",
      fileName: "deep.js",
      content: nestedArrays || content,
    });
    assert.equal(result.status, "error");
    assert.equal(result.errors[0]?.errorType, "ast_depth_exceeded");
  });

  it("allows registering custom future language adapters in AnalyzerRegistry", () => {
    const registry = createDefaultAnalyzerRegistry();
    assert.ok(registry.getAnalyzer("typescript"));

    const customRegistry = new AnalyzerRegistry();
    const fakeAdapter: LanguageAnalyzer = {
      id: "custom-stub",
      displayName: "Custom Stub",
      supportedLanguages: ["javascript"],
      analyze: (input, lang) => ({
        language: lang,
        supported: true,
        status: "parsed",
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
          parserName: "custom-stub",
          parserVersion: "1.0",
          parseDurationMs: 0,
          lineCount: 1,
          sizeBytes: input.content.length,
          astNodeCount: 1,
          astMaxDepth: 1,
          sourceType: "module",
          recoveredFromErrors: false,
        },
      }),
    };
    customRegistry.register(fakeAdapter);
    assert.equal(customRegistry.getAnalyzer("javascript")?.id, "custom-stub");
    assert.equal(customRegistry.listRegisteredAdapters().length, 1);
  });
});
