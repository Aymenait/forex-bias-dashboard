// Cloudflare Pages relay for the PWA `/api/app/*` backend.
//
// Explicit allowlist ONLY — this is not a generic proxy. It mirrors
// ROUTES in ../../pwa_app_api.py exactly (17 routes, `{ref}` the only
// variable segment, same ref regex, same query rules). Anything else
// is answered locally (404 unknown path / 405 wrong method / 400 bad
// query) and never reaches the backend.
//
// Kill switch: env.PWA_ENABLED must be truthy ("1"/"true"/"yes"/"on",
// same parsing as the backend) or every request gets the backend's
// disabled response shape, 404 {"ok":false,"error":"not_found"},
// without contacting the backend. The backend's own PWA_ENABLED and
// sub-flags (wallet/checkout/topup) still apply downstream; this
// relay never widens them.
//
// Upstream: env.PWA_BACKEND_ORIGIN, an origin only (https, or http
// for localhost/127.0.0.1 fixture work), no userinfo/path/query/hash.
// The target URL is rebuilt from the validated path segments, so no
// request input can change the host or escape /api/app/*.
//
// Forwarded request headers are allowlisted (Cookie, Origin,
// Content-Type, X-CSRF-Token, Accept, Accept-Language, User-Agent).
// Host/Authorization/CF-* and anything else are dropped. The client
// IP for backend rate limiting is taken from CF-Connecting-IP (set by
// Cloudflare, overwriting any client-supplied X-Forwarded-For).
//
// Request bodies are capped per route, mirroring the backend core
// exactly (pwa_app_api.BODY_MAX_BYTES / RECEIPT_BODY_MAX_BYTES):
// 16 KiB for every POST except the BaridiMob receipt route, whose
// base64 image body may reach 3 MiB. Oversize -> local 413
// {"ok":false,"error":"payload_too_large"} + no-store, never relayed.
// The cap is enforced on Content-Length first, then while streaming
// the body (a lying/absent Content-Length cannot smuggle more).
//
// Responses: status and body pass through verbatim, redirects are not
// followed (OIDC 302 + Set-Cookie survive), repeated Set-Cookie
// headers are preserved, hop-by-hop/length/encoding headers are
// dropped, and Cache-Control is forced to no-store on every response
// including local errors and upstream failures.

export const ROUTES = [
  { name: "auth_start", template: "/api/app/auth/telegram/start", methods: ["GET"], query: [] },
  { name: "auth_callback", template: "/api/app/auth/telegram/callback", methods: ["GET"], query: ["code", "state", "error"] },
  { name: "logout", template: "/api/app/auth/logout", methods: ["POST"], query: [] },
  { name: "session", template: "/api/app/session", methods: ["GET"], query: [] },
  { name: "products", template: "/api/app/products", methods: ["GET"], query: [] },
  { name: "quote", template: "/api/app/checkout/quote", methods: ["GET"], query: ["product_id", "currency"] },
  { name: "checkout_orders", template: "/api/app/checkout/orders", methods: ["POST"], query: [] },
  { name: "balance", template: "/api/app/balance", methods: ["GET"], query: [] },
  { name: "orders", template: "/api/app/orders", methods: ["GET"], query: [] },
  { name: "order", template: "/api/app/orders/{ref}", methods: ["GET"], query: [] },
  { name: "order_proof", template: "/api/app/orders/{ref}/proof", methods: ["POST"], query: [] },
  { name: "order_receipt", template: "/api/app/orders/{ref}/receipt", methods: ["POST"], query: [] },
  { name: "order_customer_input", template: "/api/app/orders/{ref}/customer-input", methods: ["POST"], query: [] },
  { name: "topup_options", template: "/api/app/wallet/top-up/options", methods: ["GET"], query: [] },
  { name: "topups", template: "/api/app/wallet/top-ups", methods: ["GET", "POST"], query: [] },
  { name: "topup", template: "/api/app/wallet/top-ups/{ref}", methods: ["GET"], query: [] },
  { name: "topup_proof", template: "/api/app/wallet/top-ups/{ref}/proof", methods: ["POST"], query: [] },
];

export const BODY_MAX_BYTES = 16 * 1024;
export const RECEIPT_BODY_MAX_BYTES = 3 * 1024 * 1024;

export function routeBodyLimit(route) {
  return route?.name === "order_receipt"
    ? RECEIPT_BODY_MAX_BYTES
    : BODY_MAX_BYTES;
}

const REF_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const FORWARD_HEADERS = [
  "cookie", "origin", "content-type", "x-csrf-token",
  "accept", "accept-language", "user-agent",
];
const DROP_RESPONSE_HEADERS = new Set([
  "connection", "keep-alive", "transfer-encoding", "te", "trailer",
  "upgrade", "proxy-authenticate", "proxy-authorization",
  "content-length", "content-encoding",
]);

export function pwaEnabled(env) {
  return ["1", "true", "yes", "on"].includes(
    String(env?.PWA_ENABLED ?? "").trim().toLowerCase());
}

