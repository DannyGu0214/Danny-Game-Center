// 맞는 순간 튀는 파편(잎 조각·돌 불꽃). 종류마다 InstancedMesh 하나라 드로콜이 2개로 고정돼요.
import * as THREE from 'three';
import { mat } from '../models/kit.ts';

type Kind = 'leaf' | 'spark';
const COUNT = 24;

interface Bit { pos: THREE.Vector3; vel: THREE.Vector3; life: number; spin: number }

export interface Particles {
  group: THREE.Group;
  burst(kind: Kind, at: THREE.Vector3, n: number): void;
  update(dt: number): void;
}

export function createParticles(): Particles {
  const group = new THREE.Group();
  const pools = new Map<Kind, { mesh: THREE.InstancedMesh; bits: Bit[]; next: number }>();
  const specs: [Kind, THREE.BufferGeometry, THREE.Material][] = [
    ['leaf', new THREE.TetrahedronGeometry(0.05), mat(0x8fd977, { flat: true })],
    ['spark', new THREE.OctahedronGeometry(0.035), mat(0xfff0a0, { flat: true, rough: 0.3 })],
  ];
  for (const [kind, geo, material] of specs) {
    const mesh = new THREE.InstancedMesh(geo, material, COUNT);
    mesh.frustumCulled = false;
    const bits = Array.from({ length: COUNT }, () => ({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, spin: 0 }));
    group.add(mesh);
    pools.set(kind, { mesh, bits, next: 0 });
  }
  const dummy = new THREE.Object3D();
  let seed = 1;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  function burst(kind: Kind, at: THREE.Vector3, n: number): void {
    const pool = pools.get(kind);
    if (!pool) return;
    for (let i = 0; i < n; i++) {
      const b = pool.bits[pool.next];
      pool.next = (pool.next + 1) % COUNT;
      if (!b) continue;
      const a = rand() * Math.PI * 2;
      const sp = 0.8 + rand() * 1.2;
      b.pos.copy(at);
      b.vel.set(Math.cos(a) * sp, 1.4 + rand() * 1.4, Math.sin(a) * sp);
      b.life = 0.6 + rand() * 0.3;
      b.spin = rand() * 10;
    }
  }

  function update(dt: number): void {
    for (const pool of pools.values()) {
      pool.bits.forEach((b, i) => {
        if (b.life > 0) {
          b.life -= dt;
          b.vel.y -= 6 * dt;
          b.pos.addScaledVector(b.vel, dt);
          if (b.pos.y < 0.03) { b.pos.y = 0.03; b.vel.multiplyScalar(0.4); }
          dummy.position.copy(b.pos);
          dummy.rotation.set(b.spin * b.life, b.spin, 0);
          dummy.scale.setScalar(Math.min(1, b.life * 3));
        } else {
          dummy.scale.setScalar(0);
        }
        dummy.updateMatrix();
        pool.mesh.setMatrixAt(i, dummy.matrix);
      });
      pool.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  return { group, burst, update };
}
