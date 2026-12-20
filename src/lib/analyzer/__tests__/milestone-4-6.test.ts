import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyzeSourceFile } from "@/lib/analyzer/service";

describe("Milestone 4.6 — Function Calls & Component Relationships", () => {
  it("detects CALLS relationships between functions and flags dynamic/unresolved calls honestly", () => {
    const result = analyzeSourceFile({
      filePath: "src/checkout.js",
      fileName: "checkout.js",
      content: `
function calculateTotal(price, quantity) {
  return price * quantity;
}

function checkout(handlers, key) {
  const total = calculateTotal(100, 2);
  externalLogger(total);
  return handlers[key](total);
}
      `.trim(),
    });

    const rels = result.relationships;
    const callCalc = rels.find(
      (r) =>
        r.sourceName === "checkout" &&
        r.relationshipType === "CALLS" &&
        r.targetName === "calculateTotal"
    );
    assert.ok(callCalc);
    assert.equal(callCalc.isResolved, true);

    const callExt = rels.find(
      (r) =>
        r.sourceName === "checkout" &&
        r.relationshipType === "CALLS" &&
        r.targetName === "externalLogger"
    );
    assert.ok(callExt);
    assert.equal(callExt.isResolved, false);

    const callDyn = rels.find(
      (r) =>
        r.sourceName === "checkout" &&
        r.relationshipType === "CALLS" &&
        r.targetName === "<dynamic>"
    );
    assert.ok(callDyn);
    assert.equal(callDyn.isResolved, false);
  });

  it("detects EXTENDS, IMPLEMENTS, CONTAINS, IMPORTS, this.method(), and USES (new) relationships", () => {
    const result = analyzeSourceFile({
      filePath: "src/services/orderService.ts",
      fileName: "orderService.ts",
      content: `
import { BaseService } from "./baseService";
import { Logger } from "./logger";

interface Payable {
  pay(): boolean;
}

export class OrderService extends BaseService implements Payable {
  private logger = new Logger();

  validate() {
    return true;
  }

  pay() {
    if (!this.validate()) return false;
    this.logger.info("paid");
    return true;
  }
}
      `.trim(),
    });

    const has = (src: string, type: string, target: string) =>
      result.relationships.find(
        (r) => r.sourceName === src && r.relationshipType === type && r.targetName === target
      );

    assert.ok(has("src/services/orderService.ts", "IMPORTS", "./baseService"));
    assert.ok(has("OrderService", "EXTENDS", "BaseService")?.isResolved);
    assert.ok(has("OrderService", "IMPLEMENTS", "Payable")?.isResolved);
    assert.ok(has("OrderService", "CONTAINS", "validate"));
    assert.ok(has("OrderService", "CONTAINS", "pay"));
    assert.ok(has("OrderService", "CONTAINS", "logger"));
    assert.ok(has("OrderService", "USES", "Logger")?.isResolved);
    assert.ok(has("pay", "CALLS", "this.validate")?.isResolved);
  });

  it("detects JSX component USES edges while ignoring intrinsic HTML tags", () => {
    const result = analyzeSourceFile({
      filePath: "src/app/page.tsx",
      fileName: "page.tsx",
      content: `
import { Header } from "./Header";

export function HomePage() {
  return (
    <main>
      <Header />
      <div>Hello</div>
    </main>
  );
}
      `.trim(),
    });

    const usesHeader = result.relationships.find(
      (r) => r.sourceName === "HomePage" && r.relationshipType === "USES" && r.targetName === "Header"
    );
    assert.ok(usesHeader);
    assert.equal(usesHeader.isResolved, true);

    const usesDiv = result.relationships.find(
      (r) => r.relationshipType === "USES" && (r.targetName === "div" || r.targetName === "main")
    );
    assert.equal(usesDiv, undefined);
  });

  it("deduplicates repeated calls inside loops", () => {
    const result = analyzeSourceFile({
      filePath: "src/loop.js",
      fileName: "loop.js",
      content: `
function helper() {}
function run() {
  helper();
  helper();
  helper();
}
      `.trim(),
    });

    const edges = result.relationships.filter(
      (r) => r.sourceName === "run" && r.relationshipType === "CALLS" && r.targetName === "helper"
    );
    assert.equal(edges.length, 1);
  });
});
