'use strict';
// =====================================================================
//  LAB 06 조작: 플레이어의 버튼 하나를 물리가 아는 두 입력(holding / jumpReq)으로 풀어 준다.
//  물리와 AI는 그대로다. CLASSIC이면 LAB 05와 완전히 같다.
//   지상 = 저절로 가속, 누르면 점프 · 공중 = 누르고 있으면 낙하 가속(차지), 착지 직전에 떼면 PERFECT
//  원칙: 한 번의 누름은 '점프 → 공중 → 착지'까지 한 번만 쓰인다. 착지하면 소모되어, 계속 누르고 있어도 다시 뛰거나 실패하지 않는다.
// =====================================================================
const isAuto = () => CFG.ctlMode !== 'CLASSIC';
const AIR_T = 0.08;       // 물리가 공중 가속을 받기 시작하는 체공 시간 (racer.js substep)
const JUMP_WAIT = 0.3;    // 쿨다운이 이만큼 이하로 남았으면 짧게 눌러도 점프를 예약한다(s)

class Control {
  constructor() { this.reset(); }
  reset() {
    this.live = false;    // 지금 누름으로 공중 가속을 할 수 있다
    this.hop = false;     // 지금 누름이 점프에서 이어졌다 → 하강 가속을 잠시 막는다
    this.want = false;    // 지상에서 눌렀는데 아직 못 뛰었다 (쿨다운)
    this.t = 0; this.air = false; this.was = false; this.jumps = -1; this.dive = false;
  }
  // 이륙한 면에서 아직 멀어지는 중인가 (내리막에서 뛰어도 '최고점'이 맞게)
  static rising(r) { return r.vx * r.nx + r.vy * r.ny > 0; }

  // 매 프레임 race.update 직전에 부른다. pressed = 지난 프레임 뒤로 새로 눌렀다 (그사이 떼었어도 true)
  drive(r, dt, down, pressed, brake) {
    if (!isAuto()) { r.coyote = 0; r.braking = false; r.holding = down; return; }
    r.coyote = CFG.ctlCoyote; r.braking = !!brake && CFG.brakeOn && r.speed > 500;   // 60km/h 아래로는 줄이지 않는다 (멈춰 버리지 않게)
    if (this.jumps < 0) this.jumps = r.s.jumps;
    if (r.s.jumps !== this.jumps) { this.jumps = r.s.jumps; this.hop = this.live = true; this.want = false; this.t = 0; }  // 방금 뛰었다
    else if (r.grounded && this.air) this.live = this.hop = false;                                                        // 착지: 누름을 소모
    if (r.state !== 'race') { this.live = this.hop = this.want = false; r.jumpReq = 0; }                                    // CRASH · 탈선: 처음부터 다시
    this.air = !r.grounded; this.t += dt;
    if (pressed) {
      const edge = !r.grounded && r.airTime < r.coyote && r.noSnapT <= 0 && r.jumpCd <= 0;                                                  // 막 떠오른 순간
      const soon = !r.grounded && !edge && r.pred && r.pred.t <= CFG.ctlBuf;                                               // 착지 직전에 새로 누름 = 다음 점프 예약
      this.live = this.hop = this.want = false;
      if (r.state !== 'race') this.live = true;
      else if (r.grounded || edge) { r.jumpReq = Math.max(0.12, r.jumpCd <= JUMP_WAIT ? r.jumpCd + 0.04 : 0); this.want = true; }
      else if (soon) r.jumpReq = Math.max(r.pred.t, Math.min(r.jumpCd, r.pred.t + JUMP_WAIT)) + 0.05;
      else this.live = true;
    }
    if (this.want && !r.grounded && r.airTime >= r.coyote) { this.live = true; this.want = false; r.jumpReq = 0; }                // 못 뛴 채 지형에서 떠올랐다 → 공중 조작으로
    if (!down) {
      if (this.was && this.hop && Control.rising(r)) r.resetAir();    // 올라가다 뗀 것은 점프 높이 조절이지 착지 시도가 아니다 → EARLY 실패로 치지 않는다
      this.want = false;
    } else if (this.want && r.grounded) r.jumpReq = Math.max(r.jumpReq, 0.05);   // 쿨다운 중에 눌러 기다리면 끝나는 순간 뛴다
    this.was = down;
    // 하강 가속 제한: A = 최고점까지 · B = 유예시간만. 분화구 슈퍼점프는 B도 최고점까지 (떼었다 다시 누르면 바로 가속)
    const A = CFG.ctlMode === 'AUTO A', up = Control.rising(r);
    const lock = A ? (r.manualAir || r.superAir) && up : this.hop && (r.superAir ? up : this.t < CFG.ctlGrace);
    this.dive = down && this.live && !lock;
    r.holding = r.grounded || r.airTime + dt < AIR_T ? !r.braking : this.dive;
  }
}
Object.assign(LAB, { Control, isAuto });
