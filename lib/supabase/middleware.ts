import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "https://lrdgbkdxnyaobhwdcabn.supabase.co").trim();
  const supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxyZGdia2R4bnlhb2Jod2RjYWJuIiwicm9sZSI6ImFub24iLCJpYXQiOjE2NzI1MzExOTksImV4cCI6MjA4ODE2NzE5OX0.placeholder").trim();

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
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

  // Verify authenticated user or demo session cookie
  const { data: { user } } = await supabase.auth.getUser();
  const isDemoSession = request.cookies.get("foundry_demo_session")?.value === "true";
  const isAuthenticated = !!user || isDemoSession;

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
