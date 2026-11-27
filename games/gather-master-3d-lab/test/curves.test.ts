import assert from 'node:assert/strict';
import test from 'node:test';
import {
  crossedImpact, damp, hopPose, idlePose, IMPACT_PHASE, phase, SWING_PERIOD, swingPose, walkPose,
} from '../src/sim/curves.ts';

test('위상은 0 이상 1 미만이에요(음수 시간 포함)', () => {
  for (const t of [-3.2, -0.1, 0, 0.5, 1, 7.77]) {
    const p = phase(t, 1.3);
    assert.ok(p >= 0 && p < 1, `t=${t} p=${p}`);
  }
});

test('걷기는 좌우 대칭이고 팔은 다리와 반대로 흔들려요', () => {
  for (let t = 0; t < 2; t += 0.07) {
    const w = walkPose(t);
    assert.ok(Math.abs(w.legL + w.legR) < 1e-9);
    assert.ok(w.legL * w.armL <= 1e-12);
    assert.ok(w.bob >= 0 && w.bob <= 0.035 + 1e-9);
  }
});

test('휘두르기는 주기마다 맞는 순간이 정확히 한 번이고, 그때 반동이 가장 커요', () => {
  for (const kind of ['chop', 'mine'] as const) {
    const period = SWING_PERIOD[kind];
    let hits = 0;
    const dt = 1 / 60;
    for (let t = 0; t < period * 5; t += dt) if (crossedImpact(t, t + dt, kind)) hits++;
    assert.equal(hits, 5);
    assert.ok(swingPose(period * (IMPACT_PHASE + 0.001), kind).impact > 0.95);
    assert.equal(swingPose(period * 0.2, kind).impact, 0);
  }
});

test('팔은 들어 올린 뒤(음수 큰 값) 내려쳐요', () => {
  const p = SWING_PERIOD.mine;
  assert.ok(swingPose(p * 0.44, 'mine').arm < -2.5);
  assert.ok(swingPose(p * 0.56, 'mine').arm > -1.0);
});

test('깜빡임은 짧고(주기의 4% 미만), 깡충 뛰기는 땅에서 눌려요', () => {
  let closed = 0;
  const n = 3700;
  for (let i = 0; i < n; i++) if (idlePose(i / 1000).blink > 0) closed++;
  assert.ok(closed / n < 0.04);
  assert.ok(hopPose(0).stretch < 0);
  assert.ok(hopPose(0.21).stretch > 0 && hopPose(0.21).height > 0.13);
});

test('damp는 프레임 수와 무관하게 같은 곳에 다가가요', () => {
  let a = 0;
  for (let i = 0; i < 60; i++) a = damp(a, 1, 5, 1 / 60);
  let b = 0;
  for (let i = 0; i < 30; i++) b = damp(b, 1, 5, 1 / 30);
  assert.ok(Math.abs(a - b) < 1e-9);
});
