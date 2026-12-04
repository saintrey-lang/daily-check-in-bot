// Admin endpoints also require a signed session. Check the origin on mutations
// so another site cannot submit them using a signed-in visitor's cookie.
export function requireSameOrigin(request: Request): Response | null {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return Response.json({ error: "Invalid request origin." }, { status: 403 });
  }
  return null;
}
