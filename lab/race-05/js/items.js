'use strict';
// =====================================================================
//  아이템 — 누가(레이서) 무엇을(ITEMS) 언제(시전 → 발동 → 지속 → 종료) 쓰는가. 화면과 입력은 모른다.
//   · 키보드 · 모바일 버튼 · 테스트 바 · AI(itemai.js)가 모두 race.items.use(레이서) 하나만 부른다.
//   · 레이서의 아이템 상태:  bag [앞칸, 뒷칸]  /  cast {id,t,T} 시전 예고  /  fx {id:{t,T}} 지속 효과
//   · 아이템은 내구도를 절대 깎지 않는다. 내구도는 몸으로 하는 CRASH(Race.onContact)만 깎는다.
// =====================================================================
const ITEMS = {
  nitro: {
    label: '니트로', color: '#ff7a1f', cast: () => 0, dur: () => CFG.nitroDur,
    fire(r) { const f = r.forwardDir(); r.vx += f.x * 420 * CFG.nitroPow; r.vy += f.y * 420 * CFG.nitroPow; },
    step(r, race, e, dt) { const f = r.forwardDir(), a = 2100 * CFG.nitroPow * dt; r.vx += f.x * a; r.vy += f.y * a; r.boostT = Math.max(r.boostT, 0.35); },
  },
  bubble: { label: '버블', color: '#4fd8ff', cast: () => 0, dur: () => CFG.bubbleDur },   // 방어는 ItemSystem.guard
  missile: { label: '미사일', color: '#ff3b4e', cast: () => CFG.missileCast, fire(r, race) { race.items.launch(r); } },
  sound: { label: '소리폭탄', color: '#c65bff', cast: () => CFG.soundCast, fire(r, race) { race.items.boom(r); } },
  stealth: { label: '은신', color: '#b9c6ff', cast: () => 0, dur: () => CFG.stealthDur },  // 접촉 규칙은 Race.onContact / collide
};
const ITEM_IDS = Object.keys(ITEMS);
const MISSILE_R = 22;           // 로켓 반지름. 바닥에 붙어 달리므로 약 45px만 떠도 피한다
const CUBE_R = 62;              // 큐브 획득 거리 (빠르게 지나가도 먹히도록 넉넉하게)
const BAG_MAX = 2;
// 큐브 확률 (니트로 / 버블 / 미사일 / 소리폭탄 / 은신). 순위 확률 × 역할 선호 → 합이 100%가 되게 나눈다
const RANK_ODDS = { LEAD: [10, 25, 0, 50, 15], SAFE: [20, 25, 20, 20, 15], CUT: [20, 25, 20, 20, 15], OUT: [30, 10, 30, 10, 20], TAIL: [40, 5, 25, 5, 25] };
const ROLE_ODDS = { NORMAL: [1, 1, 1, 1, 1], RIVAL: [1.3, 1, 1.2, 0.7, 1.1], JOKER: [0.8, 0.5, 1.4, 2, 1.1], HIDDEN: [1.6, 0.7, 0.7, 0.5, 1.6] };

// 점 (px,py)에서 선분까지의 거리² — 한 프레임에 지나간 길 전체로 판정한다
function segDist2(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy;
  const t = L > 0 ? clamp(((px - x0) * dx + (py - y0) * dy) / L, 0, 1) : 0;
  const ex = x0 + dx * t - px, ey = y0 + dy * t - py;
  return ex * ex + ey * ey;
}

class ItemSystem {
  constructor(race) {
    this.race = race;
    this.rng = mulberry32(race.seed ^ 0x17e3a5); // 별도 난수: 지형·AI의 난수 순서를 건드리지 않는다
    this.missiles = []; this.groups = []; this.callCube = false; this.deck = [];
    this.aims = [];              // AI가 최근에 아이템으로 노린 대상 {id, by, t} → 한 명에게 몰리지 않게 (itemai.js)
  }

