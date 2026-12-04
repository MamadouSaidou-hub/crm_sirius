import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

/**
 * Next.js middleware entry: refreshes the Supabase session and guards every
 * request against unauthenticated access to protected routes. Public routes
 * are listed in `lib/supabase/middleware.ts`.
 */
export async function middleware(request: NextRequest) {
  return updateSession(request);
}

/**
 * Run the middleware on every path except static assets, Next's internals and
 * the favicon. API routes stay covered so `/api/users` is protected the same
 * way as pages.
 */
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|css|js|woff|woff2|ttf)$).*)",
  ],
};
