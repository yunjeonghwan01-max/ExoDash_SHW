// 일일 미션: 하루(로컬 날짜)마다 풀에서 3개를 뽑는다.
//   kind 'sum' = 하루 동안 누적, 'max' = 한 판 최고 기록
//   goals[tier] / 보상은 REWARDS[tier]
const MISSION_POOL = [
  { id: 'perfect', kind: 'sum', goals: [10, 20, 35], text: g => `PERFECT 착지 ${g}회`, en: g => `${g} PERFECT LANDINGS` },
  { id: 'streak', kind: 'max', goals: [3, 5, 7], text: g => `PERFECT ${g}연속`, en: g => `${g} PERFECTS IN A ROW` },
  { id: 'speed', kind: 'max', goals: [250, 320, 400], text: g => `${g} km/h 돌파`, en: g => `HIT ${g} km/h` },
  { id: 'kills', kind: 'sum', goals: [15, 30, 60], text: g => `적 ${g}마리 격파`, en: g => `SMASH ${g} ENEMIES` },
  { id: 'dist', kind: 'max', goals: [1500, 3000, 5000], text: g => `한 판에 ${g.toLocaleString('en-US')}m 달리기`, en: g => `RUN ${g.toLocaleString('en-US')}m` },
  { id: 'coins', kind: 'sum', goals: [150, 300, 600], text: g => `코인 ${g}개 모으기`, en: g => `COLLECT ${g} COINS` },
  { id: 'near', kind: 'sum', goals: [5, 12, 25], text: g => `NEAR MISS ${g}회`, en: g => `${g} NEAR MISSES` },
  { id: 'fever', kind: 'sum', goals: [2, 4, 8], text: g => `FEVER ${g}회 진입`, en: g => `${g} FEVERS` },
  { id: 'skill', kind: 'sum', goals: [5, 12, 25], text: g => `스킬 ${g}회 사용`, en: g => `USE SKILL ${g}x` },
  { id: 'rings', kind: 'sum', goals: [5, 12, 25], text: g => `링 ${g}개 통과`, en: g => `${g} RINGS` },
];
const MISSION_REWARDS = [80, 150, 250];

const Missions = (() => {
  function today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function roll() {
    const pool = MISSION_POOL.slice();
    const list = [];
    for (let i = 0; i < 3; i++) {
      const def = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      const tier = i; // 쉬움 / 보통 / 어려움 하나씩
      list.push({ id: def.id, tier, goal: def.goals[tier], prog: 0, done: false, claimed: false });
    }
    return list;
  }
  const api = {
    def(id) { return MISSION_POOL.find(m => m.id === id); },
    text(m) { const d = this.def(m.id); return d ? d.text(m.goal) : m.id; },
    textEn(m) { const d = this.def(m.id); return d ? d.en(m.goal) : m.id; }, // 게임 중 표시용
    reward(m) { return MISSION_REWARDS[m.tier] || 80; },
    // 날짜가 바뀌었으면 새로 뽑는다
    ensure() {
      const day = today(), ms = Save.data.missions;
      if (!ms || ms.day !== day || !Array.isArray(ms.list) || ms.list.some(m => !this.def(m.id))) {
        Save.data.missions = { day, list: roll() };
        Save.save();
      }
      return Save.data.missions.list;
    },
    // 진행 갱신 → 이번에 새로 달성된 미션 목록 반환
    track(key, v) {
      const out = [];
      const ms = Save.data.missions;
      if (!ms) return out;
      for (const m of ms.list) {
        if (m.done || m.id !== key) continue;
        const d = this.def(m.id);
        const before = m.prog;
        m.prog = d.kind === 'max' ? Math.max(m.prog, v) : m.prog + v;
        if (m.prog !== before) Save.dirty = true;
        if (m.prog >= m.goal) { m.prog = m.goal; m.done = true; out.push(m); }
      }
      return out;
    },
    claim(m) {
      if (!m.done || m.claimed) return false;
      m.claimed = true;
      Save.addCoins(this.reward(m));
      Save.save();
      return true;
    },
    unclaimed() { return (Save.data.missions ? Save.data.missions.list : []).filter(m => m.done && !m.claimed).length; },
  };
  return api;
})();
