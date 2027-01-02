// src/events.js
var month = (d) => d.slice(0, 7);
var day = (d) => +d.slice(8);
var lastDay = (m) => day(days_default.add(days_default.nextMonth(m) + "-01", -1));
var inMonth = (m, n) => `${m}-${String(Math.min(n, lastDay(m))).padStart(2, "0")}`;
function occurs(e, d) {
  if (e.gone || d < e.from || e.to && d >= e.to || e.only?.[d]?.off) return false;
  if (e.repeat === "week") return (e.days || []).includes(days_default.weekday(d));
  return e.repeat === "month" ? d === inMonth(month(d), day(e.from)) : d === e.from;
}
var view = (e, id, m, d) => ({ ...e, ...e.only?.[d] || {}, id, m, date: d, event: true, doneAt: e.done?.[d] || null, startedAt: e.began?.[d] || null, as: e.as?.[d] });
var all = (plans) => Object.entries(plans).flatMap(([m, p]) => Object.entries(p?.events || {}).map(([id, e]) => [m, id, e]));
var timed = (e) => typeof e.start === "number";
var everyOn = (plans, d) => all(plans).filter(([, , e]) => occurs(e, d)).map(([m, id, e]) => view(e, id, m, d)).sort((a, b) => timed(b) - timed(a) || a.start - b.start || a.at - b.at);
function ownTime(plans, d, id) {
  const p = plans[month(d)], one = p?.blocks?.[d]?.[id];
  if (one) return one.off ? null : { ...one, repeat: null };
  const from = Object.keys(p?.slots?.[id] || {}).filter((k) => k <= d && p.slots[id][k]).sort().at(-1), s = from && p.slots[id][from];
  return !s || s.off || s.days === "week" && days_default.weekday(d) > 4 ? null : { ...s, repeat: s.days };
}
var plain = (s) => s.trim().toLowerCase();
function joined(plans, d, list = everyOn(plans, d)) {
  const out = /* @__PURE__ */ new Map(), open2 = list.filter((e) => timed(e) && !e.doneAt);
  if (!open2.length) return out;
  const tasks = days_default.tasksOn(plans, d);
  for (const e of open2) if (e.as && !out.has(e.as) && tasks.some((t) => t.id === e.as)) out.set(e.as, e);
  for (const e of open2) {
    if (e.as !== void 0 && e.as !== null || e.src) continue;
    const t = tasks.find((x) => plain(x.name) === plain(e.name) && !out.has(x.id) && !ownTime(plans, d, x.id));
    if (t) out.set(t.id, e);
  }
  return out;
}
function eventsOn(plans, d) {
  const list = everyOn(plans, d), gone = new Set([...joined(plans, d, list).values()].map((e) => e.id));
  return gone.size ? list.filter((e) => !gone.has(e.id)) : list;
}
var isTimed = timed;

