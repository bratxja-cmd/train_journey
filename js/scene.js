// Parallax background + falling snow.
(function () {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const layers = [...document.querySelectorAll('.layer[data-depth]')];
  const canvas = document.getElementById('snow');
  const ctx = canvas.getContext('2d');

  // pointer target (-1..1) and eased current value
  let tx = 0, ty = 0, cx = 0, cy = 0;
  if (!reduced) {
    addEventListener('pointermove', e => {
      tx = e.clientX / innerWidth * 2 - 1;
      ty = e.clientY / innerHeight * 2 - 1;
    }, { passive: true });
    addEventListener('deviceorientation', e => {
      if (e.gamma == null) return;
      tx = Math.max(-1, Math.min(1, e.gamma / 25));
      ty = Math.max(-1, Math.min(1, (e.beta - 45) / 25));
    }, { passive: true });
  }

  let W, H, dpr, flakes = [];
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.min(380, Math.round(W * H / (reduced ? 16000 : 5200)));
    flakes = Array.from({ length: n }, () => makeFlake(true));
  }
  function makeFlake(anywhere) {
    const z = Math.pow(Math.random(), 1.8); // most flakes far away
    return {
      x: Math.random() * W, y: anywhere ? Math.random() * H : -10,
      z, r: .5 + z * 2.6,
      vy: 18 + z * 70, phase: Math.random() * 6.28, sway: 6 + z * 18,
      a: .25 + z * .6,
    };
  }

  let last = performance.now(), wind = 0;
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    cx += (tx - cx) * .04; cy += (ty - cy) * .04;
    for (const l of layers) {
      const d = +l.dataset.depth;
      l.style.transform = `translate3d(${-cx * 22 * d}px, ${-cy * 10 * d}px, 0)`;
    }
    wind = Math.sin(now / 9000) * 14;
    ctx.clearRect(0, 0, W, H);
    for (const f of flakes) {
      f.y += f.vy * dt;
      f.phase += dt * (.6 + f.z);
      f.x += (wind * (.4 + f.z)) * dt;
      if (f.y > H + 10) Object.assign(f, makeFlake(false));
      if (f.x > W + 10) f.x = -10; else if (f.x < -10) f.x = W + 10;
      const px = f.x + Math.sin(f.phase) * f.sway - cx * 40 * f.z;
      const py = f.y - cy * 14 * f.z;
      ctx.globalAlpha = f.a;
      ctx.fillStyle = f.z > .75 ? 'rgba(220,232,250,.55)' : '#e4ecf8';
      ctx.beginPath(); ctx.arc(px, py, f.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (!reduced) requestAnimationFrame(frame);
  }

  addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);
})();
