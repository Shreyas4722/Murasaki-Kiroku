/* The daily progress ring: a lacquered desk dial. One segment per task lights when the task is done; the face counts them. */
import { useEffect, useRef } from 'react';
import loadThree from '#three';
import { LOOKS, useLook } from './looks.js';

const TAU = Math.PI * 2, GAP = .11;
const arcs = marks => { const n = marks.length, w = TAU / n; return marks.map((m, i) => ({ m, a: Math.PI / 2 - i * w - GAP / 2, len: n > 1 ? w - GAP : TAU - .001 })); };
const hex = n => '#' + n.toString(16).padStart(6, '0');
const face2 = marks => { const n = marks.filter(m => m !== 'none').length; return n ? [`${marks.filter(m => m === 'done').length}/${n}`, 'done today'] : ['0', 'tasks set']; };

// Still picture: shown until the 3D is ready, and kept without WebGL or with reduced motion.
function Still({ marks, look }) {
  const [body, , lit, metal] = LOOKS[look].dial.map(hex), [count, word] = face2(marks), TINT = { done: lit, on: metal, off: '#3b3547' };
  const pt = (t, r) => `${320 + r * Math.cos(t)} ${300 - r * Math.sin(t)}`;
  return (
    <svg viewBox="0 0 640 640" aria-hidden="true">
      <defs><radialGradient id="lacq" cx=".32" cy=".22" r=".95"><stop offset="0" stopColor={metal} stopOpacity=".55" /><stop offset=".45" stopColor={body} /><stop offset="1" stopColor={body} /></radialGradient></defs>
      <ellipse cx="320" cy="582" rx="270" ry="44" fill={body} opacity=".6" /><ellipse cx="320" cy="560" rx="270" ry="44" fill={body} />
      <circle cx="320" cy="300" r="262" fill="url(#lacq)" stroke={metal} strokeWidth="5" /><circle cx="320" cy="300" r="172" fill="#130e18" />
      {arcs(marks).map(({ m, a, len }, i) => <path key={i} d={`M${pt(a, 212)}A212 212 0 ${len > Math.PI ? 1 : 0} 1 ${pt(a - len, 212)}`} fill="none" stroke={TINT[m]} strokeWidth="26" strokeLinecap="round" />)}
      <text x="320" y="340" textAnchor="middle" fill="#faf5f7" fontSize="130" fontWeight="700" letterSpacing="-6">{count}</text>
      <text x="320" y="392" textAnchor="middle" fill="#d9c6cf" fontSize="26">{word}</text>
    </svg>
  );
}

