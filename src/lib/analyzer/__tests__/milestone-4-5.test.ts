import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyzeSourceFile } from "@/lib/analyzer/service";

describe("Milestone 4.5 — API Endpoint Detection", () => {
  it("detects Next.js App Router Route Handlers (GET, POST, DELETE, dynamic segments & route groups)", () => {
    const result = analyzeSourceFile({
      filePath: "src/app/(admin)/api/users/[id]/route.ts",
      fileName: "route.ts",
      content: `
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return Response.json({ ok: true });
}

export const POST = async (request: Request) => {
  return Response.json({ created: true }, { status: 201 });
};

function removeUser() {
  return Response.json({ deleted: true });
}
export { removeUser as DELETE };
      `.trim(),
    });

    assert.equal(result.apiEndpoints.length, 3);

    const getEp = result.apiEndpoints.find((e) => e.httpMethod === "GET")!;
    assert.equal(getEp.framework, "nextjs_app_router");
    assert.equal(getEp.routePath, "/api/users/[id]");
    assert.equal(getEp.isDynamic, true);
    assert.equal(getEp.handlerName, "GET");
    assert.equal(getEp.parameters.length, 2);

    const postEp = result.apiEndpoints.find((e) => e.httpMethod === "POST")!;
    assert.equal(postEp.handlerName, "POST");
    assert.equal(postEp.parameters[0].name, "request");

    const delEp = result.apiEndpoints.find((e) => e.httpMethod === "DELETE")!;
    assert.equal(delEp.handlerName, "removeUser");
  });

  it("detects Express GET, POST, PUT, PATCH, DELETE routes, middlewares, inline handlers & chained .route()", () => {
    const result = analyzeSourceFile({
      filePath: "server/routes/users.js",
      fileName: "users.js",
      content: `
const express = require("express");
const app = express();
const router = express.Router();

app.get("/users", getUsers);
app.post("/users", requireAuth, validateBody, createUser);
app.put("/users/:id", updateUser);
app.patch("/users/:id", (req, res) => res.json({}));
app.delete(dynamicPath, deleteUser);

router.route("/orders").get(listOrders).post(requireAuth, createOrder);
      `.trim(),
    });

    assert.equal(result.apiEndpoints.length, 7);

    const getUsers = result.apiEndpoints.find((e) => e.httpMethod === "GET" && e.routePath === "/users");
    assert.equal(getUsers?.handlerName, "getUsers");
    assert.equal(getUsers?.isDynamic, false);

    const postUsers = result.apiEndpoints.find((e) => e.httpMethod === "POST" && e.routePath === "/users");
    assert.deepEqual(postUsers?.middlewares, ["requireAuth", "validateBody"]);
    assert.equal(postUsers?.handlerName, "createUser");

    const putUser = result.apiEndpoints.find((e) => e.httpMethod === "PUT");
    assert.equal(putUser?.routePath, "/users/:id");
    assert.equal(putUser?.isDynamic, true);

    const patchUser = result.apiEndpoints.find((e) => e.httpMethod === "PATCH");
    assert.equal(patchUser?.handlerName, "<inline>");
    assert.equal(patchUser?.parameters.length, 2);

    const delDyn = result.apiEndpoints.find((e) => e.httpMethod === "DELETE");
    assert.equal(delDyn?.routePath, "<dynamic>");
    assert.equal(delDyn?.isDynamic, true);

    const ordersGet = result.apiEndpoints.find((e) => e.routePath === "/orders" && e.httpMethod === "GET");
    const ordersPost = result.apiEndpoints.find((e) => e.routePath === "/orders" && e.httpMethod === "POST");
    assert.equal(ordersGet?.handlerName, "listOrders");
    assert.deepEqual(ordersPost?.middlewares, ["requireAuth"]);
    assert.equal(ordersPost?.handlerName, "createOrder");
  });

  it("avoids false positives on non-router .get() calls", () => {
    const result = analyzeSourceFile({
      filePath: "src/utils/cache.ts",
      fileName: "cache.ts",
      content: `
export function read(map: Map<string, string>, headers: Headers, searchParams: URLSearchParams) {
  const a = map.get("key");
  const b = headers.get("authorization");
  const c = searchParams.get("page");
  const d = localStorage.getItem("theme");
  return { a, b, c, d };
}
      `.trim(),
    });

    assert.equal(result.apiEndpoints.length, 0);
  });
});
