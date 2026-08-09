import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/env";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const { url, anonKey } = getSupabaseConfig();

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value, options }) => request.cookies.set(name, value));
        response = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  // Verify real authenticated Supabase user
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isAuthenticated = !!user;

  const pathname = request.nextUrl.pathname;

  // PUBLIC ROUTES WHITELIST
  const isPublicRoute =
    pathname === "/login" ||
    pathname === "/join" ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/api/auth/") ||
    pathname === "/manifest.webmanifest" ||
    pathname.startsWith("/_next") ||
    pathname.includes(".");

  // 1. GATE 1: Authentication Gate (Unauthenticated -> /login)
  if (!isAuthenticated && !isPublicRoute) {
    const searchParams = request.nextUrl.searchParams.toString();
    const targetUrl = searchParams ? `${pathname}?${searchParams}` : pathname;

    // Sanitize redirect target to prevent open redirect vulnerabilities
    const safeNextParam = targetUrl.startsWith("/") && !targetUrl.startsWith("//") ? targetUrl : "/";
    const redirectUrl = new URL("/login", request.url);
    redirectUrl.searchParams.set("next", safeNextParam);

    return NextResponse.redirect(redirectUrl);
  }

  // 2. GATE 2: If authenticated user opens /login, redirect to target or /
  if (isAuthenticated && pathname === "/login") {
    const nextParam = request.nextUrl.searchParams.get("next");
    const safeNext = nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/";
    return NextResponse.redirect(new URL(safeNext, request.url));
  }

  return response;
}
