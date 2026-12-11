// Small touches shared by both pages: the logo's signal, the night note, train horns, and the idle screen.
(function () {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NK = window.NK = window.NK || {};

  // ---------- the logo's red signal turns green for a moment: "departure allowed" ----------
  document.querySelectorAll('.sig-dot').forEach(dot => {
    dot.title = 'Сигнал';
    dot.addEventListener('click', ev => {
      ev.preventDefault(); ev.stopPropagation();
      if (dot.classList.contains('go')) return;
      dot.classList.add('go');
      const note = document.createElement('span');
      note.className = 'sig-note'; note.textContent = 'Відправлення дозволено';
      dot.parentElement.append(note);
      setTimeout(() => { dot.classList.remove('go'); note.remove(); }, 1400);
    });
  });

  // ---------- after 2:00 and before 5:00 local time ----------
  const h = new Date().getHours();
  const bar = document.querySelector('.topbar');
  if (bar && h >= 2 && h < 5) {
    const n = document.createElement('span');
    n.className = 'night-note';
    n.textContent = 'Ви теж не спите? Ваш потяг, мабуть, теж ще в дорозі.';
    bar.querySelector('.brand').after(n);
  }

  // ---------- sound: off by default, one toggle, remembered ----------
  let ctx = null;
  // storage may be blocked or unavailable: then the sound simply stays off
  NK.soundOn = () => { try { return localStorage.getItem('nk-sound') === '1'; } catch (e) { return false; } };
  NK.setSound = on => { try { localStorage.setItem('nk-sound', on ? '1' : '0'); } catch (e) { /* not saved */ } };
  // synthesised horns, no audio files: two-tone electric horn, low diesel-like horn, steam whistle
  NK.horn = function (model) {
    if (!NK.soundOn()) return;
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const t = ctx.currentTime;
    const spec = {
      intercity: { f: [440, 554], type: 'square', dur: .9, cut: 1600, gain: .07 },
      classic: { f: [277, 349], type: 'sawtooth', dur: 1.3, cut: 900, gain: .09 },
      steam: { f: [740, 880, 1110], type: 'sine', dur: 1.4, cut: 4000, gain: .06, breath: true },
    }[model] || {};
    const out = ctx.createGain(); out.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = spec.cut;
    out.connect(lp).connect(ctx.destination);
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(spec.gain, t + .06);
    out.gain.setValueAtTime(spec.gain, t + spec.dur - .25);
    out.gain.linearRampToValueAtTime(0, t + spec.dur);
    spec.f.forEach(f => {
      const o = ctx.createOscillator(); o.type = spec.type; o.frequency.value = f;
      o.frequency.setValueAtTime(f * .97, t); o.frequency.linearRampToValueAtTime(f, t + .12);
      o.connect(out); o.start(t); o.stop(t + spec.dur + .05);
    });
    if (spec.breath) { // a bit of hiss for the steam whistle
      const len = ctx.sampleRate * spec.dur, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * .25;
      const src = ctx.createBufferSource(); src.buffer = buf;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2500;
      src.connect(bp).connect(out); src.start(t);
    }
  };

  // ---------- idle: after a while without input the whole page becomes a train standing in the snow ----------
  const IDLE_MS = 60000;
  let timer, layer, snowRaf;
  function showIdle() {
    if (layer || !window.TRAIN_MODELS) return;
    const key = NK.model || Object.keys(TRAIN_MODELS)[0];
    layer = document.createElement('div');
    layer.className = 'idle';
    layer.innerHTML = `<canvas></canvas><div class="idle-platform"></div>
      <div class="idle-train">${TRAIN_MODELS[key].svg}</div>
      <p class="idle-note">Потяг стоїть. Затримка триває…<span>рухніть мишею, щоб повернутися</span></p>`;
    document.body.append(layer);
    // windows light up one by one
    const wins = [...layer.querySelectorAll('.win')];
    wins.forEach((w, i) => { w.style.animationDelay = `${1.2 + i * .35 + Math.random() * .3}s`; });
    requestAnimationFrame(() => layer.classList.add('on'));
    if (!reduced) idleSnow(layer.querySelector('canvas'));
  }
  function hideIdle() {
    if (!layer) return;
    cancelAnimationFrame(snowRaf);
    const l = layer; layer = null;
    l.classList.remove('on'); setTimeout(() => l.remove(), 500);
  }
  function idleSnow(c) {
    const g = c.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 2);
    const W = c.width = innerWidth * dpr, H = c.height = innerHeight * dpr;
    const fl = Array.from({ length: 260 }, () => ({ x: Math.random() * W, y: Math.random() * H, z: Math.random() }));
    (function f() {
      g.clearRect(0, 0, W, H); g.fillStyle = '#e4ecf8';
      for (const p of fl) {
        p.y += (0.4 + p.z * 1.6) * dpr; p.x += Math.sin((p.y + p.z * 400) / 60) * .3 * dpr;
        if (p.y > H) { p.y = -4; p.x = Math.random() * W; }
        g.globalAlpha = .25 + p.z * .6; g.beginPath(); g.arc(p.x, p.y, (.6 + p.z * 2.2) * dpr, 0, 6.283); g.fill();
      }
      snowRaf = requestAnimationFrame(f);
    })();
  }
  function poke() {
    hideIdle();
    clearTimeout(timer); timer = setTimeout(showIdle, IDLE_MS);
  }
  if (document.body.classList.contains('train')) {
    ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(e => addEventListener(e, poke, { passive: true, capture: true }));
    poke();
  }
})();
