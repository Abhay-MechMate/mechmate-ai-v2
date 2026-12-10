"use client";

import { INITIAL_FEEDBACK_STATE, sendFeedback } from "@/app/feedback/actions";
import { useActionState } from "react";

/**
 * One compact note box. Collapsed until someone opens it, so it never crowds
 * a report or the dashboard. `page` tags where the note came from.
 */
export function FeedbackForm({
  page,
  summary = "Something off? Tell us",
}: {
  page: string;
  summary?: string;
}) {
  const [state, formAction, pending] = useActionState(sendFeedback, INITIAL_FEEDBACK_STATE);

  return (
    <details className="mt-6 rounded-xl border border-line bg-surface p-4">
      <summary className="cursor-pointer text-sm font-medium text-fg-secondary hover:text-fg">
        {summary}
      </summary>
      {state.status === "sent" ? (
        <p className="mt-3 text-sm text-ok-fg">
          Sent. Thank you, that goes straight to the owner.
        </p>
      ) : (
        <form action={formAction} className="mt-3">
          <input type="hidden" name="page" value={page} />
          <label htmlFor={`feedback-${page}`} className="text-sm font-medium text-fg">
            What did you notice?
          </label>
          <textarea
            id={`feedback-${page}`}
            name="message"
            rows={4}
            required
            minLength={10}
            maxLength={2000}
            placeholder="A wrong part, confusing wording, a button that did not work"
            className="mt-2 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2.5 text-base text-fg transition placeholder:text-fg-muted focus-visible:border-accent sm:text-sm"
          />
          {state.error ? <p className="mt-2 text-sm text-danger-fg">{state.error}</p> : null}
          <button
            type="submit"
            disabled={pending}
            className="mt-3 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-surface-raised disabled:text-fg-muted"
          >
            {pending ? "Sending..." : "Send note"}
          </button>
        </form>
      )}
    </details>
  );
}