import { NetworkFirst } from "workbox-strategies";
import { registerRoute } from "workbox-routing";
import { cleanupOutdatedCaches, precacheAndRoute } from "workbox-precaching";

cleanupOutdatedCaches();
registerRoute(
  ({ request }) => request.mode === "navigate",
  new NetworkFirst({ cacheName: "awra-html" }),
);
precacheAndRoute(self.__WB_MANIFEST);

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data?.json() ?? {};
  } catch {
    payload = { body: event.data?.text() ?? "" };
  }

  const url = typeof payload.url === "string" ? payload.url : "/";
  event.waitUntil(
    self.registration.showNotification(payload.title || "AWRA", {
      body: payload.body || "You have a task reminder.",
      icon: "/icon-192.png",
      tag: payload.tag,
      data: { url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const requestedUrl = event.notification.data?.url || "/";
  let targetUrl;
  try {
    const parsedUrl = new URL(requestedUrl, self.location.origin);
    targetUrl =
      parsedUrl.origin === self.location.origin
        ? parsedUrl
        : new URL("/", self.location.origin);
  } catch {
    targetUrl = new URL("/", self.location.origin);
  }

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      for (const windowClient of windows) {
        if (windowClient.url === targetUrl.href) return windowClient.focus();
        try {
          const navigatedClient = await windowClient.navigate(targetUrl.href);
          if (navigatedClient) return navigatedClient.focus();
        } catch {
          continue;
        }
      }

      return self.clients.openWindow(targetUrl.href);
    })(),
  );
});
