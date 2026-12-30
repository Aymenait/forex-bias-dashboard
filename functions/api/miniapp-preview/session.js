// Explicitly retired so Pages cannot serve the storefront fallback here.
export function onRequest() {
  return Response.json({ok: false, error: 'gone'}, {
    status: 410,
    headers: {'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'}
  })
}
