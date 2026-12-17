'use strict';
// =====================================================================
//  LAB 05 코인: 배치 · 수집 · 속도 보너스 · CRASH 약탈 (수치만. 연출은 biomefx.js)
//  배치는 '안내 구체'가 실제 물리로 달린 길을 따라간다 → 점프 · 분화구 · 저중력 · 도약 궤적이 저절로 맞는다.
//  난수와 상태를 따로 가져서 지형과 AI의 순서를 건드리지 않는다.
// =====================================================================
const COIN_R = 14, COIN_CAP = 100;
class CoinSystem {
  constructor(race) {
    this.race = race; this.rng = mulberry32(race.seed ^ 0xc01d5); this.list = [];
    this.reset(START_X + 2600);
  }
  // 안내 구체를 x에서 다시 출발시킨다
  reset(x) {
    this.list = this.list.filter(c => c.x < x); this.fly = null; this.nextX = x + 600; this.line = 0;
    this.g = new Racer({ name: 'guide', hue: 0, x, y: this.race.world.terrain.heightAt(x) - R, vx: 1900, maxDur: 1 }); this.seen = new Set();
  }
  gap() { return this.rng.range(1800, 3300) / Math.max(0.05, CFG.coinDensity); }
  put(x, y, air) { const c = CFG.gimVolcano && craterAt(this.race.world, x); if (c && !c.hot) return;   // 검은 분화구 위에는 walk 가 놓는 바닥 코인만
    this.list.push({ x, y, air, t: null }); }
  // 지형이 만들어진 만큼 안내 구체를 앞으로 보낸다
  lay(endX) {
    const g = this.g, w = this.race.world, T = w.terrain;
    if (!CFG.coins || CFG.coinDensity <= 0) { if (g.x < endX - 9000) this.reset(endX - 5200); return; }
    if (g.x > endX - 5200) return;
    Bus.mute = true;
    for (let i = 0; i < 240 && g.x < endX - 5200; i++) this.walk(g, w, T);
    Bus.mute = false;
    this.list.sort((a, b) => a.x - b.x);
  }
  walk(g, w, T) {
    if (w.env) w.env.at(g.x, g.env);
    const marks = this.race.gen.marks || []; while (marks.length && marks[0].x < g.x - 60) marks.shift();
    const cold = CFG.gimVolcano && craterAt(w, g.x);
    if (cold && !cold.hot && !cold.laid) { cold.laid = true; for (let i = 0; i < 5; i++) { const x = lerp(cold.x1, cold.x2, (i + 0.5) / 5); this.list.push({ x, y: T.heightAt(x) - 34, air: false, t: null }); } }   // 바닥 코인 = 뛰지 말고 그대로 달려라
    if (g.grounded) {
      if (this.fly) this.landed(T);
      if (marks.length && marks[0].x <= g.x) { marks.shift(); this.jump(g, w); }
      else if (g.x >= this.nextX && !this.line) {
        const flat = Math.abs(T.slopeAt(g.x)) < 0.25 && !(marks.length && marks[0].x - g.x < 2600);
        if (flat && g.env.g <= 1.2 && this.rng() < 0.6) this.jump(g, w); else { this.line = this.rng.int(3, 4); this.lineX = g.x; }
      }
      if (this.line && g.grounded && g.x >= this.lineX) { this.put(g.x, T.heightAt(g.x) - 34, false); this.lineX = g.x + 130; if (--this.line === 0) this.nextX = g.x + this.gap(); }
    }
    if (!g.grounded) { if (!this.fly) this.fly = { p: [], x: g.x, force: false }; this.fly.p.push(g.x, g.y); this.line = 0; }
    for (const p of w.pads) if (p.type !== 'slow' && !this.seen.has(p.id) && g.grounded && g.x > p.x1 && g.x < p.x2) { this.seen.add(p.id); g.applyPad(p); }
    for (let i = 0; i < 5; i++) g.substep(1 / 300, g.grounded, T);
    if (g.noSnapT > 0) g.noSnapT -= 1 / 60;
    if (g.vx < 700) g.vx = 700;
  }
  jump(g, w) {
    const c = CFG.gimVolcano && craterAt(w, g.x); if (c && !c.hot) return;
    if (c) g.craterJump(c); else g.doJump();
    this.fly = { p: [], x: g.x, force: true, from: c ? 0.03 : 0.2 };   // 붉은 분화구: 뛰는 자리 바로 앞부터 궤적이 보이게
  }
  landed(T) {
    const f = this.fly, n = f.p.length / 2, t = n / 60; this.fly = null;
    if (t < 0.45 || !f.force && f.x < this.nextX) return;
    // 지형이 저절로 띄워 주는 길에는 조금만, 직접 뛰어야 하는 길에는 많이 → 열심히 모으는 사람이 두 배쯤 번다
    const k = f.force ? clamp(Math.round(t * 6), 4, 8) : clamp(Math.round(t * 3), 2, 5);
    for (let i = 0; i < k; i++) { const j = Math.min(n - 1, Math.round(lerp(f.from || 0.2, 0.8, i / (k - 1)) * (n - 1))), x = f.p[j * 2], y = f.p[j * 2 + 1]; this.put(x, y, T.heightAt(x) - y > 130); }
    const x2 = f.p[n * 2 - 2];
    if (this.rng() < 0.25) for (let i = 0; i < 3; i++) { const x = lerp(f.x, x2, 0.35) + i * 130; if (x < x2) this.put(x, T.heightAt(x) - 34, false); }   // 아래 길도 고를 수 있게
    this.nextX = x2 + this.gap();
  }
  index(x) { const L = this.list; let a = 0, b = L.length; while (a < b) { const m = (a + b) >> 1; if (L[m].x < x) a = m + 1; else b = m; } return a; }
  countAir(x1, x2) { let n = 0; for (let i = this.index(x1); i < this.list.length && this.list[i].x < x2; i++) if (this.list[i].air) n++; return Math.min(n, 8); }

