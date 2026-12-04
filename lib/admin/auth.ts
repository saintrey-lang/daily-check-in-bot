import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const COOKIE = "gs_admin";
const MAX_AGE = 12 * 60 * 60;
const failures = new Map<string, { count: number; resetAt: number }>();

export function verifyAdminCredentials(username: unknown, password: unknown): boolean {
  const saved = process.env.ADMIN_PASSWORD_HASH;
  if (typeof username !== "string" || username !== "ADMIN" || typeof password !== "string" ||
      !saved || !/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(saved)) return false;
  const [salt, expected] = saved.split(":");
  const candidate = scryptSync(password, Buffer.from(salt, "hex"), 32);
  return timingSafeEqual(candidate, Buffer.from(expected, "hex"));
}

function signature(payload: string): string {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("Admin session secret is not configured.");
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createAdminToken(now = Date.now()): string {
  const payload = `v1.${Math.floor(now / 1000) + MAX_AGE}.${randomBytes(16).toString("hex")}`;
  return `${payload}.${signature(payload)}`;
}

export function validAdminToken(token: string | undefined, now = Date.now()): boolean {
  if (!token) return false;
  const match = /^(v1\.(\d{10})\.[a-f0-9]{32})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match || Number(match[2]) <= Math.floor(now / 1000) || Number(match[2]) > Math.floor(now / 1000) + MAX_AGE) return false;
  try {
    const expected = Buffer.from(signature(match[1]), "base64url");
    const actual = Buffer.from(match[3], "base64url");
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch { return false; }
}

export function isAdmin(request: Request): boolean {
  const cookie = request.headers.get("cookie")?.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  return validAdminToken(cookie);
}

export function requireAdmin(request: Request): Response | null {
  return isAdmin(request) ? null : Response.json({ error: "Admin sign-in required." }, {
    status: 401, headers: { "Cache-Control": "no-store" },
  });
}

export function adminCookie(request: Request, token: string): string {
  return `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${MAX_AGE}${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`;
}

export function clearAdminCookie(request: Request): string {
  return `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`;
}

/** Local throttle per instance; a failed sign-in never sets a session. */
export function loginAllowed(key: string, success: boolean, now = Date.now()): boolean {
  const current = failures.get(key);
  if (current && current.resetAt > now && current.count >= 5 && !success) return false;
  if (success) { failures.delete(key); return true; }
  failures.set(key, { count: (current && current.resetAt > now ? current.count : 0) + 1, resetAt: now + 15 * 60_000 });
  return true;
}
