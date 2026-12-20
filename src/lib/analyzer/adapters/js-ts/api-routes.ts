import traverse from "@babel/traverse";
import * as t from "@babel/types";
import {
  extractParameterInfo,
  getNodeLocation,
  sliceSourceNode,
} from "@/lib/analyzer/adapters/js-ts/ast-utils";
import type { ApiEndpointInfo, ParameterInfo } from "@/lib/analyzer/types";

const traverseAst: typeof traverse =
  typeof traverse === "function"
    ? traverse
    : (traverse as unknown as { default: typeof traverse }).default;

const HTTP_METHODS = new Set<ApiEndpointInfo["httpMethod"]>([
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
  "ALL",
]);

const NEXT_ROUTE_METHODS = new Set<ApiEndpointInfo["httpMethod"]>([
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
]);

const NON_ROUTER_RECEIVERS = new Set([
  "map",
  "weakmap",
  "headers",
  "searchparams",
  "params",
  "cookies",
  "cookiestore",
  "formdata",
  "localstorage",
  "sessionstorage",
  "storage",
  "store",
  "cache",
  "env",
  "config",
  "reflect",
  "axios",
  "http",
  "https",
  "client",
  "fetch",
  "url",
  "query",
  "meta",
  "this",
]);

const LIKELY_ROUTER_RECEIVERS = new Set(["app", "router", "api", "server", "expressapp"]);

/**
 * Checks if a file path matches the Next.js App Router Route Handler convention
 * and derives its static URL route path.
 */
export function deriveNextjsRoutePath(filePath: string): string | null {
  const normalized = filePath.replaceAll("\\", "/");
  const match = normalized.match(/(?:^|\/)app\/(.+\/)?route\.(?:[cm]?[jt]sx?)$/i);
  if (!match) return null;

  const rawSegments = (match[1] ?? "")
    .split("/")
    .filter((seg) => seg.length > 0)
    // Next.js route groups like (dashboard) do not appear in the URL path.
    .filter((seg) => !(seg.startsWith("(") && seg.endsWith(")")));

  return rawSegments.length === 0 ? "/" : `/${rawSegments.join("/")}`;
}

function collectExpressRouterNames(ast: t.File): Set<string> {
  const routers = new Set<string>();

  traverseAst(ast, {
    VariableDeclarator(path) {
      const { id, init } = path.node;
      if (!t.isIdentifier(id) || !init || !t.isCallExpression(init)) return;

      const callee = init.callee;
      // const app = express()  OR  const router = Router()
      if (
        t.isIdentifier(callee, { name: "express" }) ||
        t.isIdentifier(callee, { name: "Router" })
      ) {
        routers.add(id.name);
        return;
      }
      // const router = express.Router()
      if (
        t.isMemberExpression(callee) &&
        t.isIdentifier(callee.object, { name: "express" }) &&
        t.isIdentifier(callee.property, { name: "Router" })
      ) {
        routers.add(id.name);
      }
    },
  });

  return routers;
}

function describeHandlerArg(
  arg: t.Node | undefined,
  source: string
): { name: string | null; parameters: ParameterInfo[] } {
  if (!arg) return { name: null, parameters: [] };
  if (t.isIdentifier(arg)) return { name: arg.name, parameters: [] };
  if (t.isMemberExpression(arg)) {
    return { name: sliceSourceNode(source, arg, 100), parameters: [] };
  }
  if (t.isArrowFunctionExpression(arg) || t.isFunctionExpression(arg)) {
    return {
      name: t.isFunctionExpression(arg) && arg.id ? arg.id.name : "<inline>",
      parameters: arg.params.map((p) => extractParameterInfo(p, source)),
    };
  }
  return { name: sliceSourceNode(source, arg, 80), parameters: [] };
}

function extractRouteArg(arg: t.Node | undefined): {
  routePath: string;
  isDynamic: boolean;
} {
  if (!arg) return { routePath: "<dynamic>", isDynamic: true };
  if (t.isStringLiteral(arg)) {
    const val = arg.value.trim() || "/";
    return {
      routePath: val,
      isDynamic: val.includes(":") || val.includes("*"),
    };
  }
  if (t.isTemplateLiteral(arg) && arg.expressions.length === 0) {
    const raw = arg.quasis[0]?.value.cooked ?? "/";
    return {
      routePath: raw,
      isDynamic: raw.includes(":") || raw.includes("*"),
    };
  }
  return { routePath: "<dynamic>", isDynamic: true };
}

