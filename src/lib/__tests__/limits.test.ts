import { describe, expect, it } from "vitest";
import {
  AI_DIAGNOSES_PER_DAY,
  AI_DIAGNOSES_PER_HOUR,
  AI_ASSISTANT_TURNS_PER_DAY,
  AI_ASSISTANT_TURNS_PER_HOUR,
  DEFAULT_MONTHLY_CAP_USD,
  DEFAULT_SUPPORT_EMAIL,
  HOUR_MS,
  DAY_MS,
  aiBudgetExhausted,
  budgetRefusalMessage,
  monthlyCapUsd,
  supportEmail,
  windowStart,
} from "../limits";

describe("usage windows", () => {
  it("computes rolling window starts from a fixed clock", () => {
    const now = Date.UTC(2026, 11, 10, 19, 0, 0);
    expect(windowStart(now, HOUR_MS)).toBe(new Date(now - HOUR_MS).toISOString());
    expect(windowStart(now, DAY_MS)).toBe(new Date(now - DAY_MS).toISOString());
  });
});

describe("monthly AI cap", () => {
  it("defaults when the setting is missing, empty, zero, negative, or garbage", () => {
    for (const raw of [undefined, "", "   ", "0", "-5", "fifteen", "NaN"]) {
      expect(monthlyCapUsd(raw), String(raw)).toBe(DEFAULT_MONTHLY_CAP_USD);
    }
  });

  it("accepts a real number", () => {
    expect(monthlyCapUsd("15")).toBe(15);
    expect(monthlyCapUsd(" 12.5 ")).toBe(12.5);
  });

  it("treats spend at or above the cap as exhausted and anything below as allowed", () => {
    expect(aiBudgetExhausted(14.99, 15)).toBe(false);
    expect(aiBudgetExhausted(15, 15)).toBe(true);
    expect(aiBudgetExhausted(15.01, 15)).toBe(true);
    expect(aiBudgetExhausted(0, 15)).toBe(false);
  });

  it("never blocks on a non-finite spend reading", () => {
    expect(aiBudgetExhausted(Number.NaN, 15)).toBe(false);
  });
});

describe("support email", () => {
  it("falls back when unset or not an address", () => {
    expect(supportEmail(undefined)).toBe(DEFAULT_SUPPORT_EMAIL);
    expect(supportEmail("")).toBe(DEFAULT_SUPPORT_EMAIL);
    expect(supportEmail("not-an-email")).toBe(DEFAULT_SUPPORT_EMAIL);
  });

  it("uses a configured address and puts it in the refusal message", () => {
    expect(supportEmail("owner@example.com")).toBe("owner@example.com");
    expect(budgetRefusalMessage("owner@example.com")).toContain("owner@example.com");
  });
});

describe("cap ordering", () => {
  it("keeps hourly ceilings below daily ceilings, so a burst is smoothed before a day is spent", () => {
    expect(AI_DIAGNOSES_PER_HOUR).toBeLessThan(AI_DIAGNOSES_PER_DAY);
    expect(AI_ASSISTANT_TURNS_PER_HOUR).toBeLessThan(AI_ASSISTANT_TURNS_PER_DAY);
  });
});