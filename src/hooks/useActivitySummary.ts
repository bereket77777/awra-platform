import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchActivitySummary, type ActivitySummary } from "../lib/activity";

export function useActivitySummary(
  supabase: SupabaseClient | null,
  userId: string | null | undefined,
) {
  const [summaryState, setSummaryState] = useState<{
    userId: string | null | undefined;
    summary: ActivitySummary | null;
  }>({ userId: null, summary: null });
  const requestIdRef = useRef(0);
  const userIdRef = useRef(userId);
  const activitySummary = summaryState.userId === userId ? summaryState.summary : null;

  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  const refresh = useCallback(async () => {
    if (!supabase || !userId) return null;
    const requestId = ++requestIdRef.current;
    try {
      const nextSummary = await fetchActivitySummary(supabase);
      if (requestIdRef.current === requestId && userIdRef.current === userId) {
        setSummaryState({ userId, summary: nextSummary });
      }
      return nextSummary;
    } catch (error) {
      console.error("[AWRA:activity-summary-fetch]", error);
      return null;
    }
  }, [supabase, userId]);

  useEffect(() => {
    let active = true;
    if (!supabase || !userId) {
      return undefined;
    }

    async function loadSummary() {
      const requestId = ++requestIdRef.current;
      try {
        const nextSummary = await fetchActivitySummary(supabase);
        if (active && requestIdRef.current === requestId && userIdRef.current === userId) {
          setSummaryState({ userId, summary: nextSummary });
        }
      } catch (error) {
        if (active) console.error("[AWRA:activity-summary-fetch]", error);
      }
    }

    const channel = supabase
      .channel(`activity-summary:${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "activity_logs", filter: `user_id=eq.${userId}` },
        () => { void loadSummary(); },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        () => { void loadSummary(); },
      )
      .subscribe();

    void loadSummary();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [supabase, userId]);

  return { activitySummary, refresh };
}