function detectNextjsEndpoints(
  ast: t.File,
  source: string,
  routePath: string
): ApiEndpointInfo[] {
  const endpoints: ApiEndpointInfo[] = [];
  const isDynamic = routePath.includes("[") && routePath.includes("]");

  for (const stmt of ast.program.body) {
    if (!t.isExportNamedDeclaration(stmt)) continue;

    if (stmt.declaration) {
      if (t.isFunctionDeclaration(stmt.declaration) && stmt.declaration.id) {
        const fnName = stmt.declaration.id.name;
        const upper = fnName.toUpperCase() as ApiEndpointInfo["httpMethod"];
        if (fnName === upper && NEXT_ROUTE_METHODS.has(upper)) {
          const loc = getNodeLocation(stmt.declaration);
          endpoints.push({
            framework: "nextjs_app_router",
            httpMethod: upper,
            routePath,
            isDynamic,
            handlerName: fnName,
            middlewares: [],
            parameters: stmt.declaration.params.map((p) => extractParameterInfo(p, source)),
            startLine: loc.startLine,
            endLine: loc.endLine,
          });
        }
      } else if (t.isVariableDeclaration(stmt.declaration)) {
        for (const decl of stmt.declaration.declarations) {
          if (!t.isIdentifier(decl.id)) continue;
          const varName = decl.id.name;
          const upper = varName.toUpperCase() as ApiEndpointInfo["httpMethod"];
          if (varName === upper && NEXT_ROUTE_METHODS.has(upper)) {
            const loc = getNodeLocation(decl);
            const params =
              decl.init &&
              (t.isArrowFunctionExpression(decl.init) || t.isFunctionExpression(decl.init))
                ? decl.init.params.map((p) => extractParameterInfo(p, source))
                : [];
            endpoints.push({
              framework: "nextjs_app_router",
              httpMethod: upper,
              routePath,
              isDynamic,
              handlerName: varName,
              middlewares: [],
              parameters: params,
              startLine: loc.startLine,
              endLine: loc.endLine,
            });
          }
        }
      }
    } else if (stmt.specifiers.length > 0 && !stmt.source) {
      // Handle `export { listUsers as GET }`
      for (const spec of stmt.specifiers) {
        if (!t.isExportSpecifier(spec)) continue;
        const exportedName = t.isIdentifier(spec.exported)
          ? spec.exported.name
          : spec.exported.value;
        const upper = exportedName.toUpperCase() as ApiEndpointInfo["httpMethod"];
        if (exportedName === upper && NEXT_ROUTE_METHODS.has(upper)) {
          const loc = getNodeLocation(spec);
          endpoints.push({
            framework: "nextjs_app_router",
            httpMethod: upper,
            routePath,
            isDynamic,
            handlerName: spec.local.name,
            middlewares: [],
            parameters: [],
            startLine: loc.startLine,
            endLine: loc.endLine,
          });
        }
      }
    }
  }

  return endpoints;
}

function detectExpressEndpoints(ast: t.File, source: string): ApiEndpointInfo[] {
  const endpoints: ApiEndpointInfo[] = [];
  const confirmedRouters = collectExpressRouterNames(ast);

  traverseAst(ast, {
    CallExpression(path) {
      const node = path.node;
      if (!t.isMemberExpression(node.callee) || node.callee.computed) return;
      if (!t.isIdentifier(node.callee.property)) return;

      const methodRaw = node.callee.property.name.toUpperCase() as ApiEndpointInfo["httpMethod"];
      if (!HTTP_METHODS.has(methodRaw)) return;

      const obj = node.callee.object;

      // Case 1: Chained Express route: router.route("/users").get(h1).post(h2)
      if (t.isCallExpression(obj)) {
        let chainCursor: t.Node = obj;
        while (
          t.isCallExpression(chainCursor) &&
          t.isMemberExpression(chainCursor.callee) &&
          !chainCursor.callee.computed &&
          t.isIdentifier(chainCursor.callee.property)
        ) {
          if (chainCursor.callee.property.name === "route") {
            const routeInfo = extractRouteArg(chainCursor.arguments[0]);
            const handlers = node.arguments;
            const finalArg = handlers[handlers.length - 1];
            const middlewareArgs = handlers.length > 1 ? handlers.slice(0, -1) : [];
            const handlerDesc = describeHandlerArg(finalArg, source);
            const loc = getNodeLocation(node);
            endpoints.push({
              framework: "express",
              httpMethod: methodRaw,
              routePath: routeInfo.routePath,
              isDynamic: routeInfo.isDynamic,
              handlerName: handlerDesc.name,
              middlewares: middlewareArgs
                .map((m) => describeHandlerArg(m, source).name)
                .filter((n): n is string => Boolean(n)),
              parameters: handlerDesc.parameters,
              startLine: loc.startLine,
              endLine: loc.endLine,
            });
            return;
          }
          chainCursor = chainCursor.callee.object;
        }
        return;
      }

      // Case 2: Standard Express call: app.get("/users", auth, getUsers)
      if (!t.isIdentifier(obj)) return;
      const receiverName = obj.name;
      const lowerReceiver = receiverName.toLowerCase();

      if (NON_ROUTER_RECEIVERS.has(lowerReceiver)) return;

      const isKnownRouter =
        confirmedRouters.has(receiverName) || LIKELY_ROUTER_RECEIVERS.has(lowerReceiver);
      if (!isKnownRouter) return;

      if (node.arguments.length < 2) return;

      const routeInfo = extractRouteArg(node.arguments[0]);
      // Avoid false positives when someone passes a single non-route value to a helper
      const restArgs = node.arguments.slice(1);
      const finalArg = restArgs[restArgs.length - 1];
      const middlewareArgs = restArgs.length > 1 ? restArgs.slice(0, -1) : [];
      const handlerDesc = describeHandlerArg(finalArg, source);
      const loc = getNodeLocation(node);

      endpoints.push({
        framework: "express",
        httpMethod: methodRaw,
        routePath: routeInfo.routePath,
        isDynamic: routeInfo.isDynamic,
        handlerName: handlerDesc.name,
        middlewares: middlewareArgs
          .map((m) => describeHandlerArg(m, source).name)
          .filter((n): n is string => Boolean(n)),
        parameters: handlerDesc.parameters,
        startLine: loc.startLine,
        endLine: loc.endLine,
      });
    },
  });

  return endpoints;
}

export function extractApiEndpoints(
  ast: t.File,
  source: string,
  filePath: string
): ApiEndpointInfo[] {
  const nextRoutePath = deriveNextjsRoutePath(filePath);
  if (nextRoutePath !== null) {
    return detectNextjsEndpoints(ast, source, nextRoutePath);
  }
  return detectExpressEndpoints(ast, source);
}
