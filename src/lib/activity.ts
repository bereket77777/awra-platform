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
