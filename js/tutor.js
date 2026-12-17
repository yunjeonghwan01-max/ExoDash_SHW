'use strict';
// =====================================================================
//  LAB 07 튜토리얼: 실제 물리 · 조작 · 판정으로 달리는 약 30초짜리 전용 코스
//  TutorRace 는 실전과 다른 객체다. 실전이 시작되면 통째로 버려지므로 슬로모션 · 확정 아이템 · 경쟁자 조종이 남을 수 없다.
//  화면(문구 · 버튼 강조)은 tutorui.js 가 this.say 를 읽어 그린다. 여기서는 진행만 정한다.
//  원칙: 시간은 느려져도 완전히 멈추지 않고, 모든 단계에 제한 시간이나 지나칠 거리가 있다 → 아무것도 안 눌러도 끝까지 간다.
// =====================================================================
const TUT_LOOK = 2800;     // 지형을 플레이어 앞 이만큼만 깔아 둔다 → 성공 · 실패에 따라 다음 지형을 바로 고를 수 있다(px)
const TUT_WAIT = 3.6;      // 느려진 채 입력을 기다리는 시간(실제 초)

class TutorGen extends BiomeGen {
  ensure() { this.grow(this.limit || START_X + TUT_LOOK); }
  grow(x) { while (this.x < x) this.hold(200); }
  // 저절로 떠오르는 점프대 + 긴 내리막 (체공 약 1.3초)
  ramp() { this.seg(220, 0); this.hold(260); this.seg(300, -0.6); this.hold(30); const lip = this.x; this.drop(120, 0.5); this.seg(160, 0.5); this.hold(2600); this.seg(600, 0.05); return { lip, end: this.x }; }
  hop() { this.seg(240, -0.3); this.hold(20); const lip = this.x, y = this.y; this.drop(70, 0.34); this.seg(120, 0.34); this.hold(1250); this.seg(300, 0.05); this.hold(300); return { lip, y }; }
}

class TutorRace extends Race {
  constructor(seed) {
    super(seed, 'ORIGINAL');
    Object.assign(this, { tutor: true, timeScale: 1, scene: 0, step: '', stepT: 0, tries: 0, say: null, msg: null, perfects: 0, helped: false, down: false, used: false, landed: null, hit: false, fight: false, gate: 0, done: false });
    this.items.lastCube = Infinity; this.items.pickItem = () => 'nitro'; this.items.canCollect = r => r.isPlayer;
    this.coins.list = [];
  }
  get trackGen() { return TutorGen; }

  // 출발선에 옆으로 늘어선 8명. 플레이어는 가운데
  spawnInitial() {
    const T = this.world.terrain, put = (o, k) => { const x = START_X + k * 84, r = new Racer(Object.assign({ x, y: T.heightAt(x) - R, vx: 0, maxDur: CFG.maxDur }, o)); this.racers.push(r); return r; };
    const me = playerHue(), hue = h => Math.min(Math.abs(h - me), 360 - Math.abs(h - me)) < 25 ? 322 : h;   // 내가 고른 색과 겹치면 비워 둔 분홍을 쓴다
    this._player = put({ name: 'YOU', hue: me, isPlayer: true }, 0);
    this.rival = put({ name: 'RED', hue: hue(0) }, 1);
    [-1, 2, -2, 3, -3, -4].forEach((k, i) => put({ name: AI_NAMES[i], hue: hue([52, 135, 200, 262, 88, 28][i]) }, k));
    this.racers.forEach((r, i) => { r.goal = 2250 + i * 55; });
    this.rankAll();
  }
  stagger() { for (const r of this.racers) r.vx = r.isPlayer ? 1150 : 1300; }

  // ---------- 진행 (물리) ----------
  update(dt) {
    if (this.phase === 'countdown') { super.update(dt); if (this.phase === 'run') this.go(1); return; }
    const p = this._player; this.time += dt; this.dt = dt;
    if (this.scene === 1) p.holding = p.grounded;                       // 첫 점프는 계속 누르고 있어도 자연스럽게 착지한다
    for (const r of this.racers) if (!r.isPlayer) this.drive(r, p, dt);
    this.items.step(dt);
    for (const r of this.racers) r.step(dt, this.world);
    if (this.fight) { const all = this.racers; this.racers = [p, this.rival]; this.collide(); this.racers = all; }   // 부딪힐 수 있는 상대는 니트로로 쫓는 동안의 빨간 레이서뿐
    this.items.move(dt); this.coins.step(); this.rankAll();
    this.gen.limit = p.x + TUT_LOOK; this.gen.ensure();
  }
  drive(r, p, dt) {
    if (r.state !== 'race') return;
    r.holding = r.grounded;
    const v = r.goal == null ? r.cruise : clamp(p.vx + (p.x + r.goal - r.x) * 1.1, 500, 3600);
    r.vx += (v - r.vx) * Math.min(1, dt * 3);
  }

