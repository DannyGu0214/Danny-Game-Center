// 렌더러, 3/4 시점 추적 카메라, 화면 크기, 컨텍스트 손실 처리.
// 톤 매핑과 환경광 설정은 games/ocean-world-3d/render/core/stage.js를 참고했어요.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const MAX_PIXEL_RATIO = 2;
const PITCH = (50 * Math.PI) / 180;
const DISTANCE = 14;
/** 세로 화면은 좌우가 좁아서 조금 더 멀리서 시작해요 */
const PORTRAIT_DISTANCE = 18;
const MIN_DISTANCE = 8;
const MAX_DISTANCE = 22;
const BASE_FOV = 45;
/** 세로 화면에서도 좌우가 너무 좁지 않게 지키는 가로 화각의 절반 */
const MIN_HALF_WIDTH = (19 * Math.PI) / 180;
const MAX_FOV = 68;

export interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** 카메라가 따라갈 곳. snap이면 부드럽게 옮기지 않고 바로 옮겨요 */
  follow(target: THREE.Vector3, snap?: boolean): void;
  /** 휠·두 손가락. 1보다 크면 멀어져요 */
  zoom(factor: number): void;
  /** 45° 단위로 돌려요 */
  turn(steps: number): void;
  /** 끌어서 돌리기(라디안) */
  rotate(radians: number): void;
  drawCalls(): number;
  start(update: (dt: number) => void): void;
}

export function createStage(
  canvas: HTMLCanvasElement,
  onContextChange: (lost: boolean) => void,
): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = THREE.NeutralToneMapping;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcdebff);

  const sun = new THREE.DirectionalLight(0xfff4e0, 1.8);
  sun.position.set(14, 24, 10);
  scene.add(sun, new THREE.HemisphereLight(0xddefff, 0x8a7f9c, 0.8));

  // 환경광 텍스처는 GPU에서 구운 것이라, 컨텍스트를 되찾으면 다시 구워야 해요.
  // 이전 텍스처의 GPU 자원은 컨텍스트와 함께 사라지므로 dispose하지 않고 새 것으로 바꿔요.
  // (새 컨텍스트에서 옛 자원을 지우려 하면 WebGL 경고가 나요.)
  function bakeEnvironment(): void {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room, 0.04).texture;
    scene.environmentIntensity = 0.3;
    room.dispose();
    pmrem.dispose();
  }
  bakeEnvironment();

  const camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.1, 150);
  const target = new THREE.Vector3();
  const goal = new THREE.Vector3();
  let distance = canvas.clientWidth < canvas.clientHeight ? PORTRAIT_DISTANCE : DISTANCE;
  let yawGoal = 0;
  let yaw = 0;

  function place(): void {
    const flat = Math.cos(PITCH) * distance;
    camera.position.set(target.x + Math.sin(yaw) * flat, target.y + Math.sin(PITCH) * distance, target.z + Math.cos(yaw) * flat);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }

  function resize(): void {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const needed = (2 * Math.atan(Math.tan(MIN_HALF_WIDTH) / camera.aspect) * 180) / Math.PI;
    camera.fov = Math.min(MAX_FOV, Math.max(BASE_FOV, needed));
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  // 휴대폰은 주소창이 접히거나 화면을 돌릴 때 캔버스 크기만 바뀌기도 해요
  new ResizeObserver(resize).observe(canvas);
  resize();

  const timer = new THREE.Timer();
  timer.connect(document);
  let frame: ((time: number) => void) | null = null;

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault(); // 막지 않으면 브라우저가 컨텍스트를 되돌려 주지 않아요
    renderer.setAnimationLoop(null);
    onContextChange(true);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    bakeEnvironment();
    resize();
    timer.reset();
    renderer.setAnimationLoop(frame);
    onContextChange(false);
  });

  return {
    scene,
    camera,
    follow(next, snap = false) {
      goal.copy(next);
      if (snap) {
        target.copy(next);
        place();
      }
    },
    zoom(factor) {
      distance = Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, distance * factor));
    },
    turn(steps) {
      yawGoal += (steps * Math.PI) / 4;
    },
    rotate(radians) {
      yawGoal += radians;
    },
    drawCalls: () => renderer.info.render.calls,
    start(update) {
      frame = (time) => {
        timer.update(time);
        const dt = timer.getDelta();
        update(dt);
        const ease = 1 - Math.exp(-8 * Math.min(dt, 0.1));
        target.lerp(goal, ease);
        yaw += (yawGoal - yaw) * ease;
        place();
        renderer.render(scene, camera);
        canvas.dataset.frames = String(Number(canvas.dataset.frames ?? 0) + 1);
      };
      renderer.setAnimationLoop(frame);
    },
  };
}
