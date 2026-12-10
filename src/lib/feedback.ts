/**
 * Feedback validation, kept pure so the rules are unit-tested without a
 * browser or a database.
 */

export const FEEDBACK_PAGES = ["dashboard", "report", "conversation", "garage", "other"] as const;
export type FeedbackPage = (typeof FEEDBACK_PAGES)[number];

export const MIN_FEEDBACK_LENGTH = 10;
export const MAX_FEEDBACK_LENGTH = 2000;

export type FeedbackInput = { page?: unknown; message: unknown };
export type FeedbackParsed = { page: FeedbackPage; message: string };

function pageOf(value: unknown): FeedbackPage {
  return typeof value === "string" && (FEEDBACK_PAGES as readonly string[]).includes(value)
    ? (value as FeedbackPage)
    : "other";
}

export function parseFeedback(input: FeedbackInput): FeedbackParsed | { error: string } {
  const message = typeof input.message === "string" ? input.message.trim() : "";
  if (message.length < MIN_FEEDBACK_LENGTH) {
    return { error: `Add a sentence or two, at least ${MIN_FEEDBACK_LENGTH} characters.` };
  }
  if (message.length > MAX_FEEDBACK_LENGTH) {
    return { error: `That is longer than ${MAX_FEEDBACK_LENGTH} characters. Shorten it and try again.` };
  }
  return { page: pageOf(input.page), message };
}