import type { SupabaseClient } from "@supabase/supabase-js";

export interface Last7DayItem {
  log_date: string;
  day_label: string;
  minutes: number;
}

export interface ActivitySummary {
  today_minutes: number;
  week_minutes: number;
  month_minutes: number;
  total_minutes?: number;
  current_streak_days: number;
  longest_streak_days: number;
  rank_tier: string;
  daily_goal_minutes: number;
  last_7_days: Last7DayItem[];
}

export interface ActivityLedger {
  days: Record<string, { seconds?: number }>;
}

function getLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function roundedMinutes(seconds: number): number {
  return Number.isFinite(seconds) && seconds > 0
    ? Math.max(1, Math.round(seconds / 60))
    : 0;
}

function getLedgerDays(
  ledger: ActivityLedger | null | undefined,
): ActivityLedger["days"] {
  const days = ledger?.days;
  return days && typeof days === "object" && !Array.isArray(days) ? days : {};
}

function nonNegativeFinite(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, number) : 0;
}

export function getActivityMinutesForLocalDate(
  ledger: ActivityLedger,
  date: Date,
): number {
  const dayStart = new Date(date);
  dayStart.setHours(0, 0, 0, 0);
  const seconds = nonNegativeFinite(
    getLedgerDays(ledger)[getLocalDateKey(dayStart)]?.seconds,
  );
  return roundedMinutes(seconds);
}

export function getTotalActivityMinutes(ledger: ActivityLedger, fallbackMinutes = 0): number {
  const seconds = Object.values(getLedgerDays(ledger)).reduce(
    (total, day) => total + nonNegativeFinite(day?.seconds),
    0,
  );
  return Math.max(roundedMinutes(seconds), nonNegativeFinite(fallbackMinutes));
}

export async function logCompletedSessionMinutes(
  supabase: SupabaseClient,
  userId: string | null | undefined,
  elapsedSeconds: number,
  logDate = new Date().toISOString().slice(0, 10),
) {
  if (!userId || !Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) return null;

  const minutes = Math.max(1, Math.round(elapsedSeconds / 60));
  const { data, error } = await supabase
    .from("activity_logs")
    .insert({ user_id: userId, minutes, log_date: logDate })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function fetchActivitySummary(
  supabase: SupabaseClient,
): Promise<ActivitySummary | null> {
  const { data, error } = await supabase.rpc("get_activity_summary");
  if (error) throw error;
  return (data as ActivitySummary | null) ?? null;
}
