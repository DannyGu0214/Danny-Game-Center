// 주인공·동반 생물 동작 상태와 절차적 포즈 적용.
// 걷기·대기·휘두르기는 가중치(0..1)로 섞어서 동작을 바꿔도 툭 끊기지 않아요.
import * as THREE from 'three';
import type { Critter } from '../models/critter.ts';
import type { Hero } from '../models/hero.ts';
import type { Prop } from '../models/props.ts';
import {
  crossedImpact, critterIdle, damp, hopPose, idlePose, lerp, swingPose, walkPose, type SwingKind,
} from '../sim/curves.ts';
import type { Particles } from './particles.ts';

export type HeroAction = 'idle' | 'walk' | 'chop' | 'mine';
export type CritterMode = 'idle' | 'follow';

const WALK_SPEED = 1.15; // m/s
const TURN_RATE = 10;
const LOOP_RADIUS = 1.7;

export interface Scene {
  hero: Hero;
  critter: Critter;
  tree: Prop;
  rock: Prop;
  particles: Particles;
}

export interface Director {
  heroAction: HeroAction;
  critterMode: CritterMode;
  setHero(action: HeroAction): void;
  setCritter(mode: CritterMode): void;
  update(dt: number): void;
  /** 주인공이 목표 자리에 도착해 동작 중인지(검사용) */
  arrived(): boolean;
  impacts: number;
}

function standPoint(target: THREE.Vector3, from: THREE.Vector3, gap: number): THREE.Vector3 {
  const dir = from.clone().sub(target).setY(0).normalize();
  return target.clone().addScaledVector(dir, gap);
}

function turnToward(current: number, target: number, rate: number, dt: number): number {
  let d = target - current;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return current + d * (1 - Math.exp(-rate * dt));
}

