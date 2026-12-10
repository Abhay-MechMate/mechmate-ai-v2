import { describe, expect, it } from "vitest";
import { MAX_FEEDBACK_LENGTH, MIN_FEEDBACK_LENGTH, parseFeedback } from "../feedback";

describe("feedback validation", () => {
  it("accepts an ordinary note", () => {
    expect(parseFeedback({ page: "report", message: "  The parts row spacing is off on my phone.  " }))
      .toEqual({ page: "report", message: "The parts row spacing is off on my phone." });
  });

  it("rejects notes that are too short or too long", () => {
    expect(parseFeedback({ page: "dashboard", message: "too short" })).toHaveProperty("error");
    expect(parseFeedback({ page: "dashboard", message: "x".repeat(MIN_FEEDBACK_LENGTH - 1) })).toHaveProperty("error");
    expect(parseFeedback({ page: "dashboard", message: "x".repeat(MAX_FEEDBACK_LENGTH + 1) })).toHaveProperty("error");
  });

  it("treats exactly the minimum as valid", () => {
    const parsed = parseFeedback({ page: "report", message: "x".repeat(MIN_FEEDBACK_LENGTH) });
    expect(parsed).not.toHaveProperty("error");
  });

  it("falls back to the generic page for anything unrecognized", () => {
    expect(parseFeedback({ page: "../etc/passwd", message: "The dashboard header looks cramped." }))
      .toEqual({ page: "other", message: "The dashboard header looks cramped." });
    expect(parseFeedback({ message: "The dashboard header looks cramped." }))
      .toEqual({ page: "other", message: "The dashboard header looks cramped." });
  });

  it("rejects a non-string message", () => {
    expect(parseFeedback({ page: "report", message: null })).toHaveProperty("error");
    expect(parseFeedback({ page: "report", message: 42 })).toHaveProperty("error");
  });
});