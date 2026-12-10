"use server";

import { parseFeedback } from "@/lib/feedback";
import { createClient } from "@/lib/supabase/server";

export type FeedbackState = {
  status: "idle" | "sent" | "error";
  error: string | null;
};

export const INITIAL_FEEDBACK_STATE: FeedbackState = { status: "idle", error: null };

/**
 * Stores one feedback note against the signed-in user. RLS only lets a user
 * insert their own row, so the policy is the real guard; this action just
 * validates shape and reports a readable failure.
 */
export async function sendFeedback(
  _prev: FeedbackState,
  formData: FormData,
): Promise<FeedbackState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", error: "Sign in again to send a note." };
  }

  const parsed = parseFeedback({
    page: formData.get("page"),
    message: formData.get("message"),
  });
  if ("error" in parsed) return { status: "error", error: parsed.error };

  const { error } = await supabase.from("feedback").insert({
    user_id: user.id,
    page: parsed.page,
    message: parsed.message,
  });

  if (error) {
    console.warn("[feedback] insert failed", { code: error.code, message: error.message });
    return { status: "error", error: "That did not send. Try again in a minute." };
  }

  return { status: "sent", error: null };
}