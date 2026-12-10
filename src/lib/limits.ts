/**
 * Every usage cap, window, and budget rule for MechMate lives here.
 *
 * Pure functions only: no database, no React, no server-only imports. That way
 * the rules can be unit-tested without a running app, and there is exactly one
 * place to change when a limit needs retuning.
 *
 * Two kinds of cap are enforced:
 *  - Per-user ceilings, which stop one account from hogging the AI.
 *  - An account-wide monthly budget, which stops a crowd of accounts from
 *    running up a bill.
 */

export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;

/** Rolling windows, never midnight resets, so behavior is timezone-free. */
export const MONTH_WINDOW_MS = 30 * DAY_MS;

/** AI-backed diagnoses a single user may start per rolling window. */
export const AI_DIAGNOSES_PER_DAY = 20;
export const AI_DIAGNOSES_PER_HOUR = 8;

/** AI-backed assistant turns a single user may take per rolling window. */
export const AI_ASSISTANT_TURNS_PER_DAY = 24;
export const AI_ASSISTANT_TURNS_PER_HOUR = 12;

/** Account-wide AI spend ceiling for a rolling 30 days, in US dollars. */
export const DEFAULT_MONTHLY_CAP_USD = 15;

/** Shown to a user who is turned away by the budget. */
export const DEFAULT_SUPPORT_EMAIL = "abhay123mahajan@gmail.com";

/**
 * Start of a rolling window as an ISO timestamp, for database queries.
 */
export function windowStart(nowMs: number, windowMs: number): string {
  return new Date(nowMs - windowMs).toISOString();
}

/**
 * Reads the monthly cap from an environment value. Anything unparseable or
 * non-positive falls back to the default: a broken setting must never mean
 * "unlimited".
 */
export function monthlyCapUsd(raw: string | undefined): number {
  const value = Number.parseFloat((raw ?? "").trim());
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_MONTHLY_CAP_USD;
}

export function supportEmail(raw: string | undefined): string {
  const value = (raw ?? "").trim();
  return value.includes("@") ? value : DEFAULT_SUPPORT_EMAIL;
}

/**
 * True when this month's recorded spend has reached the cap. Spend is summed
 * from recorded per-call costs, so it can lag by the cost of one in-flight call.
 */
export function aiBudgetExhausted(spendUsd: number, capUsd: number): boolean {
  if (!Number.isFinite(spendUsd)) return false;
  return spendUsd >= capUsd;
}

/**
 * The message a user sees when the account-wide AI budget is gone. Honest about
 * why, and gives them a way to reach a human.
 */
export function budgetRefusalMessage(email: string): string {
  return `MechMate's AI budget is used up for this month, so diagnoses are paused until it resets. Email ${email} if you need one sooner.`;
}

/** The message for a user who has hit their own hourly ceiling. */
export function burstLimitMessage(): string {
  return "That's a lot of diagnoses in a short time. Give it an hour and try again.";
}