export function createDirector(s: Scene): Director {
  const home = new THREE.Vector3(0, 0, 1.1);
  const heroPos = home.clone();
  let heroYaw = 0;
  let t = 0;
  let actionT = 0;
  let walkT = 0;
  let loopAngle = Math.PI / 2;
  let wWalk = 0; // 걷기 가중치
  let wAct = 0; // 휘두르기 가중치
  let lastKind: SwingKind = 'chop';

  const critterPos = new THREE.Vector3(0.9, 0, 1.6);
  let critterYaw = -0.6;
  let hopT = 0;
  let wHop = 0;

  const treePos = s.tree.root.position;
  const rockPos = s.rock.root.position;
  const shake = new Map<Prop, number>([[s.tree, 0], [s.rock, 0]]);

  const director: Director = {
    heroAction: 'idle',
    critterMode: 'follow',
    impacts: 0,
    setHero(action) {
      if (action === director.heroAction) return;
      director.heroAction = action;
      actionT = 0;
      s.hero.setTool(action === 'chop' ? 'axe' : action === 'mine' ? 'pickaxe' : 'none');
      if (action === 'walk') loopAngle = Math.atan2(heroPos.z, heroPos.x);
    },
    setCritter(mode) {
      director.critterMode = mode;
    },
    arrived: () => goalReached,
    update,
  };

  let goalReached = true;

  function heroGoal(): { pos: THREE.Vector3; face: number | null } {
    switch (director.heroAction) {
      case 'chop': {
        const p = standPoint(treePos, treePos.clone().add(new THREE.Vector3(1, 0, 0.55)), 0.95);
        return { pos: p, face: Math.atan2(treePos.x - p.x, treePos.z - p.z) };
      }
      case 'mine': {
        const p = standPoint(rockPos, rockPos.clone().add(new THREE.Vector3(-1, 0, 0.55)), 1.0);
        return { pos: p, face: Math.atan2(rockPos.x - p.x, rockPos.z - p.z) };
      }
      case 'walk':
        return { pos: new THREE.Vector3(Math.cos(loopAngle) * LOOP_RADIUS, 0, Math.sin(loopAngle) * LOOP_RADIUS + 0.2), face: null };
      default:
        return { pos: home, face: 0 };
    }
  }

  function update(rawDt: number): void {
    const dt = Math.min(rawDt, 0.1);
    t += dt;

    // ── 주인공 이동 ──
    const goal = heroGoal();
    const to = goal.pos.clone().sub(heroPos).setY(0);
    const dist = to.length();
    const moving = dist > 0.04;
    if (director.heroAction === 'walk' && dist < 0.5) loopAngle += (WALK_SPEED / LOOP_RADIUS) * dt;
    if (moving) {
      const step = Math.min(dist, WALK_SPEED * dt);
      heroPos.addScaledVector(to.normalize(), step);
      heroYaw = turnToward(heroYaw, Math.atan2(to.x, to.z), TURN_RATE, dt);
    } else if (goal.face !== null) {
      heroYaw = turnToward(heroYaw, goal.face, TURN_RATE, dt);
    }
    goalReached = !moving;
    wWalk = damp(wWalk, moving ? 1 : 0, 9, dt);
    const swinging = !moving && (director.heroAction === 'chop' || director.heroAction === 'mine');
    wAct = damp(wAct, swinging ? 1 : 0, 10, dt);
    if (moving) walkT += dt * lerp(0.6, 1, wWalk);

    const h = s.hero;
    h.root.position.copy(heroPos);
    h.root.rotation.y = heroYaw;

    const idle = idlePose(t);
    const walk = walkPose(walkT, 0.62, wWalk);
    let swing = swingPose(0, lastKind);
    if (swinging) {
      lastKind = director.heroAction as SwingKind;
      const prev = actionT;
      actionT += dt;
      swing = swingPose(actionT, lastKind);
      if (crossedImpact(prev, actionT, lastKind)) {
        director.impacts++;
        const prop = lastKind === 'chop' ? s.tree : s.rock;
        shake.set(prop, 1);
        const at = lastKind === 'chop'
          ? treePos.clone().add(new THREE.Vector3(0, 0.55, 0)).lerp(heroPos, 0.25)
          : rockPos.clone().add(new THREE.Vector3(0, 0.35, 0)).lerp(heroPos, 0.3);
        s.particles.burst(lastKind === 'chop' ? 'leaf' : 'spark', at, 7);
      }
    } else if (wAct > 0.01) {
      swing = swingPose(actionT, lastKind);
    }

    const breath = idle.breath * (1 - wWalk) * (1 - wAct);
    h.hips.position.y = 0.3 + walk.bob;
    h.body.scale.set(1 + walk.squash * 0.5 + swing.squash * wAct * 0.5, 1 + breath - walk.squash - swing.squash * wAct, 1);
    h.body.rotation.z = idle.sway * (1 - wWalk) * (1 - wAct);
    h.legL.rotation.x = walk.legL;
    h.legR.rotation.x = walk.legR;
    h.torso.rotation.x = walk.lean + (lastKind === 'mine' ? 0.12 : 0.05) * swing.impact * wAct;
    h.torso.rotation.y = swing.twist * wAct;
    h.shoulderR.rotation.x = lerp(walk.armR, swing.arm, wAct);
    h.shoulderL.rotation.x = lerp(walk.armL, swing.offArm, wAct);
    h.head.rotation.z = idle.headTilt * (1 - wWalk);
    h.head.rotation.x = -0.1 * wAct;
    const eyeY = 1.25 * (1 - 0.9 * idle.blink);
    for (const e of h.eyes) e.scale.y = eyeY;

    // ── 맞은 대상 흔들림(감쇠) ──
    for (const [prop, amp] of shake) {
      const next = amp * Math.exp(-6 * dt);
      shake.set(prop, next);
      const wob = Math.sin(t * 38) * next;
      if (prop === s.tree) prop.shake.rotation.set(wob * 0.06, 0, wob * 0.08);
      else { prop.shake.position.x = wob * 0.03; prop.shake.scale.setScalar(1 - 0.04 * next); }
    }

    // ── 동반 생물 ──
    const c = s.critter;
    let cGoal = critterPos;
    if (director.critterMode === 'follow') {
      const fwd = new THREE.Vector3(Math.sin(heroYaw), 0, Math.cos(heroYaw));
      const right = new THREE.Vector3(fwd.z, 0, -fwd.x);
      cGoal = heroPos.clone().addScaledVector(fwd, -0.75).addScaledVector(right, -0.45);
    }
    const cTo = cGoal.clone().sub(critterPos).setY(0);
    const cDist = cTo.length();
    const hopping = cDist > 0.18;
    if (hopping) {
      const speed = Math.min(2.4, 0.6 + cDist * 2.2);
      critterPos.addScaledVector(cTo.normalize(), Math.min(cDist, speed * dt));
      critterYaw = turnToward(critterYaw, Math.atan2(cTo.x, cTo.z), 8, dt);
      hopT += dt;
    } else {
      const look = Math.atan2(heroPos.x - critterPos.x, heroPos.z - critterPos.z);
      const ci = critterIdle(t);
      critterYaw = turnToward(critterYaw, director.critterMode === 'follow' ? look : critterYaw + ci.look * dt, 3, dt);
    }
    wHop = damp(wHop, hopping ? 1 : 0, 10, dt);
    const hop = hopPose(hopT);
    const ci = critterIdle(t);
    const stretch = hop.stretch * wHop + ci.squish * (1 - wHop);
    c.root.position.copy(critterPos);
    c.root.rotation.y = critterYaw;
    c.body.position.y = hop.height * wHop;
    c.body.scale.set(1 - stretch * 0.5, 1 + stretch, 1 - stretch * 0.5);
    c.earL.rotation.x = -hop.stretch * 1.6 * wHop - ci.ear * (1 - wHop);
    c.earR.rotation.x = -hop.stretch * 1.6 * wHop + ci.ear * 0.6 * (1 - wHop);
    for (const e of c.eyes) e.scale.y = 1.2 * (1 - 0.9 * idlePose(t + 1.3).blink);

    s.particles.update(dt);
  }

  return director;
}
