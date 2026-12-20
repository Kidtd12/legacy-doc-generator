import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyzeSourceFile } from "@/lib/analyzer/service";

describe("Milestone 4.3 — Class, Interface & Property Extraction", () => {
  it("extracts classes, inheritance, implements, decorators, properties, constructors & methods", () => {
    const result = analyzeSourceFile({
      filePath: "src/services/orderService.ts",
      fileName: "orderService.ts",
      content: `
function Service(name: string) { return (target: unknown) => target; }

/** Handles customer orders */
@Service("orders")
export class OrderService extends BaseService implements IOrderService, Disposable {
  public static readonly version: string = "1.0";
  #secretKey: string = "x";
  protected retries?: number;

  constructor(private readonly repo: OrderRepository) {
    super();
  }

  public async placeOrder(orderId: string): Promise<boolean> {
    return orderId.length > 0;
  }

  dispose(): void {}
}
      `.trim(),
    });

    assert.equal(result.status, "parsed");
    assert.equal(result.classes.length, 1);

    const cls = result.classes[0];
    assert.equal(cls.name, "OrderService");
    assert.equal(cls.isExported, true);
    assert.equal(cls.isAbstract, false);
    assert.equal(cls.extendsName, "BaseService");
    assert.deepEqual(cls.implementsNames, ["IOrderService", "Disposable"]);
    assert.deepEqual(cls.decorators, ['Service("orders")']);
    assert.equal(cls.docblock, "Handles customer orders");

    // Properties: version, #secretKey, retries, AND constructor param property repo
    assert.equal(cls.properties.length, 4);
    const ver = cls.properties.find((p) => p.name === "version");
    assert.equal(ver?.isStatic, true);
    assert.equal(ver?.isReadonly, true);
    assert.equal(ver?.type, "string");

    const secret = cls.properties.find((p) => p.name === "#secretKey");
    assert.equal(secret?.visibility, "private");

    const retries = cls.properties.find((p) => p.name === "retries");
    assert.equal(retries?.visibility, "protected");
    assert.equal(retries?.isOptional, true);

    const repo = cls.properties.find((p) => p.name === "repo");
    assert.equal(repo?.visibility, "private");
    assert.equal(repo?.isReadonly, true);
    assert.equal(repo?.type, "OrderRepository");

    // Methods linked to class
    assert.equal(cls.methods.length, 3);
    assert.ok(cls.methods.some((m) => m.kind === "constructor"));
    assert.ok(cls.methods.some((m) => m.name === "placeOrder" && m.isAsync));
  });

  it("extracts abstract classes and anonymous class expressions honestly", () => {
    const result = analyzeSourceFile({
      filePath: "src/abstract.ts",
      fileName: "abstract.ts",
      content: `
export abstract class Repository {
  protected tableName: string = "items";
}

export default class {
  run() { return true; }
}
      `.trim(),
    });

    const repo = result.classes.find((c) => c.name === "Repository");
    assert.ok(repo);
    assert.equal(repo.isAbstract, true);
    assert.equal(repo.isExported, true);

    const anon = result.classes.find((c) => c.isDefaultExport);
    assert.ok(anon);
    assert.equal(anon.name, "<anonymous>");
  });

  it("extracts interfaces with properties, method signatures, and extends relationships", () => {
    const result = analyzeSourceFile({
      filePath: "src/types/models.ts",
      fileName: "models.ts",
      content: `
/** Represents a stored user */
export interface AdminUser extends BaseUser, Auditable {
  email: string;
  nickname?: string;
  hasPermission(scope: string): boolean;
}
      `.trim(),
    });

    assert.equal(result.interfaces.length, 1);
    const iface = result.interfaces[0];
    assert.equal(iface.name, "AdminUser");
    assert.equal(iface.isExported, true);
    assert.deepEqual(iface.extendsNames, ["BaseUser", "Auditable"]);
    assert.equal(iface.docblock, "Represents a stored user");
    assert.equal(iface.properties.length, 2);
    assert.equal(iface.properties[1].isOptional, true);
    assert.equal(iface.methods.length, 1);
    assert.equal(iface.methods[0].name, "hasPermission");
    assert.equal(iface.methods[0].parameters[0].type, "string");
    assert.equal(iface.methods[0].returnType, "boolean");
  });

  it("extracts type aliases, enums, and namespaces", () => {
    const result = analyzeSourceFile({
      filePath: "src/types/enums.ts",
      fileName: "enums.ts",
      content: `
export type UserId = string | number;

export enum Role {
  Admin = "admin",
  Member = "member",
}

export namespace LegacyAuth {
  export const version = 2;
}
      `.trim(),
    });

    assert.equal(result.typeAliases.length, 1);
    assert.equal(result.typeAliases[0].name, "UserId");
    assert.equal(result.typeAliases[0].definition, "string | number");
    assert.equal(result.typeAliases[0].isExported, true);

    assert.equal(result.enums.length, 1);
    assert.equal(result.enums[0].name, "Role");
    assert.equal(result.enums[0].members.length, 2);
    assert.equal(result.enums[0].members[0].value, '"admin"');

    assert.equal(result.namespaces.length, 1);
    assert.equal(result.namespaces[0].name, "LegacyAuth");
    assert.equal(result.namespaces[0].isExported, true);
  });

  it("extracts JS classes and CommonJS exported class expressions", () => {
    const result = analyzeSourceFile({
      filePath: "legacy/account.js",
      fileName: "account.js",
      content: `
class Account extends Entity {
  balance = 0;
  deposit(amount) {
    this.balance += amount;
  }
}
module.exports = Account;
      `.trim(),
    });

    assert.equal(result.classes.length, 1);
    const acc = result.classes[0];
    assert.equal(acc.name, "Account");
    assert.equal(acc.extendsName, "Entity");
    assert.equal(acc.isExported, true);
    assert.equal(acc.isDefaultExport, true);
    assert.equal(acc.properties[0].name, "balance");
  });
});
