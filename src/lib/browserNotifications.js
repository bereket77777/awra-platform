export async function showBrowserNotification(title, body, tag) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;

  if ("serviceWorker" in navigator) {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration?.showNotification) {
        await registration.showNotification(title, {
          body,
          icon: "/icon-192.png",
          tag,
          data: { url: "/" },
        });
        return;
      }
    } catch (error) {
      console.error("[AWRA:service-worker-notification]", error);
    }
  }

  try {
    new Notification(title, { body, icon: "/icon-192.png", tag });
  } catch (error) {
    console.error("[AWRA:browser-notification]", error);
  }
}
