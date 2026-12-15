import { useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

const GUEST_PRESENCE_ID_KEY = "awra_online_presence_id";

function createPresenceId() {
  return globalThis.crypto?.randomUUID?.() ?? `guest-${Date.now()}-${Math.random()}`;
}

function getGuestPresenceId() {
  try {
    const storedId = window.localStorage.getItem(GUEST_PRESENCE_ID_KEY);
    if (storedId) return storedId;

    const newId = createPresenceId();
    window.localStorage.setItem(GUEST_PRESENCE_ID_KEY, newId);
    return newId;
  } catch (error) {
    console.error("[AWRA:online-presence-storage]", error);
    return createPresenceId();
  }
}

interface OnlinePresenceState {
  presenceKey: string;
  onlineCount: number | null;
  status: "connected" | "disconnected";
}

export function useOnlineUsers(
  supabase: SupabaseClient | null,
  userId: string | null | undefined,
) {
  const presenceKey = useMemo(
    () => userId || getGuestPresenceId(),
    [userId],
  );
  const [presenceState, setPresenceState] = useState<OnlinePresenceState | null>(null);
  const isCurrentPresence = presenceState?.presenceKey === presenceKey;

  useEffect(() => {
    if (!supabase) return undefined;

    let active = true;
    const channel = supabase
      .channel("awra-online-users", {
        config: { presence: { key: presenceKey } },
      })
      .on("presence", { event: "sync" }, () => {
        if (!active) return;
        const onlineCount = Object.keys(channel.presenceState()).length;
        setPresenceState({ presenceKey, onlineCount, status: "connected" });
      })
      .subscribe((status, error) => {
        if (!active) return;

        if (status === "SUBSCRIBED") {
          void channel.track({ userId: userId ?? presenceKey }).then((trackStatus) => {
            if (!active || trackStatus === "ok") return;
            console.error("[AWRA:online-presence-track]", { status: trackStatus });
            setPresenceState({ presenceKey, onlineCount: null, status: "disconnected" });
          }).catch((trackError) => {
            if (!active) return;
            console.error("[AWRA:online-presence-track]", trackError);
            setPresenceState({ presenceKey, onlineCount: null, status: "disconnected" });
          });
        } else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) {
          console.error("[AWRA:online-presence-subscribe]", { status, error });
          setPresenceState({ presenceKey, onlineCount: null, status: "disconnected" });
        }
      });

    return () => {
      active = false;
      void channel.untrack()
        .then((trackStatus) => {
          if (trackStatus !== "ok") {
            console.error("[AWRA:online-presence-untrack]", { status: trackStatus });
          }
        })
        .catch((error) => {
          console.error("[AWRA:online-presence-untrack]", error);
        });
      void supabase.removeChannel(channel)
        .then((status) => {
          if (status !== "ok") {
            console.error("[AWRA:online-presence-remove]", { status });
          }
        })
        .catch((error) => {
          console.error("[AWRA:online-presence-remove]", error);
        });
    };
  }, [presenceKey, supabase, userId]);

  return {
    onlineCount: isCurrentPresence ? presenceState.onlineCount : null,
    status: isCurrentPresence
      ? presenceState.status
      : supabase
        ? "loading"
        : "disconnected",
  };
}
