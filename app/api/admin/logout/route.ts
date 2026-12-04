import { clearAdminCookie } from "@/lib/admin/auth";
import { requireSameOrigin } from "@/lib/request";

export async function POST(request: Request) {
  const denied = requireSameOrigin(request);
  if (denied) return denied;
  return Response.json({ authenticated: false }, { headers: {
    "Set-Cookie": clearAdminCookie(request), "Cache-Control": "no-store",
  } });
}
