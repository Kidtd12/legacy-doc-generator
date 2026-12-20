import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyzeSourceFiles } from "@/lib/analyzer/service";
import { generateDocumentation } from "@/lib/documentation/generator";
import type {
  DocumentationGenerationInput,
  DocumentationSourceFileMeta,
} from "@/lib/documentation/types";
import type {
  AnalysisSessionDetail,
  StoredApiEndpointItem,
  StoredComponentItem,
  StoredDependencyItem,
  StoredRelationshipItem,
} from "@/types/analysis";

function buildInputFromSources(): DocumentationGenerationInput {
  const files = [
    {
      filePath: "package.json",
      fileName: "package.json",
      content: JSON.stringify({ dependencies: { express: "^4.18.0", zod: "^4.0.0" } }),
    },
    {
      filePath: "src/services/userService.ts",
      fileName: "userService.ts",
      content: [
        'import { z } from "zod";',
        "export interface IUser { id: number; name: string; }",
        "export abstract class BaseService { protected name = 'base'; }",
        "/** Manages user records */",
        "export class UserService extends BaseService implements IUser {",
        "  id: number = 1;",
        "  name: string = 'admin';",
        "  async getUser(id: number): Promise<IUser | null> {",
        "    if (id <= 0) { return null; }",
        "    return { id, name: z.string().parse(this.name) };",
        "  }",
        "}",
        "export function helperCheck(items: number[]): number {",
        "  let total = 0;",
        "  for (const n of items) { if (n > 0) { total += n; } }",
        "  return total;",
        "}",
      ].join("\n"),
    },
    {
      filePath: "src/app/api/users/route.ts",
      fileName: "route.ts",
      content: [
        'import { UserService } from "../../../services/userService";',
        "export async function GET(request: Request) {",
        "  const svc = new UserService();",
        "  return Response.json(await svc.getUser(1));",
        "}",
      ].join("\n"),
    },
    {
      filePath: "src/server.js",
      fileName: "server.js",
      content: [
        'const express = require("express");',
        "const app = express();",
        'app.post("/auth/login", requireAuth, loginHandler);',
      ].join("\n"),
    },
  ];

  const batch = analyzeSourceFiles(files);
  const sourceFiles: DocumentationSourceFileMeta[] = files.map((f, idx) => ({
    id: idx + 1,
    relativePath: f.filePath,
    filename: f.fileName,
    extension: f.fileName.includes(".") ? f.fileName.slice(f.fileName.lastIndexOf(".")) : "",
    language: batch.results[idx].language,
    sizeBytes: f.content.length,
    lineCount: f.content.split("\n").length,
    parseStatus: batch.results[idx].status,
    parseError: null,
    content: f.content,
  }));

  const components: StoredComponentItem[] = [];
  const dependencies: StoredDependencyItem[] = [];
  const apiEndpoints: StoredApiEndpointItem[] = [];
  const relationships: StoredRelationshipItem[] = [];
  let nextId = 1;

  for (let i = 0; i < batch.results.length; i++) {
    const r = batch.results[i];
    const fileId = i + 1;

    for (const cls of r.classes) {
      const clsId = nextId++;
      components.push({
        id: clsId,
        sourceFileId: fileId,
        filePath: r.filePath,
        parentComponentId: null,
        nestingPath: [],
        componentType: "class",
        name: cls.name,
        signature: `class ${cls.name}`,
        visibility: "public",
        isExported: cls.isExported,
        isAsync: false,
        isGenerator: false,
        isStatic: false,
        isAbstract: cls.isAbstract,
        parameters: [],
        returnType: null,
        extendsName: cls.extendsName,
        implementsNames: cls.implementsNames,
        docblock: cls.docblock,
        complexityScore: 1,
        startLine: cls.startLine,
        startColumn: cls.startColumn,
        endLine: cls.endLine,
        endColumn: cls.endColumn,
      });
      for (const p of cls.properties) {
        components.push({
          id: nextId++,
          sourceFileId: fileId,
          filePath: r.filePath,
          parentComponentId: clsId,
          nestingPath: [cls.name],
          componentType: "property",
          name: p.name,
          signature: p.name,
          visibility: p.visibility,
          isExported: false,
          isAsync: false,
          isGenerator: false,
          isStatic: p.isStatic,
          isAbstract: false,
          parameters: [],
          returnType: p.type,
          extendsName: null,
          implementsNames: [],
          docblock: null,
          complexityScore: 1,
          startLine: p.startLine,
          startColumn: 1,
          endLine: p.startLine,
          endColumn: 1,
        });
      }
      for (const mt of cls.methods) {
        components.push({
          id: nextId++,
          sourceFileId: fileId,
          filePath: r.filePath,
          parentComponentId: clsId,
          nestingPath: mt.nestingPath,
          componentType: mt.kind === "constructor" ? "constructor" : "method",
          name: mt.name,
          signature: `${mt.name}(${mt.parameters.map((p) => p.name).join(", ")})`,
          visibility: mt.visibility,
          isExported: false,
          isAsync: mt.isAsync,
          isGenerator: mt.isGenerator,
          isStatic: mt.isStatic,
          isAbstract: false,
          parameters: mt.parameters,
          returnType: mt.returnType,
          extendsName: null,
          implementsNames: [],
          docblock: mt.docblock,
          complexityScore: mt.complexityScore,
          startLine: mt.startLine,
          startColumn: mt.startColumn,
          endLine: mt.endLine,
          endColumn: mt.endColumn,
        });
      }
    }

    for (const iface of r.interfaces) {
      components.push({
        id: nextId++,
        sourceFileId: fileId,
        filePath: r.filePath,
        parentComponentId: null,
        nestingPath: [],
        componentType: "interface",
        name: iface.name,
        signature: `interface ${iface.name}`,
        visibility: "public",
        isExported: iface.isExported,
        isAsync: false,
        isGenerator: false,
        isStatic: false,
        isAbstract: false,
        parameters: [],
        returnType: null,
        extendsName: iface.extendsNames[0] ?? null,
        implementsNames: iface.extendsNames,
        docblock: iface.docblock,
        complexityScore: 1,
        startLine: iface.startLine,
        startColumn: 1,
        endLine: iface.endLine,
        endColumn: 1,
      });
    }

    for (const fn of r.functions) {
      components.push({
        id: nextId++,
        sourceFileId: fileId,
        filePath: r.filePath,
        parentComponentId: null,
        nestingPath: fn.nestingPath,
        componentType: "function",
        name: fn.name,
        signature: `${fn.name}(${fn.parameters.map((p) => p.name).join(", ")})`,
        visibility: fn.visibility,
        isExported: fn.isExported,
        isAsync: fn.isAsync,
        isGenerator: fn.isGenerator,
        isStatic: false,
        isAbstract: false,
        parameters: fn.parameters,
        returnType: fn.returnType,
        extendsName: null,
        implementsNames: [],
        docblock: fn.docblock,
        complexityScore: fn.complexityScore,
        startLine: fn.startLine,
        startColumn: fn.startColumn,
        endLine: fn.endLine,
        endColumn: fn.endColumn,
      });
    }

    for (const d of r.dependencies) {
      const targetIdx = d.resolvedFilePath
        ? files.findIndex((f) => f.filePath === d.resolvedFilePath)
        : -1;
      dependencies.push({
        id: nextId++,
        sourceFileId: fileId,
        sourceFilePath: r.filePath,
        targetFileId: targetIdx >= 0 ? targetIdx + 1 : null,
        targetFilePath: d.resolvedFilePath,
        sourceSpecifier: d.specifier,
        resolvedType: d.classification,
        dependencyKind: d.kind,
        importedSymbols: d.importedSymbols,
        isTypeOnly: d.isTypeOnly,
        lineNumber: d.line,
      });
    }

    for (const ep of r.apiEndpoints) {
      apiEndpoints.push({
        id: nextId++,
        sourceFileId: fileId,
        filePath: r.filePath,
        handlerComponentId: null,
        handlerName: ep.handlerName,
        framework: ep.framework,
        httpMethod: ep.httpMethod,
        routePath: ep.routePath,
        isDynamic: ep.isDynamic,
        parameters: ep.parameters,
        middlewares: ep.middlewares,
        startLine: ep.startLine,
        endLine: ep.endLine,
      });
    }

    for (const rel of r.relationships) {
      relationships.push({
        id: nextId++,
        sourceComponentId: null,
        sourceName: rel.sourceName,
        sourceKind: rel.sourceKind,
        targetComponentId: null,
        targetName: rel.targetName,
        relationshipType: rel.relationshipType,
        isResolved: rel.isResolved,
        lineNumber: rel.line,
      });
    }
  }

  const analysis: AnalysisSessionDetail = {
    session: {
      id: 1,
      publicId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      projectPublicId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      projectName: "Legacy Billing API",
      status: "completed",
      progressPercent: 100,
      totalFiles: files.length,
      analyzedFiles: batch.parsedFiles,
      failedFiles: 0,
      errorSummary: null,
      metrics: {
        totalFiles: files.length,
        analyzedFiles: batch.parsedFiles,
        partialFiles: batch.partialFiles,
        unsupportedFiles: batch.unsupportedFiles,
        failedFiles: batch.errorFiles,
        functionsCount: components.filter((c) => c.componentType === "function").length,
        methodsCount: components.filter((c) => c.componentType === "method").length,
        classesCount: components.filter((c) => c.componentType === "class").length,
        interfacesCount: components.filter((c) => c.componentType === "interface").length,
        propertiesCount: components.filter((c) => c.componentType === "property").length,
        enumsCount: 0,
        typeAliasesCount: 0,
        namespacesCount: 0,
        dependenciesCount: dependencies.length,
        apiEndpointsCount: apiEndpoints.length,
        relationshipsCount: relationships.length,
        errorsCount: 0,
      },
      startedAt: null,
      completedAt: null,
      createdAt: "2026-12-20T00:00:00.000Z",
    },
    components,
    dependencies,
    apiEndpoints,
    relationships,
    errors: [],
  };

  return {
    project: {
      id: 1,
      publicId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      name: "Legacy Billing API",
      description: null,
      primaryLanguage: "typescript",
      projectType: "api_service",
      techStack: null,
      versionLabel: "1.0.0",
    },
    analysis,
    sourceFiles,
    packageJsonSummary: {
      name: "legacy-billing",
      version: "1.0.0",
      dependencies: ["express", "zod"],
      devDependencies: [],
    },
  };
}

