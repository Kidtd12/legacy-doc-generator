import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyzeSourceFile } from "@/lib/analyzer/service";

describe("Milestone 4.2 — Function & Method Extraction", () => {
  it("extracts JS function declarations, arrow functions, expressions, async, and generators", () => {
    const result = analyzeSourceFile({
      filePath: "src/math.js",
      fileName: "math.js",
      content: `
/** Adds two numbers */
export function calculateTotal(price, quantity = 1) {
  return price * quantity;
}

const calculateTax = (total, rate) => total * rate;

const processData = function (data, ...extras) {
  return data;
};

async function getUser(id) {
  return await fetchUser(id);
}

function* idGenerator(start) {
  yield start;
}

export { calculateTax };
      `.trim(),
    });

    assert.equal(result.status, "parsed");
    assert.equal(result.methods.length, 0);

    const calcTotal = result.functions.find((f) => f.name === "calculateTotal");
    assert.ok(calcTotal);
    assert.equal(calcTotal.kind, "function");
    assert.equal(calcTotal.isExported, true);
    assert.equal(calcTotal.isAsync, false);
    assert.equal(calcTotal.parameters.length, 2);
    assert.equal(calcTotal.parameters[1].defaultValue, "1");
    assert.equal(calcTotal.parameters[1].isOptional, true);
    assert.equal(calcTotal.returnType, null);
    assert.equal(calcTotal.docblock, "Adds two numbers");
    assert.equal(calcTotal.startLine, 2);

    const calcTax = result.functions.find((f) => f.name === "calculateTax");
    assert.ok(calcTax);
    assert.equal(calcTax.kind, "arrow_function");
    assert.equal(calcTax.isExported, true); // deferred export { calculateTax }
    assert.equal(calcTax.parameters.length, 2);

    const proc = result.functions.find((f) => f.name === "processData");
    assert.ok(proc);
    assert.equal(proc.kind, "function_expression");
    assert.equal(proc.isExported, false);
    assert.equal(proc.parameters[1].isRest, true);

    const getUser = result.functions.find((f) => f.name === "getUser");
    assert.ok(getUser);
    assert.equal(getUser.isAsync, true);

    const gen = result.functions.find((f) => f.name === "idGenerator");
    assert.ok(gen);
    assert.equal(gen.isGenerator, true);
  });

  it("extracts TypeScript parameter types, return types, and CommonJS exports", () => {
    const result = analyzeSourceFile({
      filePath: "src/users.ts",
      fileName: "users.ts",
      content: `
export async function fetchProfile(id: number, includeMeta?: boolean): Promise<User | null> {
  if (id <= 0) return null;
  return includeMeta ? { id } : null;
}

export const formatName = ({ first, last }: { first: string; last: string }): string =>
  first + " " + last;

export default function () {
  return 42;
}
      `.trim(),
    });

    const fetchProfile = result.functions.find((f) => f.name === "fetchProfile");
    assert.ok(fetchProfile);
    assert.equal(fetchProfile.isAsync, true);
    assert.equal(fetchProfile.isExported, true);
    assert.equal(fetchProfile.parameters[0].type, "number");
    assert.equal(fetchProfile.parameters[1].type, "boolean");
    assert.equal(fetchProfile.parameters[1].isOptional, true);
    assert.equal(fetchProfile.returnType, "Promise<User | null>");
    assert.ok(fetchProfile.complexityScore >= 3);

    const formatName = result.functions.find((f) => f.name === "formatName");
    assert.ok(formatName);
    assert.equal(formatName.returnType, "string");

    // Anonymous default export must NOT invent a fake name
    const anonDefault = result.functions.find((f) => f.isDefaultExport);
    assert.ok(anonDefault);
    assert.equal(anonDefault.name, "<anonymous>");
  });

  it("distinguishes class methods, constructors, static/private visibility from ordinary functions", () => {
    const result = analyzeSourceFile({
      filePath: "src/userService.ts",
      fileName: "userService.ts",
      content: `
export class UserService {
  constructor(private readonly repo: UserRepo) {}

  public async getUser(id: number): Promise<User> {
    return this.repo.find(id);
  }

  protected validate(id: number): boolean {
    return id > 0;
  }

  static create(repo: UserRepo): UserService {
    return new UserService(repo);
  }

  #normalize(name: string): string {
    return name.trim();
  }
}
      `.trim(),
    });

    assert.equal(result.functions.length, 0);
    assert.equal(result.methods.length, 5);

    const ctor = result.methods.find((m) => m.kind === "constructor");
    assert.ok(ctor);
    assert.equal(ctor.parentName, "UserService");
    assert.equal(ctor.parameters[0].name, "repo");
    assert.equal(ctor.parameters[0].type, "UserRepo");

    const getUser = result.methods.find((m) => m.name === "getUser");
    assert.ok(getUser);
    assert.equal(getUser.visibility, "public");
    assert.equal(getUser.isAsync, true);
    assert.equal(getUser.returnType, "Promise<User>");
    assert.deepEqual(getUser.nestingPath, ["UserService"]);

    const validate = result.methods.find((m) => m.name === "validate");
    assert.equal(validate?.visibility, "protected");

    const create = result.methods.find((m) => m.name === "create");
    assert.equal(create?.isStatic, true);

    const norm = result.methods.find((m) => m.name === "#normalize");
    assert.equal(norm?.visibility, "private");
  });

  it("preserves nested function parent-child hierarchy and keeps anonymous callbacks unnamed", () => {
    const result = analyzeSourceFile({
      filePath: "src/nested.js",
      fileName: "nested.js",
      content: `
function outer(items) {
  function inner(value) {
    return value * 2;
  }
  return items.map((x) => inner(x));
}
      `.trim(),
    });

    const outer = result.functions.find((f) => f.name === "outer");
    const inner = result.functions.find((f) => f.name === "inner");
    const callback = result.functions.find((f) => f.name === "<anonymous>");

    assert.ok(outer && inner && callback);
    assert.equal(outer.parentName, null);
    assert.deepEqual(outer.nestingPath, []);

    assert.equal(inner.parentName, "outer");
    assert.deepEqual(inner.nestingPath, ["outer"]);

    assert.equal(callback.parentName, "outer");
    assert.deepEqual(callback.nestingPath, ["outer"]);
    assert.equal(callback.kind, "arrow_function");
  });

  it("extracts functions from JSX and TSX components as well as CommonJS exports", () => {
    const tsx = analyzeSourceFile({
      filePath: "src/Header.tsx",
      fileName: "Header.tsx",
      content: `
export function Header({ title }: { title: string }) {
  const handleClick = () => console.log(title);
  return <button onClick={handleClick}>{title}</button>;
}
      `.trim(),
    });
    assert.equal(tsx.status, "parsed");
    const header = tsx.functions.find((f) => f.name === "Header");
    const handler = tsx.functions.find((f) => f.name === "handleClick");
    assert.ok(header && handler);
    assert.equal(header.isExported, true);
    assert.equal(handler.parentName, "Header");

    const cjs = analyzeSourceFile({
      filePath: "legacy/helper.js",
      fileName: "helper.js",
      content: `
exports.formatCurrency = function (amount) {
  return "$" + amount.toFixed(2);
};
module.exports.round = (n) => Math.round(n);
      `.trim(),
    });
    const fmt = cjs.functions.find((f) => f.name === "formatCurrency");
    const rnd = cjs.functions.find((f) => f.name === "round");
    assert.ok(fmt && rnd);
    assert.equal(fmt.isExported, true);
    assert.equal(rnd.isExported, true);
  });

  it("still handles partial/recovered files without crashing", () => {
    const partial = analyzeSourceFile({
      filePath: "src/partial.ts",
      fileName: "partial.ts",
      content: `export function goodFn(a: string): string { return a; }\nexport const broken = (;\n`,
    });
    assert.ok(partial.status === "partial" || partial.status === "error");
    assert.ok(partial.errors.length >= 1);
  });
});
