self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let p = {};
  try { p = event.data?.json() ?? {}; } catch { p = { body: event.data?.text() }; }
  const { title = "Wavelo", body = "", url, isCall } = p;
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/apple-touch-icon.png",
      badge: "/apple-touch-icon.png",
      vibrate: [500, 250, 500, 250, 500],
      tag: isCall ? "incoming-call" : "message",
      renotify: true,
      requireInteraction: !!isCall,
      data: { url: url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const [win] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (!win) return self.clients.openWindow(url);
    await win.focus();
    // nur navigieren, wenn nötig: ein Reload würde einen laufenden Anruf abbrechen
    if (win.url !== url && new URL(url).pathname !== "/") await win.navigate(url).catch(() => {});
  })());
});