describe("Milestones 5.2–5.5 — Full Documentation & Mermaid Generation", () => {
  it("generates overview, architecture, file, function, class, API, dependency & relationship docs", () => {
    const input = buildInputFromSources();
    const result = generateDocumentation(input);

    assert.equal(result.errors.length, 0);
    assert.ok(result.docs.length >= 10);

    const overview = result.docs.find((d) => d.scopeType === "project_overview")!;
    assert.ok(overview.markdownContent.includes("Legacy Billing API"));
    assert.ok(overview.markdownContent.includes("Express.js (confirmed via package.json)"));
    assert.ok(overview.markdownContent.includes("Zod validation (confirmed via package.json)"));
    // Never invent a description when null
    assert.ok(overview.markdownContent.includes("No project description was provided"));

    const arch = result.docs.find((d) => d.scopeType === "architecture")!;
    assert.ok(arch.markdownContent.includes("API / Route Handlers"));
    assert.ok(arch.markdownContent.includes("Services / Business Logic"));

    const api = result.docs.find((d) => d.scopeType === "api_reference")!;
    assert.ok(api.markdownContent.includes("/api/users"));
    assert.ok(api.markdownContent.includes("/auth/login"));
    assert.ok(api.markdownContent.includes("requireAuth"));
    assert.ok(api.markdownContent.includes("Not statically determinable"));

    const clsDoc = result.docs.find((d) => d.scopeType === "class")!;
    assert.ok(clsDoc.markdownContent.includes("UserService"));
    assert.ok(clsDoc.markdownContent.includes("BaseService"));
    assert.ok(clsDoc.markdownContent.includes("IUser"));

    const fnDoc = result.docs.find((d) => d.scopeType === "function")!;
    assert.ok(fnDoc.markdownContent.includes("helperCheck"));
    assert.ok(fnDoc.markdownContent.includes("getUser"));

    const depDoc = result.docs.find((d) => d.scopeType === "dependency_report")!;
    assert.ok(depDoc.markdownContent.includes("zod"));
    assert.ok(depDoc.markdownContent.includes("express"));
    assert.ok(depDoc.markdownContent.includes("userService.ts"));

    const relDoc = result.docs.find((d) => d.scopeType === "relationships")!;
    assert.ok(relDoc.markdownContent.includes("EXTENDS"));
    assert.ok(relDoc.markdownContent.includes("IMPLEMENTS"));

    const fileDocs = result.docs.filter((d) => d.scopeType === "file");
    assert.equal(fileDocs.length, 4);
  });

  it("generates all 5 Mermaid diagram types cleanly from real AST output", () => {
    const input = buildInputFromSources();
    const result = generateDocumentation(input);

    const byType = (t: string) => result.diagrams.filter((d) => d.diagramType === t);

    const arch = byType("architecture");
    assert.equal(arch.length, 1);
    assert.ok(arch[0].mermaidCode.startsWith("flowchart TB"));

    const cls = byType("class_diagram");
    assert.equal(cls.length, 1);
    assert.ok(cls[0].mermaidCode.startsWith("classDiagram"));
    assert.ok(cls[0].mermaidCode.includes("BaseService <|-- UserService"));
    assert.ok(cls[0].mermaidCode.includes("IUser <|.. UserService"));

    const dep = byType("dependency_graph");
    assert.equal(dep.length, 1);
    assert.ok(dep[0].mermaidCode.startsWith("flowchart LR"));

    const fnRel = byType("function_relationship");
    assert.equal(fnRel.length, 1);
    assert.ok(fnRel[0].mermaidCode.startsWith("flowchart LR"));

    const flowcharts = byType("flowchart");
    assert.ok(flowcharts.length >= 1);
    const helperChart = flowcharts.find((d) => d.title.includes("helperCheck"));
    assert.ok(helperChart);
    assert.ok(helperChart.mermaidCode.startsWith("flowchart TD"));
    assert.ok(helperChart.mermaidCode.includes("loop condition"));
  });

  it("handles empty analysis data gracefully without inventing fictional diagrams", () => {
    const base = buildInputFromSources();
    const emptyInput: DocumentationGenerationInput = {
      ...base,
      sourceFiles: [],
      analysis: {
        ...base.analysis,
        components: [],
        dependencies: [],
        apiEndpoints: [],
        relationships: [],
        session: {
          ...base.analysis.session,
          metrics: {
            ...base.analysis.session.metrics,
            totalFiles: 0,
            analyzedFiles: 0,
            functionsCount: 0,
            methodsCount: 0,
            classesCount: 0,
            interfacesCount: 0,
            dependenciesCount: 0,
            apiEndpointsCount: 0,
            relationshipsCount: 0,
          },
        },
      },
    };

    const result = generateDocumentation(emptyInput);
    assert.equal(result.errors.length, 0);
    assert.equal(result.diagrams.length, 0);
  });
});
