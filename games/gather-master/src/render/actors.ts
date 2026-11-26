// 주인공(캡슐, 키 1.1m)과 작업대·상점·판매함·텐트 상자, 목적지 표시.
import * as THREE from 'three';
import type { GameState, MapDef, StationSpawn } from '../sim/types.ts';
import { cellCenter } from '../sim/world.ts';
import { groundHeight } from './terrain.ts';

export interface ActorsView {
  /** 눌러서 고를 수 있는 것들. userData.spot = 자리 id */
  picks: THREE.Object3D[];
  player: THREE.Object3D;
  anchor(spot: StationSpawn['id'], lift?: number): THREE.Vector3 | null;
  sync(state: GameState, dt: number): void;
}

const mat = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
const block = (w: number, h: number, d: number, color: number, y: number) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  mesh.position.y = y;
  return mesh;
};

export function createActors(scene: THREE.Scene, map: MapDef): ActorsView {
  const player = new THREE.Group();
  const body = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.28, 4, 12), mat(0xe8857a));
  torso.position.y = 0.42;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), mat(0xf2c9a8));
  head.position.y = 0.9;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), mat(0x4a3f3a));
  nose.position.set(0, 0.9, 0.22); // 앞(+z)이 어느 쪽인지 보여요
  body.add(torso, head, nose);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.34, 16), new THREE.MeshBasicMaterial({ color: 0x6c6a9c, transparent: true, opacity: 0.35 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  player.add(body, shadow);

  const marker = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.55, 24), new THREE.MeshBasicMaterial({ color: 0xffb84d, side: THREE.DoubleSide }));
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;
  scene.add(player, marker);

  const heights: Partial<Record<StationSpawn['id'], number>> = {};
  const spots = new Map<StationSpawn['id'], THREE.Group>();
  let consign: THREE.Object3D | null = null;
  for (const spot of map.spots) {
    const c = cellCenter(spot.cell, map.grid.cellSize);
    const root = new THREE.Group();
    root.position.set(c.x, groundHeight(map.grid, c.x, c.z), c.z);
    root.userData.spot = spot.id;
    if (spot.id === 'workbench') {
      root.add(block(1.5, 0.15, 1, 0xa9775a, 0.75), block(0.15, 0.7, 0.8, 0x8c6246, 0.35), block(0.5, 0.2, 0.3, 0x8e9aaf, 0.92));
      heights[spot.id] = 1.3;
    } else if (spot.id === 'shop') {
      root.add(block(1.6, 1.1, 1.2, 0xfff3e0, 0.55), block(1.8, 0.35, 1.45, 0xe8857a, 1.28));
      heights[spot.id] = 1.7;
    } else if (spot.id === 'bed') {
      const tent = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.3, 4), mat(0xffb84d));
      tent.position.y = 0.65;
      tent.rotation.y = Math.PI / 4;
      root.add(tent);
      heights[spot.id] = 1.6;
    } else {
      // 판매함 자리: 만들기 전에는 바닥 표시만, 만들면 상자가 놓여요
      const plot = block(1.4, 0.06, 1.4, 0xc9c3d6, 0.03);
      consign = new THREE.Group();
      consign.add(block(1.1, 0.8, 0.9, 0xa9775a, 0.4), block(1.2, 0.18, 1, 0xffb84d, 0.89));
      consign.visible = false;
      root.add(plot, consign);
      heights[spot.id] = 1.3;
    }
    // 납작한 바닥 표시나 책상 다리 사이를 눌러도 잡히게 보이지 않는 상자를 겹쳐요
    const hit = block(1.6, 1.1, 1.5, 0, 0.55);
    hit.visible = false;
    root.add(hit);
    spots.set(spot.id, root);
    scene.add(root);
  }

  let facing = 0;
  let last: { x: number; z: number } | null = null;
  let y = 0;
  let clock = 0;

  return {
    picks: [...spots.values()],
    player,
    anchor(id, lift = 0) {
      const root = spots.get(id);
      return root ? root.position.clone().setY(root.position.y + (heights[id] ?? 1) / 2 + lift) : null;
    },
    sync(state, dt) {
      const { x, z, activity } = state.player;
      const goalY = groundHeight(map.grid, x, z);
      const jumped = last === null || Math.hypot(x - last.x, z - last.z) > 3;
      y = jumped ? goalY : y + (goalY - y) * (1 - Math.exp(-14 * Math.min(dt, 0.1)));
      if (last && !jumped && Math.hypot(x - last.x, z - last.z) > 1e-4) facing = Math.atan2(x - last.x, z - last.z);
      if (activity.kind === 'gathering') {
        const spawn = map.nodes.find((n) => n.id === activity.nodeId);
        if (spawn) {
          const c = cellCenter(spawn.cell, map.grid.cellSize);
          if (Math.hypot(c.x - x, c.z - z) > 0.1) facing = Math.atan2(c.x - x, c.z - z);
        }
      }
      last = { x, z };
      clock += dt;
      player.position.set(x, y, z);
      player.rotation.y = facing;
      body.position.y = activity.kind === 'walking' ? Math.abs(Math.sin(clock * 12)) * 0.07 : 0;
      body.rotation.x = activity.kind === 'gathering' || activity.kind === 'crafting' ? Math.abs(Math.sin(clock * 8)) * 0.25 : 0;
      const end = activity.kind === 'walking' ? activity.path[activity.path.length - 1] : undefined;
      marker.visible = end !== undefined;
      if (end) {
        const c = cellCenter(end, map.grid.cellSize);
        marker.position.set(c.x, groundHeight(map.grid, c.x, c.z) + 0.06, c.z);
      }
      if (consign) consign.visible = state.placeables.consignBoxes > 0;
    },
  };
}
