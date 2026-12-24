/* مكافأة الحفظ: مشهد قصير وصوت خفيف لكل ثيم. الرسم على canvas والصوت مولّد في المتصفح، دون ملفات خارجية. */
const Reward = (() => {
  const R = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0], TAU = Math.PI * 2;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

  /* ---------- الصوت ---------- */
  const noise = ctx => {
    const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  };
  const chain = (...n) => { n.reduce((a, b) => (a.connect(b), b)); return n[0]; };
  const filter = (ctx, type, f, q = 1) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
  const env = (ctx, t, peak, attack, len) => {
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len); return g;
  };
  const side = (ctx, x) => { if (!ctx.createStereoPanner) return ctx.createGain(); const p = ctx.createStereoPanner(); p.pan.value = x; return p; };
  const tone = (ctx, out, t, f, peak, len, pan = 0) => {
    const o = ctx.createOscillator(); o.frequency.value = f; chain(o, env(ctx, t, peak, .008, len), side(ctx, pan), out); o.start(t); o.stop(t + len + .05);
  };
  const Sound = {
    drop(ctx, out, t) {                                      // هفيف قماش خفيف مع نزول الستارة
      const n = ctx.createBufferSource(), f = filter(ctx, 'bandpass', 900, .7), g = ctx.createGain(); n.buffer = noise(ctx);
      f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(260, t + .5);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.09, t + .22); g.gain.linearRampToValueAtTime(0, t + .6); chain(n, f, g, out); n.start(t); n.stop(t + .65);
    },
    classic(ctx, out, t) {                                   // فحيح ناعم مع طقطقات متفرقة
      const b = noise(ctx), hiss = ctx.createBufferSource(), g = ctx.createGain(); hiss.buffer = b; hiss.loop = true;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05, t + .35);
      for (let s = .4; s < 2.7; s += .07) g.gain.linearRampToValueAtTime(R(.03, .06), t + s);
      g.gain.linearRampToValueAtTime(0, t + 3.7);
      chain(hiss, filter(ctx, 'highpass', 3800), filter(ctx, 'lowpass', 9500), g, out); hiss.start(t); hiss.stop(t + 3.8);
      for (let i = 0; i < 60; i++) {
        const at = t + .15 + Math.pow(Math.random(), 1.2) * 3, c = ctx.createBufferSource(); c.buffer = b;
        chain(c, filter(ctx, 'bandpass', R(1800, 5200), 2.5), env(ctx, at, R(.05, .22), .001, R(.012, .035)), side(ctx, R(-.5, .5)), out);
        c.start(at, Math.random() * .9); c.stop(at + .06);
      }
    },
    soft(ctx, out, t) {                                      // نغمات صندوق موسيقى تنزل مع الزهور
      const wet = ctx.createDelay(1), fb = ctx.createGain(), bus = ctx.createGain(); wet.delayTime.value = .27; fb.gain.value = .32;
      bus.connect(out); bus.connect(wet); wet.connect(fb); fb.connect(wet); fb.connect(out);
      [1318.5, 1108.7, 987.8, 830.6, 987.8, 740, 659.3].forEach((f, i) => {
        const at = t + .15 + i * .4 + R(0, .04), p = Math.sin(i * 1.7) * .4;
        tone(ctx, bus, at, f, .07, 1.5, p); tone(ctx, bus, at, f * 2, .016, .7, p); tone(ctx, bus, at, f * 3.01, .006, .3, p);
      });
      tone(ctx, bus, t + 2.95, 329.6, .05, 1.8);
    },
    pop(ctx, out, t, size, pan) {                            // نغمة قصيرة تصعد بسرعة: الأكبر أعمق
      const f = 820 - size * 480, o = ctx.createOscillator(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.4, t + .055);
      chain(o, env(ctx, t, .13 + size * .08, .003, .1), side(ctx, pan), out); o.start(t); o.stop(t + .12);
    }
  };

  /* ---------- الرسم ---------- */
  const lamps = {};                                          // وهج جاهز لكل لون، يُرسم مرة واحدة
  const glow = (c, x, y, r, color, a) => {
    const lamp = lamps[color] ||= (() => {
      const cv = document.createElement('canvas'), k = cv.getContext('2d'), g = k.createRadialGradient(64, 64, 0, 64, 64, 64); cv.width = cv.height = 128;
      g.addColorStop(0, color); g.addColorStop(1, color + '00'); k.fillStyle = g; k.fillRect(0, 0, 128, 128); return cv;
    })();
    c.globalAlpha = a; c.drawImage(lamp, x - r, y - r, r * 2, r * 2);
  };

  function sparks(W, H) {                                    // شرر كبير يطلع في أماكن عشوائية حتى يملأ الشاشة
    const n = Math.round(clamp(W * H / 9000, 28, 60)), S = clamp(Math.min(W, H) / 390, .85, 1.5), list = [], fires = [], hot = ['#fffbe6', '#ffe9ad', '#ffd069', '#f3a93b'];
    for (let i = 0; i < n; i++) {                            // من عدة نقاط عشوائية نختار الأبعد عن آخر الشرر، فلا يتكدس في مكان واحد
      const near = fires.slice(-9), far = q => Math.min(1e9, ...near.map(p => Math.hypot(p.x - q.x, p.y - q.y)));
      const spot = Array.from({ length: 7 }, () => ({ x: R(.04, .96) * W, y: R(.04, .96) * H })).sort((a, b) => far(b) - far(a))[0], size = Math.pow(Math.random(), 1.2);
      fires.push({ ...spot, r: (58 + size * 88) * S, at: i < 4 ? i * .07 : .2 + (i - 4) / (n - 4) * 2.5 + R(-.05, .05), life: R(.85, 1.35), due: 0 });
    }
    const add = o => list.push(Object.assign({ t: 0, w: 1.2, forks: false }, o));
    return (c, now, dt) => {
      c.lineCap = 'round';
      for (const p of fires) {
        const t = now - p.at; if (t < 0 || t > p.life) continue;
        const power = clamp(t / .1) * clamp((p.life - t) / .4), f = power * R(.75, 1), kick = 1 + .5 * clamp(1 - t / .25), z = p.r / 100;
        glow(c, p.x, p.y, p.r * .95 * kick, '#ffb63d', f * .42); glow(c, p.x, p.y, p.r * .32 * kick, '#fff0b8', f * .95); glow(c, p.x, p.y, p.r * .11, '#ffffff', f);
        for (p.due += dt * (110 + 110 * z) * power * kick; p.due > 1; p.due--) {
          const b = R(0, TAU), v = p.r * R(1.3, 5) * Math.sqrt(kick);
          add({ x: p.x, y: p.y, vx: Math.cos(b) * v, vy: Math.sin(b) * v, life: R(.2, .5), color: pick(hot), w: R(.9, 1.7) + z * .5, forks: Math.random() < .2, z });
        }
      }
      for (let i = list.length; i--;) {
        const p = list[i]; p.t += dt;
        if (p.t > p.life) {
          list.splice(i, 1);
          if (p.forks) for (let k = 0, m = 6, o = R(0, TAU), v = 110 * p.z; k < m; k++) add({ x: p.x, y: p.y, vx: Math.cos(o + k * TAU / m) * v, vy: Math.sin(o + k * TAU / m) * v, life: R(.12, .24), color: hot[0], w: 1.2 });
          continue;
        }
        const d = Math.exp(-3.4 * dt); p.vx *= d; p.vy = p.vy * d + 170 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        const k = 1 - p.t / p.life; c.globalAlpha = Math.min(1, k * 1.8) * R(.7, 1); c.strokeStyle = p.color; c.lineWidth = p.w;
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * .05, p.y - p.vy * .05); c.stroke();
      }
    };
  }

  const petal = (c, r, a, b) => {                            // بتلة واحدة، قاعدتها عند (0,0)
    const g = c.createLinearGradient(0, 0, 0, -r); g.addColorStop(0, b); g.addColorStop(.75, a); c.fillStyle = g;
    c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-r * .62, -r * .3, -r * .5, -r * .98, -r * .1, -r); c.quadraticCurveTo(0, -r * .86, r * .1, -r); c.bezierCurveTo(r * .5, -r * .98, r * .62, -r * .3, 0, 0); c.fill();
  };
  function petals(W, H) {
    const tones = [['#f7c3d1', '#c9718c'], ['#fbdcc6', '#e58aa8'], ['#e58aa8', '#8c3f63'], ['#fde9ee', '#e9a3b8']];
    const n = Math.round(clamp(W / 9, 40, 90)), all = Array.from({ length: n }, (_, i) => {
      const z = i / n, tone = pick(tones);                   // z = القرب: القريب أكبر وأسرع
      return { z, tone, flower: i % 3 === 0, x: R(-.05, 1.05) * W, at: R(0, 1.9), r: 9 + z * 17, v: H * (.27 + z * .2), sway: R(14, 46), f: R(.5, 1), ph: R(0, TAU), spin: R(-1.3, 1.3), flip: R(1.2, 2.6) };
    });
    return (c, now) => {
      for (const p of all) {
        const t = now - p.at; if (t < 0) continue;
        const y = -40 + p.v * t; if (y > H + 50) continue;
        c.save(); c.globalAlpha = .55 + p.z * .45; c.translate(p.x + Math.sin(t * p.f * 2.4 + p.ph) * p.sway + t * 9, y);
        c.rotate(p.ph + p.spin * t + Math.sin(t * p.f * 2.4 + p.ph) * .35);
        const tilt = Math.cos(t * p.flip + p.ph); c.scale(1, p.flower ? .72 + .28 * Math.abs(tilt) : (Math.abs(tilt) < .14 ? .14 : tilt));
        if (p.flower) {
          for (let k = 0; k < 5; k++) { petal(c, p.r, ...p.tone); c.rotate(TAU / 5); }
          c.fillStyle = '#f6cf8a'; for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(0, -p.r * .24, p.r * .065, 0, TAU); c.fill(); c.rotate(TAU / 5); }
        } else petal(c, p.r * 1.15, ...p.tone);
        c.restore();
      }
    };
  }

  function bubbles(W, H, pop) {
    const inks = ['#1546e0', '#d9ff4d', '#ff9ad0'], n = Math.round(clamp(W / 16, 24, 44)), drops = [];
    const all = Array.from({ length: n }, (_, i) => {
      const left = i % 2 === 0, size = Math.pow(Math.random(), 1.5), r = 11 + size * 42;
      return { size, r, x: left ? -r - 4 : W + r + 4, y: R(.12, 1) * H, vx: (left ? 1 : -1) * R(.2, 1) * Math.max(W, 420) * .62, vy: -R(18, 62), at: R(0, 1.9) * (i / n) + i * .025, life: R(1.1, 2.4), ph: R(0, TAU), rot: R(0, TAU), k: pick([0, 1, 2]) };
    });
    const burst = b => {
      b.gone = true; pop(b.size, clamp(b.x / W * 2 - 1, -1, 1) * .7);
      drops.push({ ring: true, x: b.x, y: b.y, r: b.r, t: 0, color: inks[b.k] });
      for (let k = 0, m = 7 + b.size * 6 | 0; k < m; k++) { const a = k / m * TAU + R(-.2, .2), v = R(50, 130) + b.r * 1.5; drops.push({ x: b.x + Math.cos(a) * b.r, y: b.y + Math.sin(a) * b.r, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: R(1.4, 3.2), t: 0, color: inks[k % 3] }); }
    };
    const draw = (c, now, dt) => {
      for (const b of all) {
        const t = now - b.at; if (t < 0 || b.gone) continue;
        const d = Math.exp(-1.05 * dt); b.vx *= d; b.x += b.vx * dt; b.y += (b.vy + Math.sin(t * 2.6 + b.ph) * 16) * dt;
        if (t > b.life) { burst(b); continue; }
        const near = clamp((t - b.life + .09) / .09), w = 1 + Math.sin(t * 5 + b.ph) * .025;
        c.save(); c.translate(b.x, b.y); c.scale(w * (1 + near * .1), (2 - w) * (1 + near * .1));
        let g = c.createRadialGradient(-b.r * .2, -b.r * .25, b.r * .2, 0, 0, b.r);
        g.addColorStop(0, 'rgba(255,255,255,.04)'); g.addColorStop(.72, 'rgba(110,150,255,.12)'); g.addColorStop(1, 'rgba(130,165,255,.42)');
        c.fillStyle = g; c.beginPath(); c.arc(0, 0, b.r, 0, TAU); c.fill();
        const a = b.rot + t * .7; g = c.createLinearGradient(Math.cos(a) * b.r, Math.sin(a) * b.r, -Math.cos(a) * b.r, -Math.sin(a) * b.r);
        g.addColorStop(0, '#6f93ff'); g.addColorStop(.5, inks[1]); g.addColorStop(1, inks[2]);
        c.strokeStyle = g; c.lineWidth = 1.4 + b.size * 1.4; c.stroke();
        c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineCap = 'round'; c.lineWidth = Math.max(1.6, b.r * .09); c.beginPath(); c.arc(0, 0, b.r * .74, 3.5, 4.25); c.stroke();
        c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(b.r * .42, b.r * .46, b.r * .06, 0, TAU); c.fill(); c.restore();
      }
      for (let i = drops.length; i--;) {
        const p = drops[i]; p.t += dt; const k = 1 - p.t / (p.ring ? .2 : .42); if (k <= 0) { drops.splice(i, 1); continue; }
        c.globalAlpha = k;
        if (p.ring) { c.strokeStyle = p.color; c.lineWidth = 2 * k; c.beginPath(); c.arc(p.x, p.y, p.r * (1.1 + (1 - k) * .35), 0, TAU); c.stroke(); }
        else { p.vy += 320 * dt; p.x += p.vx * dt; p.y += p.vy * dt; c.fillStyle = p.color; c.beginPath(); c.arc(p.x, p.y, p.r * (.5 + k / 2), 0, TAU); c.fill(); }
      }
      c.globalAlpha = 1;
    };
    draw.tap = (x, y) => { const b = all.find(b => !b.gone && Math.hypot(b.x - x, b.y - y) < b.r + 12 && b.x > -b.r); if (b) burst(b); return !!b; };
    return draw;
  }

  /* ---------- العرض ---------- */
  const css = document.createElement('style');
  css.textContent = `.reward{position:fixed;inset:0;z-index:50;display:grid;place-items:center;padding:0 24px 8vh;text-align:center;overflow:hidden;touch-action:manipulation;cursor:pointer;-webkit-user-select:none;user-select:none}
.reward i{position:absolute;inset:0;background:var(--shade);transform:translateY(calc(-100% - 90px));transition:transform .5s cubic-bezier(.5,0,.15,1)}
.reward i::after{content:"";position:absolute;inset:100% 0 auto;height:90px;background:linear-gradient(var(--shade),transparent)}
.reward.on i{transform:none}
.reward canvas{position:absolute;inset:0;width:100%;height:100%;transition:opacity .3s}
.reward div{position:relative;background:var(--plate);border-radius:20px;padding:20px 34px 14px;box-shadow:0 10px 34px #0000003d;opacity:0;transform:scale(.7);transition:opacity .18s,transform .45s cubic-bezier(.2,1.5,.4,1)}
.reward.show div{opacity:1;transform:none}
.reward.off :is(canvas,div){opacity:0}
.reward b{display:block;font:600 76px/1 "App English",Georgia,serif}.reward p{font:700 22px/1.7 "App Title",serif}
@media(prefers-reduced-motion:reduce){.reward i{transform:none;opacity:0}.reward.on i{opacity:1}.reward.off i{opacity:0}.reward div{transform:none}}`;
  document.head.append(css);
  const DROP = .5;                                           // مدة نزول الستارة بالثواني، ثم يبدأ المشهد
  const LOOK = {                                             // ستارة نصف شفافة، ثم خلفية اللوحة ونصها
    classic: ['rgba(14,38,32,.55)', '#fbf5e9', '#2b5a4e'], 'classic-night': ['rgba(4,9,8,.5)', '#1a2724', '#fbf5e8'],
    soft: ['rgba(86,34,62,.48)', '#fffdfb', '#8c3f63'], 'soft-night': ['rgba(14,5,10,.5)', '#2c1924', '#fde9ee'],
    energy: ['rgba(12,22,92,.52)', '#fff', '#1546e0'], 'energy-night': ['rgba(5,3,16,.5)', '#1a1440', '#d9ff4d']
  };
  let audio, live;
  function play({ skin, night, sound, count }) {
    live?.(true);
    const n = count | 0;
    const box = document.createElement('div'), [shade, paper, ink] = LOOK[skin + (night ? '-night' : '')], calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
    box.className = 'reward'; box.setAttribute('role', 'status'); box.style.cssText = `--shade:${shade};--plate:${paper};color:${ink}`;
    box.innerHTML = `<i></i><canvas aria-hidden="true"></canvas><div><b>${n}</b><p>${n % 100 === 10 ? 'مصطلحات محفوظة' : n % 100 ? 'مصطلحاً محفوظاً' : 'مصطلح محفوظ'}</p></div>`; document.body.append(box);
    const cv = box.children[1], c = cv.getContext('2d'), W = innerWidth, H = innerHeight, D = Math.min(devicePixelRatio || 1, 2); cv.width = W * D; cv.height = H * D;
    let out;
    if (sound) try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume();
      out = audio.createGain(); out.gain.value = { classic: 1.2, soft: 1.8, energy: 1.1 }[skin]; out.connect(audio.destination); Sound.drop(audio, out, audio.currentTime + .02); Sound[skin]?.(audio, out, audio.currentTime + DROP);
    } catch { out = null; }
    const pop = (size, pan) => { if (out) Sound.pop(audio, out, audio.currentTime, size, pan); };
    const draw = skin === 'classic' ? sparks(W, H) : skin === 'soft' ? petals(W, H) : bubbles(W, H, pop), END = 4.5 + DROP;
    let raf, now = 0, last;
    const close = fast => {
      if (live !== close) return; live = null; cancelAnimationFrame(raf); box.classList.remove('on'); box.classList.add('off'); setTimeout(() => box.remove(), fast === true ? 0 : 520);
      if (out) { out.gain.setTargetAtTime(0, audio.currentTime, .12); const o = out; setTimeout(() => o.disconnect(), 900); }
    };
    live = close;
    const frame = ts => {
      const dt = Math.min(.04, last ? (ts - last) / 1000 : .016); last = ts; now += dt;
      c.setTransform(D, 0, 0, D, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W, H);
      if (now >= DROP) { box.classList.add('show'); if (!calm) draw(c, now - DROP, dt); }
      if (now > END) close(); else raf = requestAnimationFrame(frame);
    };
    box.onpointerdown = e => { if (!draw.tap?.(e.clientX, e.clientY) && now > DROP + .3) close(); };
    box.offsetWidth; box.classList.add('on'); raf = requestAnimationFrame(frame);
  }
  return { play, Sound };
})();
