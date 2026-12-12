// 절차적 애니메이션 곡선. three를 import하지 않아서 node --test로 바로 검사해요.
// 각도는 라디안, 시간은 초예요. 포즈 값은 화면(src/anim/)이 관절 피벗에 그대로 넣어요.

export const TAU = Math.PI * 2;

/** 0..1 사이 주기 위상 */
export function phase(t: number, period: number): number {
  const p = (t / period) % 1;
  return p < 0 ? p + 1 : p;
}

export const easeOutCubic = (x: number): number => 1 - (1 - x) ** 3;
export const easeInCubic = (x: number): number => x ** 3;
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

/** 프레임 속도와 무관하게 target으로 다가가요(지수 감쇠) */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export interface IdlePose {
  breath: number; // 몸통 y 스케일 변화(±)
  sway: number; // 몸 좌우 기울기(rad)
  headTilt: number;
  blink: number; // 0 = 뜬 눈, 1 = 감은 눈
}

/** 대기: 숨쉬기 2.6초 주기, 3.7초마다 0.14초 깜빡임 */
export function idlePose(t: number): IdlePose {
  const b = Math.sin(phase(t, 2.6) * TAU);
  const bp = phase(t, 3.7);
  const blink = bp < 0.038 ? Math.sin((bp / 0.038) * Math.PI) : 0;
  return { breath: 0.025 * b, sway: 0.03 * Math.sin(phase(t, 5.2) * TAU), headTilt: 0.05 * Math.sin(phase(t, 6.1) * TAU), blink };
}

export interface WalkPose {
  legL: number; legR: number; // 엉덩이 관절 x 회전
  armL: number; armR: number; // 어깨 관절 x 회전(다리와 반대)
  bob: number; // 몸 위아래(m), 걸음마다 한 번 올라가요
  squash: number; // 착지 때 y 스케일 감소(0..)
  lean: number; // 앞으로 숙임
}

/** 걷기: stride 초에 두 걸음. 다리·팔은 대칭, 위아래 출렁임은 걸음 수의 2배 빈도 */
export function walkPose(t: number, stride = 0.62, amount = 1): WalkPose {
  const s = Math.sin(phase(t, stride) * TAU);
  const c = Math.cos(phase(t, stride) * TAU * 2);
  const swing = 0.7 * amount;
  return {
    legL: swing * s, legR: -swing * s,
    armL: -0.8 * swing * s, armR: 0.8 * swing * s,
    bob: 0.035 * amount * (1 - c) / 2,
    squash: 0.04 * amount * Math.max(0, c),
    lean: 0.12 * amount,
  };
}

export type SwingKind = 'chop' | 'mine';

export interface SwingPose {
  arm: number; // 주로 쓰는 팔(오른팔) 어깨 x 회전
  offArm: number; // 다른 팔
  twist: number; // 몸통 y 비틀기
  squash: number; // 내려칠 때 몸 눌림
  impact: number; // 0..1, 맞는 순간 1에서 줄어드는 반동(대상 흔들기·파편에 써요)
}

export const SWING_PERIOD: Record<SwingKind, number> = { chop: 1.0, mine: 1.2 };
/** 한 주기 안에서 맞는 순간의 위상 */
export const IMPACT_PHASE = 0.55;

/**
 * 휘두르기 한 주기:
 * 0~0.45 들어 올리기(감속), 0.45~0.55 내려치기(가속), 0.55~1 반동 뒤 제자리.
 * 채집(chop)은 몸을 비틀어 옆으로, 채광(mine)은 머리 위에서 곧게 내려쳐요.
 */
export function swingPose(t: number, kind: SwingKind): SwingPose {
  const p = phase(t, SWING_PERIOD[kind]);
  const raised = kind === 'chop' ? -2.5 : -2.9;
  const struck = kind === 'chop' ? -1.25 : -0.75;
  const rest = -0.35;
  let arm: number;
  if (p < 0.45) arm = lerp(rest, raised, easeOutCubic(p / 0.45));
  else if (p < IMPACT_PHASE) arm = lerp(raised, struck, easeInCubic((p - 0.45) / 0.1));
  else arm = lerp(struck, rest, easeOutCubic((p - IMPACT_PHASE) / 0.45));
  const sinceImpact = p >= IMPACT_PHASE ? (p - IMPACT_PHASE) / (1 - IMPACT_PHASE) : 1;
  const impact = p >= IMPACT_PHASE ? Math.max(0, 1 - sinceImpact * 3) : 0;
  const windup = p < 0.45 ? easeOutCubic(p / 0.45) : p < IMPACT_PHASE ? 1 - (p - 0.45) / 0.1 : 0;
  return {
    arm,
    offArm: kind === 'mine' ? arm * 0.85 : lerp(-0.2, -0.9, windup),
    twist: kind === 'chop' ? lerp(-0.25, 0.5, windup) : 0,
    squash: 0.08 * impact,
    impact,
  };
}

/** 지난 프레임(t0)과 이번 프레임(t1) 사이에 맞는 순간이 있었는지 */
export function crossedImpact(t0: number, t1: number, kind: SwingKind): boolean {
  if (t1 <= t0) return false;
  const period = SWING_PERIOD[kind];
  const k0 = Math.floor(t0 / period - IMPACT_PHASE);
  const k1 = Math.floor(t1 / period - IMPACT_PHASE);
  return k1 > k0;
}

export interface HopPose {
  height: number; // 뛰어오른 높이(m)
  stretch: number; // y 스케일 배율 차(+면 늘어남, −면 눌림)
}

/** 동반 생물 깡충 뛰기: 공중에서 늘어나고, 땅에 닿으면 눌려요(스쿼시·스트레치) */
export function hopPose(t: number, period = 0.42, height = 0.14): HopPose {
  const p = phase(t, period);
  const air = Math.sin(p * Math.PI); // 0 → 1 → 0
  const contact = p < 0.12 ? 1 - p / 0.12 : p > 0.88 ? (p - 0.88) / 0.12 : 0;
  return { height: height * air, stretch: 0.12 * air - 0.18 * contact };
}

/** 동반 생물 대기: 말랑하게 숨쉬기 + 귀 까딱 */
export function critterIdle(t: number): { squish: number; ear: number; look: number } {
  return {
    squish: 0.05 * Math.sin(phase(t, 1.8) * TAU),
    ear: 0.25 * Math.max(0, Math.sin(phase(t, 2.9) * TAU * 2)) * (phase(t, 5.8) < 0.5 ? 1 : 0),
    look: 0.5 * Math.sin(phase(t, 7.3) * TAU),
  };
}
