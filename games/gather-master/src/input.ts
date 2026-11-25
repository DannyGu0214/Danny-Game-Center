// 포인터 입력: 짧게 누르면 고르기, 끌면 무시, 휠·두 손가락은 확대·축소, Q/E는 45° 회전, Esc는 닫기.
import * as THREE from 'three';
import type { StationSpawn, TerrainGrid } from './sim/types.ts';

/** 이보다 많이 움직이면 끌기로 보고 무시해요(px) */
const TAP_SLOP = 10;

export type Pick =
  | { kind: 'node'; id: string }
  | { kind: 'spot'; id: StationSpawn['id'] }
  | { kind: 'ground'; cell: { x: number; z: number } };

export interface InputOptions {
  canvas: HTMLCanvasElement;
  camera: THREE.Camera;
  grid: TerrainGrid;
  /** userData.node 또는 userData.spot을 가진 물체들 */
  targets: THREE.Object3D[];
  terrain: THREE.Object3D[];
  onTap(pick: Pick): void;
  onZoom(factor: number): void;
  onTurn(steps: number): void;
  onEscape(): void;
}

export function createInput(options: InputOptions): void {
  const { canvas, camera, grid, targets, terrain } = options;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function pickAt(clientX: number, clientY: number): Pick | null {
    const rect = canvas.getBoundingClientRect();
    pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    // 가까운 것부터 봐서, 지형에 가려진 것은 골라지지 않아요
    for (const hit of raycaster.intersectObjects([...targets, ...terrain], true)) {
      for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) {
        if (o.userData.node !== undefined) {
          if (o.userData.passThrough) break;
          return { kind: 'node', id: o.userData.node as string };
        }
        if (o.userData.spot !== undefined) return { kind: 'spot', id: o.userData.spot as StationSpawn['id'] };
      }
      if (!terrain.includes(hit.object)) continue;
      // 옆면을 눌렀을 때 이웃 칸이 잡히지 않게 면 안쪽으로 살짝 들어가요
      const point = hit.point.clone();
      if (hit.face) point.addScaledVector(hit.face.normal, -0.05);
      return { kind: 'ground', cell: { x: Math.floor(point.x / grid.cellSize), z: Math.floor(point.z / grid.cellSize) } };
    }
    return null;
  }

  const touches = new Map<number, { x: number; y: number }>();
  let start: { id: number; x: number; y: number } | null = null;
  let spread = 0;
  const gap = () => {
    const [a, b] = [...touches.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    start = touches.size === 1 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
    spread = gap();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) {
      const next = gap();
      if (spread > 0 && next > 0) options.onZoom(spread / next);
      spread = next;
    }
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > TAP_SLOP) start = null;
  });
  const end = (e: PointerEvent, tapped: boolean) => {
    touches.delete(e.pointerId);
    if (tapped && start?.id === e.pointerId) {
      const pick = pickAt(e.clientX, e.clientY);
      if (pick) options.onTap(pick);
    }
    if (start?.id === e.pointerId) start = null;
  };
  canvas.addEventListener('pointerup', (e) => end(e, true));
  canvas.addEventListener('pointercancel', (e) => end(e, false));
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    options.onZoom(Math.exp(e.deltaY * 0.001));
  }, { passive: false });
  window.addEventListener('keydown', (e) => {
    // 한글 입력 상태에서도 되게 글자 대신 자판 위치(code)를 봐요
    if (e.code === 'KeyQ') options.onTurn(-1);
    else if (e.code === 'KeyE') options.onTurn(1);
    else if (e.code === 'Escape') options.onEscape();
  });
}