  step() {
    if (!CFG.coins) { for (const r of this.race.racers) r.coinMul = 1; return; }
    const rad = R + COIN_R + CFG.coinMag, L = this.list;
    for (const r of this.race.racers) {
      r.coinMul = (1 + CFG.coinBonus * r.coins / COIN_CAP) ** 2;      // 평지 최고 속도 ∝ √추력 → 속도가 최대 coinBonus만큼 오른다
      if (!r.alive || r.state === 'derail') continue;
      const lo = Math.min(r.x0, r.x) - rad, hi = Math.max(r.x0, r.x) + rad;
      for (let i = this.index(lo); i < L.length && L[i].x <= hi; i++) {
        const c = L[i]; if (c.t && c.t.has(r.id)) continue;
        if (segDist2(c.x, c.y, r.x0, r.y0, r.x, r.y) > rad * rad) continue;
        (c.t || (c.t = new Set())).add(r.id);
        r.coinGot++; r.coins = Math.min(COIN_CAP, r.coins + 1); Bus.emit('coin', r, c);
      }
    }
  }
  // CRASH 약탈: 소유권은 판정 순간에 옮긴다. BREAK면 전부
  steal(win, lose, dv, broke) {
    if (!CFG.coins || !CFG.steal || !lose.coins) return 0;
    const n = broke ? lose.coins : Math.min(lose.coins, Math.round(lose.coins * CoinSystem.rate(dv) * CFG.stealMul));
    if (!n) return 0;
    lose.coins -= n; lose.coinLost += n; win.coins = Math.min(COIN_CAP, win.coins + n); win.coinStole += n;
    Bus.emit('steal', win, lose, n, broke); return n;
  }
  static rate(dv) { return clamp(0.15 + 0.001 * dv, 0.2, 0.4); }
}
LAB.CoinSystem = CoinSystem;
