import { adminCookie, createAdminToken, loginAllowed, verifyAdminCredentials } from "@/lib/admin/auth";
import { requireSameOrigin } from "@/lib/request";

export async function POST(request: Request) {
  const denied = requireSameOrigin(request);
  if (denied) return denied;
  const key = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  try {
    const body = await request.json() as { username?: unknown; password?: unknown };
    const valid = verifyAdminCredentials(body.username, body.password);
    if (!loginAllowed(key, valid)) return Response.json({ error: "Too many attempts. Try again in 15 minutes." }, {
      status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "900" },
    });
    if (!valid) return Response.json({ error: "Incorrect admin credentials." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    return Response.json({ authenticated: true }, {
      headers: { "Set-Cookie": adminCookie(request, createAdminToken()), "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Could not create admin session.", error);
    return Response.json({ error: "Admin sign-in is unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
