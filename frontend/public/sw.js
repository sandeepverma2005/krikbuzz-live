function getSafeUrl(value) {
  try {
    const url = new URL(value || "/", self.location.origin);

    // Notification payload se kisi doosri website par navigate na karein.
    if (url.origin !== self.location.origin) {
      return new URL("/", self.location.origin).href;
    }

    return url.href;
  } catch {
    return new URL("/", self.location.origin).href;
  }
}

self.addEventListener("push", (event) => {
  event.waitUntil(
    (async () => {
      let payload = {};

      if (event.data) {
        try {
          payload = event.data.json();
        } catch {
          payload = { body: event.data.text() };
        }
      }

      if (!payload || typeof payload !== "object") {
        payload = {};
      }

      const options = {
        body: payload.body || "A wicket has fallen.",
        tag: payload.tag || "krikbuzz-wicket",
        renotify: Boolean(payload.renotify),
        data: payload.data || {},
      };

      await self.registration.showNotification(
        payload.title || "Krikbuzz Live",
        options
      );
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const targetUrl = getSafeUrl(event.notification.data?.url);

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      const appClient = windowClients.find((client) => {
        try {
          return new URL(client.url).origin === self.location.origin;
        } catch {
          return false;
        }
      });

      if (appClient) {
        if (typeof appClient.navigate === "function") {
          await appClient.navigate(targetUrl);
        }

        return appClient.focus();
      }

      return self.clients.openWindow(targetUrl);
    })()
  );
});