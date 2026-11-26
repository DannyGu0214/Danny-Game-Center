// 자원 노드 그레이박스. 상태를 읽어 모습만 바꿔요(고갈 = 그루터기·돌무더기·빈 자리).
import * as THREE from 'three';
import { NODE_KINDS } from '../sim/data.ts';
import type { GameState, MapDef } from '../sim/types.ts';
import { cellCenter } from '../sim/world.ts';
import { groundHeight } from './terrain.ts';

const GROW_SECONDS = 0.5;
const SHAKE_SECONDS = 0.1;

export interface NodesView {
  /** 눌러서 고를 수 있는 것들. userData.node = 노드 id */
  picks: THREE.Object3D[];
  shake(nodeId: string): void;
  anchor(nodeId: string): THREE.Vector3 | null;
  sync(state: GameState, dt: number): void;
}

const mat = (color: number, flat = false) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: flat });
const part = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  return mesh;
};

export function createNodes(scene: THREE.Scene, map: MapDef): NodesView {
  const trunk = mat(0xa9775a), leaf = mat(0x6fbf73), leafTop = mat(0x94d48a), stone = mat(0xb9b4c7, true), wood = mat(0x8c6246), reed = mat(0x4f9e6a), tuft = mat(0xc9a15c), hole = mat(0x7a6e63);
  const g = {
    trunk: new THREE.CylinderGeometry(0.18, 0.24, 1.1, 8),
    crownLow: new THREE.ConeGeometry(0.8, 1.2, 10),
    crownHigh: new THREE.ConeGeometry(0.55, 0.9, 10),
    stump: new THREE.CylinderGeometry(0.28, 0.34, 0.3, 8),
    rock: new THREE.IcosahedronGeometry(0.6, 0),
    pebble: new THREE.IcosahedronGeometry(0.2, 0),
    stick: new THREE.CylinderGeometry(0.06, 0.07, 0.9, 6),
    reed: new THREE.CylinderGeometry(0.04, 0.05, 1, 6),
    head: new THREE.CylinderGeometry(0.09, 0.09, 0.28, 8),
    mark: new THREE.RingGeometry(0.22, 0.3, 16),
  };

  function shapes(kind: string): { full: THREE.Group; empty: THREE.Group; height: number } {
    const full = new THREE.Group();
    const empty = new THREE.Group();
    if (kind === 'tree') {
      full.add(part(g.trunk, trunk, 0, 0.55, 0), part(g.crownLow, leaf, 0, 1.5, 0), part(g.crownHigh, leafTop, 0, 2.15, 0));
      empty.add(part(g.stump, trunk, 0, 0.15, 0));
      return { full, empty, height: 2.4 };
    }
    if (kind === 'rock') {
      full.add(part(g.rock, stone, 0, 0.45, 0), part(g.pebble, stone, 0.55, 0.15, 0.3));
      empty.add(part(g.pebble, stone, -0.25, 0.1, 0.1), part(g.pebble, stone, 0.2, 0.08, -0.15), part(g.pebble, stone, 0.1, 0.1, 0.3));
      return { full, empty, height: 1 };
    }
    const ring = part(g.mark, hole, 0, 0.03, 0);
    ring.rotation.x = -Math.PI / 2;
    empty.add(ring);
    if (kind === 'reed-spot') {
      for (const [x, z, s] of [[-0.25, 0.1, 1], [0.15, -0.2, 0.85], [0.25, 0.22, 0.7]] as const) {
        const stem = part(g.reed, reed, x, 0.5 * s, z);
        stem.scale.y = s;
        full.add(stem, part(g.head, tuft, x, s + 0.05, z));
      }
      return { full, empty, height: 1.1 };
    }
    for (const [x, z, turn] of [[-0.1, 0, 0.5], [0.15, 0.1, -0.7]] as const) {
      const stick = part(g.stick, wood, x, 0.09, z);
      stick.rotation.set(Math.PI / 2, 0, turn);
      full.add(stick);
    }
    return { full, empty, height: 0.3 };
  }

  const views = map.nodes.map((spawn) => {
    const c = cellCenter(spawn.cell, map.grid.cellSize);
    const root = new THREE.Group();
    root.position.set(c.x, groundHeight(map.grid, c.x, c.z), c.z);
    const { full, empty, height } = shapes(spawn.kind);
    // 작은 것도 손가락으로 누르기 쉽게 보이지 않는 상자를 겹쳐요
    const tall = Math.max(0.6, height);
    const hit = part(new THREE.BoxGeometry(1.5, tall, 1.5), hole, 0, tall / 2, 0);
    hit.visible = false;
    root.add(full, empty, hit);
    root.userData.node = spawn.id;
    // 지나다닐 수 있는 자리(나뭇가지·갈대)는 비어 있으면 땅으로 눌려요
    const walkable = NODE_KINDS.find((k) => k.id === spawn.kind)?.placement !== 'fixed';
    scene.add(root);
    return { id: spawn.id, root, full, empty, walkable, height, alive: true, grow: 0, shake: 0 };
  });
  const byId = new Map(views.map((v) => [v.id, v]));
  let first = true;

  return {
    picks: views.map((v) => v.root),
    shake(id) {
      const v = byId.get(id);
      if (v) v.shake = SHAKE_SECONDS;
    },
    anchor(id) {
      const v = byId.get(id);
      return v ? v.root.position.clone().setY(v.root.position.y + v.height / 2) : null;
    },
    sync(state, dt) {
      for (const node of state.nodes) {
        const v = byId.get(node.id);
        if (!v) continue;
        const alive = node.hitsLeft > 0;
        if (alive && !v.alive && !first) v.grow = GROW_SECONDS;
        v.alive = alive;
        v.full.visible = alive;
        v.empty.visible = !alive;
        v.root.userData.passThrough = !alive && v.walkable;
        v.grow = Math.max(0, v.grow - dt);
        v.full.scale.setScalar(1 - (v.grow / GROW_SECONDS) * 0.8);
        v.shake = Math.max(0, v.shake - dt);
        v.full.rotation.z = v.shake > 0 ? Math.sin((v.shake / SHAKE_SECONDS) * Math.PI * 2) * 0.1 : 0;
      }
      first = false;
    },
  };
}