// src/days.js
var Days = (() => {
  const IST = 5.5 * 36e5, DAY = 864e5, LATE2 = 2 * 36e5, SKIPS = 2, RESTS = 2, TRIPS = 2, TRIP_DAYS = 14, EXAMS = 30, MEND_MIN = 25, MEND_FROM = 3, COVER_FROM = "2027-01-02";
  const india = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
  const key2 = (ms) => {
    const p = Object.fromEntries(india.formatToParts(ms).map((x) => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}`;
  };
  const today = () => key2(Date.now());
  const utc = (d) => Date.parse(d + "T00:00:00Z");
  const add = (d, n) => new Date(utc(d) + n * DAY).toISOString().slice(0, 10);
  const weekday = (d) => (new Date(utc(d)).getUTCDay() + 6) % 7;
  const nextMonth = (m) => add(m + "-28", 5).slice(0, 7);
  const prevMonth = (m) => add(m + "-01", -1).slice(0, 7);
  const untilReset = () => utc(add(today(), 1)) - IST - Date.now();
  const repeats = (t, d) => {
    const k = Object.keys(t.on || {}).filter((x) => x <= d && t.on[x]).sort().at(-1), v = k && t.on[k];
    return Array.isArray(v) ? v : null;
  };
  const tasksOn = (plans, d) => Object.entries(plans[d.slice(0, 7)]?.tasks || {}).filter(([, t]) => !t.gone && t.from <= d && (!t.to || d < t.to) && (repeats(t, d)?.includes(weekday(d)) ?? true)).map(([id, t]) => ({ id, ...t })).sort((a, b) => a.at - b.at);
  const rec = (logs, d, id) => logs[d.slice(0, 7)]?.days?.[d]?.[id] || {};
  function rests(plans) {
    const out = {}, trips = {}, ones = {}, years = {}, exams = {};
    for (const m in plans) for (const [d, r] of Object.entries(plans[m]?.rest || {})) if (r && d.startsWith(m) && key2(r.at) < d) r.exam ? (exams[d.slice(0, 4)] ||= []).push([d, r.exam]) : r.trip ? (trips[r.trip] ||= []).push(d) : (ones[m] ||= []).push(d);
    for (const m in ones) for (const d of ones[m].sort().slice(0, RESTS)) out[d] = "rest";
    for (const [id, l] of Object.entries(trips).map(([id2, l2]) => [id2, l2.sort()]).sort((a, b) => a[1][0] < b[1][0] ? -1 : 1)) {
      const y = l[0].slice(0, 4);
      years[y] = (years[y] || 0) + 1;
      if (years[y] <= TRIPS) for (const d of l.slice(0, TRIP_DAYS)) out[d] = id;
    }
    for (const y in exams) for (const [d, id] of exams[y].sort().slice(0, EXAMS)) out[d] = "exam " + id;
    return out;
  }
  const isExam = (kind) => !!kind && kind.startsWith("exam "), off = (kind) => isExam(kind) ? "Exam" : "Rest";
  const focusOn = (logs, d) => Object.values(logs[d.slice(0, 7)]?.time?.[d] || {}).reduce((n, e) => n + (e && !e.gone && e.focus ? e.min || 0 : 0), 0);
  function status(r, d, rest) {
    if (r.done) return r.started && r.done - r.started > LATE2 ? "Finished" : "Completed";
    if (rest && !r.started) return off(rest);
    if (d < today()) return rest ? off(rest) : "Missed";
    if (r.started) return Date.now() - r.started > LATE2 ? "Delayed" : "On it";
    return "Pending";
  }
  const most = (total) => Math.floor(total / 2);
  function score(plans, logs, d) {
    const list = tasksOn(plans, d), total = list.length, done = list.filter((t) => rec(logs, d, t.id).done).length, need = total - done;
    const extra = need && d >= COVER_FROM ? eventsOn(plans, d).filter((e) => e.doneAt && key2(e.doneAt) === d).length : 0, covered = Math.min(need, extra, most(total));
    return { total, done, covered, complete: total > 0 && done + covered === total };
  }
  function evaluate(plans, logs) {
    const now = today(), days = {}, skips = {}, rest = rests(plans);
    const mends = {};
    let streak = 0, best = 0, frozen = false, first = null, lost = null, repair = null;
    for (const p of Object.values(plans)) for (const t of Object.values(p.tasks || {}))
      if (!t.gone && (!first || t.from < first)) first = t.from;
    for (let d = first; d && d <= now; d = add(d, 1)) {
      const { total, done, covered, complete } = score(plans, logs, d);
      if (!total) continue;
      const m = d.slice(0, 7);
      let state, mended;
      const can = lost && !mends[m] ? lost : null;
      if (complete) {
        state = "complete";
        streak++;
        frozen = false;
        if (can && focusOn(logs, d) >= MEND_MIN) {
          streak += can.streak;
          mended = can;
          mends[m] = d;
          days[can.d].repaired = d;
        }
      } else if (rest[d]) state = "rest";
      else if (d === now) state = "open";
      else if ((skips[m] || 0) < SKIPS) {
        state = "skip";
        skips[m] = (skips[m] || 0) + 1;
        frozen = true;
      } else {
        state = "missed";
        lost = streak >= MEND_FROM ? { d, streak } : null;
        streak = 0;
        frozen = false;
      }
      if (d === now && can && !mended) repair = { ...can, focus: focusOn(logs, d), need: MEND_MIN };
      if (state === "complete" || state === "skip") lost = null;
      best = Math.max(best, streak);
      days[d] = { state, done, total, streak, ...covered && { covered }, ...mended && { mended }, ...state === "rest" && { rest: rest[d] } };
    }
    return { days, skips, streak, best, frozen, first, rest, resting: days[now]?.state === "rest", repair, mended: days[now]?.mended || null };
  }
  function series(days, range) {
    const now = today(), out = [];
    const sum = (list) => {
      let done = 0, total = 0;
      for (const d of list) if (days[d] && days[d].state !== "rest") {
        done += days[d].done;
        total += days[d].total;
      }
      return { done, total, pct: total ? Math.round(done / total * 100) : null };
    };
    const span = (a, n) => Array.from({ length: n }, (_, i) => add(a, i));
    if (range === "day") for (let i = 29; i >= 0; i--) {
      const d = add(now, -i);
      out.push({ from: d, ...sum([d]) });
    }
    if (range === "week") {
      const mon = add(now, -weekday(now));
      for (let i = 11; i >= 0; i--) {
        const d = add(mon, -7 * i);
        out.push({ from: d, ...sum(span(d, 7)) });
      }
    }
    if (range === "month") {
      let m = now.slice(0, 7);
      for (let i = 0; i < 12; i++) {
        out.unshift({ from: m + "-01", ...sum(Object.keys(days).filter((d) => d.startsWith(m))) });
        m = prevMonth(m);
      }
    }
    return out;
  }
  return { today, add, weekday, nextMonth, prevMonth, untilReset, tasksOn, repeats, score, most, rec, status, rests, evaluate, series, SKIPS, RESTS, TRIPS, TRIP_DAYS, EXAMS, isExam, off, MEND_MIN };
})();
var days_default = Days;

// src/blocks.js
var END = 1440;
var two = (n) => String(n).padStart(2, "0");
var hm = (m) => `${two(Math.floor(m / 60))}:${two(m % 60)}`;
var mins = (s) => {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
};
var dur = (m) => [Math.floor(m / 60) && `${Math.floor(m / 60)} h`, m % 60 && `${m % 60} min`].filter(Boolean).join(" ") || "0 min";
var nowMin = () => Math.min(END - 1, Math.floor(END - days_default.untilReset() / 6e4));
function blockOf(plans, d, id, plan = joined(plans, d).get(id)) {
  return plan ? { start: plan.start, end: plan.end, remind: plan.remind, repeat: null, plan } : ownTime(plans, d, id);
}
var dayBlocks = (plans, d, off = days_default.rests(plans)[d], with_ = joined(plans, d)) => days_default.tasksOn(plans, d).map((task) => ({ id: task.id, task, b: blockOf(plans, d, task.id, with_.get(task.id) || null) })).filter((x) => x.b).map(({ id, task, b }) => ({ ...b, id, task, ...off && !b.plan && { rest: off } })).concat(eventsOn(plans, d).filter(isTimed).map((e) => ({ ...e, task: e }))).sort((a, b) => a.start - b.start || a.end - b.end);
var isDone = (logs, d, b) => !!(b.event ? b.doneAt : days_default.rec(logs, d, b.id).done);

// src/format.js
var fmt = (d, o) => (/* @__PURE__ */ new Date(d + "T00:00:00Z")).toLocaleDateString("en-GB", { timeZone: "UTC", ...o });

// src/nudge.js
var NUDGE = { morning: "", evening: "20:00", week: "6 18:00", blocks: true, ahead: 15, early: "" };
var wants = (settings) => {
  const w = { ...NUDGE, ...settings?.nudge };
  return { ...w, early: w.early !== "" && (w.ahead === "" || w.early > w.ahead) ? w.early : "" };
};
var leadsOf = (b, w) => !w.blocks || b.remind === false ? [] : typeof b.remind === "number" ? [b.remind] : [w.ahead, b.event ? w.early : ""].filter((n) => n !== "");
var LATE = 15;
var open = (plans, logs, d) => days_default.tasksOn(plans, d).filter((t) => !days_default.rec(logs, d, t.id).done);
var at = (time, now) => /^\d\d:\d\d$/.test(time || "") && now >= mins(time) && now < Math.min(END, mins(time) + LATE);
function soon({ plans, logs, settings }, d = days_default.today(), now = nowMin()) {
  const w = wants(settings), out = [];
  for (let k = 0; k <= 2; k++) {
    const day2 = days_default.add(d, k);
    for (const b of dayBlocks(plans, day2)) if (!b.rest && !isDone(logs, day2, b)) for (const lead of leadsOf(b, w)) {
      const left = k * END + b.start - now;
      if (left > lead || left <= lead - 10) continue;
      const time = `${hm(b.start)}–${hm(b.end)}`, when = left <= 180 ? left > 0 ? `${time}, in ${dur(left)}` : time : k ? `${k === 1 ? "Tomorrow" : fmt(day2, { weekday: "long" })}, ${time}` : time;
      out.push({ key: `${day2} ${b.id} ${b.start} ${lead}`, title: b.task.name.slice(0, 80), body: when, to: `#/calendar/${day2}/day` });
    }
  }
  return out;
}
var withTime = (x, b) => ({ name: x.name.length > 40 ? x.name.slice(0, 39) + "…" : x.name, time: b ? " " + hm(b.start) : "" });
var listed = (list, most = 3) => {
  const n = list.map((x) => `${x.day || ""}${x.name}${x.time || ""}`);
  return n.length > most ? `${n.slice(0, most - 1).join(", ")} and ${n.length - most + 1} more` : n.length > 1 ? `${n.slice(0, -1).join(", ")} and ${n.at(-1)}` : n[0];
};
var planned = (plans, d) => eventsOn(plans, d).filter((e) => !e.doneAt).sort((a, b) => isTimed(b) - isTimed(a) || a.start - b.start);
var count = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
function messages({ plans, logs, settings }, d = days_default.today(), now = nowMin()) {
  const w = wants(settings), out = [], all2 = days_default.tasksOn(plans, d), { covered, complete } = days_default.score(plans, logs, d), left = complete ? [] : open(plans, logs, d);
  const fresh = d.endsWith("-01") && !all2.length;
  const off = days_default.rests(plans)[d], ev = planned(plans, d);
  if (!off && at(w.morning, now)) {
    if (fresh) out.push({ key: `${d} morning`, title: "A new month", body: "Set your tasks to start recording.", to: "#/goals" });
    else if (left.length) out.push({ key: `${d} morning`, title: `${[count(left.length, "task"), ev.length && count(ev.length, "plan")].filter(Boolean).join(" and ")} today`, body: `${listed(left.map((t) => withTime(t, blockOf(plans, d, t.id))))}.${ev.length ? ` Planned: ${listed(ev.map((e) => withTime(e, isTimed(e) && e)))}.` : ""}`, to: "#/" });
  }
  if ((off || !left.length) && !fresh && ev.length && at(w.morning, now)) out.push({ key: `${d} morning`, title: `${count(ev.length, "plan")} today`, body: `${listed(ev.map((e) => withTime(e, isTimed(e) && e)))}.`, to: `#/calendar/${d}/day` });
  if (!off && at(w.evening, now)) {
    if (fresh) out.push({ key: `${d} evening`, title: "No tasks set this month", body: "Set them tonight to start recording.", to: "#/goals" });
    else if (left.length) out.push({ key: `${d} evening`, title: `${count(left.length - covered, "task")} left today`, body: `${covered ? "Still open: " : ""}${listed(left.map((t) => withTime(t)))}.${covered ? ` Plans cover ${covered} of them.` : ""}`, to: "#/", streak: true });
  }
  const [wd, wt] = w.week.split(" ");
  if (w.week && +wd === days_default.weekday(d) && at(wt, now)) {
    const from = +wd === 6 ? days_default.add(d, 1) : d, list = [];
    for (let x = from; list.length < 99 && x < days_default.add(from, 7 - days_default.weekday(from)); x = days_default.add(x, 1)) for (const e of planned(plans, x)) list.push({ ...withTime(e, isTimed(e) && e), day: fmt(x, { weekday: "short" }) + " " });
    if (list.length) out.push({ key: `${d} week`, title: `${count(list.length, "plan")} ${from === d ? "this" : "next"} week`, body: `${listed(list, 5)}.`, to: `#/calendar/${from}/week` });
  }
  return out.concat(soon({ plans, logs, settings }, d, now));
}
function withStreak(message, { plans, logs }) {
  const { streak, skips, repair } = days_default.evaluate(plans, logs);
  if (repair) {
    const more = Math.max(0, repair.need - repair.focus);
    return { ...message, body: `${message.body} Finish by midnight${more ? `, with ${more} more minutes of focus,` : ""} to repair your ${repair.streak}-day streak.` };
  }
  if (!streak) return message;
  const spare = days_default.SKIPS - (skips[days_default.today().slice(0, 7)] || 0), days = `${streak}-day streak`;
  return { ...message, body: `${message.body} ${spare > 0 ? `Finish by midnight to grow your ${days}.` : `No skips left, so your ${days} ends at midnight.`}` };
}

// sender/push.js
var S = crypto.subtle;
var EC = { name: "ECDSA", namedCurve: "P-256" };
var DH = { name: "ECDH", namedCurve: "P-256" };
var text = (s) => new TextEncoder().encode(s);
var b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
var raw = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
var join = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) {
    out.set(p, i);
    i += p.length;
  }
  return out;
};
async function hkdf(salt, secret, info, n) {
  const k = await S.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await S.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, n * 8));
}
async function newKeys() {
  const k = await S.generateKey(EC, true, ["sign", "verify"]);
  return { public: b64(await S.exportKey("raw", k.publicKey)), private: await S.exportKey("jwk", k.privateKey) };
}
async function encrypt(message, p256dh, auth, own, salt = crypto.getRandomValues(new Uint8Array(16))) {
  own ||= await S.generateKey(DH, true, ["deriveBits"]);
  const theirs = raw(p256dh), mine = new Uint8Array(await S.exportKey("raw", own.publicKey));
  const shared = new Uint8Array(await S.deriveBits({ name: "ECDH", public: await S.importKey("raw", theirs, DH, false, []) }, own.privateKey, 256));
  const secret = await hkdf(raw(auth), shared, join(text("WebPush: info\0"), theirs, mine), 32);
  const key2 = await S.importKey("raw", await hkdf(salt, secret, text("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
  const body = new Uint8Array(await S.encrypt({ name: "AES-GCM", iv: await hkdf(salt, secret, text("Content-Encoding: nonce\0"), 12) }, key2, join(text(message), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, mine.length]), mine, body);
}
async function sign(endpoint, keys, site, now = Date.now()) {
  const part = (o) => b64(text(JSON.stringify(o))), head = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1e3) + 12 * 3600, sub: site })}`;
  const key2 = await S.importKey("jwk", keys.private, EC, false, ["sign"]);
  return `vapid t=${head}.${b64(await S.sign({ name: "ECDSA", hash: "SHA-256" }, key2, text(head)))}, k=${keys.public}`;
}
async function send(device, message, keys, site, go = fetch) {
  const res = await go(device.endpoint, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(1e4), headers: { authorization: await sign(device.endpoint, keys, site), "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: "3600", urgency: "high" }, body: await encrypt(JSON.stringify(message), device.p256dh, device.auth) });
  return res.status;
}

// sender/remind.js
var split = (rows) => {
  const out = { plans: {}, logs: {}, settings: {} };
  for (const { id, data } of rows || []) {
    if (id === "settings") out.settings = data;
    else if (id.startsWith("plan-")) out.plans[id.slice(5)] = data;
    else if (id.startsWith("log-")) out.logs[id.slice(4)] = data;
  }
  return out;
};
var TEST = { title: "Reminders are working", body: "This is how they’ll look.", to: "#/settings" };
async function remind(secret, call2, go) {
  const p = { p_secret: secret };
  let { keys, site, people } = await call2("push_begin", p), sent = 0, failed = 0;
  if (!keys) {
    const k = await newKeys();
    keys = await call2("push_keys", { ...p, p_public: k.public, p_private: k.private });
  }
  for (const who of people) try {
    const reach = async (devices, message) => {
      const { title, body, to, key: key2 } = message;
      await Promise.all(devices.map(async (d) => {
        let status = 0;
        try {
          status = await send(d, { title, body, to, tag: key2 || "test" }, keys, site, go);
        } catch {
        }
        if (status >= 200 && status < 300) sent++;
        else {
          failed++;
          console.warn("push refused", status);
        }
        await call2("push_result", { ...p, p_device: d.id, p_status: status });
      }));
    };
    const tests = who.devices.filter((d) => d.test);
    if (tests.length) await reach(tests, TEST);
    for (let m of messages(split(who.rows))) {
      if (!await call2("push_claim", { ...p, p_user: who.user_id, p_key: m.key })) continue;
      if (m.streak) m = withStreak(m, split(await call2("push_history", { ...p, p_user: who.user_id })));
      await reach(who.devices, m);
    }
  } catch (e) {
    failed++;
    console.error("one person skipped", e?.message);
  }
  return { sent, failed };
}

// sender/index.js
var env = (k) => Deno.env.get(k) || "";
var url = env("SUPABASE_URL");
var key = env("SUPABASE_SERVICE_ROLE_KEY");
try {
  key = JSON.parse(env("SUPABASE_SECRET_KEYS")).default || key;
} catch {
}
var call = async (name, body) => {
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, { method: "POST", headers: { apikey: key, "content-type": "application/json", ...key.startsWith("sb_") ? {} : { authorization: `Bearer ${key}` } }, body: JSON.stringify(body) });
  if (!res.ok) throw Object.assign(Error(`${name} ${res.status}`), { status: res.status });
  return res.status === 204 ? null : res.json();
};
Deno.serve(async (req) => {
  const secret = req.headers.get("x-reminder-secret");
  if (req.method !== "POST" || !secret) return new Response("Not allowed", { status: 403 });
  try {
    return Response.json(await remind(secret, call));
  } catch (e) {
    console.error(e?.message);
    return new Response("Not done", { status: e?.status === 403 ? 403 : 500 });
  }
});