  // ---------- 진행 (장면). rdt = 실제 시간 ----------
  go(n) { this.scene = n; this.step = ''; this.stepT = 0; this.tries = 0; }
  to(s) { this.step = s; this.stepT = 0; }
  note(big, tone, sec = 1.5) { this.msg = { big, tone, t: sec }; Bus.emit('tutor', tone); }
  tick(rdt) {
    if (this.phase !== 'run' || this.done) return;
    this.stepT += rdt; this.scale = 1; this.say = this.look = null;     // look: 카메라가 앞을 내다보는 거리를 잠깐 바꾼다
    if (this.down) this.used = true;   // down: 지금 버튼을 누르고 있다 (main.js)
    if (this.msg && (this.msg.t -= rdt) <= 0) this.msg = null;
    this['scene' + this.scene](this._player);
    if (!this.say) this.say = this.msg;
    this.landed = null;
    this.timeScale += (this.scale - this.timeScale) * Math.min(1, rdt * (this.scale < this.timeScale ? 22 : 9));
  }
  coin(x, y, air) { this.coins.put(x, y, air); this.coins.list.sort((a, b) => a.x - b.x); }
  floor(x, n) { for (let i = 0; i < n; i++) this.coin(x + i * 130, this.world.terrain.heightAt(x + i * 130) - 34, false); }

  // 지금 속도로 달려 jx에서 뛰면 실제로 그리는 궤적 위에 코인을 놓는다
  arc(jx) {
    const p = this._player, T = this.world.terrain, g = new Racer({ name: 'guide', hue: 0, x: p.x, y: p.y, vx: p.vx, maxDur: 1 }), path = [];
    this.gen.grow(jx + 2600); g.vy = p.vy; g.coinMul = p.coinMul; let up = false;
    Bus.mute = true;
    for (let i = 0; i < 900; i++) {
      if (!up && g.grounded && g.x >= jx) { g.doJump(); up = true; }
      for (let k = 0; k < 5; k++) g.substep(1 / 300, g.grounded, T);
      if (g.noSnapT > 0) g.noSnapT -= 1 / 60;
      if (up) { if (g.grounded) break; path.push([g.x, g.y]); }
    }
    Bus.mute = false;
    for (let i = 0; i < 7; i++) { const q = path[Math.floor((0.12 + 0.76 * i / 6) * (path.length - 1))]; if (q) this.coin(q[0], q[1], true); }
    this.jx = jx; this.j0 = p.s.jumps;
  }

  // SCENE 01 첫 점프
  scene1(p) {
    const jumped = p.s.jumps > this.j0, say = { big: this.down && this.stepT > 1.2 ? '뗐다가 다시 톡!' : '점프!', key: 'main', act: 'press' };
    if (!this.step) { if (!this.tries) { this.floor(p.x + 650, 8); this.arc(p.x + 2700); } else this.arc(p.x + 1800); this.to('run'); }
    else if (this.step === 'run') {
      if (p.x < this.jx) return;
      if (!p.grounded) { this.to('air'); return; }                       // 안내 전에 이미 스스로 뛰었다
      p.jumpCd = 0; this.j0 = p.s.jumps; this.to('wait'); Bus.emit('tutor', 'ask');
    } else if (this.step === 'wait' || this.step === 'free') {
      this.say = say; if (this.step === 'wait') this.scale = 0.02;
      if (jumped) { this.note('좋아요!', 'good'); this.to('air'); }
      else if (this.step === 'wait' && this.stepT > TUT_WAIT) this.to('free');
      else if (p.x > this.jx + 1100) { if (++this.tries < 2) this.step = ''; else this.go(2); }
    } else if (this.step === 'air') {
      if (!this.ramp) this.ramp = this.gen.ramp();                       // 떠 있는 동안 다음 점프대를 미리 깐다
      if (p.grounded && this.stepT > 0.25) this.go(2);
    }
  }

