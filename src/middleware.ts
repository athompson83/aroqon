import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifyToken } from "./lib/session";

// Public POSTs to the write-only counter are validated inside its handler.
export async function middleware(req: NextRequest) {
  if (
    req.method === "GET" &&
    ["/api/newsletter-delivery", "/api/tracking-checks"].includes(req.nextUrl.pathname)
  )
    return NextResponse.next();
  if (
    req.nextUrl.pathname.startsWith("/partner/") ||
    req.nextUrl.pathname === "/Resuscitationist-Partner-Kit.pdf"
  )
    return NextResponse.next();
  if (
    [
      "/api/newsletter-signup",
      "/api/publication",
      "/api/reach",
      "/api/nremt-events",
      "/api/affiliate-events",
      "/api/practice-events",
      "/api/partnership-inquiries",
      "/api/partnership-calendar",
    ].includes(req.nextUrl.pathname) &&
    req.method === "POST"
  )
    return NextResponse.next();
  const secret = process.env.HQ_SESSION_SECRET;
  const owner = process.env.HQ_OWNER_EMAIL?.toLowerCase();
  const claims = secret
    ? await verifyToken(req.cookies.get(SESSION_COOKIE)?.value, "session", secret)
    : null;
  if (claims && claims.sub === owner) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/((?!login|auth/callback|api/ingest|_next/static|_next/image|favicon.ico|icon.svg).*)",
  ],
};
