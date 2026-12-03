import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type DueTask = {
  id: string;
  user_id: string;
  title: string;
  scheduled_time: string;
  task_date: string;
  reminded_for_date: string | null;
};

type PushSubscription = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function getRequiredEnv(name: string) {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const cronSecret = Deno.env.get("CRON_SECRET");
  if (!cronSecret || req.headers.get("x-cron-secret") !== cronSecret) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  try {
    const supabase = createClient(
      getRequiredEnv("SUPABASE_URL"),
      getRequiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
    );
    webpush.setVapidDetails(
      getRequiredEnv("VAPID_SUBJECT"),
      getRequiredEnv("VAPID_PUBLIC_KEY"),
      getRequiredEnv("VAPID_PRIVATE_KEY"),
    );

    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const windowStart = new Date(now.getTime() - 5 * 60 * 1000);
    const currentTime = now.toISOString().slice(11, 23);
    const windowStartTime = windowStart.toISOString().slice(11, 23);

    let tasksQuery = supabase
      .from("tasks")
      .select("id, user_id, title, scheduled_time, task_date, reminded_for_date")
      .eq("reminder_enabled", true)
      .eq("is_completed", false)
      .eq("task_date", today)
      .lte("scheduled_time", currentTime)
      .or(`reminded_for_date.is.null,reminded_for_date.neq.${today}`);

    if (windowStart.toISOString().slice(0, 10) === today) {
      tasksQuery = tasksQuery.gte("scheduled_time", windowStartTime);
    }

    const { data: dueTasks, error: taskError } = await tasksQuery;
    if (taskError) throw taskError;
    const tasks = (dueTasks ?? []) as DueTask[];
    const userIds = [...new Set(tasks.map((task) => task.user_id))];

    let subscriptions: PushSubscription[] = [];
    if (userIds.length > 0) {
      const { data, error } = await supabase
        .from("push_subscriptions")
        .select("id, user_id, endpoint, p256dh, auth")
        .in("user_id", userIds);
      if (error) throw error;
      subscriptions = (data ?? []) as PushSubscription[];
    }

    const subscriptionsByUser = new Map<string, PushSubscription[]>();
    for (const subscription of subscriptions) {
      const userSubscriptions = subscriptionsByUser.get(subscription.user_id) ?? [];
      userSubscriptions.push(subscription);
      subscriptionsByUser.set(subscription.user_id, userSubscriptions);
    }

    let notificationsSent = 0;
    let deliveryFailures = 0;
    const staleIds: string[] = [];

    for (const task of tasks) {
      const payload = JSON.stringify({
        title: "AWRA task reminder",
        body: `It's time for: ${task.title}`,
        url: "/",
        tag: `awra-task-${task.id}`,
      });

      for (const subscription of subscriptionsByUser.get(task.user_id) ?? []) {
        try {
          await webpush.sendNotification(
            {
              endpoint: subscription.endpoint,
              keys: { p256dh: subscription.p256dh, auth: subscription.auth },
            },
            payload,
            { TTL: 300 },
          );
          notificationsSent += 1;
        } catch (error: unknown) {
          const statusCode =
            typeof error === "object" && error !== null && "statusCode" in error
              ? Number((error as { statusCode?: number }).statusCode)
              : 0;
          if (statusCode === 404 || statusCode === 410) {
            staleIds.push(subscription.id);
          } else {
            deliveryFailures += 1;
            console.error(`Push delivery failed for task ${task.id}`, error);
          }
        }
      }

      const { error: updateError } = await supabase
        .from("tasks")
        .update({ reminded_for_date: today })
        .eq("id", task.id)
        .eq("task_date", today)
        .eq("reminder_enabled", true)
        .eq("is_completed", false)
        .or(`reminded_for_date.is.null,reminded_for_date.neq.${today}`);
      if (updateError) throw updateError;
    }

    if (staleIds.length > 0) {
      const { error } = await supabase
        .from("push_subscriptions")
        .delete()
        .in("id", [...new Set(staleIds)]);
      if (error) throw error;
    }

    return jsonResponse({
      ok: true,
      dueTasks: tasks.length,
      notificationsSent,
      deliveryFailures,
      removedStaleSubscriptions: new Set(staleIds).size,
    });
  } catch (error) {
    console.error("send-due-reminders failed", error);
    return jsonResponse({ error: "Unable to process due task reminders" }, 500);
  }
});