  // SCENE 02 꾹 → 떼기 = PERFECT
  scene2(p) {
    const pr = p.grounded ? null : p.predictLanding(this.world.terrain, 1), t = pr ? pr.t : 0, held = p.holding && !p.grounded && p.airHeld, pw = Math.min(0.2, CFG.perfectWin);
    if (!this.step) { if (!this.ramp) this.ramp = this.gen.ramp(); this.early = this.used = false; this.to('run'); return; }
    if (this.step !== 'run' && (this.landed || p.grounded)) { this.result2(this.landed); return; }
    if (this.step === 'run') {
      if (p.x > this.ramp.lip - 150 && !p.grounded && p.airTime > 0.14 && t > 0.4) { this.to(held ? 'hold' : 'press'); Bus.emit('tutor', 'ask'); }
      else if (p.x > this.ramp.end) this.result2(null);
    } else if (this.step === 'press' || this.step === 'free') {
      this.say = { big: this.down && this.stepT > 1.2 ? '뗐다가 다시 꾹!' : this.early ? '아직이에요! 다시 꾹!' : '꾹 누르세요!', key: 'main', act: 'hold' };
      if (this.step === 'press') this.scale = this.down ? 0.4 : 0.04;      // 누르는 순간 바로 움직인다
      if (held) this.to('hold'); else if (this.step === 'press' && this.stepT > TUT_WAIT) this.to('free');
    } else if (this.step === 'hold') {
      this.say = { big: '그대로 꾹—', key: 'main', act: 'hold' }; this.scale = 0.75;
      if (!held) { if (t > pw * 0.95) { this.early = true; this.to('press'); } else this.to('land'); }
      else if (t <= pw * 0.8) { this.to('release'); Bus.emit('tutor', 'ask'); }
    } else if (this.step === 'release') {
      this.say = { big: '지금 떼세요!', key: 'main', act: 'release' }; this.scale = 0.05;
      if (!held) this.to('land');
    } else this.scale = 0.6;
  }
  result2(q) {
    this.ramp = null;
    if (q === 'perfect') { this.note('완벽해요! 속도가 확 붙었죠?', 'good', 1.6); this.go(this.helped ? 4 : 3); return; }
    this.note(q === 'late' ? '아깝다! 땅에 닿기 직전에 떼요' : q === 'great' || q === 'early' ? '거의 됐어요! 조금만 더 늦게' : '공중에서 꾹 눌러 봐요', 'retry', 1.8);
    if (!this.used) this.tries++;                                        // 아예 누르지 않는 사람은 오래 붙잡지 않는다
    if (this.helped || ++this.tries >= 3) this.go(this.helped ? 4 : 3); else this.step = '';
  }

  // SCENE 03 리듬: 자유롭게
  scene3(p) {
    if (!this.step) {
      for (let i = 0; i < 4; i++) { const h = this.gen.hop(); for (let k = 0; k < 4; k++) { const x = h.lip + 150 + k * 190, t = (x - h.lip) / 1800; this.coin(x, h.y - R - 520 * t + 1150 * t * t, true); } }
      this.end3 = this.gen.x; this.hits = 0; this.used = false; this.to('run');
    }
    if (this.landed === 'perfect') { this.hits++; this.perfects++; }
    const air = !p.grounded && p.airTime > 0.08, pr = air && p.predictLanding(this.world.terrain, 1);
    this.say = { big: '', steps: air ? (pr && pr.t <= CFG.perfectWin && p.airHeld ? 2 : 1) : 0 };
    if (p.x > this.end3 && p.grounded) { if (this.hits || this.helped || !this.used) this.go(4); else { this.helped = true; this.go(2); } }   // 한 번도 못 했으면 한 번 더 도와준다
  }

