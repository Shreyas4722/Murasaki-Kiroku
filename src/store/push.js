/* Phone reminders on this device: permission, the browser's subscription, and telling the database about it. */
import { device } from '../nudge.js';
const OWNER = 'reminders-for', can = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const apple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const owner = v => { try { if (v === undefined) return localStorage.getItem(OWNER); if (v) localStorage.setItem(OWNER, v); else localStorage.removeItem(OWNER); } catch { /* private browsing */ } return null; };
const current = async () => can() ? (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null : null;
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Error('slow')), ms))]);

// Stops reminders on this device. Ending the browser's subscription is enough, even when the database can't be told.
export async function leaveDevice(call) {
  device.on = false; owner(null);
  try { await within((async () => { const s = await current(); if (!s) return; const { endpoint } = s; await s.unsubscribe(); await call?.('push_forget', { p_endpoint: endpoint }); })(), 4000); } catch { /* the sender forgets devices that are gone */ }
}
export async function leaveOthers(call) { try { await call('push_forget', { p_endpoint: (await current())?.endpoint ?? null, p_others: true }); } catch { /* not set up yet */ } }

export function pushStore(userId, call) {
  let key = null;
  const save = s => call('push_save', { p_endpoint: s.endpoint, p_p256dh: b64(s.getKey('p256dh')), p_auth: b64(s.getKey('auth')) });
  return {
    // off, on, blocked, install (iPhone needs the Home Screen first), none (this browser can't), setup (database update needed)
    async state() {
      if (!can()) return apple() && !installed() ? 'install' : 'none';
      const s = await current(); device.on = !!s && owner() === userId && Notification.permission === 'granted'; if (device.on) return 'on';
      try { key = await call('push_ready'); } catch (e) { if (e.code === 'PGRST202' || e.code === '42883') return 'setup'; throw e; }
      return !key ? 'setup' : Notification.permission === 'denied' ? 'blocked' : 'off';
    },
    async on() {
      if (await Notification.requestPermission() !== 'granted') return Notification.permission === 'denied' ? 'blocked' : 'off';
      await navigator.serviceWorker.register('./sw.js'); const reg = await within(navigator.serviceWorker.ready, 10000);
      await (await reg.pushManager.getSubscription())?.unsubscribe();
      const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
      try { await save(s); } catch (e) { s.unsubscribe().catch(() => {}); throw e; }
      owner(userId); device.on = true; return 'on';
    },
    off: () => leaveDevice(call).then(() => 'off'),
    test: async () => call('push_test', { p_endpoint: (await current())?.endpoint ?? '' }),
    // Phones sometimes change a subscription, so save it again on each visit. Someone else's is ended instead.
    async refresh() {
      const s = await current(); if (!s) { device.on = false; return; }
      if (owner() !== userId) return leaveDevice(call);
      device.on = Notification.permission === 'granted'; if (device.on) await save(s);
    },
  };
}
// Tapping a reminder while the site is open goes to its page.
if (can()) navigator.serviceWorker.addEventListener('message', e => { if (/^#\/[\w/-]*$/.test(e.data?.to || '')) location.hash = e.data.to; });
