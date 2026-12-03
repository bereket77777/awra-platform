import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type PushSubscription = {
  id: string;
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

  try {
    const token = req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return jsonResponse({ error: "Missing bearer token" }, 401);

    const supabase = createClient(
      getRequiredEnv("SUPABASE_URL"),
      getRequiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
    );
    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    if (userError || !userData.user) {
      return jsonResponse({ error: "Invalid user session" }, 401);
    }

    const vapidPublicKey = getRequiredEnv("VAPID_PUBLIC_KEY");
    const vapidPrivateKey = getRequiredEnv("VAPID_PRIVATE_KEY");
    const vapidSubject = getRequiredEnv("VAPID_SUBJECT");
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

    let requestBody: Record<string, unknown>;
    try {
      const body: unknown = await req.json();
      if (typeof body !== "object" || body === null || Array.isArray(body)) {
        return jsonResponse({ error: "Request body must be an object" }, 400);
      }
      requestBody = body as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: "Invalid JSON request body" }, 400);
    }

    const { data: subscriptions, error: subscriptionError } = await supabase
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("user_id", userData.user.id);
    if (subscriptionError) throw subscriptionError;

    const title =
      typeof requestBody.title === "string" && requestBody.title.trim()
        ? requestBody.title.trim()
        : "AWRA Test Reminder";
    const body =
      typeof requestBody.body === "string" && requestBody.body.trim()
        ? requestBody.body.trim()
        : "Push notifications are active for your AWRA tasks.";
    const url =
      typeof requestBody.url === "string" && requestBody.url.trim()
        ? requestBody.url.trim()
        : "/";
    const payload = JSON.stringify({ title, body, url, tag: "awra-test-push" });

    let sent = 0;
    let failed = 0;
    const staleIds: string[] = [];

    for (const subscription of (subscriptions ?? []) as PushSubscription[]) {
      try {
        await webpush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          payload,
          { TTL: 120 },
        );
        sent += 1;
      } catch (error: unknown) {
        const statusCode =
          typeof error === "object" && error !== null && "statusCode" in error
            ? Number((error as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          staleIds.push(subscription.id);
        } else {
          failed += 1;
          console.error("Push delivery failed", error);
        }
      }
    }

    if (staleIds.length > 0) {
      const { error } = await supabase
        .from("push_subscriptions")
        .delete()
        .in("id", staleIds);
      if (error) throw error;
    }

    return jsonResponse({
      ok: true,
      sent,
      failed,
      removedStaleSubscriptions: staleIds.length,
    });
  } catch (error) {
    console.error("send-push failed", error);
    return jsonResponse({ error: "Unable to send push notification" }, 500);
  }
});
