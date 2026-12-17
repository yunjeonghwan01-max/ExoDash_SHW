'use strict';
// =====================================================================
//  사운드: 전시판 Web Audio 합성음을 가져와 레이스용 소리(CRASH · 파쇄 · 결승선 · 점프)를 더했다.
//  BGM: ORIGINAL 은 assets/audio/bgm.mp3, 나머지는 bgm/ 폴더. vol 인자로 거리 감쇠.
// =====================================================================
const Sfx = (() => {
  let ctx = null, crowdG = null, master = null, out = null, windG = null, windF = null, noiseBuf = null, bgmG = null, bgmEl = null;
  let muted = false, bgmOn = false;
  const VOL = 0.55, BGM_PLAY = 0.95, BGM_IDLE = 0.4;
  const BGM_URL = 'assets/audio/bgm.mp3?v=4';
  const FILE = location.protocol === 'file:';
  // 새 배경음 (ElevenLabs Music v2): [bgm/파일, 반복 시작(s), 반복 길이(s) = 마디 수 × 240/BPM, 크기]. 고른 곡만 불러온다
  const BGMS = { NEON: ['neon', 0.02, 40 * 240 / 150, 1.1], POP: ['pop', 13.95, 24 * 240 / 140, 1.05], DRUM: ['dnb', 11.054, 36 * 240 / 174, 1.1], FUNK: ['funk', 0.025, 32 * 240 / 124.02, 0.9] };
  let bgmWant = null, bgmNow = null, bgmSrc = null, bgmTimer = 0;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC(); load();
    master = ctx.createGain(); master.gain.value = muted ? 0 : VOL; master.connect(ctx.destination);
    out = ctx.createDynamicsCompressor(); out.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    windF = ctx.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 300; windF.Q.value = 0.7;
    windG = ctx.createGain(); windG.gain.value = 0;
    src.connect(windF); windF.connect(windG); windG.connect(out);
    // 관중 함성: 같은 잡음을 사람 목소리 대역으로
    const cf = ctx.createBiquadFilter(); cf.type = 'bandpass'; cf.frequency.value = 850; cf.Q.value = 0.9;
    crowdG = ctx.createGain(); crowdG.gain.value = 0; src.connect(cf); cf.connect(crowdG); crowdG.connect(out); src.start();
    bgmG = ctx.createGain(); bgmG.gain.value = bgmOn ? BGM_PLAY : BGM_IDLE; bgmG.connect(master);
  }
  // 매 프레임 부른다 → M 키 · LAB · 초기화 · 슬롯 불러오기 어디서 바뀌어도 따라간다. 새 곡이 준비될 때까지 앞 곡이 계속 나온다
  function track() {
    const n = CFG.bgmTrack;
    if (!ctx || !CFG.sound || n === bgmWant) return;
    const first = bgmWant === null; bgmWant = n; clearTimeout(bgmTimer);
    bgmTimer = setTimeout(() => startBgm(n).catch(() => { if (n === bgmWant) Panel.toast('배경음을 불러오지 못해 앞 곡을 계속 틉니다'); }), first ? 0 : 250);      // M 연타 때 지나친 곡은 불러오지 않는다
  }
  function swapBgm(n, src) {
    if (bgmSrc) bgmSrc.stop(); if (bgmEl && src) bgmEl.pause();
    bgmSrc = src; bgmNow = n;
  }
  async function startBgm(n) {
    const T = BGMS[n];
    if (!T && FILE) {
      if (!bgmEl) { bgmEl = new Audio(BGM_URL); bgmEl.loop = true; }
      bgmEl.volume = muted ? 0 : VOL * (bgmOn ? BGM_PLAY : BGM_IDLE); bgmEl.play().catch(() => {}); swapBgm(n, null); return;
    }
    let raw;
    if (T) {
      await new Promise((ok, no) => { const s = document.createElement('script'); s.src = `bgm/${T[0]}.js?v=1`; s.onload = ok; s.onerror = no; document.head.appendChild(s); s.addEventListener('load', () => s.remove()); });
      raw = Uint8Array.from(atob(BGM_DATA[T[0]]), c => c.charCodeAt(0)).buffer; BGM_DATA[T[0]] = null;
    } else raw = await (await fetch(BGM_URL)).arrayBuffer();
    const buf = await ctx.decodeAudioData(raw);
    if (n !== bgmWant) return;
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; s.loop = true; s.connect(g); g.connect(bgmG);
    if (T) {
      s.loopStart = T[1]; s.loopEnd = T[1] + T[2]; g.gain.value = T[3];
      const R = buf.sampleRate, F = Math.floor(0.015 * R), a = Math.round(s.loopStart * R), e = Math.min(buf.length, Math.round(s.loopEnd * R));
      for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 1; i <= F; i++) { const k = i / F; d[e - i] = d[e - i] * k + d[a - i] * (1 - k); } } // 이음매 15ms를 겹쳐 '틱' 소리를 없앤다
    }
    swapBgm(n, s); s.start(0, T ? T[1] : 0);
  }
  function tone(f, dur, type = 'sine', vol = 0.2, f2 = null, delay = 0) {
    if (!ctx || vol < 0.003) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol = 0.3, freq = 1000, type = 'lowpass', freq2 = null, delay = 0) {
    if (!ctx || vol < 0.003) return;
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t);
    if (freq2) f.frequency.exponentialRampToValueAtTime(freq2, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  // 녹음 효과음 (samples.js). 재생했으면 true, 없거나 · 아직 못 읽었거나 · OFF면 false → 아래 합성음을 쓴다
  const bufs = {};
  function load() {
    for (const [n, [b64]] of Object.entries(typeof SAMPLES === 'undefined' ? {} : SAMPLES)) ctx.decodeAudioData(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer).then(b => { bufs[n] = b; }).catch(() => {});
  }
  function play(n, v = 1, rate = 1) {
    if (!ctx || !CFG.sfxRec || !bufs[n]) return false;
    if (v < 0.01) return true;
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = bufs[n]; s.playbackRate.value = rate; g.gain.value = SAMPLES[n][2] * v;
    s.connect(g); g.connect(out); s.start(0, SAMPLES[n][1]); return true;
  }
  return {
    init,
    get ready() { return !!ctx; },
    get bgmNow() { return bgmNow; },
    track,
    setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : VOL; if (bgmEl) bgmEl.volume = m ? 0 : VOL * (bgmOn ? BGM_PLAY : BGM_IDLE); },
    bgm(on) { bgmOn = on; if (bgmEl) bgmEl.volume = muted ? 0 : VOL * (on ? BGM_PLAY : BGM_IDLE); if (bgmG) bgmG.gain.setTargetAtTime(on ? BGM_PLAY : BGM_IDLE, ctx.currentTime, 0.3); },
    wind(s) { if (!ctx) return; const t = ctx.currentTime; windF.frequency.setTargetAtTime(220 + s * 2400, t, 0.08); windG.gain.setTargetAtTime(Math.min(0.3, s * s * 0.24), t, 0.08); },
    silenceWind() { if (ctx) windG.gain.setTargetAtTime(0, ctx.currentTime, 0.1); },
    perfect(streak, v = 1) {
      if (play('perfect', v, Math.pow(2, Math.min(streak, 9) / 12))) return;
      const base = 523 * Math.pow(2, Math.min(streak, 9) / 12);
      [0, 4, 7, 12, 16].forEach((s, i) => tone(base * Math.pow(2, s / 12), 0.3, 'triangle', 0.13 * v, null, i * 0.045));
      noise(0.45, 0.22 * v, 2500, 'highpass'); tone(70, 0.3, 'sine', 0.35 * v, 40);
    },
    great(v = 1) { [0, 7].forEach((s, i) => tone(660 * Math.pow(2, s / 12), 0.18, 'triangle', 0.1 * v, null, i * 0.05)); },
    land(a, v = 1) { noise(0.14, Math.min(0.35, a) * v, 280); tone(95, 0.16, 'sine', Math.min(0.3, a) * v, 45); },
    wobble(v = 1) { tone(180, 0.25, 'square', 0.08 * v, 90); noise(0.25, 0.2 * v, 400, 'lowpass', 120); },
    jump(v = 1) { if (play('jump', v)) return; tone(260, 0.16, 'square', 0.07 * v, 620); noise(0.1, 0.12 * v, 1800, 'highpass'); },
    pad(type, v = 1) {
      if (type === 'speed' && play('boost', v)) return;
      if (type === 'jump') tone(200, 0.35, 'square', 0.1 * v, 1200);
      else { noise(0.4, 0.3 * v, 500, 'bandpass', 4000); tone(300, 0.3, 'sawtooth', 0.08 * v, 1200); }
    },
    // CRASH: 묵직한 충돌 + 유리 파쇄
    crash(v = 1) {
      if (play('crash', v)) {     // 녹음은 저음 위주 → 휴대폰 스피커에서도 들리게 '딱' 소리와 유리 파편을 겹친다
        noise(0.05, 0.4 * v, 5000, 'highpass'); noise(0.25, 0.3 * v, 2600, 'lowpass', 300); noise(0.35, 0.2 * v, 7000, 'highpass', 2500, 0.03);
        [0, 5, 10].forEach((s, i) => tone(2093 * Math.pow(2, s / 12), 0.08, 'triangle', 0.05 * v, null, 0.04 + i * 0.025)); return;
      }
      tone(95, 0.22, 'sine', 0.6 * v, 30); noise(0.05, 0.5 * v, 5000, 'highpass');  // 맨 앞의 '딱' + 저음 펀치
      tone(50, 0.5, 'sine', 0.55 * v, 26); noise(0.45, 0.6 * v, 3000, 'lowpass', 90);
      tone(160, 0.3, 'sawtooth', 0.18 * v, 40); tone(1700, 0.09, 'square', 0.06 * v, 500);
      noise(0.35, 0.25 * v, 7000, 'highpass', 2500, 0.03);
      [0, 5, 10].forEach((s, i) => tone(2093 * Math.pow(2, s / 12), 0.08, 'triangle', 0.05 * v, null, 0.04 + i * 0.025));
    },
    // 내가 이겼을 때 덧붙는 관통음
    pierce(v = 1) { noise(0.5, 0.35 * v, 400, 'bandpass', 6000); tone(220, 0.4, 'sawtooth', 0.08 * v, 1600); },
    // 내가 맞았을 때 덧붙는 금 가는 소리
    heartLoss(v = 1) { if (!play('heartLoss', v)) this.hurt(v); },
    hurt(v = 1) { if (play('hurt', v)) return; tone(420, 0.5, 'sawtooth', 0.1 * v, 90); noise(0.25, 0.25 * v, 6000, 'highpass', 1200, 0.05); },
    // BREAK: 완전 파괴
    shatter(v = 1) {
      noise(1.1, 0.6 * v, 4000, 'lowpass', 60); tone(45, 1.0, 'sine', 0.5 * v, 22);
      for (let i = 0; i < 7; i++) tone(1500 + Math.random() * 2500, 0.12, 'triangle', 0.05 * v, 600, 0.02 + i * 0.04);
      noise(0.6, 0.3 * v, 8000, 'highpass', 3000, 0.08);
    },
    // 몸싸움: 둔탁한 고무공 부딪힘 (세기 s 0~1)
    bump(v = 1, s = 0.5) {
      tone(150 + 60 * s, 0.13, 'sine', (0.18 + 0.22 * s) * v, 55);
      noise(0.09, (0.12 + 0.2 * s) * v, 900, 'lowpass', 200);
      tone(1300 + 500 * s, 0.035, 'square', 0.035 * v, 700);
    },
    // 근접 통과: 짧은 바람 가르는 소리
    whoosh(v = 1) { noise(0.32, 0.22 * v, 600, 'bandpass', 3800); tone(500, 0.2, 'sine', 0.03 * v, 1400); },
    touch(v = 1) { tone(900, 0.05, 'triangle', 0.04 * v, 700); },
    qualify(pos) {
      if (!play('finish')) { tone(60, 0.6, 'sine', 0.4, 32); noise(0.6, 0.25, 8000, 'highpass', 1500); }
      const b = pos === 1 ? 659 : 523;
      [0, 4, 7, 12, 16, 19].forEach((s, i) => tone(b * Math.pow(2, s / 12), 0.25, 'square', 0.06, null, i * 0.05));
    },
    finishOther(v = 1) { tone(1318, 0.08, 'square', 0.04 * v); },
    eliminated() {
      [0, -3, -7, -12].forEach((s, i) => tone(392 * Math.pow(2, s / 12), 0.26, 'sawtooth', 0.09, null, i * 0.13));
      noise(0.6, 0.25, 600, 'lowpass', 80, 0.35);
    },
    count(n) { if (n > 0) { tone(880, 0.12, 'square', 0.08); tone(70, 0.15, 'sine', 0.3, 45); } else { [0, 7, 12].forEach((s, i) => tone(880 * Math.pow(2, s / 12), 0.3, 'square', 0.08, null, i * 0.03)); tone(55, 0.6, 'sine', 0.45, 30); noise(0.5, 0.3, 300, 'lowpass', 3000); } },
    crowd(k) { if (crowdG) crowdG.gain.setTargetAtTime(0.16 * k, ctx.currentTime, 0.25); },
    win() { [0, 0, 0, 5, 9, 12, 9, 12, 17].forEach((s, i) => { const d = [0, .11, .22, .33, .5, .66, .82, .9, 1.05][i]; tone(523 * Math.pow(2, s / 12), i === 8 ? 0.7 : 0.16, 'square', 0.07, null, d); tone(262 * Math.pow(2, s / 12), i === 8 ? 0.7 : 0.16, 'triangle', 0.12, null, d); }); },   // 1위 팡파르
    good() { [0, 7, 12].forEach((s, i) => tone(784 * Math.pow(2, s / 12), 0.2, 'triangle', 0.11, null, i * 0.06)); },
    cheer(v = 1) { noise(1.6, 0.32 * v, 700, 'bandpass', 1500); noise(1.2, 0.16 * v, 2200, 'bandpass', 1200, 0.1); },
    heart(v = 1) { tone(62, 0.14, 'sine', 0.5 * v, 40); tone(54, 0.16, 'sine', 0.4 * v, 36, 0.13); },
    stretch() { [0, 5, 7, 12].forEach((s, i) => tone(392 * Math.pow(2, s / 12), 0.16, 'sawtooth', 0.06, null, i * 0.07)); noise(0.6, 0.2, 400, 'bandpass', 3000); },
    lock(k = 0) { tone(700 + 900 * k, 0.05, 'square', 0.04 + 0.03 * k); },   // 공격 직전: 가까울수록 높아진다
    pass(up) { tone(up ? 620 : 520, 0.09, 'triangle', 0.09, up ? 930 : 350); },
    threat() { tone(1320, 0.06, 'square', 0.035); tone(990, 0.06, 'square', 0.03, null, 0.07); },
    spawn(v = 1) { tone(300, 0.3, 'sine', 0.08 * v, 900); noise(0.3, 0.12 * v, 2000, 'bandpass', 6000); },
    // ---------- LAB 05 ----------
    coinBig(n) { [0, 4, 7, 12, 16, 19].forEach((s, i) => tone(1047 * Math.pow(2, (s + Math.min(n, 5) * 2) / 12), 0.28, 'triangle', 0.16, null, i * 0.04)); noise(0.35, 0.12, 6000, 'highpass'); },   // 5개 연속마다
    coin(i, v = 1) { if (v > 0.5) { const f = 1319 * Math.pow(2, Math.min(i, 12) / 12); tone(f, 0.07, 'triangle', 0.14 * v); tone(f * 1.5, 0.22, 'sine', 0.12 * v, null, 0.05); } if (play('coin', v, 0.55 * Math.pow(2, Math.min(i, 24) / 24))) return; const f = 988 * Math.pow(2, Math.min(i, 24) / 12); tone(f, 0.05, 'square', 0.035 * v); tone(f * 1.335, 0.2, 'triangle', 0.1 * v, null, 0.045); },   // i가 커질수록 반음씩 올라간다
    loot(all) { if (play('loot', all ? 1.2 : 1)) return; [0, 3, 7, 12].forEach((s, i) => tone(1568 * Math.pow(2, s / 12), 0.12, 'triangle', 0.09, null, 0.02 + i * 0.02)); noise(all ? 0.6 : 0.3, 0.2, 6500, 'highpass', 2500, 0.02); },
    slow(v = 1) { if (play('slow', v)) return; noise(0.35, 0.28 * v, 2600, 'bandpass', 500); tone(420, 0.32, 'sawtooth', 0.08 * v, 110); },
    crater(hot, v = 1) { if (hot) { noise(0.9, 0.55 * v, 300, 'lowpass', 3500); tone(70, 0.8, 'sine', 0.6 * v, 260); tone(200, 0.6, 'sawtooth', 0.1 * v, 1300); } else { noise(0.45, 0.6 * v, 900, 'lowpass', 80); tone(120, 0.35, 'sine', 0.5 * v, 35); } },
    gravity(low) { tone(low ? 220 : 520, 0.7, 'sine', 0.16, low ? 660 : 90); tone(low ? 330 : 390, 0.7, 'triangle', 0.07, low ? 990 : 65, 0.05); },
    biome() { [0, 5, 9, 12].forEach((s, i) => tone(523 * Math.pow(2, s / 12), 0.35, 'triangle', 0.08, null, i * 0.07)); noise(0.8, 0.14, 600, 'bandpass', 4500); },
    // ---------- LAB 03 아이템 ----------
    cube(v = 1) { [0, 7, 12].forEach((s, i) => tone(880 * Math.pow(2, s / 12), 0.16, 'triangle', 0.08 * v, null, i * 0.07)); },
    itemGet(v = 1) { [0, 4, 7, 12, 16].forEach((s, i) => tone(784 * Math.pow(2, s / 12), 0.14, 'square', 0.05 * v, null, i * 0.045)); noise(0.2, 0.1 * v, 6000, 'highpass'); },
    itemSwap() { tone(620, 0.05, 'square', 0.05); tone(930, 0.06, 'square', 0.05, null, 0.05); },
    itemCancel(v = 1) { tone(500, 0.25, 'square', 0.07 * v, 130); },
    nitro(v = 1) { noise(0.09, 0.5 * v, 3000, 'highpass'); noise(1.1, 0.4 * v, 350, 'bandpass', 2600, 0.04); tone(90, 0.9, 'sawtooth', 0.16 * v, 320); tone(60, 0.35, 'sine', 0.5 * v, 34); },
    bubble(v = 1) { [0, 1, 2].forEach(i => tone(300 + i * 170, 0.11, 'sine', 0.16 * v, 620 + i * 260, i * 0.07)); },
    bubblePop(v = 1, block = false) {
      tone(1100, 0.07, 'sine', 0.2 * v, 260); noise(0.07, 0.3 * v, 3500, 'bandpass');
      if (block) { tone(120, 0.3, 'sine', 0.4 * v, 55); [0, 5, 12].forEach((s, i) => tone(1046 * Math.pow(2, s / 12), 0.22, 'triangle', 0.1 * v, null, 0.05 + i * 0.05)); }
    },
    stealth(v = 1) { tone(1400, 0.5, 'sine', 0.09 * v, 240); noise(0.6, 0.16 * v, 5000, 'bandpass', 500); [12, 7, 3].forEach((s, i) => tone(523 * Math.pow(2, s / 12), 0.3, 'sine', 0.06 * v, null, i * 0.09)); },
    stealthEnd(v = 1) { tone(260, 0.3, 'sine', 0.08 * v, 1200); },
    missileTick(k, v = 1) { tone(740 + 700 * k, 0.07, 'square', (0.06 + 0.04 * k) * v); noise(0.04, 0.12 * v, 2500, 'bandpass'); },   // 시전 예고: 점점 빨라지고 높아진다
    missileGo(v = 1) { if (play('missile', v)) return; noise(0.9, 0.5 * v, 900, 'bandpass', 5200); tone(240, 0.7, 'sawtooth', 0.13 * v, 1100); tone(70, 0.35, 'sine', 0.5 * v, 32); },
    missileHit(v = 1) { tone(110, 0.4, 'sine', 0.6 * v, 28); noise(0.7, 0.6 * v, 2600, 'lowpass', 80); tone(900, 0.5, 'triangle', 0.1 * v, 180, 0.05); },
    // 소리폭탄: 네 박자 카운트(도-미-솔-시) → 드롭에서 신나는 C장조 한 소절. 배경음은 잠깐 낮춘다
    beat(i, v = 1) {
      const f = 523 * Math.pow(2, [0, 4, 7, 11][i & 3] / 12);
      tone(120, 0.13, 'sine', 0.45 * v, 48); noise(0.05, 0.16 * v, 7000, 'highpass');
      tone(f, 0.13, 'square', 0.08 * v); tone(f * 1.5, 0.13, 'triangle', 0.07 * v); tone(f * 2, 0.07, 'square', 0.04 * v, null, 0.1);
    },
    drop(v = 1) {
      if (!ctx) return;
      const st = 0.105, n = (s, b = 523.25) => b * Math.pow(2, s / 12), t = ctx.currentTime;
      bgmG.gain.setTargetAtTime(BGM_PLAY * 0.25, t, 0.03); bgmG.gain.setTargetAtTime(bgmOn ? BGM_PLAY : BGM_IDLE, t + 1.5, 0.3);
      if (!play('bomb', v)) tone(75, 0.6, 'sine', 0.65 * v, 30); noise(0.5, 0.4 * v, 5000, 'lowpass', 300);
      [0, 4, 7, 12].forEach(s => tone(n(s), 0.4, 'sawtooth', 0.055 * v));             // 화음 한 방
      for (const [s, k] of [[12, 0], [12, 1], [16, 2], [19, 3], [17, 5], [16, 6], [14, 7], [19, 8], [24, 10]]) {   // 멜로디 [음, 칸]
        tone(n(s), k === 10 ? 0.5 : 0.13, 'square', 0.075 * v, null, 0.12 + k * st); tone(n(s + 12), 0.1, 'triangle', 0.045 * v, null, 0.12 + k * st);
      }
      [0, 0, 5, 7, 0, 0].forEach((s, k) => {                                            // 베이스 + 킥 + 하이햇/박수
        const d = 0.12 + k * 2 * st;
        tone(n(s, 130.8), 0.17, 'triangle', 0.22 * v, null, d); tone(130, 0.1, 'sine', 0.38 * v, 46, d);
        noise(0.05, 0.18 * v, k % 2 ? 2200 : 8000, k % 2 ? 'bandpass' : 'highpass', null, d + st);
      });
    },
    ui() { tone(700, 0.06, 'square', 0.05); tone(1050, 0.08, 'square', 0.04, null, 0.04); },
  };
})();
LAB.Sfx = Sfx;
