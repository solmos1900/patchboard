self.addEventListener("push", (event) => {
  const { title = "Patchboard", body = "", url = "/" } =
    event.data?.json() ?? {};
  event.waitUntil(
    // One alert per item: a newer one replaces the older and still buzzes.
    self.registration.showNotification(title, {
      body,
      tag: url,
      renotify: true,
      data: { url },
    }),
  );
});

async function show(path) {
  const url = new URL(path, self.location.origin).href;
  const [open] = await clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  if (open) {
    try {
      await open.focus();
      if (await open.navigate(url)) return;
    } catch {
      // Not controlled by this worker: open the page instead.
    }
  }
  await clients.openWindow(url);
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(show(event.notification.data.url));
});