  // ---------- 보관함 ----------
  canCollect(r) { return r.isPlayer || CFG.aiCollect; }
  give(r, id) {
    if (!ITEMS[id] || !r.alive || r.bag.length >= BAG_MAX) return false;
    r.bag.push(id); this.race.stats.itemGet(r, id, this.race); Bus.emit('itemGet', r, id); return true;
  }
  // 보관함을 통째로 지정 (테스트용)
  setBag(r, ids) { if (!r.alive) return; this.cancelCast(r); this.race.stats.itemHeld.delete(r); r.bag = ids.filter(id => ITEMS[id]).slice(0, BAG_MAX); }
  swap(r) {
    if (r.cast || r.bag.length < 2) return false;
    r.bag.reverse(); Bus.emit('itemSwap', r); return true;
  }
  canUse(r) { return CFG.items && this.race.phase === 'run' && !!r.bag[0] && !r.cast && (r.state === 'race' || r.state === 'recover'); }
  // 앞칸 사용. 예고가 있는 아이템은 시전이 끝나는 순간 소모된다 → 시전 중 CRASH당하면 취소되고 아이템은 남는다
  use(r) {
    if (!this.canUse(r)) return false;
    const id = r.bag[0], T = ITEMS[id].cast();
    Bus.emit('itemUse', r, id, T);
    if (T > 0) r.cast = { id, t: 0, T }; else this.fire(r, id);
    return true;
  }
  fire(r, id) {
    const it = ITEMS[id];
    r.bag.shift();
    if (CFG.itemInf && r.isPlayer) r.bag.push(id);       // 무제한: 쓴 아이템이 뒤로 돌아 E·E로 조합을 반복
    if (it.dur) r.fx[id] = { t: 0, T: it.dur() };        // 같은 아이템은 중첩 대신 시간 갱신
    if (it.fire) it.fire(r, this.race);
    this.race.stats.itemUse(r, id, this.race);
    Bus.emit('itemFire', r, id);
  }
  end(r, id, why) { const e = r.fx[id]; if (!e) return; delete r.fx[id]; Bus.emit('itemEnd', r, id, why); }
  cancelCast(r) { if (r.cast) { const id = r.cast.id; r.cast = null; Bus.emit('itemCancel', r, id); } }
  // CRASH 패배: 시전과 공격 효과가 끊긴다 (보관한 아이템은 유지)
  onCrashed(r) { this.cancelCast(r); for (const id of Object.keys(r.fx)) this.end(r, id, 'crash'); }
  // 탈락: 전부 정리. 이미 쏜 미사일은 계속 달린다
  clear(r) { r.cast = null; r.fx = {}; r.bag = []; r.itemThrust = 1; }

  // 버블: 유효한 공격 한 번을 막고 터진다. 약한 몸싸움은 애초에 여기로 오지 않는다
  guard(r, by, kind) {
    // 같은 상대가 튕기며 연달아 닿는 것은 '같은 한 번의 공격'
    if (kind === 'crash' && r.guardBy === by.id && this.race.time < r.guardT) return true;
    if (!r.fx.bubble) return false;
    if (kind === 'crash') { r.guardBy = by.id; r.guardT = this.race.time + 0.6; }
    this.end(r, 'bubble', 'block');
    this.race.stats.itemBlock(r, kind);
    Bus.emit('block', r, by, kind);
    return true;
  }

  // ---------- 진행 (레이서 이동 전): 시전 · 지속 효과 ----------
  step(dt) {
    for (const r of this.race.racers) {
      if (!r.alive) continue;
      if (r.cast && (r.cast.t += dt) >= r.cast.T) { const id = r.cast.id; r.cast = null; this.fire(r, id); }
      let th = 1;
      for (const id of Object.keys(r.fx)) {
        const e = r.fx[id];
        if (id === 'stun' && !e.down) { if (r.grounded) e.down = true; else { th = 0; continue; } }   // 스턴은 떨어진 순간부터 센다
        e.t += dt;
        if (e.t >= e.T) { this.end(r, id, 'time'); if (id === 'stun' || id === 'slow') r.safeT = this.race.time + CFG.itemSafe; continue; }
        if (id === 'slow') th *= 0.3;
        else if (id === 'stun') th = 0;
        else if (id === 'stealth') th *= 1 + CFG.stealthSpd;
        if (ITEMS[id] && ITEMS[id].step && r.state === 'race') ITEMS[id].step(r, this.race, e, dt);
      }
      r.itemThrust = th;
    }
  }
  // ---------- 진행 (레이서 이동 후): 미사일 · 큐브 ----------
  move(dt) { this.moveMissiles(dt); this.moveCubes(dt); }

  // 맞을 수 있는 상태인가 (출발 보호 · 탈선 · CRASH 무적 제외). 은신 중에도 아이템은 맞는다
  // 아이템에 맞아 느려진 동안과 풀린 뒤 itemSafe초는 다시 맞지 않는다 (연속 피격 방지, CRASH는 그대로)
  hittable(r, owner) { return r !== owner && r.alive && !r.shielded && !this.safe(r); }
  safe(r) { return CFG.itemSafe > 0 && (!!r.fx.stun || !!r.fx.slow || this.race.time < r.safeT); }

