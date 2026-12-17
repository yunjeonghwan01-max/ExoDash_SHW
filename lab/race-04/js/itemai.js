'use strict';
// =====================================================================
//  LAB 04 AI 아이템 두뇌 — '언제 무엇을 쓸까'만 정한다. 효과와 판정은 플레이어와 똑같이 race.items.use() 하나뿐.
//   · 이따금 상황을 보고(decide) → 손이 움직일 시간을 두고(queue) → 쓰기 직전에 다시 확인한다(valid).
//   · 남의 공격은 화면에 보이는 예고(cast) · 날아오는 미사일 · 접근 속도로만 알아챈다. 못 알아채기도 하고, 반응 시간이 든다.
//   · 난수는 따로 쓴다: 아이템을 끄면 주행 AI의 결과가 LAB 02 · 03과 똑같다.
// =====================================================================
const COMBOS = { missile: ['nitro'], stealth: ['sound', 'nitro'], bubble: ['nitro'], sound: ['nitro'] };  // 앞 아이템 → 이어 쓸 아이템
const LV_COMBO = [0.4, 0.65, 0.9, 0.95];       // 행동 수준 LV.1~4별 조합 시도 확률
const isAttack = id => id === 'missile' || id === 'sound';

class ItemMind {
  constructor(r) {
    this.r = r; this.rng = mulberry32((r.brain.phase * 1e8) ^ (r.nextFin * 7919 + 0x4c41));
    this.wait = 0.5; this.had = 0; this.held = 0; this.queue = null; this.follow = null; this.alarms = []; this.last = null;
    this.noticed = new WeakSet(); this.crashSeen = new Map(); this.scanT = this.rng() * 0.1; this.will = new Map();
  }
}

