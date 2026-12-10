"use server";

import {
  countRecentAiSessions,
  createSession,
  getMonthAiSpend,
  getOwnedVehicleSnapshot,
} from "@/app/diagnose/data";
import {
  AI_DIAGNOSES_PER_DAY,
  AI_DIAGNOSES_PER_HOUR,
  HOUR_MS,
  aiBudgetExhausted,
  budgetRefusalMessage,
  burstLimitMessage,
  monthlyCapUsd,
  supportEmail,
} from "@/lib/limits";
import { runDiagnosis } from "@/lib/diagnosis/engine";
import { buildDiagnosisInput } from "@/lib/diagnosis/input";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export type DiagnosisFormState = {
  error: string | null;
  values: { vehicleId: string; codes: string; symptoms: string };
};

function readText(formData: FormData, field: string): string {
  const value = formData.get(field);
  return typeof value === "string" ? value.trim() : "";
}

export async function startDiagnosisAction(
  _prev: DiagnosisFormState,
  formData: FormData,
): Promise<DiagnosisFormState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/signin");

  const vehicleId = readText(formData, "vehicleId");
  const codes = readText(formData, "codes");
  const symptoms = readText(formData, "symptoms");
  const values = { vehicleId, codes, symptoms };

  if (!vehicleId) {
    return { error: "Choose a vehicle from your garage.", values };
  }

  const parsed = buildDiagnosisInput(codes, symptoms);
  if ("error" in parsed) return { error: parsed.error, values };

  const vehicle = await getOwnedVehicleSnapshot(supabase, vehicleId);
  if (!vehicle) {
    return {
      error: "We couldn't find that vehicle in your garage.",
      values,
    };
  }

  // Account-wide budget first: when it is gone the diagnosis is refused
  // outright rather than quietly served from the rules engine.
  const spend = await getMonthAiSpend(supabase);
  if (
    spend !== null &&
    aiBudgetExhausted(spend, monthlyCapUsd(process.env.AI_MONTHLY_CAP_USD))
  ) {
    console.warn("[limits] diagnosis refused: monthly AI budget exhausted", { spend });
    return {
      error: budgetRefusalMessage(supportEmail(process.env.SUPPORT_EMAIL)),
      values,
    };
  }

  // Per-user burst ceiling, so one account cannot spend a day's allowance in a
  // couple of minutes.
  const recentHour = await countRecentAiSessions(supabase, user.id, HOUR_MS);
  if (recentHour >= AI_DIAGNOSES_PER_HOUR) {
    console.warn("[limits] diagnosis refused: hourly ceiling", { recentHour });
    return { error: burstLimitMessage(), values };
  }

  const recentAiSessions = await countRecentAiSessions(supabase, user.id);
  const outcome = await runDiagnosis(parsed.input, vehicle.snapshot, {
    aiAllowed: recentAiSessions < AI_DIAGNOSES_PER_DAY,
  });
  const session = await createSession(supabase, {
    userId: user.id,
    vehicleId: vehicle.id,
    snapshot: vehicle.snapshot,
    input: parsed.input,
    outcome,
  });

  if (!session) {
    return {
      error: "Your diagnosis ran but couldn't be saved. Please try again.",
      values,
    };
  }

  redirect(`/diagnose/${session.id}`);
}
