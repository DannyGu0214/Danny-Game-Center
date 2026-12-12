// 렌더러, 카메라, 조작, 화면 크기, 컨텍스트 손실 처리.
// 톤 매핑과 환경광 설정은 games/ocean-world-3d/render/core/stage.js를 참고했어요.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const MAX_PIXEL_RATIO = 2;

export interface Stage {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  start(update: (dt: number) => void, afterRender?: () => void): void;
}

export function createStage(
  canvas: HTMLCanvasElement,
  onContextChange: (lost: boolean) => void,
): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xc9ecff);
  scene.fog = new THREE.Fog(0xc9ecff, 14, 30);

  // 환경광 텍스처는 GPU에서 구운 것이라, 컨텍스트를 되찾으면 다시 구워야 해요.
  // 이전 텍스처의 GPU 자원은 컨텍스트와 함께 사라지므로 dispose하지 않고 새 것으로 바꿔요.
  // (새 컨텍스트에서 옛 자원을 지우려 하면 WebGL 경고가 나요.)
  function bakeEnvironment(): void {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room, 0.04).texture;
    scene.environmentIntensity = 0.35;
    room.dispose();
    pmrem.dispose();
  }
  bakeEnvironment();

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(0, 5.0, 6.6);

  // 한 손가락 끌기 = 회전, 두 손가락 = 확대·축소. 이동(팬)은 꺼서 장면을 잃지 않게 해요
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 0.4, -0.2);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 3;
  controls.maxDistance = 13;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 1.42;

  function resize(): void {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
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
    renderer,
    camera,
    controls,
    start(update, afterRender) {
      frame = (time) => {
        timer.update(time);
        update(timer.getDelta());
        controls.update();
        renderer.render(scene, camera);
        afterRender?.();
        canvas.dataset.frames = String(Number(canvas.dataset.frames ?? 0) + 1);
      };
      renderer.setAnimationLoop(frame);
    },
  };
}
