// Web Audio 합성 효과음 + BGM(../../assets/audio/bgm.mp3, ElevenLabs 생성).
const Sfx = (() => {
  let ctx = null, master = null, out = null, windG = null, windF = null, noiseBuf = null, bgmG = null;
  const BGM_PLAY = 0.38, BGM_IDLE = 0.14;
  let bgmOn = false, bgmEl = null;
  // file:// 로 열면 fetch가 막혀 Web Audio로 디코딩할 수 없다 → BGM은 <audio> 요소로 재생
  const FILE = location.protocol === 'file:';
  const url = n => `../../assets/audio/${n}.mp3?v=4`;
  const bgmVol = () => muted ? 0 : VOL * (bgmOn ? BGM_PLAY : BGM_IDLE);
  let muted = false;
  const VOL = 0.55;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : VOL;
    master.connect(ctx.destination);
    out = ctx.createDynamicsCompressor();
    out.connect(master);

    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // 속도에 따라 커지는 바람 소리
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf; src.loop = true;
    windF = ctx.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 300; windF.Q.value = 0.7;
    windG = ctx.createGain(); windG.gain.value = 0;
    src.connect(windF); windF.connect(windG); windG.connect(out);
    src.start();

    // 파일을 바꾸면 v를 올려 브라우저 캐시를 무효화
    const load = n => fetch(url(n)).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b));
    // BGM은 컴프레서를 거치지 않게 master에 직접 (효과음에 눌려 출렁이지 않도록)
    bgmG = ctx.createGain(); bgmG.gain.value = bgmOn ? BGM_PLAY : BGM_IDLE;
    bgmG.connect(master);
    if (FILE) { bgmEl = new Audio(url('bgm')); bgmEl.loop = true; bgmEl.volume = bgmVol(); bgmEl.play().catch(() => {}); }
    else load('bgm').then(d => { const s = ctx.createBufferSource(); s.buffer = d; s.loop = true; s.connect(bgmG); s.start(); }).catch(() => {});
  }

  function tone(f, dur, type = 'sine', vol = 0.2, f2 = null, delay = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function noise(dur, vol = 0.3, freq = 1000, type = 'lowpass', freq2 = null, delay = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t);
    if (freq2) f.frequency.exponentialRampToValueAtTime(freq2, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  const api = {
    init,
    // 플레이 중엔 크게, 메뉴/사망/일시정지 땐 작게
    bgm(on) { bgmOn = on; if (bgmEl) bgmEl.volume = bgmVol(); if (bgmG) bgmG.gain.setTargetAtTime(on ? BGM_PLAY : BGM_IDLE, ctx.currentTime, 0.3); },
    get muted() { return muted; },
    setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : VOL; if (bgmEl) bgmEl.volume = bgmVol(); },
    wind(s) {
      if (!ctx) return;
      const t = ctx.currentTime;
      windF.frequency.setTargetAtTime(220 + s * 2400, t, 0.08);
      windG.gain.setTargetAtTime(Math.min(0.34, s * s * 0.26), t, 0.08);
    },
    silenceWind() { if (ctx) windG.gain.setTargetAtTime(0, ctx.currentTime, 0.1); },
    coin(chain) {
      const f = 880 * Math.pow(2, (chain % 15) / 12);
      tone(f, 0.08, 'square', 0.05);
      tone(f * 1.5, 0.12, 'sine', 0.06, null, 0.035);
    },
    overdrive(n) {
      const f = 110 * Math.pow(2, Math.min(n, 12) / 12);
      tone(f, 0.6, 'sawtooth', 0.16, f * 4);
      tone(f * 1.5, 0.5, 'square', 0.06, f * 6, 0.05);
      noise(0.6, 0.35, 200, 'lowpass', 3000);
      tone(45, 0.5, 'sine', 0.35, 30);
    },
    goldStart() {
      [0, 4, 7, 11, 12, 16, 19, 24].forEach((s, i) => tone(784 * Math.pow(2, s / 12), 0.22, 'triangle', 0.08, null, i * 0.04));
      noise(0.8, 0.18, 6000, 'highpass');
      tone(98, 0.5, 'sine', 0.25, 60);
    },
    // SKYWAY: 솟구치는 아르페지오 + 바람
    skyStart() {
      [0, 5, 9, 12, 17, 21, 24].forEach((s, i) => tone(523 * Math.pow(2, s / 12), 0.2, 'triangle', 0.08, null, i * 0.035));
      noise(0.6, 0.3, 400, 'bandpass', 4000);
      tone(160, 0.5, 'sine', 0.2, 640);
    },
    // 유리 발판에 착지: 맑은 종소리 + 쿵
    skyLand() {
      [0, 7, 12, 19].forEach((s, i) => tone(1046 * Math.pow(2, s / 12), 0.35, 'sine', 0.07, null, i * 0.02));
      tone(80, 0.25, 'sine', 0.3, 45);
      noise(0.12, 0.2, 3000, 'highpass');
    },
    // 하늘길이 끊기며 부서짐
    skyEnd() {
      noise(0.5, 0.22, 6000, 'highpass', 1500);
      [12, 7, 3, 0].forEach((s, i) => tone(1318 * Math.pow(2, s / 12), 0.12, 'triangle', 0.05, null, i * 0.05));
    },
    skyCombo(n) {
      const base = 659 * Math.pow(2, Math.min(n, 24) / 24);
      [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => tone(base * Math.pow(2, s / 12), 0.22, 'square', 0.06, null, i * 0.04));
      tone(98, 0.4, 'sine', 0.3, 50);
    },
    gem() { [0, 4, 7, 12].forEach((s, i) => tone(1046 * Math.pow(2, s / 12), 0.12, 'square', 0.05, null, i * 0.03)); },
    perfect(streak) {
      const base = 523 * Math.pow(2, Math.min(streak, 9) / 12);
      [0, 4, 7, 12, 16].forEach((s, i) => tone(base * Math.pow(2, s / 12), 0.3, 'triangle', 0.13, null, i * 0.045));
      noise(0.45, 0.22, 2500, 'highpass');
      tone(70, 0.3, 'sine', 0.35, 40);
    },
    great() { [0, 7].forEach((s, i) => tone(660 * Math.pow(2, s / 12), 0.18, 'triangle', 0.1, null, i * 0.05)); },
    land(a) { noise(0.14, Math.min(0.35, a), 280); tone(95, 0.16, 'sine', Math.min(0.3, a), 45); },
    smash() { noise(0.35, 0.5, 2200, 'lowpass', 200); tone(180, 0.28, 'sawtooth', 0.16, 40); tone(1400, 0.1, 'square', 0.05, 600); },
    boost() { noise(0.9, 0.38, 300, 'bandpass', 5000); tone(110, 0.75, 'sawtooth', 0.13, 880); tone(55, 0.5, 'sine', 0.3, 30); },
    pad(type) {
      if (type === 'jump') { tone(200, 0.35, 'square', 0.1, 1200); }
      else if (type === 'speed') { noise(0.4, 0.3, 500, 'bandpass', 4000); tone(300, 0.3, 'sawtooth', 0.08, 1200); }
      else { tone(500, 0.6, 'sine', 0.12, 150); tone(750, 0.6, 'sine', 0.08, 220, 0.05); }
    },
    ring() { tone(1200, 0.16, 'sine', 0.12, 2000); tone(1800, 0.2, 'triangle', 0.06, null, 0.05); },
    fever() { [0, 3, 7, 10, 12, 15, 19, 24].forEach((s, i) => tone(392 * Math.pow(2, s / 12), 0.16, 'square', 0.07, null, i * 0.05)); },
    heartbeat() { tone(62, 0.12, 'sine', 0.38, 40); tone(55, 0.14, 'sine', 0.3, 35, 0.15); },
    milestone() { [0, 7, 12].forEach((s, i) => tone(784 * Math.pow(2, s / 12), 0.2, 'triangle', 0.1, null, i * 0.06)); },
    boom() { noise(0.5, 0.35, 900, 'lowpass', 120); tone(60, 0.4, 'sine', 0.3, 30); },
    death() { tone(420, 0.9, 'sawtooth', 0.18, 40); noise(0.7, 0.45, 900, 'lowpass', 90); },
    // ---- 판 중 챌린지 ----
    // 등장: 사이렌 두 번 + 묵직한 타격 + 상승 스윕
    chStart() {
      tone(55, 0.6, 'sine', 0.4, 35);
      noise(0.5, 0.4, 300, 'lowpass', 80);
      [0, 1].forEach(i => { tone(620, 0.22, 'sawtooth', 0.08, 1240, i * 0.24); tone(930, 0.22, 'square', 0.04, 1860, i * 0.24); });
      [0, 7, 12, 19].forEach((s, i) => tone(392 * Math.pow(2, s / 12), 0.18, 'square', 0.07, null, 0.5 + i * 0.05));
    },
    // 진행 1칸: 0~1 진행도에 따라 음이 올라간다
    chProg(k) {
      const f = 660 * Math.pow(2, Math.round(k * 12) / 12);
      tone(f, 0.12, 'square', 0.07); tone(f * 1.5, 0.16, 'triangle', 0.06, null, 0.05);
      noise(0.08, 0.12, 5000, 'highpass');
    },
    // 남은 3·2·1초 째깍
    chTick(n) { tone(n <= 1 ? 1320 : 990, 0.09, 'square', 0.09); tone(70, 0.12, 'sine', 0.3, 45); },
    chClear() {
      tone(60, 0.7, 'sine', 0.45, 32);
      noise(0.9, 0.3, 8000, 'highpass', 1500);
      [0, 4, 7, 12, 16, 19, 24, 28, 31].forEach((s, i) => tone(523 * Math.pow(2, s / 12), 0.3, 'square', 0.06, null, i * 0.045));
      [0, 4, 7, 12].forEach(s => tone(1046 * Math.pow(2, s / 12), 0.9, 'triangle', 0.05, null, 0.45));
    },
    chReward(i) { tone(1318 * Math.pow(2, i * 2 / 12), 0.1, 'square', 0.05); tone(1975 * Math.pow(2, i * 2 / 12), 0.14, 'sine', 0.05, null, 0.03); },
    chFail() {
      [0, -3, -7, -12].forEach((s, i) => tone(392 * Math.pow(2, s / 12), 0.22, 'sawtooth', 0.08, null, i * 0.11));
      noise(0.4, 0.2, 600, 'lowpass', 100, 0.3);
    },
    // ---- 템포 이벤트 ----
    evWarn() { [0, 1, 2].forEach(i => { tone(880, 0.16, 'square', 0.08, 660, i * 0.32); tone(440, 0.16, 'sawtooth', 0.06, 330, i * 0.32 + 0.16); }); },
    evStart() {
      tone(45, 0.8, 'sine', 0.45, 28);
      noise(0.7, 0.35, 200, 'lowpass', 2500);
      [0, 5, 7, 12].forEach((s, i) => tone(196 * Math.pow(2, s / 12), 0.35, 'sawtooth', 0.07, null, i * 0.08));
    },
    bulletIn() { tone(900, 0.9, 'sine', 0.12, 90); noise(0.9, 0.25, 3000, 'lowpass', 150); tone(50, 1.0, 'sine', 0.3, 30); },
    bulletOut() { tone(120, 0.4, 'sine', 0.12, 900); noise(0.35, 0.2, 200, 'bandpass', 4000); },
    titanRoar() {
      tone(70, 1.2, 'sawtooth', 0.2, 40); tone(95, 1.1, 'square', 0.08, 50, 0.05);
      noise(1.2, 0.45, 500, 'lowpass', 60);
    },
    titanHit() { noise(0.5, 0.55, 3000, 'lowpass', 100); tone(140, 0.4, 'sawtooth', 0.2, 30); tone(40, 0.5, 'sine', 0.45, 25); tone(1800, 0.08, 'square', 0.05, 500); },
    titanDown() {
      noise(1.6, 0.6, 2500, 'lowpass', 40); tone(50, 1.4, 'sine', 0.5, 20);
      [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => tone(392 * Math.pow(2, s / 12), 0.35, 'square', 0.07, null, 0.35 + i * 0.06));
    },
    ui() { tone(700, 0.06, 'square', 0.05); tone(1050, 0.08, 'square', 0.04, null, 0.04); },
    deny() { tone(180, 0.15, 'square', 0.07, 120); },
  };

  return api;
})();