  // SCENE 04 첫 아이템
  scene4(p) {
    const v = this.rival;
    if (!CFG.items || CFG.crashMode === 'OFF') { this.go(6); return; }
    if (!this.step) {
      const x = p.x + 2300; this.gen.grow(x + 5200);
      const g = { list: [{ x, y: this.world.terrain.heightAt(x) - 48, taken: new Set() }], endX: x }; this.items.groups.push(g); Bus.emit('cubes', g);
      this.call(v, p); this.to('run');
    } else if (this.step === 'run') {
      this.say = { big: '빛기둥을 통과하면 아이템!', small: true };
      if (p.bag.length) { this.to('use'); Bus.emit('tutor', 'ask'); }
    } else if (this.step === 'again') {                                  // 뛰어넘어 버렸다: 빨간 레이서가 다시 앞으로
      this.say = { big: '한 번 더 들이받아요!', small: true };
      if (this.stepT > 1 && v.x - p.x < 1150 || this.stepT > 4) { this.items.setBag(p, ['nitro']); Bus.emit('itemGet', p, 'nitro'); this.to('use'); }
    } else {
      this.say = { big: '🔥 니트로 — 폭발적인 가속!', key: 'item', act: 'press' };
      if (this.step === 'use') this.scale = 0.03;
      if (p.fx.nitro) { this.fight = true; this.hit = false; v.goal = null; v.cruise = 1300; const n = this.tries; this.go(5); this.tries = n; }
      else if (this.step === 'use' && this.stepT > TUT_WAIT + 1) this.to('free');
      else if (this.step === 'free' && this.stepT > 5) this.go(6);
    }
  }
  call(v, p) { v.x = p.x + 2250; v.y = this.world.terrain.heightAt(v.x) - R; v.vx = p.vx; v.vy = 0; v.grounded = true; v.goal = 850; v.coins = 24; v.dur = v.maxDur; }

  // SCENE 05 첫 CRASH
  scene5(p) {
    const v = this.rival, gap = v.x - p.x;
    if (!this.step) this.to('chase');
    if (this.step === 'chase') {
      this.say = { big: '그대로 들이받아요!', small: true };
      if (this.hit) { this.fight = false; v.goal = null; v.cruise = 900; this.finale(); this.to('hit'); return; }
      if (gap < 800) this.look = -100;
      if (gap > 0 && gap < 300) this.scale = 0.35;
      if (gap < -160 || this.stepT > 5) {
        this.fight = false; const n = this.tries + 1; if (n > 2) { this.go(6); return; }
        this.call(v, p); this.go(4); this.tries = n; this.step = 'again';
      }
      return;
    }
    if (this.stepT < 1.1) { this.scale = 0.25; this.look = -260; }       // 뒤로 날아가는 상대의 표정을 볼 시간
    this.say = this.stepT < 2.5 ? { big: '높은 속도로 상대를 들이받으면 CRASH!', tone: 'good' } : { big: '하트를 모두 잃으면 탈락!', hearts: true };
    if (this.stepT > 4.7 || p.x > this.gate - 4200) this.go(6);
  }

  // SCENE 06 게이트 → 실전
  finale() {
    if (this.gate) return;
    const g = this.gen; this.gen.grow(this._player.x + TUT_LOOK);
    g.hop(); g.pad(g.x + 100, g.x + 280, 'speed'); this.lineAt(() => g.hold(1300)); g.hop();
    g.seg(400, 0.3); this.lineAt(() => g.hold(2000)); g.pad(g.x - 500, g.x - 320, 'speed'); g.seg(400, 0.05); this.lineAt(() => g.hold(3300));
    this.gate = g.x; g.hold(1500);
    this.world.finishes.push({ x: this.gate, from: START_X, idx: 0, order: [], resolved: false, slots: 0, label: '▶ ROUND 1' });
  }
  lineAt(lay) { const x = this.gen.x; lay(); this.floor(x + 300, 5); }
  scene6(p) {
    if (!this.step) { this.finale(); this.racers.forEach((r, i) => { if (!r.isPlayer && r.state === 'race') { r.goal = (i - 4) * 95 + (i >= 4 ? 95 : 0); if (Math.abs(r.x - p.x) > 2600) { r.x = p.x - 2300; r.y = this.world.terrain.heightAt(r.x) - R; r.vy = 0; r.vx = p.vx; } } }); this.to('run'); }
    this.say = { big: `${CFG.surviveRank}등 안에 들어오세요!`, sub: `${CFG.surviveRank + 1}등부터 하트 하나를 잃어요!`, hearts: true };
    if (p.x >= this.gate) { this.done = true; this.timeScale = 1; }
  }
}
Bus.on('land', (r, q) => { const t = Race.current; if (t && t.tutor && r.isPlayer) t.landed = q; });
Bus.on('crash', w => { const t = Race.current; if (t && t.tutor && w.isPlayer) t.hit = true; });
LAB.TutorRace = TutorRace;
