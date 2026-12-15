import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  fetchRecentNotifications,
  isNotificationUnread,
  markAllNotificationsRead as persistAllNotificationsRead,
  markNotificationRead as persistNotificationRead,
  type AwraNotification,
} from "../lib/notifications";

const MAX_NOTIFICATIONS = 20;

interface NotificationsState {
  userId: string | null | undefined;
  notifications: AwraNotification[];
  error: string;
  pendingIds: string[];
}

const EMPTY_STATE: NotificationsState = {
  userId: null,
  notifications: [],
  error: "",
  pendingIds: [],
};

function reconcileRecentNotifications(
  recent: AwraNotification[],
  current: AwraNotification[],
  changes: Map<string, { eventType: "INSERT" | "UPDATE" | "DELETE"; row: Partial<AwraNotification> }>,
): AwraNotification[] {
  const byId = new Map<string, AwraNotification>();
  recent.forEach((item) => byId.set(item.id, item));
  current.forEach((item) => byId.set(item.id, item));

  changes.forEach((change, id) => {
    if (change.eventType === "DELETE") {
      byId.delete(id);
    } else if (change.eventType === "INSERT") {
      byId.set(id, change.row as AwraNotification);
    } else {
      const existing = byId.get(id);
      if (existing) byId.set(id, { ...existing, ...change.row });
    }
  });

  return [...byId.values()]
    .sort((left, right) => right.created_at.localeCompare(left.created_at))
    .slice(0, MAX_NOTIFICATIONS);
}

