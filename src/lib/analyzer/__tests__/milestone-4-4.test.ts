import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyzeSourceFile, analyzeSourceFiles } from "@/lib/analyzer/service";

describe("Milestone 4.4 — Import & Dependency Analysis", () => {
  it("extracts default, named, namespace, side-effect, and type-only ESM imports", () => {
    const result = analyzeSourceFile({
      filePath: "src/app/page.tsx",
      fileName: "page.tsx",
      content: `
import React from "react";
import { useState, useEffect as onEffect } from "react";
import * as path from "node:path";
import type { User } from "../types/user";
import "./globals.css";
export { UserService } from "../services/UserService";
export * from "../utils";
      `.trim(),
    });

    assert.equal(result.dependencies.length, 7);
    assert.equal(result.imports.length, 5);

    const reactDef = result.dependencies.find((d) => d.specifier === "react");
    assert.equal(reactDef?.importedSymbols[0].style, "default");
    assert.equal(reactDef?.importedSymbols[0].local, "React");

    const reactNamed = result.dependencies.filter((d) => d.specifier === "react")[1];
    assert.equal(reactNamed.importedSymbols.length, 2);
    assert.equal(reactNamed.importedSymbols[1].imported, "useEffect");
    assert.equal(reactNamed.importedSymbols[1].local, "onEffect");

    const pathDep = result.dependencies.find((d) => d.specifier === "node:path");
    assert.equal(pathDep?.classification, "builtin");
    assert.equal(pathDep?.importedSymbols[0].style, "namespace");

    const typeDep = result.dependencies.find((d) => d.specifier === "../types/user");
    assert.equal(typeDep?.isTypeOnly, true);
    assert.equal(typeDep?.classification, "internal");

    const sideEffect = result.dependencies.find((d) => d.specifier === "./globals.css");
    assert.equal(sideEffect?.importedSymbols[0].style, "side_effect");

    const reExports = result.dependencies.filter((d) => d.kind === "export_from");
    assert.equal(reExports.length, 2);
  });

  it("extracts CommonJS require() and dynamic import() including unresolved dynamic expressions", () => {
    const result = analyzeSourceFile({
      filePath: "legacy/server.js",
      fileName: "server.js",
      content: `
const fs = require("fs");
const { join } = require("path");
const dyn = require(moduleName);
const lazy = import("./lazyModule");
const unknownLazy = import(target);
      `.trim(),
    });

    assert.equal(result.dependencies.length, 5);

    const fsDep = result.dependencies.find((d) => d.specifier === "fs");
    assert.equal(fsDep?.kind, "require");
    assert.equal(fsDep?.classification, "builtin");
    assert.equal(fsDep?.importedSymbols[0].local, "fs");

    const pathDep = result.dependencies.find((d) => d.specifier === "path");
    assert.equal(pathDep?.importedSymbols[0].imported, "join");

    const dynReq = result.dependencies.find((d) => d.kind === "require" && d.specifier === "<dynamic>");
    assert.ok(dynReq);
    assert.equal(dynReq.classification, "unresolved");

    const lazyDyn = result.dependencies.find((d) => d.kind === "dynamic_import" && d.specifier === "<dynamic>");
    assert.ok(lazyDyn);
    assert.equal(lazyDyn.classification, "unresolved");
  });

  it("uses package.json and project file list to classify external, internal, builtin, and unresolved accurately", () => {
    const summary = analyzeSourceFiles([
      {
        filePath: "package.json",
        fileName: "package.json",
        content: JSON.stringify({
          dependencies: { react: "^19.0.0", "@babel/parser": "^7.0.0" },
        }),
      },
      {
        filePath: "src/services/UserService.ts",
        fileName: "UserService.ts",
        content: "export class UserService {}",
      },
      {
        filePath: "src/app/page.tsx",
        fileName: "page.tsx",
        content: `
import React from "react";
import { parse } from "@babel/parser";
import crypto from "crypto";
import { UserService } from "../services/UserService";
import { missing } from "../does/not/exist";
import { mystery } from "unlisted-pkg";
        `.trim(),
      },
    ]);

    const pageRes = summary.results.find((r) => r.filePath === "src/app/page.tsx")!;
    assert.ok(pageRes);

    const bySpec = (s: string) => pageRes.dependencies.find((d) => d.specifier === s)!;

    assert.equal(bySpec("react").classification, "external");
    assert.equal(bySpec("@babel/parser").classification, "external");
    assert.equal(bySpec("crypto").classification, "builtin");
    assert.equal(bySpec("../services/UserService").classification, "internal");
    assert.equal(bySpec("../services/UserService").resolvedFilePath, "src/services/UserService.ts");
    assert.equal(bySpec("../does/not/exist").classification, "unresolved");
    assert.equal(bySpec("../does/not/exist").resolvedFilePath, null);
    // Not in package.json -> MUST NOT assume external npm package
    assert.equal(bySpec("unlisted-pkg").classification, "unresolved");
  });

  it("does not assume unknown bare imports are external when no package.json exists", () => {
    const summary = analyzeSourceFiles([
      {
        filePath: "src/main.ts",
        fileName: "main.ts",
        content: `import { something } from "custom-alias-pkg";`,
      },
    ]);
    const dep = summary.results[0].dependencies[0];
    assert.equal(dep.classification, "unresolved");
  });
});
