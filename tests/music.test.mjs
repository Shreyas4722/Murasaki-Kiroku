import test from 'node:test';
import assert from 'node:assert/strict';
import { kindOf, linksOf, parseLink, playerUrl, same } from '../src/music.js';
import { SOUNDS } from '../src/sound.js';

const V = 'PR0QtKwPGsw', L = 'PLdpVRCjCmPVsabcdefgh';
test('every kind of YouTube link is understood', () => {
  for (const u of [`https://youtu.be/${V}`, `https://youtu.be/${V}?si=abc&t=30`, `youtu.be/${V}`, ` https://www.youtube.com/watch?v=${V}&t=10s `, `https://m.youtube.com/watch?v=${V}`, `https://music.youtube.com/watch?v=${V}`, `https://www.youtube.com/shorts/${V}`, `https://youtube.com/live/${V}?feature=share`, `https://www.youtube.com/embed/${V}`]) assert.deepEqual(parseLink(u), { vid: V, list: null }, u);
  assert.deepEqual(parseLink(`https://www.youtube.com/playlist?list=${L}`), { vid: null, list: L }); assert.deepEqual(parseLink(`https://www.youtube.com/watch?v=${V}&list=${L}&index=2`), { vid: V, list: L });
  assert.deepEqual(parseLink(`https://www.youtube.com/watch?v=${V}&list=RDPR0QtKwPGsw`), { vid: V, list: null }); // a mix is personal, so only its video plays
});
test('anything else is refused', () => { for (const u of ['', 'hello', 'https://example.com/watch?v=' + V, 'https://youtube.com.evil.com/watch?v=' + V, 'javascript:alert(1)', `https://evil.com/?u=youtu.be/${V}`, 'https://youtu.be/short', 'https://www.youtube.com/@JapanIRemember', `https://user@evil.com/youtu.be/${V}`, 'https://youtu.be/"><script>x']) assert.equal(parseLink(u), null, u); });
test('the player address holds only checked ids', () => {
  const u = new URL(playerUrl({ vid: V }, 'https://a.github.io')); assert.equal(u.origin + u.pathname, 'https://www.youtube-nocookie.com/embed/' + V); assert.equal(u.searchParams.get('playlist'), V); assert.equal(u.searchParams.get('origin'), 'https://a.github.io');
  assert.match(playerUrl({ list: L }, 'null'), /embed\/videoseries\?/); assert.equal(playerUrl({ vid: '"><script>' }), null); assert.equal(playerUrl({}), null);
});
test('saved links keep their order and leave out removed ones', () => {
  const l = linksOf({ music: { links: { b: { vid: V, at: 2 }, a: { list: L, at: 1 }, c: { vid: V, at: 0, gone: true } } } }); assert.deepEqual(l.map(x => [x.id, kindOf(x)]), [['a', 'Playlist'], ['b', 'Video']]); assert.deepEqual(linksOf({}), []);
  assert.ok(same({ vid: V }, { vid: V, list: null })); assert.ok(!same({ vid: V, list: L }, { vid: V }));
});
test('there are five built-in sounds', () => assert.equal(Object.keys(SOUNDS).length, 5));
