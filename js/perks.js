// 판 중 퍼크 (PERK_EVERY m 마다 룰렛으로 1개 랜덤 획득, 이번 판 동안만 유지)
// apply(m) 는 game.js 의 mods 객체를 고친다. max = 한 판에 얻을 수 있는 최대 횟수
// name / desc 는 게임 중 화면에 뜨므로 영어로 쓴다. col = 룰렛 확정 연출 색
const PERKS = [
  { id: 'magnet', icon: '🧲', name: 'MEGA MAGNET', desc: 'COIN MAGNET +40%', col: '#ff4fa8', max: 3, apply(m) { m.magnet *= 1.4; } },
  { id: 'perfect', icon: '🎯', name: 'SHARP EYE', desc: 'PERFECT WINDOW +0.05s', col: '#ffcf2b', max: 3, apply(m) { m.perfectWin += 0.05; } },
  { id: 'cool', icon: '⏱️', name: 'QUICK CHARGE', desc: 'SKILL COOLDOWN -15%', col: '#2bf0ff', max: 3, apply(m) { m.cdMul *= 0.85; } },
  { id: 'coinval', icon: '🪙', name: 'GOLDEN TOUCH', desc: 'COIN VALUE +1', col: '#ffd84a', max: 2, apply(m) { m.coinVal += 1; } },
  { id: 'fever', icon: '🔥', name: 'LONG FEVER', desc: 'FEVER +2s', col: '#ff7a2b', max: 3, apply(m) { m.feverAdd += 2; } },
  { id: 'landing', icon: '💥', name: 'IMPACT', desc: 'PERFECT BOOST +25%', col: '#ff3b5c', max: 3, apply(m) { m.landBoost *= 1.25; } },
  { id: 'thrust', icon: '⚡', name: 'TURBO', desc: 'THRUST +12%', col: '#b6ff2b', max: 3, apply(m) { m.perkThrust *= 1.12; } },
];