function build(T, host, hero, [BODY, RIM, LIT, METAL]) {
  const gl = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  let ratio = Math.min(devicePixelRatio, 2); gl.setPixelRatio(ratio); gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.15;
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.domElement.setAttribute('aria-hidden', 'true'); host.append(gl.domElement);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, 2, 40), set = new T.Group(), dial = new T.Group(); scene.add(set); set.add(dial);

  // Studio softboxes, seen only as reflections: a long white strip, a raspberry wall, a dim rose kick from below.
  const studio = new T.Scene(); studio.background = new T.Color(0x0b0508);
  for (const [x, y, z, w, h, c, k] of [[-4, 5, 5, 1.2, 8, 0xfff1f5, 9], [6, 1, -1, 5, 6, RIM, 5], [-6, -2, 0, 3, 5, BODY, 2.4], [1, 7, 2, 7, 1.4, 0xffe3ec, 5]]) {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m);
  }
  const pm = new T.PMREMGenerator(gl); scene.environment = pm.fromScene(studio, .035).texture; pm.dispose();

  const mesh = (g, m, p, cast = true) => { const o = new T.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; p.add(o); return o; };
  const lacquer = new T.MeshPhysicalMaterial({ color: BODY, roughness: .32, metalness: .25, clearcoat: 1, clearcoatRoughness: .06 });
  const metal = new T.MeshStandardMaterial({ color: METAL, roughness: .16, metalness: 1 });
  const matte = new T.MeshStandardMaterial({ color: 0x150a10, roughness: .6, metalness: .1 });
  // body: a rounded puck turned to face the camera
  const prof = [[0, -.42], [1.5, -.42], [1.68, -.36], [1.79, -.2], [1.82, 0], [1.79, .18], [1.7, .3], [1.6, .34], [0, .34]].map(([x, y]) => new T.Vector2(x, y));
  mesh(new T.LatheGeometry(new T.SplineCurve(prof.slice(1, 8)).getPoints(40), 128), lacquer, dial).rotation.x = Math.PI / 2;
  mesh(new T.CircleGeometry(1.64, 96), lacquer, dial).position.z = .335;
  const bezel = mesh(new T.TorusGeometry(1.7, .035, 20, 160), metal, dial), inner = mesh(new T.TorusGeometry(1.14, .022, 16, 128), metal, dial), plate = mesh(new T.CircleGeometry(1.13, 96), matte, dial);
  const crown = mesh(new T.CylinderGeometry(.17, .17, .3, 40), metal, dial); crown.position.set(1.93, .0, 0); crown.rotation.z = Math.PI / 2;
  dial.rotation.x = -.1; dial.position.y = .35;
  // plinth
  const base = mesh(new T.CylinderGeometry(2.35, 2.35, .7, 128), new T.MeshPhysicalMaterial({ color: new T.Color(BODY).multiplyScalar(.6), roughness: .38, clearcoat: .8, clearcoatRoughness: .2 }), set); base.position.set(0, -1.82, 0);
  const lip = mesh(new T.TorusGeometry(2.35, .02, 12, 160), metal, set); lip.rotation.x = Math.PI / 2; lip.position.y = -1.47;

  // key from upper left, hard raspberry rim from behind right, soft rose fill
  const key = new T.SpotLight(0xffeef3, 150, 0, .42, .75); key.position.set(-4.5, 5.5, 6); key.castShadow = true; key.shadow.mapSize.set(512, 512); key.shadow.bias = -.0006; key.shadow.radius = 6; key.shadow.camera.near = 3; key.shadow.camera.far = 16;
  const rim = new T.SpotLight(RIM, 260, 0, .6, .6); rim.position.set(5, 3, -3.5);
  const fill = new T.PointLight(METAL, 9); fill.position.set(-3, -1, 3.5);
  const glow = new T.PointLight(LIT, 0, 5); glow.position.set(0, 0, 1.3); dial.add(glow); scene.add(key, rim, fill);

  const cv = document.createElement('canvas'); cv.width = cv.height = 512; const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
  const face = new T.Mesh(new T.PlaneGeometry(2.1, 2.1), new T.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false })); face.position.z = .36; dial.add(face);
  let ring = [], raf = 0, seen = true, dirty = true, t0 = performance.now(), frames = 0, last = 0, slow = 0;
  const mouse = { x: 0, y: 0 }, now = { x: 0, y: 0, s: 0 };

  function data(marks) {
    const g = cv.getContext('2d'); g.clearRect(0, 0, 512, 512); g.textAlign = 'center';
    const [count, word] = face2(marks); g.fillStyle = '#faf7ff'; g.font = '700 190px Figtree,sans-serif'; g.fillText(count, 256, 306);
    g.fillStyle = '#d6cde2'; g.font = '500 42px Figtree,sans-serif'; g.fillText(word, 256, 384); tex.needsUpdate = true;
    for (const o of ring) { dial.remove(o); o.geometry.dispose(); o.material.dispose(); }
    ring = arcs(marks).map(({ m, a, len }) => {
      const lit = m === 'done', o = mesh(new T.TorusGeometry(1.4, .085, 20, 64, len), new T.MeshPhysicalMaterial({ color: lit ? LIT : m === 'on' ? METAL : 0x1d1826, emissive: lit ? LIT : METAL, emissiveIntensity: lit ? 1.7 : m === 'on' ? .55 : 0, roughness: .22, clearcoat: 1 }), dial);
      o.position.z = .36; o.rotation.z = a - len; return o;
    });
    glow.intensity = 5 * marks.filter(m => m === 'done').length / marks.length; dirty = true; wake();
  }
  function frame(t) {
    raf = 0; if (!seen || document.hidden) return;
    const intro = Math.min(1, (t - t0) / 1800), e = 1 - (1 - intro) ** 3, target = { x: mouse.x, y: mouse.y, s: Math.min(1, scrollY / hero.offsetHeight) };
    let moving = intro < 1;
    // slow graphics: step the resolution down, never below 0.75
    const gap = t - last; last = t; if (gap < 200) slow = gap > 26 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 10 && ratio > .75) { ratio = Math.max(.75, ratio * .8); slow = 0; gl.setPixelRatio(ratio); }
    for (const k in now) { const d = target[k] - now[k]; if (Math.abs(d) > .0008) { now[k] += d * .1; moving = true; } }
    if (!moving && !dirty) return; dirty = false;
    // the light sweeps in, then follows the pointer a little
    key.position.set(-9 + 4.5 * e + now.x * 3, 5.5 - now.y * 2, 6); key.intensity = 150 * e; rim.intensity = 260 * (.25 + .75 * e);
    set.rotation.y = -.42 + (1 - e) * -.5 + now.x * .28 + now.s * .9; set.rotation.x = .1 + now.y * .1 + now.s * .22;
    // leaving the first screen pulls the dial apart into its layers; scrolling back closes it
    const o = Math.min(1, now.s * 1.5); bezel.position.z = .3 + o * .35; for (const r of ring) r.position.z = .36 + o * .8;
    plate.position.z = .345 + o * 1.25; inner.position.z = .35 + o * 1.25; face.position.z = .36 + o * 1.4;
    gl.render(scene, cam); frames++; host.classList.add('ready');
    if (moving) wake();
  }
  const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const size = () => {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    gl.setSize(w, h, false); cam.aspect = w / h; const f = 2 * Math.tan(12 * Math.PI / 180);
    // On phones the whole base is in view. On wider screens it runs off the bottom of the hero.
    const whole = innerWidth <= 700; cam.position.set(0, .5, Math.max((whole ? 5.7 : 4.9) / f, 5.3 / (f * cam.aspect))); cam.lookAt(0, whole ? -.36 : -.12, 0); cam.updateProjectionMatrix(); dirty = true; wake();
  };
  const ro = new ResizeObserver(size); ro.observe(host);
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; dirty = true; wake(); }); io.observe(hero);
  const move = e => { mouse.x = e.clientX / innerWidth - .5; mouse.y = e.clientY / innerHeight - .5; wake(); };
  if (matchMedia('(hover: hover)').matches) hero.addEventListener('pointermove', move, { passive: true });
  addEventListener('scroll', wake, { passive: true }); size();
  window.dialFrames = () => frames;
  return { data, stop() { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); removeEventListener('scroll', wake); hero.removeEventListener('pointermove', move); gl.dispose(); gl.domElement.remove(); host.classList.remove('ready'); } };
}

export default function Dial({ marks }) {
  const host = useRef(null), view = useRef(null), latest = useRef(null), sig = marks.join(), look = useLook();
  latest.current = [marks];
  useEffect(() => {
    let dead = false; const calm = matchMedia('(prefers-reduced-motion: reduce)');
    if (calm.matches || !document.createElement('canvas').getContext('webgl2')) return;
    const lib = loadThree(); lib.catch(() => {});
    const wait = setTimeout(async () => { // after the headline has played
      try {
        const T = await lib; await document.fonts.ready; if (dead) return;
        view.current = build(T, host.current, host.current.closest('.hero'), LOOKS[look].dial); view.current.data(...latest.current);
      } catch { /* the still picture stays */ }
    }, 1700);
    return () => { dead = true; clearTimeout(wait); view.current?.stop(); view.current = null; };
  }, []);
  useEffect(() => { view.current?.data(...latest.current); }, [sig]);
  const done = marks.filter(m => m === 'done').length;
  return <div className="dial" ref={host} data-depth="-.06" role="img" aria-label={`Daily progress ring: ${done} of ${marks.filter(m => m !== 'none').length} tasks done`}><Still marks={marks} look={look} /></div>;
}
