// 헤드리스 시뮬레이션 하네스: 브라우저 없이 Node 에서 물리/레이스 코드를 그대로 실행한다.
// 사용: node tests/sim-harness.js [PRESET] [CRASH_MODE] [초] [seed]
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.join(__dirname, '..', 'js') + '/';
const FILES = ['util', 'config', 'track', 'biome', 'racer', 'control', 'ai', 'brain', 'stats', 'items', 'itemai', 'coins', 'race', 'tutor'];
function makeCtx() {
  const store = {};
  const ctx = {
    document: { currentScript: null }, console, Math,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    location: { protocol: 'http:', search: '?lab' }, URLSearchParams,
  };
  ctx.window = ctx; vm.createContext(ctx);
  // 클래식 <script> 들처럼 같은 전역 렉시컬 스코프를 공유하도록 하나로 이어 붙인다
  const src = FILES.map(f => fs.readFileSync(dir + f + '.js', 'utf8').replace(/^'use strict';/m, '')).join('\n;\n');
  vm.runInContext(src + '\n;window.__g={TutorRace,Control,BIOMES,BiomePlan,BiomeEnv,BiomeGen,CoinSystem,FIN_APPROACH,STEP,ITEMS,ItemAI,RANK_ODDS,ROLE_ODDS,ITEM_IDS,MISSILE_R,Brain2,Memory,ROUND_W,Race,Racer,Terrain,TrackGen,CFG,Config,AIBrain,Bus,LAB,mulberry32,KMH,PX_PER_M,R,G,START_X,store:null};', ctx);
  ctx.__g.store = store;
  return ctx.__g;
}
module.exports = makeCtx;

if (require.main === module) {
  const g = makeCtx();
  const preset = process.argv[2] || 'MIXED', mode = process.argv[3] || 'HYBRID', secs = +(process.argv[4] || 120);
  g.CFG.preset = preset; g.CFG.crashMode = mode; g.CFG.endless = true;
  const race = new g.Race(+(process.argv[5] || 1201));
  const p = race.player; p.brain = new g.AIBrain(g.mulberry32(7), 'steady');
  const rounds = []; let lastT = 0;
  g.Bus.on('roundEnd', () => { rounds.push(+(race.time - lastT).toFixed(1)); lastT = race.time; });
  for (let i = 0; i < secs * 60; i++) { p.brain.think(p, race, 1 / 60); race.update(1 / 60); }
  const s = race.stats.summary(race);
  console.log(JSON.stringify({ preset, mode, roundSec: rounds, avgKmh: s.avgKmh, contacts: s.contacts, crash: s.crash, dvAll: s.dvAll, dvCrash: s.dvCrash, perfectRate: s.perfectRate, aiPerfectRate: s.aiPerfectRate, elim: s.eliminationsByCause }, null, 1));
}
