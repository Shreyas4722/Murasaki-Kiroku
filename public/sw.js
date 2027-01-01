/* Shows phone reminders and opens the right page when one is tapped. It doesn't store pages or read your records. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch { /* still has to show something */ }
  e.waitUntil(self.registration.showNotification(m.title || 'Murasaki Kiroku', { body: m.body || 'Open your record.', tag: m.tag, icon: 'icon-192.png', data: { to: m.to } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const to = /^#\/[\w/-]*$/.test(e.notification.data?.to || '') ? e.notification.data.to : '#/', url = self.registration.scope + to;
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window' })).find(c => c.url.startsWith(self.registration.scope));
    if (!open) return self.clients.openWindow(url);
    await open.focus(); open.postMessage({ to });
  })());
});
