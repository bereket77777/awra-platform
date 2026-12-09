import type { SupabaseClient } from "@supabase/supabase-js";

export type NotificationKind =
  | "goal_set"
  | "goal_reached"
  | "appreciation"
  | "warning"
  | "milestone"
  | "system";

export interface AwraNotification {
  id: string;
  user_id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  is_read?: boolean;
  read_at?: string | null;
  created_at: string;
}

export function isNotificationUnread(
  notification: Partial<AwraNotification> | null | undefined,
): boolean {
  return Boolean(notification && notification.is_read !== true && !notification.read_at);
}

export async function fetchRecentNotifications(
  supabase: SupabaseClient,
  userId: string,
  limit = 20,
): Promise<AwraNotification[]> {
  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as AwraNotification[];
}

export async function markNotificationRead(
  supabase: SupabaseClient,
  userId: string,
  notificationId: string,
  readAt = new Date().toISOString(),
): Promise<void> {
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: readAt })
    .eq("id", notificationId)
    .eq("user_id", userId)
    .is("read_at", null);
  if (error) throw error;
}

export async function markAllNotificationsRead(
  supabase: SupabaseClient,
  userId: string,
  readAt = new Date().toISOString(),
): Promise<void> {
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: readAt })
    .eq("user_id", userId)
    .is("read_at", null);
  if (error) throw error;
}
