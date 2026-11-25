// 칸 지형 그레이박스. 땅·절벽은 InstancedMesh 하나, 물은 하나, 경사로는 칸마다 판 하나예요.
import * as THREE from 'three';
import { LEVEL_HEIGHTS } from '../sim/data.ts';
import type { CellKind, TerrainGrid } from '../sim/types.ts';

const BOTTOM = -1.5;
const WATER_TOP = -0.3;
const CLIFF_EXTRA = 0.4;
const COLORS: Record<CellKind, number> = { water: 0x5fb2d4, sand: 0xf3e3c3, ground: 0xa8d88e, cliff: 0xb9b4c7, ramp: 0xe8c9a0 };
const HILL = 0x7fbf6a;

const cellIndex = (grid: TerrainGrid, x: number, z: number) => (x >= 0 && z >= 0 && x < grid.width && z < grid.height ? z * grid.width + x : -1);

/** 경사로가 올라가는 쪽(층이 하나 높은 이웃). 없으면 북쪽 */
function rampUp(grid: TerrainGrid, x: number, z: number): { x: number; z: number } {
  const level = grid.levels[cellIndex(grid, x, z)]!;
  for (const side of [{ x: 0, z: -1 }, { x: 1, z: 0 }, { x: 0, z: 1 }, { x: -1, z: 0 }]) {
    const i = cellIndex(grid, x + side.x, z + side.z);
    if (i >= 0 && grid.kinds[i] === 'ground' && grid.levels[i] === level + 1) return side;
  }
  return { x: 0, z: -1 };
}

/** 월드 좌표에서 발이 닿는 높이(m) */
export function groundHeight(grid: TerrainGrid, wx: number, wz: number): number {
  const x = Math.floor(wx / grid.cellSize);
  const z = Math.floor(wz / grid.cellSize);
  const i = cellIndex(grid, x, z);
  if (i < 0) return 0;
  const level = grid.levels[i]!;
  const low = LEVEL_HEIGHTS[level]!;
  if (grid.kinds[i] !== 'ramp') return low;
  const up = rampUp(grid, x, z);
  const along = ((wx / grid.cellSize - x - 0.5) * up.x + (wz / grid.cellSize - z - 0.5) * up.z) + 0.5;
  return low + (LEVEL_HEIGHTS[level + 1]! - low) * Math.min(1, Math.max(0, along));
}

export function createTerrain(scene: THREE.Scene, grid: TerrainGrid): THREE.Object3D[] {
  const size = grid.cellSize;
  const box = new THREE.BoxGeometry(1, 1, 1);
  const waterCells = grid.kinds.filter((k) => k === 'water').length;
  const land = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ roughness: 0.95 }), grid.kinds.length - waterCells);
  const water = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ color: COLORS.water, roughness: 0.3, transparent: true, opacity: 0.75 }), waterCells);
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  const ramps: THREE.Mesh[] = [];
  let l = 0;
  let w = 0;
  grid.kinds.forEach((kind, i) => {
    const x = i % grid.width;
    const z = Math.floor(i / grid.width);
    const level = grid.levels[i]!;
    const cx = (x + 0.5) * size;
    const cz = (z + 0.5) * size;
    const top = kind === 'water' ? WATER_TOP : LEVEL_HEIGHTS[level]! + (kind === 'cliff' ? CLIFF_EXTRA : 0);
    matrix.makeScale(size, top - BOTTOM, size).setPosition(cx, (top + BOTTOM) / 2, cz);
    if (kind === 'water') {
      water.setMatrixAt(w++, matrix);
      return;
    }
    land.setMatrixAt(l, matrix);
    // 칸 경계가 읽히게 체스판처럼 명도를 살짝 바꿔요
    color.set(kind === 'ground' && level > 1 ? HILL : COLORS[kind]).multiplyScalar((x + z) % 2 === 0 ? 1 : 0.95);
    land.setColorAt(l++, color);
    if (kind === 'ramp') {
      const up = rampUp(grid, x, z);
      const low = LEVEL_HEIGHTS[level]!;
      const rise = LEVEL_HEIGHTS[level + 1]! - low;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(size, 0.25, Math.hypot(size, rise)), new THREE.MeshStandardMaterial({ color: COLORS.ramp, roughness: 0.9 }));
      plank.position.set(cx, low + rise / 2 - 0.1, cz);
      plank.rotation.order = 'YXZ';
      plank.rotation.y = Math.atan2(up.x, up.z);
      plank.rotation.x = -Math.atan2(rise, size);
      ramps.push(plank);
    }
  });
  scene.add(land, water, ...ramps);
  return [land, water, ...ramps];
}
