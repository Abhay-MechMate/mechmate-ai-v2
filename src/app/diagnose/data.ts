import "server-only";

import type { createClient } from "@/lib/supabase/server";
import { DAY_MS, MONTH_WINDOW_MS, windowStart } from "@/lib/limits";
import type {
  DiagnosisInput,
  DiagnosisOutcome,
  DiagnosticSession,
  DiagnosticSessionSummary,
  VehicleSnapshot,
} from "@/lib/diagnosis/types";
import { normalizeResult } from "@/lib/diagnosis/upgrade";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type VehicleRow = {
  id: string;
  nickname: string | null;
  model_year: number | null;
  make: string;
  model: string;
  trim_name: string | null;
  engine: string | null;
  mileage: number | null;
};

function mapVehicleSnapshot(row: Omit<VehicleRow, "id">): VehicleSnapshot {
  return {
    nickname: row.nickname,
    modelYear: row.model_year,
    make: row.make,
    model: row.model,
    trimName: row.trim_name,
    engine: row.engine,
    mileage: row.mileage,
  };
}

export async function getOwnedVehicleSnapshot(
  supabase: SupabaseClient,
  vehicleId: string,
): Promise<{ id: string; snapshot: VehicleSnapshot } | null> {
  if (!UUID_PATTERN.test(vehicleId)) return null;

  const { data, error } = await supabase
    .from("vehicles")
    .select(
      "id, nickname, model_year, make, model, trim_name, engine, mileage",
    )
    .eq("id", vehicleId)
    .maybeSingle();

  if (error || !data) return null;

  const row = data as VehicleRow;
  return { id: row.id, snapshot: mapVehicleSnapshot(row) };
}

export async function countRecentAiSessions(
  supabase: SupabaseClient,
  userId: string,
  windowMs: number = DAY_MS,
): Promise<number> {
  const since = windowStart(Date.now(), windowMs);
  const { count, error } = await supabase
    .from("diagnostic_sessions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("result_source", "ai")
    .gte("created_at", since);

  return error ? 0 : (count ?? 0);
}

/**
 * Account-wide AI spend for the rolling month, summed from recorded per-call
 * costs by `public.ai_month_spend()` (migration 0004). Returns null when the
 * number cannot be read, which the caller treats as "allow" so a database
 * hiccup never locks the product.
 */
export async function getMonthAiSpend(
  supabase: SupabaseClient,
): Promise<number | null> {
  const { data, error } = await supabase.rpc("ai_month_spend", {
    p_since: windowStart(Date.now(), MONTH_WINDOW_MS),
  });

  if (error) return null;
  const value = typeof data === "string" ? Number.parseFloat(data) : Number(data);
  return Number.isFinite(value) ? value : null;
}

export async function createSession(
  supabase: SupabaseClient,
  args: {
    userId: string;
    vehicleId: string;
    snapshot: VehicleSnapshot;
    input: DiagnosisInput;
    outcome: DiagnosisOutcome;
  },
): Promise<{ id: string } | null> {
  const { data, error } = await supabase
    .from("diagnostic_sessions")
    .insert({
      user_id: args.userId,
      vehicle_id: args.vehicleId,
      vehicle_snapshot: args.snapshot,
      dtc_codes: args.input.dtcCodes,
      symptoms: args.input.symptoms,
      result: args.outcome.result,
      result_source: args.outcome.source,
      model: args.outcome.model,
      fallback_reason: args.outcome.fallbackReason,
      prompt_tokens: args.outcome.usage?.promptTokens ?? null,
      completion_tokens: args.outcome.usage?.completionTokens ?? null,
      cost_usd: args.outcome.usage?.costUsd ?? null,
      latency_ms: args.outcome.latencyMs,
    })
    .select("id")
    .single();

  return error || !data ? null : { id: data.id as string };
}

type SessionSummaryRow = {
  id: string;
  vehicle_id: string | null;
  vehicle_snapshot: VehicleSnapshot;
  dtc_codes: string[];
  symptoms: string | null;
  result_source: DiagnosticSessionSummary["resultSource"];
  created_at: string;
  drivability: DiagnosticSessionSummary["drivabilityLevel"];
  top_cause: string | null;
  refined_round: number | string | null;
  assistant_status: DiagnosticSessionSummary["assistantStatus"];
};

export async function listSessions(
  supabase: SupabaseClient,
  limit = 50,
): Promise<DiagnosticSessionSummary[] | null> {
  const { data, error } = await supabase
    .from("diagnostic_sessions")
    .select(
      "id, vehicle_id, vehicle_snapshot, dtc_codes, symptoms, result_source, assistant_status, created_at, drivability:result->drivability->>level, top_cause:result->likelyCauses->0->>title, refined_round:result->>round",
    )
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error || !data) return null;

  return (data as unknown as SessionSummaryRow[]).map((row) => ({
    id: row.id,
    vehicleId: row.vehicle_id,
    vehicleSnapshot: row.vehicle_snapshot,
    dtcCodes: row.dtc_codes,
    symptoms: row.symptoms,
    drivabilityLevel: row.drivability,
    topCause: row.top_cause,
    resultSource: row.result_source,
    refinedRound: Number(row.refined_round ?? 0),
    assistantStatus: row.assistant_status,
    createdAt: row.created_at,
  }));
}

type SessionRow = {
  id: string;
  vehicle_id: string | null;
  vehicle_snapshot: VehicleSnapshot;
  dtc_codes: string[];
  symptoms: string | null;
  result: DiagnosticSession["result"];
  initial_result: unknown;
  revision: number;
  assistant_status: DiagnosticSession["assistantStatus"];
  result_source: DiagnosticSession["resultSource"];
  model: string | null;
  fallback_reason: DiagnosticSession["fallbackReason"];
  created_at: string;
};

export async function getSession(
  supabase: SupabaseClient,
  id: string,
): Promise<DiagnosticSession | null> {
  if (!UUID_PATTERN.test(id)) return null;

  const { data, error } = await supabase
    .from("diagnostic_sessions")
    .select(
      "id, vehicle_id, vehicle_snapshot, dtc_codes, symptoms, result, initial_result, revision, assistant_status, result_source, model, fallback_reason, created_at",
    )
    .eq("id", id)
    .maybeSingle();

  if (error || !data) return null;

  const row = data as unknown as SessionRow;
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    vehicleSnapshot: row.vehicle_snapshot,
    dtcCodes: row.dtc_codes,
    symptoms: row.symptoms,
    result: normalizeResult(row.result),
    initialResult: normalizeResult(row.initial_result),
    revision: row.revision,
    assistantStatus: row.assistant_status,
    resultSource: row.result_source,
    model: row.model,
    fallbackReason: row.fallback_reason,
    createdAt: row.created_at,
  };
}
