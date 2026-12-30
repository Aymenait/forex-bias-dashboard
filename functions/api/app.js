// Bare /api/app (no trailing segment) is not an allowlisted route.
// The catch-all [[path]].js covers /api/app/*; this covers /api/app
// itself so it answers the same 404 JSON instead of falling through
// to static assets. Kill-switch shape is identical either way.
import { handleRequest } from "../_lib/pwa-allowlist.js";

export async function onRequest(context) {
  return handleRequest(context.request, context.env);
}