const ItemAI = {
  mind(r) { const b = r.brain; if (!b.im || b.im.r !== r) b.im = new ItemMind(r); return b.im; },
  react(r, m) { return (r.brain.p.react + 0.12 * (1 - r.brain.sk) + m.rng.range(0.06, 0.32)) * CFG.itemReact; },

  think(r, race, dt) {
    if (r.isPlayer || !CFG.items || !CFG.aiUse || race.phase !== 'run' || !r.brain.mods) return;
    const m = this.mind(r), bag = r.bag;
    if (r.state !== 'race' || r.ghostT > 0) { m.queue = m.follow = null; m.alarms.length = 0; return; }
    this.watch(r, race, m, dt);
    this.hunt(r, race, m);
    if (bag.length > m.had) m.wait = Math.max(m.wait, m.rng.range(0.7, 3) / Math.sqrt(Math.max(0.3, CFG.itemAct)));   // 얻자마자 쓰지 않는다 (개체마다 다른 여유)
    if (bag.length > m.had) m.saver = m.rng() < 0.6 * CFG.itemCombo * r.brain.sk;
    m.had = bag.length;
    if (r.cast) return;
    if (m.follow) this.chain(r, race, m);
    if (m.queue) { this.act(r, race, m, dt); return; }
    if (CFG.roundRamp && race.curFin === 0) { m.early = true; m.held = 0; }
    else if (m.early) { m.early = false; m.wait = Math.max(m.wait, m.rng.range(0, 9) * CFG.itemEarly); }   // 아껴 둔 것을 2라운드 시작에 한꺼번에 쏟지 않게 흩는다
    if (!bag.length) { m.held = 0; return; }
    m.held += dt; m.wait -= dt;
    if (m.wait > 0 || m.follow) return;
    m.wait = m.rng.range(0.25, 0.6) * lerp(1.4, 0.8, r.brain.sk);
    this.decide(r, race, m);
  },

  // ---------- 공격 신호를 알아채고 대응 ----------
  watch(r, race, m, dt) {
    const b = r.brain, t = race.time, I = race.items;
    if ((m.scanT -= dt) <= 0) {
      m.scanT = 0.1;
      const spot = (key, kind, src) => {
        if (m.noticed.has(key)) return; m.noticed.add(key);
        const sharp = CFG.itemRoles && r.role === 'RIVAL' && src.isPlayer ? 0.15 : 0;      // RIVAL은 플레이어의 움직임을 더 주시한다
        if (m.rng() < lerp(0.35, 0.85, b.sk) + sharp) m.alarms.push({ kind, src, key, at: t + this.react(r, m) });
      };
      for (const o of race.racers) {
        if (o === r || !o.alive || !o.cast) continue;
        const g = (r.x - o.x) / M;
        if (o.cast.id === 'missile' && g > 0 && g < 50 && this.firstAhead(o, race) === r) spot(o.cast, 'aim', o);
        if (o.cast.id === 'sound' && Math.abs(g) < CFG.soundRad * 1.05) spot(o.cast, 'sound', o);
      }
      for (const q of I.missiles) if (q.owner !== r && q.x < r.x && r.x - q.x < 70 * M) spot(q, 'missile', q.owner);
      const th = r.bag.length && b.threat(r, race);
      if (th && t - (m.crashSeen.get(th.o.id) || -9) > 3) { m.crashSeen.set(th.o.id, t); spot({}, 'crash', th.o); }
    }
    for (let i = m.alarms.length - 1; i >= 0; i--) {
      const a = m.alarms[i]; if (t < a.at) continue;
      const has = id => r.bag.includes(id) && !r.fx[id] && !r.cast;
      if (t > a.at + 1.5 || r.fx.bubble || a.key.dead || (a.kind === 'aim' || a.kind === 'sound') && a.src.cast !== a.key) { m.alarms.splice(i, 1); continue; }
      const id = has('bubble') ? 'bubble' : a.kind === 'crash' && has('stealth') ? 'stealth' : null;
      if (id) { m.queue = { id, t: 0, why: 'guard', force: true }; m.follow = null; m.alarms.splice(i, 1); continue; }
      if (a.kind !== 'missile') { m.alarms.splice(i, 1); continue; }
      // 막을 것이 없으면 점프로 피한다. 회피 성향이 낮거나 서툴면 못 한다
      if (a.jump === undefined) a.jump = CFG.aiJump && CFG.manualJump && m.rng() < 0.15 + 0.5 * b.p.evade + 0.25 * b.sk;
      if (!a.jump) { m.alarms.splice(i, 1); continue; }
      const tc = (r.x - a.key.x) / Math.max(200, a.key.v - r.vx);
      if (tc < 0.3) { if (r.grounded && r.jumpCd <= 0) { b.jump(r, 'dodge!'); race.stats.tally(r).dodged++; } m.alarms.splice(i, 1); }
    }
  },
  // o가 미사일을 쏘면 맞을 개체 (지금 바닥에 있는 가장 가까운 앞)
  firstAhead(o, race) { let f = null; for (const q of race.racers) if (q.x > o.x && race.items.hittable(q, o) && (!f || q.x < f.x)) f = q; return f; },

  // 내 미사일에 맞아 느려진 상대 → 몸으로 들이받으러 간다 (기존 strike 행동을 그대로 쓴다)
  hunt(r, race, m) {
    if (CFG.aiModel === 'LAB01') return;
    for (const o of race.racers) {
      if (o.slowBy !== r.id || m.hunted === o.slowAt || race.time - o.slowAt > 1 || race.time - o.slowAt < 0.15) continue;
      m.hunted = o.slowAt;
      const b = r.brain, g = (o.x - r.x) / M;
      if (g < 2 || g > 45 || m.rng() > (0.45 + 0.6 * b.p.aggro) * Math.min(1.3, CFG.aggr) + (m.follow ? 0.3 : 0) || !b.canTarget(o, r, race)) continue;
      if (b.intent) b.endIntent(r, race);
      b.intent = { lv: 3, want: 3, act: 'strike', why: 'missile', target: o, w: 0, t: 0, dur: 4, fired: false, done: 0 };
      race.stats.aiSelect(r, b.intent);
    }
  },

  // ---------- 손: 순서를 바꾸고, 쓰기 직전에 한 번 더 확인하고, 쓴다 ----------
  act(r, race, m, dt) {
    const q = m.queue, I = race.items;
    if ((q.t -= dt) > 0) return;
    if (!r.bag.includes(q.id)) { m.queue = null; return; }
    if (r.bag[0] !== q.id) { I.swap(r); q.t = m.rng.range(0.08, 0.2) * CFG.itemReact; return; }
    m.queue = null; m.held = 0; m.wait = m.rng.range(1.5, 4) / Math.max(0.3, CFG.itemAct);
    if (!q.force && !this.valid(r, race, q)) { race.stats.tally(r).canceled++; m.follow = null; m.wait = 0.4; return; }
    if (!I.canUse(r)) return;
    const t = race.time; m.last = { id: q.id, why: q.why, t }; I.use(r);
    I.aims = I.aims.filter(a => t - a.t < 6);
    if (q.id === 'missile' && q.target) I.aims.push({ id: q.target.id, by: r.id, t });
    if (q.id === 'sound') for (const o of race.racers) if (o !== r && o.alive && Math.abs(o.x - r.x) < CFG.soundRad * M) I.aims.push({ id: o.id, by: r.id, t });
    if (q.combo) race.stats.itemCombo(r, q.combo);
    if (q.next) m.follow = { from: q.id, id: q.next, t, target: q.target };
  },
  valid(r, race, q) {
    const o = q.target;
    if (q.id === 'sound') return this.score.sound(r, race, this.look(r, race)).v > 0.2;
    if (!o) return true;
    const g = (o.x - r.x) / M;
    return o.alive && !o.shielded && g > 0.5 && g < 70 && (q.id !== 'missile' || this.open(o, r, race));
  },
  // 앞 아이템이 통한 것을 보고 다음 것을 잇는다. 상황이 달라지면 그만둔다
  chain(r, race, m) {
    const f = m.follow, age = race.time - f.t, go = why => { m.queue = { id: f.id, t: this.react(r, m) * 0.7, why, target: f.from === 'missile' ? m.prey : null, combo: f.from + '>' + f.id }; m.follow = null; };
    if (!r.bag.includes(f.id) || age > 5) { m.follow = null; return; }
    if (m.queue) return;
    if (f.from === 'missile') { m.prey = race.racers.find(o => o.alive && o.slowBy === r.id && o.slowAt > f.t && o.x > r.x); if (m.prey) go('hunt'); }
    else if (age > 0.25) go('combo');
  },

  // ---------- 판단 ----------
  // 이 대상을 아이템으로 노려도 되는가: 무적 · 방금 맞음 · 이미 다른 AI가 노리는 중이면 참는다
  open(o, r, race) {
    if (!o.alive || o.shielded || (!CFG.aiVsAi && !o.isPlayer) || race.time - o.hitAt < (o.isPlayer ? 5 : 3)) return false;
    const n = race.items.aims.filter(a => a.id === o.id && a.by !== r.id && race.time - a.t < 5).length;
    return n < (o.isPlayer && CFG.roundRamp && race.curFin === 0 ? 1 : CFG.itemFocus) && (!o.isPlayer || race.playerOpen(r));
  },
  look(r, race) {
    const b = r.brain, list = []; let ahead = null, behind = null, crowd = 0;
    for (const o of race.racers) {
      if (o === r || !o.alive) continue;
      const s = b.seen(o, r), q = { o, s, g: s.gap / M, dv: (s.vx - r.vx) * KMH, hit: !o.shielded };
      if (Math.abs(q.g) > 80) continue;
      list.push(q); if (Math.abs(q.g) < 12) crowd++;
      if (q.g > 1.5 && (!ahead || q.g < ahead.g)) ahead = q;
      if (q.g <= 0 && (!behind || q.g > behind.g)) behind = q;
    }
    const n = race.ranked ? race.ranked.length : 8;
    return { list, ahead, behind, crowd, spr: race.sprint(r), left: race.finLeft(r), out: r.rank > Math.min(CFG.surviveRank, n), chase: !!(b.hid && b.hid.chase) };
  },
  // 각 아이템의 지금 가치 0~1 (+ 이유, 대상)
  score: {
    nitro(r, race, S) {
      const a = S.ahead, f = S.spr; let v = 0.2, why = 'run', target = null;
      const up = (x, w, t = null) => { if (x > v) { v = x; why = w; target = t; } };
      if (r.fx.nitro) return { v: 0 };
      if (a && a.g < 35) up(0.5, 'chase');
      if (S.out) up(0.55, 'catchup');
      const prey = S.list.find(q => q.g > 2 && q.g < 45 && q.hit && q.o.fx.slow && !q.o.fx.bubble);
      if (prey) up(prey.o.slowBy === r.id ? 1 : 0.85, 'hunt', prey.o);
      else if (a && a.hit && a.g > 3 && a.g < 22 && !a.o.fx.bubble && !a.o.fx.stealth && race.canCrash({ vx: r.vx + 700, boostT: 1 }, { vx: a.s.vx }) && r.brain.canTarget(a.o, r, race)) up(0.58 + 0.25 * r.brain.p.aggro * Math.min(1.5, CFG.aggr), 'crash', a.o);
      if (f && f.out) up(f.left < 200 ? 0.95 : 0.8, 'finish'); else if (f && f.rank === f.slots && S.behind && S.behind.g > -15) up(0.8, 'defend'); else if (f && a && a.g < 15) up(0.7, 'finish');
      if (S.chase) up(0.9, 'finish');
      if (!a && !(S.behind && S.behind.g > -20)) v *= 0.4;                         // 혼자 앞서 있으면 아낀다
      if (race.world.terrain.slopeAt(r.x + 250) < -0.25) v *= 0.6;                 // 오르막에서는 손해
      if (!r.grounded) v *= 0.75;
      return { v, why, target };
    },
    bubble(r, race, S) {
      if (r.fx.bubble) return { v: 0 };
      const near = S.behind && S.behind.g > -14;
      let v = 0.15 + (near ? 0.2 : 0) + (r.dur === 1 ? 0.25 : 0) + (S.crowd >= 2 ? 0.15 : 0);
      if (S.spr && !S.spr.out && near) v = Math.max(v, 0.75);
      return { v, why: S.spr ? 'defend' : 'careful' };
    },
    missile(r, race, S) {
      const v0 = Math.max(2400, r.vx + 1100) * CFG.missileSpd, b = r.brain, T = race.world.terrain; let q = null, p = 0;
      for (const c of S.list) {                                                     // 처음 맞을 상대: 도착할 때 바닥에 있을까?
        if (c.g < 1.5 || c.g > 60 || !c.hit || (q && c.g > q.g)) continue;
        const t = CFG.missileCast + c.s.gap / Math.max(200, v0 - c.s.vx); if (t > CFG.missileCast + CFG.missileLife) continue;
        let k = 0.75;
        if (c.s.air) { const h = Math.max(0, T.heightAt(c.s.x + c.s.vx * t) - R - c.s.y); k = (c.s.vy + Math.sqrt(Math.max(0, c.s.vy ** 2 + 2 * G * h))) / G < t ? 0.7 : 0.12; }
        if (k < 0.2 && farther(S, c)) continue;                                           // 공중에 뜬 상대는 지나쳐 뒤의 상대를 본다
        q = c; p = k;
      }
      if (!q || !ItemAI.open(q.o, r, race)) return { v: 0 };
      let v = 0.28 + 0.35 * p + (q.g < 25 ? 0.12 : 0) + (S.spr && S.spr.out ? 0.22 : S.out ? 0.1 : 0);
      if (CFG.itemRoles) { if (CFG.memory) { const e = b.mem(r, race, q.o); v += Math.min(0.25, 0.2 * e.grudge + 0.05 * e.rivalry); } if (r.role === 'RIVAL' && q.o.isPlayer) v += 0.12; if (r.role === 'JOKER') v += 0.1; }
      if (q.o.fx.bubble) v *= 0.35; if (q.o.fx.slow) v *= 0.2;
      return { v, why: S.spr ? 'finish' : 'shoot', target: q.o };
    },
    sound(r, race, S) {
      let n = 0;
      for (const q of S.list) {
        if (Math.abs(q.g + q.dv / KMH * CFG.soundCast / M) > CFG.soundRad * 0.9) continue;
        if (q.o.isPlayer && !ItemAI.open(q.o, r, race)) return { v: 0 };            // 플레이어가 계속 떠밀리지 않게 한다
        if (q.o.cast && q.o.cast.id === 'sound') return { v: 0.05 };                // 이미 누가 터뜨리려 한다
        if (q.hit && race.time - q.o.hitAt > 4) n += q.g < 0 ? 1.15 : 0.95;
      }
      let v = n < 0.9 ? 0 : n < 1.8 ? 0.4 : n < 2.8 ? 0.66 : 0.9;
      if (v && S.behind && S.behind.g > -10 && S.behind.dv > 30) v += 0.15;
      if (v && S.spr && !S.spr.safe) v += 0.15;
      if (v && CFG.itemRoles && r.role === 'JOKER') v += 0.18;
      return { v, why: 'brawl' };
    },
    stealth(r, race, S) {
      if (r.fx.stealth) return { v: 0 };
      const a = S.ahead, pack = S.list.filter(q => q.g > 1 && q.g < 14).length; let v = 0.15 + 0.2 * pack, why = 'pack';
      if (a && a.hit && a.g < 20 && !a.o.fx.bubble && race.canCrash({ vx: r.vx + 120, boostT: r.boostT }, { vx: a.s.vx }) && r.brain.canTarget(a.o, r, race)) { v = Math.max(v, 0.75); why = 'ambush'; }
      if (S.spr && S.left > 40 && pack) { v = Math.max(v, 0.72); why = 'finish'; }
      if (S.chase) { v = Math.max(v, 0.85); why = 'finish'; }
      return { v, why };
    },
  },
  // 쓰기로 마음먹는 문턱. 역할마다 아끼는 정도가 다르다
  need(r, race, S, m, id) {
    let n = 0.62 / Math.sqrt(Math.max(0.1, CFG.itemAct)) - Math.min(0.2, m.held * 0.008) - 0.1 * (r.brain.p.risk - 0.4);
    const c = race.items.groups.length && r.bag.length >= BAG_MAX && race.items.nextCube(r); if (c && c.x - r.x < 100 * M) n -= 0.12;   // 곧 새 큐브인데 가득 찼다
    if (CFG.roundRamp && race.curFin === 0) n += CFG.itemEarly;                     // 첫 라운드는 아껴 둔다 (1이면 막는 용도로만 쓴다)
    if (!CFG.itemRoles || !r.role) return n;
    if (r.role === 'RIVAL') {
      const near = Math.abs(race.player.x - r.x) < 40 * M; n += near ? -0.08 : S.left > 400 ? 0.1 : 0;
      if (id === 'nitro' && S.left < 600 && !S.spr) n += 0.15;                      // 승부처가 가까우면 니트로를 남겨 둔다
    } else if (r.role === 'JOKER') n -= 0.1;
    else n += S.chase || S.spr ? -0.12 : m.held > 60 ? 0 : 0.3;                     // HIDDEN: 추격 때까지 비축
    return n;
  },
  decide(r, race, m) {
    const S = this.look(r, race), b = r.brain, ids = [...new Set(r.bag)], rng = m.rng;
    const atk = CFG.itemAtk * (CFG.roundRamp && race.curFin === 0 ? 0.45 : 1), slip = 0.16 * (1.25 - b.sk) * CFG.aiMistake * b.p.mistake * (r.role === 'JOKER' ? 1.4 : 1);
    let best = null; const all = {};
    for (const id of ids) {
      const s = all[id] = this.score[id](r, race, S); s.id = id;
      if (isAttack(id)) s.v *= Math.pow(atk, 0.35);
      s.over = s.v > 0 ? s.v + rng.gauss() * slip - this.need(r, race, S, m, id) : -9;   // 판단에는 오차가 있다 → 이른 사용 · 놓친 기회
      if (!best || s.over > best.over) best = s;
    }
    // 두 칸 조합: 먼저 쓸 것의 기회가 '조금 모자란' 정도여도 이어질 것까지 보고 시작한다
    let next = null;
    const first = ids.length === 2 && ids.find(id => COMBOS[id] && COMBOS[id].includes(ids.find(o => o !== id)));
    if (first && all[first].v > 0.3 && all[first].over > -0.35) {
      const lv = b.intent ? b.intent.want : 1;
      if (rng() < CFG.itemCombo * LV_COMBO[lv - 1] * lerp(0.6, 1.1, b.sk) * (!CFG.itemRoles ? 1 : r.role === 'RIVAL' || S.chase ? 1.4 : r.role === 'JOKER' ? 1.2 : 1)) { best = all[first]; next = ids.find(o => o !== first); }
    }
    if (best.over < 0 && !next) return;
    if (first && !next && best.id !== first && m.saver && m.held < 14 && !S.spr && best.why !== 'hunt') return;   // 조합을 노리는 개체는 앞 아이템의 기회가 올 때까지 뒤 아이템을 잠시 아낀다
    m.queue = { id: best.id, t: rng.range(0.05, 0.3) * CFG.itemReact, why: best.why, target: best.target || null, next };
  },

  // ---------- 큐브: 바닥 큐브는 뛰어넘지 않고, 공중 큐브는 닿을 때 점프한다. true면 이번 프레임의 다른 점프 판단을 쉰다 ----------
  cube(r, race) {
    if (!CFG.items || !CFG.aiCollect || !race.items.groups.length || r.bag.length >= BAG_MAX) return false;
    const c = race.items.nextCube(r); if (!c) return false;
    const gap = c.x - r.x, T = race.world.terrain, m = this.mind(r);
    if (gap > r.vx * 0.9) return false;
    if (!m.will.has(c)) { if (m.will.size > 8) m.will.clear(); m.will.set(c, m.rng() < lerp(0.5, 0.97, r.brain.sk)); }   // 큐브를 못 보고 지나치기도 한다
    if (!m.will.get(c)) return false;
    if (T.heightAt(c.x) - c.y < 120) return gap < r.vx * 0.55;
    let x = r.x, y = r.y, vx = r.vx + r.nx * CFG.jumpPower, vy = r.vy + r.ny * CFG.jumpPower;
    for (let t = 0; t < 0.9 && x < c.x + 60; t += 1 / 60) {
      vy += G * 1.2 / 60; x += vx / 60; y += vy / 60;
      if ((x - c.x) ** 2 + (y - c.y) ** 2 < ((CUBE_R + R) * 0.75) ** 2) { r.brain.jump(r, 'cube'); break; }
    }
    return true;
  },
};
// c 말고도 맞힐 만한 더 먼 상대가 있는가
function farther(S, c) { return S.list.some(q => q.g > c.g && q.g < 60 && q.hit && !q.s.air); }
LAB.ItemAI = ItemAI;
