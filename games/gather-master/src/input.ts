// 포인터 입력: 짧게 누르면 고르기, 한 손가락(마우스) 끌기는 회전, 휠·두 손가락은 확대·축소, Q/E는 45° 회전, Esc는 닫기.
import * as THREE from 'three';
import type { StationSpawn, TerrainGrid } from './sim/types.ts';

/** 이보다 많이 움직이면 탭이 아니라 끌기예요(px) */
const TAP_SLOP = 10;
/** 끌기 1px당 돌아가는 각도(라디안). 좁은 화면을 가로질러 끌면 반 바퀴쯤 돌아요 */
const DRAG_TURN = 0.008;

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
  /** 끌어서 돌리기(라디안) */
  onRotate(radians: number): void;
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
  /** 지금 손짓. tap에서 시작해 많이 움직이면 drag, 두 손가락이 닿으면 모두 뗄 때까지 pinch예요 */
  let gesture: 'tap' | 'drag' | 'pinch' = 'tap';
  let origin = { x: 0, y: 0 };
  let spread = 0;
  const gap = () => {
    const [a, b] = [...touches.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 1) {
      gesture = 'tap';
      origin = { x: e.clientX, y: e.clientY };
    } else gesture = 'pinch';
    spread = gap();
  });
  canvas.addEventListener('pointermove', (e) => {
    const last = touches.get(e.pointerId);
    if (!last) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesture === 'pinch') {
      const next = gap();
      if (spread > 0 && next > 0) options.onZoom(spread / next);
      spread = next;
      return; // 한 손가락만 남아도 돌리지 않아요
    }
    let dx = e.clientX - last.x;
    if (gesture === 'tap') {
      if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) <= TAP_SLOP) return;
      gesture = 'drag';
      dx = e.clientX - origin.x;
    }
    options.onRotate(-dx * DRAG_TURN);
  });
  const end = (e: PointerEvent, released: boolean) => {
    if (!touches.delete(e.pointerId)) return;
    spread = gap();
    if (released && gesture === 'tap' && touches.size === 0) {
      const pick = pickAt(e.clientX, e.clientY);
      if (pick) options.onTap(pick);
    }
  };
  canvas.addEventListener('pointerup', (e) => end(e, true));
  canvas.addEventListener('pointercancel', (e) => end(e, false));
  canvas.addEventListener('lostpointercapture', (e) => end(e, false));
  // 안드로이드에서 길게 누르면 뜨는 메뉴와 iOS Safari의 페이지 확대 손짓을 막아요
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());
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
