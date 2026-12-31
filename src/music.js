/* YouTube links: which are safe to play, and how to ask YouTube's own player for them. No page code here. */
const HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'www.youtube-nocookie.com'], VID = /^[\w-]{11}$/, LIST = /^(PL|OLAK5uy_|UU|FL)[\w-]{8,80}$/;
export const PLAYER = 'https://www.youtube-nocookie.com';

// { vid, list } from anything YouTube's Share and address bar give, or null. Only the ids are kept, never the address itself.
export function parseLink(text) {
  let u; const raw = String(text).trim(); try { u = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !HOSTS.includes(u.hostname.toLowerCase())) return null;
  const [a, b] = u.pathname.split('/').filter(Boolean), q = u.searchParams, list = LIST.test(q.get('list') || '') ? q.get('list') : null;
  const id = u.hostname.toLowerCase() === 'youtu.be' ? a : ['shorts', 'live', 'embed', 'v'].includes(a) ? b : q.get('v'), vid = VID.test(id || '') && id !== 'videoseries' ? id : null;
  return vid || list ? { vid, list } : null;
}
export const same = (a, b) => a.list || b.list ? a.list === b.list : a.vid === b.vid;
export const kindOf = x => x.list ? 'Playlist' : 'Video';
export const pageOf = x => x.list ? `https://www.youtube.com/playlist?list=${x.list}` : `https://www.youtube.com/watch?v=${x.vid}`;
export function playerUrl({ vid, list }, origin) {
  if ((vid && !VID.test(vid)) || (list && !LIST.test(list)) || (!vid && !list)) return null;
  const q = new URLSearchParams({ enablejsapi: 1, autoplay: 1, loop: 1, playsinline: 1, rel: 0, ...(list ? { list } : { playlist: vid }), ...(/^https?:/.test(origin || '') && { origin }) });
  return `${PLAYER}/embed/${vid || 'videoseries'}?${q}`;
}
export const trouble = code => [101, 150].includes(code) ? 'YouTube won’t play this video on other websites. Its owner may not allow it, or it may be gone. Try another link.' : code === 100 ? 'This video was removed or is private. Try another link.' : code === 2 ? 'YouTube doesn’t recognise this link. Check it and add it again.' : 'YouTube couldn’t play this here. Try another link.';
export const linksOf = settings => Object.entries(settings.music?.links || {}).filter(([, l]) => !l.gone && (l.vid || l.list)).map(([id, l]) => ({ ...l, id })).sort((a, b) => a.at - b.at);
