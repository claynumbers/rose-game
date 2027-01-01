// Touch controls: floating virtual joystick (left half), drag-to-look + pinch-zoom on the canvas (handled in game.js),
// and tap buttons for interact / run / emotes / menu. Shown on touch devices (or after the first touch).
export function createTouch({ onE, onT, onMenu }) {
  const S = { active: false, x: 0, y: 0, run: false, visible: false };
  const root = document.createElement('div'); root.id = 'touch'; root.className = 'hidden';
  root.innerHTML = '<div id="joy-zone"></div><div id="joy"><i id="joy-knob"></i></div>' +
    '<div id="tbtns"><button id="tb-menu" aria-label="Menu">☰</button><button id="tb-t" aria-label="Emotes">💃</button><button id="tb-run" aria-label="Run">🏃</button><button id="tb-e" aria-label="Interact">E</button></div>';
  document.body.appendChild(root);
  const zone = root.querySelector('#joy-zone'), joy = root.querySelector('#joy'), knob = root.querySelector('#joy-knob');
  let pid = null, ox = 0, oy = 0; const RAD = 56;
  zone.addEventListener('pointerdown', e => { if (pid !== null) return; pid = e.pointerId; zone.setPointerCapture(pid); ox = e.clientX; oy = e.clientY;
    joy.style.left = ox + 'px'; joy.style.top = oy + 'px'; joy.classList.add('on'); S.active = true; S.x = S.y = 0; knob.style.transform = ''; e.preventDefault(); });
  zone.addEventListener('pointermove', e => { if (e.pointerId !== pid) return; let dx = e.clientX - ox, dy = e.clientY - oy; const l = Math.hypot(dx, dy); if (l > RAD) { dx *= RAD / l; dy *= RAD / l; }
    knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; const m = Math.min(1, l / RAD); const dead = m < 0.12;
    S.x = dead ? 0 : dx / RAD; S.y = dead ? 0 : -dy / RAD; e.preventDefault(); });
  const end = e => { if (e.pointerId !== pid) return; pid = null; S.active = false; S.x = S.y = 0; joy.classList.remove('on'); knob.style.transform = ''; };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end); zone.addEventListener('lostpointercapture', end);
  const tap = (id, fn) => { const b = root.querySelector(id); b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); fn(b); }); };
  tap('#tb-e', () => onE()); tap('#tb-t', () => onT()); tap('#tb-menu', () => onMenu());
  tap('#tb-run', b => { S.run = !S.run; b.classList.toggle('on', S.run); });
  S.show = on => { S.visible = on; root.classList.toggle('hidden', !on); document.body.classList.toggle('touchui', on); };
  S.setPlaying = on => { root.classList.toggle('playing', on); if (!on && pid !== null) { if (zone.hasPointerCapture(pid)) zone.releasePointerCapture(pid); end({pointerId:pid}); } };
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  if (coarse || (navigator.maxTouchPoints || 0) > 0 && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) S.show(true);
  addEventListener('touchstart', () => { if (!S.visible) S.show(true); }, { passive: true, once: true });
  return S;
}
