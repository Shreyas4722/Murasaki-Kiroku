/* Web Push: signs each request (RFC 8292) and encrypts the message (RFC 8291), so Apple, Google and Mozilla can't read it. */
const S = crypto.subtle, EC = { name: 'ECDSA', namedCurve: 'P-256' }, DH = { name: 'ECDH', namedCurve: 'P-256' }, text = s => new TextEncoder().encode(s);
export const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const raw = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out; };
async function hkdf(salt, secret, info, n) { const k = await S.importKey('raw', secret, 'HKDF', false, ['deriveBits']); return new Uint8Array(await S.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, n * 8)); }

export async function newKeys() {
  const k = await S.generateKey(EC, true, ['sign', 'verify']);
  return { public: b64(await S.exportKey('raw', k.publicKey)), private: await S.exportKey('jwk', k.privateKey) };
}
// own and salt are only passed in by the test, to match the example in the standard.
export async function encrypt(message, p256dh, auth, own, salt = crypto.getRandomValues(new Uint8Array(16))) {
  own ||= await S.generateKey(DH, true, ['deriveBits']);
  const theirs = raw(p256dh), mine = new Uint8Array(await S.exportKey('raw', own.publicKey));
  const shared = new Uint8Array(await S.deriveBits({ name: 'ECDH', public: await S.importKey('raw', theirs, DH, false, []) }, own.privateKey, 256));
  const secret = await hkdf(raw(auth), shared, join(text('WebPush: info\0'), theirs, mine), 32);
  const key = await S.importKey('raw', await hkdf(salt, secret, text('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const body = new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv: await hkdf(salt, secret, text('Content-Encoding: nonce\0'), 12) }, key, join(text(message), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, mine.length]), mine, body);
}
export async function sign(endpoint, keys, site, now = Date.now()) {
  const part = o => b64(text(JSON.stringify(o))), head = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: site })}`;
  const key = await S.importKey('jwk', keys.private, EC, false, ['sign']);
  return `vapid t=${head}.${b64(await S.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text(head)))}, k=${keys.public}`;
}
export async function send(device, message, keys, site, go = fetch) {
  const res = await go(device.endpoint, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000), headers: { authorization: await sign(device.endpoint, keys, site), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '3600', urgency: 'high' }, body: await encrypt(JSON.stringify(message), device.p256dh, device.auth) });
  return res.status;
}