  // ---------- 미사일: 트랙 표면을 따라 앞으로만 달린다 ----------
  launch(r) {
    const x = r.x + R + MISSILE_R;
    this.missiles.push({ owner: r, x, y: this.race.world.terrain.heightAt(x) - MISSILE_R, v: 0, t: 0, dead: false });
  }
  moveMissiles(dt) {
    const T = this.race.world.terrain;
    for (const m of this.missiles) {
      m.t += dt;
      if (m.t > CFG.missileLife) { m.dead = true; Bus.emit('missileEnd', m); continue; }
      // 쏜 사람이 가속해도 항상 그보다 빠르다
      m.v = Math.max(m.v, 2400 * CFG.missileSpd, (m.owner.alive ? m.owner.vx : 0) + 1100 * CFG.missileSpd);
      const n = Math.max(1, Math.ceil(m.v * dt / 14)), x0 = m.x;
      for (let i = 1; i <= n && !m.dead; i++) {
        const k = i / n; m.x = x0 + m.v * dt * k; m.y = T.heightAt(m.x) - MISSILE_R;
        for (const o of this.race.racers) {
          if (!this.hittable(o, m.owner)) continue;
          const dx = lerp(o.x0, o.x, k) - m.x, dy = lerp(o.y0, o.y, k) - m.y;
          if (dx * dx + dy * dy > (R + MISSILE_R) ** 2) continue;
          m.dead = true; this.hitMissile(m, o); break;
        }
      }
    }
    if (this.missiles.length) this.missiles = this.missiles.filter(m => !m.dead);
  }
  hitMissile(m, o) {
    if (this.guard(o, m.owner, 'missile')) return;
    const k = 1 - CFG.missileSlow;
    o.vx = Math.max(Math.min(o.vx, 120), o.vx * k); o.vy *= k;
    o.boostT = 0; o.streak = 0;
    this.end(o, 'nitro', 'hit');
    o.fx.slow = { t: 0, T: CFG.missileStun };     // 무적은 주지 않는다 → 이어서 몸으로 들이받을 수 있다
    o.slowBy = m.owner.id; o.slowAt = o.hitAt = this.race.time;
    this.race.stats.itemHit(m.owner, o, 'missile', this.race);
    Bus.emit('itemHit', m.owner, o, 'missile');
  }

  // ---------- 소리폭탄: 발동 순간 시전자 주변 원 안의 모두 ----------
  boom(r) {
    const rad = CFG.soundRad * PX_PER_M, hits = [];
    for (const o of this.race.racers) {
      if (!this.hittable(o, r)) continue;
      const dx = o.x - r.x, dy = o.y - r.y, d = Math.hypot(dx, dy);
      if (d > rad + R || this.guard(o, r, 'sound')) continue;
      const p = CFG.soundPow * lerp(1, 0.6, clamp(d / rad, 0, 1)), v0 = o.vx;
      // 뒤쪽 상대는 뒤로, 앞쪽 상대는 위로 밀린다. 앞으로 밀어 거리 이득을 주지 않도록 원래보다 빨라질 수 없다
      const push = dx >= 0 ? 0 : -650 * p;
      o.vx = Math.max(Math.min(v0, 120), Math.min(v0, v0 * (1 - CFG.soundSlow) + push));
      o.vy = Math.min(o.vy, 0) - 950 * p;
      o.grounded = false; o.noSnapT = 0.3; o.airTime = 0.01; o.manualAir = true; o.boostT = 0; o.resetAir();
      this.end(o, 'nitro', 'hit');
      if (CFG.soundStun > 0) o.fx.stun = { t: 0, T: CFG.soundStun };
      o.hitAt = this.race.time;
      this.race.stats.itemHit(r, o, 'sound', this.race);
      hits.push(o);
    }
    Bus.emit('boom', r, rad, hits);
  }