export function useNotifications(
  supabase: SupabaseClient | null,
  userId: string | null | undefined,
) {
  const [state, setState] = useState<NotificationsState>(EMPTY_STATE);
  const pendingIdsRef = useRef({ userId, ids: new Set<string>() });
  const userIdRef = useRef(userId);
  const realtimeChangesRef = useRef({
    userId,
    changes: new Map<string, {
      eventType: "INSERT" | "UPDATE" | "DELETE";
      row: Partial<AwraNotification>;
    }>(),
  });
  const scopedState = state.userId === userId ? state : EMPTY_STATE;
  const { notifications, error, pendingIds } = scopedState;

  useEffect(() => {
    userIdRef.current = userId;
    pendingIdsRef.current = { userId, ids: new Set<string>() };
    realtimeChangesRef.current = { userId, changes: new Map() };
  }, [userId]);

  const updateState = useCallback((updater: (current: NotificationsState) => NotificationsState) => {
    if (!userId) return;
    setState((current) => {
      const base = current.userId === userId
        ? current
        : { ...EMPTY_STATE, userId };
      return updater(base);
    });
  }, [userId]);

  const refresh = useCallback(async () => {
    if (!supabase || !userId) return;
    try {
      const recent = await fetchRecentNotifications(supabase, userId);
      if (userIdRef.current === userId) {
        const changes = realtimeChangesRef.current.userId === userId
          ? realtimeChangesRef.current.changes
          : new Map();
        realtimeChangesRef.current.changes = new Map();
        updateState((current) => ({
          ...current,
          notifications: reconcileRecentNotifications(recent, current.notifications, changes),
          error: "",
        }));
      }
    } catch (fetchError) {
      if (userIdRef.current === userId) {
        console.error("[AWRA:notifications-fetch]", fetchError);
        updateState((current) => ({
          ...current,
          error: "Unable to load notifications. Please try again.",
        }));
      }
    }
  }, [supabase, updateState, userId]);

  useEffect(() => {
    let active = true;
    if (!supabase || !userId) return undefined;

    async function loadRecent() {
      try {
        const recent = await fetchRecentNotifications(supabase, userId);
        if (active) {
          const changes = realtimeChangesRef.current.userId === userId
            ? realtimeChangesRef.current.changes
            : new Map();
          realtimeChangesRef.current.changes = new Map();
          updateState((current) => ({
            ...current,
            notifications: reconcileRecentNotifications(recent, current.notifications, changes),
            error: "",
          }));
        }
      } catch (fetchError) {
        if (active) {
          console.error("[AWRA:notifications-fetch]", fetchError);
          updateState((current) => ({
            ...current,
            error: "Unable to load notifications. Please try again.",
          }));
        }
      }
    }

    let hasSubscribed = false;
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        (payload) => {
          if (!active) return;
          if (payload.eventType === "INSERT") {
            const inserted = payload.new as AwraNotification;
            realtimeChangesRef.current.changes.set(inserted.id, {
              eventType: "INSERT",
              row: inserted,
            });
            updateState((current) => ({
              ...current,
              notifications: [
                inserted,
                ...current.notifications.filter((item) => item.id !== inserted.id),
              ].slice(0, MAX_NOTIFICATIONS),
            }));
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as AwraNotification;
            realtimeChangesRef.current.changes.set(updated.id, {
              eventType: "UPDATE",
              row: updated,
            });
            updateState((current) => ({
              ...current,
              notifications: current.notifications.map((item) => (
                item.id === updated.id ? { ...item, ...updated } : item
              )),
            }));
          } else if (payload.eventType === "DELETE") {
            const deletedId = (payload.old as Partial<AwraNotification>).id;
            if (deletedId) {
              realtimeChangesRef.current.changes.set(deletedId, {
                eventType: "DELETE",
                row: payload.old as Partial<AwraNotification>,
              });
              updateState((current) => ({
                ...current,
                notifications: current.notifications.filter((item) => item.id !== deletedId),
              }));
            }
          }
        },
      )
      .subscribe((status, subscribeError) => {
        if (!active) return;
        if (status === "SUBSCRIBED") {
          if (hasSubscribed) void loadRecent();
          hasSubscribed = true;
        } else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) {
          console.error("[AWRA:notifications-realtime]", { status, error: subscribeError });
        }
      });

    void loadRecent();
    return () => {
      active = false;
      void supabase.removeChannel(channel)
        .then((status) => {
          if (status !== "ok") {
            console.error("[AWRA:notifications-channel-remove]", { status });
          }
        })
        .catch((removeError) => {
          console.error("[AWRA:notifications-channel-remove]", removeError);
        });
    };
  }, [supabase, updateState, userId]);

  const updatePendingId = useCallback((id: string, pending: boolean) => {
    if (pendingIdsRef.current.userId !== userId) return;
    if (pending) pendingIdsRef.current.ids.add(id);
    else pendingIdsRef.current.ids.delete(id);
    const pendingIds = [...pendingIdsRef.current.ids];
    updateState((current) => ({ ...current, pendingIds }));
  }, [updateState, userId]);

  const markRead = useCallback(async (notificationId: string) => {
    if (
      !supabase ||
      !userId ||
      pendingIdsRef.current.ids.has(notificationId) ||
      pendingIdsRef.current.ids.has("__all__")
    ) return;
    const previous = notifications.find((item) => item.id === notificationId);
    if (!previous || !isNotificationUnread(previous)) return;

    const readAt = new Date().toISOString();
    updatePendingId(notificationId, true);
    updateState((current) => ({
      ...current,
      error: "",
      notifications: current.notifications.map((item) => (
        item.id === notificationId ? { ...item, is_read: true, read_at: readAt } : item
      )),
    }));

    try {
      await persistNotificationRead(supabase, userId, notificationId, readAt);
    } catch (writeError) {
      console.error("[AWRA:notification-read]", writeError);
      if (userIdRef.current === userId) {
        updateState((current) => ({
          ...current,
          notifications: current.notifications.map((item) => (
            item.id === notificationId && item.read_at === readAt ? previous : item
          )),
          error: "Unable to update this notification.",
        }));
      }
    } finally {
      updatePendingId(notificationId, false);
    }
  }, [notifications, supabase, updatePendingId, updateState, userId]);

  const markAllRead = useCallback(async () => {
    if (!supabase || !userId || pendingIdsRef.current.ids.size > 0) return;
    const unreadItems = notifications.filter(isNotificationUnread);
    if (unreadItems.length === 0) return;

    const readAt = new Date().toISOString();
    const unreadIds = new Set(unreadItems.map((item) => item.id));
    updatePendingId("__all__", true);
    updateState((current) => ({
      ...current,
      error: "",
      notifications: current.notifications.map((item) => (
        unreadIds.has(item.id) ? { ...item, is_read: true, read_at: readAt } : item
      )),
    }));

    try {
      await persistAllNotificationsRead(supabase, userId, readAt);
    } catch (writeError) {
      console.error("[AWRA:notifications-read-all]", writeError);
      if (userIdRef.current === userId) {
        updateState((current) => ({
          ...current,
          notifications: current.notifications.map((item) => {
            const previous = unreadItems.find((unread) => unread.id === item.id);
            return previous && item.read_at === readAt ? previous : item;
          }),
          error: "Unable to update notifications.",
        }));
      }
    } finally {
      updatePendingId("__all__", false);
    }
  }, [notifications, supabase, updatePendingId, updateState, userId]);

  const unreadCount = useMemo(
    () => notifications.filter(isNotificationUnread).length,
    [notifications],
  );

  return {
    notifications,
    unreadCount,
    error,
    pendingIds,
    refresh,
    markNotificationRead: markRead,
    markAllNotificationsRead: markAllRead,
  };
}
