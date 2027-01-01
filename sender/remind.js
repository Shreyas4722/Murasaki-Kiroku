/* One run of the sender. "call" runs a database function; the database refuses everything without the schedule's own secret. */
import { messages, withStreak } from '../src/nudge.js';
import { newKeys, send } from './push.js';

const split = rows => { const out = { plans: {}, logs: {}, settings: {} }; for (const { id, data } of rows || []) { if (id === 'settings') out.settings = data; else if (id.startsWith('plan-')) out.plans[id.slice(5)] = data; else if (id.startsWith('log-')) out.logs[id.slice(4)] = data; } return out; };
const TEST = { title: 'Reminders are working', body: 'This is how they’ll look.', to: '#/settings' };

export async function remind(secret, call, go) {
  const p = { p_secret: secret }; let { keys, site, people } = await call('push_begin', p), sent = 0, failed = 0;
  if (!keys) { const k = await newKeys(); keys = await call('push_keys', { ...p, p_public: k.public, p_private: k.private }); }
  for (const who of people) try {
    const reach = async (devices, message) => {
      const { title, body, to, key } = message;
      await Promise.all(devices.map(async d => {
        let status = 0; try { status = await send(d, { title, body, to, tag: key || 'test' }, keys, site, go); } catch { /* counted as failed */ }
        if (status >= 200 && status < 300) sent++; else { failed++; console.warn('push refused', status); }
        await call('push_result', { ...p, p_device: d.id, p_status: status });
      }));
    };
    const tests = who.devices.filter(d => d.test); if (tests.length) await reach(tests, TEST);
    for (let m of messages(split(who.rows))) {
      if (!await call('push_claim', { ...p, p_user: who.user_id, p_key: m.key })) continue; // already sent
      if (m.streak) m = withStreak(m, split(await call('push_history', { ...p, p_user: who.user_id })));
      await reach(who.devices, m);
    }
  } catch (e) { failed++; console.error('one person skipped', e?.message); }
  return { sent, failed };
}