  // ---------- 큐브: 시간마다 앞쪽에 한 묶음. 개체마다 따로 먹는다 (누가 먹어도 남의 큐브는 그대로) ----------
  // 순위대는 '선두 / 생존권 / 생존 경계 / 탈락 경계 / 최하위권' 의 뜻으로 나눈다 → 참가자 수와 생존 순위가 바뀌어도 유지
  band(rank, n) {
    const S = Math.min(CFG.surviveRank, n);
    return rank === 1 ? 'LEAD' : rank < S ? 'SAFE' : rank === S ? 'CUT' : rank <= S + Math.max(1, Math.round((n - S) / 4)) ? 'OUT' : 'TAIL';
  }
  bandOf(r) { let k = 1, n = 0; for (const o of this.race.racers) if (o.alive) { n++; if (o.x > r.x) k++; } return this.band(k, n); } // 획득하는 순간의 실제 위치
  odds(r) {
    const w = (CFG.rankOdds ? RANK_ODDS[this.bandOf(r)] : [20, 20, 20, 20, 20]).map((v, i) => v * (CFG.roleOdds && r.brain ? ROLE_ODDS[r.role || 'NORMAL'][i] : 1));
    const sum = w.reduce((p, v) => p + v, 0); return w.map(v => v / sum);
  }
  pickItem(r) {
    const fix = r.isPlayer ? CFG.itemFix : CFG.aiFix;
    if (fix !== 'RANDOM') return fix;
    const w = this.odds(r);
    if (w.every(v => Math.abs(v - 0.2) < 1e-9)) {   // 균등: 5종이 고르게 나오는 카드 뽑기 (LAB 03 방식)
      if (!this.deck.length) { this.deck = ITEM_IDS.slice(); for (let i = this.deck.length - 1; i > 0; i--) { const j = this.rng.int(0, i); [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]]; } }
      return this.deck.pop();
    }
    let x = this.rng(); for (let i = 0; i < w.length; i++) if ((x -= w[i]) < 0) return ITEM_IDS[i];
    return ITEM_IDS[w.findIndex(v => v > 0)];
  }
  // 이 레이서 앞에 있는, 아직 안 먹은 가장 가까운 큐브
  nextCube(r) {
    let b = null;
    for (const g of this.groups) for (const c of g.list) if (c.x > r.x && !c.taken.has(r.id) && (!b || c.x < b.x)) b = c;
    return b;
  }
  moveCubes() {
    const race = this.race, p = race.player;
    if (!CFG.items || race.phase !== 'run') { this.groups = []; return; }
    const due = this.lastCube === undefined ? CFG.cubeFirst : this.lastCube + CFG.cubeEvery; // 설정을 바꾸면 바로 반영된다
    if ((this.callCube || race.time >= due) && !this.groups.some(g => p.x <= g.endX + 250)) { this.callCube = false; this.lastCube = race.time; this.spawnCubes(); }
    for (const g of this.groups) for (const c of g.list) for (const r of race.racers) {
      if (!r.alive || c.taken.has(r.id) || !this.canCollect(r) || r.bag.length >= BAG_MAX) continue;
      // 높이는 보지 않는다: 바닥 · 점프 · 높은 공중, 어떤 길로 지나가도 먹는다
      if (!(r.x0 < c.x && r.x >= c.x) && segDist2(c.x, c.y, r.x0, r.y0, r.x, r.y) > (CUBE_R + R) ** 2) continue;
      c.taken.add(r.id);
      this.give(r, this.pickItem(r)); Bus.emit('cubeTake', r, c);
    }
    // 뒤처진 개체까지 모두 지나간 뒤에 치운다
    if (this.groups.length) this.groups = this.groups.filter(g => race.racers.some(r => r.alive && this.canCollect(r) && r.x <= g.endX + 250));
  }
  spawnCubes() {
    const W0 = this.race.world, T = W0.terrain, p = this.race.player, v = Math.max(p.vx, 900);
    // 가장 앞선 개체보다도 앞에 놓아 모두가 지나가게 한다
    let front = p.x; for (const r of this.race.racers) if (r.alive && this.canCollect(r)) front = Math.max(front, r.x);
    // 완만하고 점프 패드가 없는 곳을 고른다 (공중으로 지나칠 자리 피하기)
    this.race.gen.ensure(front + v * 2 + 7000);
    let x = front + v * 2, best = x, bs = 1e9;
    for (let k = 0; k < 24; k++, x += 120) {
      let s = 0; for (let q = -600; q <= 400; q += 50) s = Math.max(s, Math.abs(T.slopeAt(x + q)));
      if (W0.pads.some(d => d.x2 > x - 1300 && d.x1 < x + 300)) s += 2;
      s += k * 0.02; if (s < bs) { bs = s; best = x; }
    }
    // 바닥과 점프 높이에 번갈아 배치. 간격은 점프 한 번의 정점에 맞춘다
    const g = G * 1.3, up = CFG.manualJump ? Math.min(260, CFG.jumpPower ** 2 / (2 * g)) : 0, gap = clamp(v * CFG.jumpPower / g, 320, 1100);
    const list = [];
    for (let i = 0; i < CFG.cubeCount; i++) { const cx = best + i * gap; list.push({ x: cx, y: T.heightAt(cx) - 48 - (i % 2 ? up : 0), taken: new Set() }); }
    const group = { list, endX: list[list.length - 1].x };
    this.groups.push(group); Bus.emit('cubes', group);
  }
}
LAB.ITEMS = ITEMS; LAB.ItemSystem = ItemSystem;