function jsonError(status, code, extraHeaders = {}) {
  return new Response(JSON.stringify({ ok: false, error: code }), {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Pragma": "no-cache",
      "Content-Type": "application/json; charset=utf-8",
      "Vary": "Origin, Cookie",
      ...extraHeaders,
    },
  });
}

// Strict segment decode, mirroring pwa_app_api._match_route: no empty
// segment, no trailing slash, a decoded segment containing "/" or "\"
// never matches, refs must match REF_RE and never be "." / "..".
export function matchRoute(pathname) {
  if (typeof pathname !== "string" || pathname.includes("\\")) return null;
  if (!pathname.startsWith("/") || pathname.endsWith("/")) return null;
  const segments = [];
  for (const raw of pathname.split("/").slice(1)) {
    if (raw === "") return null;
    let segment;
    try {
      segment = decodeURIComponent(raw);
    } catch {
      return null;
    }
    if (segment.includes("/") || segment.includes("\\")
        || segment === "." || segment === "..") return null;
    segments.push(segment);
  }
  for (const route of ROUTES) {
    const wanted = route.template.split("/").filter(Boolean);
    if (wanted.length !== segments.length) continue;
    let ref = null;
    let matched = true;
    for (let i = 0; i < wanted.length; i++) {
      if (wanted[i] === "{ref}") {
        if (!REF_RE.test(segments[i])) { matched = false; break; }
        ref = segments[i];
      } else if (wanted[i] !== segments[i]) { matched = false; break; }
    }
    if (matched) return { route, ref, segments };
  }
  return null;
}

function queryAllowed(route, searchParams) {
  const seen = new Set();
  for (const key of searchParams.keys()) {
    if (!route.query.includes(key) || seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}

export function backendOrigin(env) {
  const raw = String(env?.PWA_BACKEND_ORIGIN ?? "").trim();
  if (!raw) return null;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1"
    || url.hostname === "[::1]";
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) {
    return null;
  }
  if (url.username || url.password || url.search || url.hash) return null;
  if (url.pathname !== "/" && url.pathname !== "") return null;
  return url.origin;
}

// Read at most `limit` bytes; null when the body is larger. Streams
// chunk by chunk so an oversize body is rejected without buffering
// it whole, and a missing/lying Content-Length changes nothing.
async function readBodyCapped(request, limit) {
  if (!request.body || typeof request.body.getReader !== "function") {
    const buf = new Uint8Array(await request.arrayBuffer());
    return buf.byteLength > limit ? null : buf;
  }
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      try { await reader.cancel(); } catch { /* already closed */ }
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

export async function handleRequest(request, env, fetchImpl = fetch) {
  // Kill switch first, indistinguishable from an unknown route,
  // exactly like the backend with PWA_ENABLED off.
  if (!pwaEnabled(env)) return jsonError(404, "not_found");

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return jsonError(404, "not_found");
  }
  const match = matchRoute(url.pathname);
  if (!match) return jsonError(404, "not_found");
  const { route, segments } = match;

  const method = String(request.method || "").toUpperCase();
  if (!route.methods.includes(method)) {
    return jsonError(405, "method_not_allowed",
      { "Allow": route.methods.join(", ") });
  }
  if (!queryAllowed(route, url.searchParams)) {
    return jsonError(400, "invalid_request");
  }

  const origin = backendOrigin(env);
  if (!origin) return jsonError(503, "service_unavailable");

  // Rebuild the target from validated segments only.
  const target = new URL(
    "/" + segments.map(encodeURIComponent).join("/"), origin);
  for (const key of route.query) {
    const value = url.searchParams.get(key);
    if (value !== null) target.searchParams.set(key, value);
  }

  const headers = new Headers();
  for (const name of FORWARD_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  const clientIp = request.headers.get("cf-connecting-ip");
  if (clientIp) headers.set("x-forwarded-for", clientIp);

  const init = { method, headers, redirect: "manual" };
  if (method !== "GET" && method !== "HEAD") {
    const limit = routeBodyLimit(route);
    const declared = Number(request.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > limit) {
      return jsonError(413, "payload_too_large");
    }
    const body = await readBodyCapped(request, limit);
    if (body === null) return jsonError(413, "payload_too_large");
    init.body = body;
  }
  if (typeof AbortSignal !== "undefined" && AbortSignal.timeout) {
    init.signal = AbortSignal.timeout(15000);
  }

  let upstream;
  try {
    upstream = await fetchImpl(target.toString(), init);
  } catch {
    return jsonError(502, "bad_gateway");
  }

  const responseHeaders = new Headers();
  for (const [name, value] of upstream.headers.entries()) {
    const lower = name.toLowerCase();
    if (lower === "set-cookie" || DROP_RESPONSE_HEADERS.has(lower)) continue;
    responseHeaders.set(name, value);
  }
  // Preserve repeated Set-Cookie (session + pre-auth rotation).
  const setCookies = typeof upstream.headers.getSetCookie === "function"
    ? upstream.headers.getSetCookie()
    : [upstream.headers.get("set-cookie")].filter(Boolean);
  for (const cookie of setCookies) {
    responseHeaders.append("set-cookie", cookie);
  }
  responseHeaders.set("Cache-Control", "no-store");
  responseHeaders.set("Pragma", "no-cache");

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}
