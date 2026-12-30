// Pages Function for /api/app/* — explicit allowlist relay only.
// Logic lives in functions/_lib/pwa-allowlist.js (unit-tested).
import { handleRequest } from "../../_lib/pwa-allowlist.js";

export async function onRequest(context) {
  return handleRequest(context.request, context.env);
}
