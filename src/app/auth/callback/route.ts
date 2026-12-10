import { createClient } from "@/lib/supabase/server";
import { SIGNED_IN_HOME } from "@/lib/auth/routing";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      // An expired or reused link should say so, not bounce silently to the
      // sign-in page.
      return NextResponse.redirect(
        new URL(`/signin?error=${encodeURIComponent(error.message)}`, requestUrl.origin),
      );
    }
  }

  return NextResponse.redirect(new URL(SIGNED_IN_HOME, requestUrl.origin));
}
