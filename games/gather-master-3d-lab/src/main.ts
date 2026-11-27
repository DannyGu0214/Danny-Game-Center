import type { CritterMode, HeroAction } from './anim/director.ts';
import { materialCount } from './models/kit.ts';
import { buildLab } from './render/scene.ts';
import { createStage } from './render/stage.ts';

function element<T extends HTMLElement>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`화면 요소가 없어요: ${selector}`);
  return found;
}

const canvas = element<HTMLCanvasElement>('#stage');
const notice = element<HTMLDivElement>('#notice');
const statsBox = element<HTMLDivElement>('#stats');

function showNotice(message: string): void {
  notice.textContent = message;
  notice.hidden = message === '';
}

export interface LabStats {
  fps: number;
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  materials: number;
  pixelRatio: number;
  width: number;
  height: number;
  heroAction: HeroAction;
  critterMode: CritterMode;
  arrived: boolean;
  impacts: number;
  azimuth: number; // 카메라 수평 각도(rad), 끌어서 돌렸는지 확인용
}

declare global {
  interface Window {
    __lab?: { stats(): LabStats; setHero(a: HeroAction): void; setCritter(m: CritterMode): void };
  }
}

try {
  const stage = createStage(canvas, (lost) => {
    showNotice(lost ? '그래픽 연결이 끊겼어요. 되살아나기를 기다리는 중이에요.' : '');
  });
  if (window.innerWidth < window.innerHeight) {
    // 세로 화면은 가로 시야가 좁아서, 시야각을 넓히고 조금 물러나 나무·바위·작업대를 한 화면에 담아요
    stage.camera.fov = 58;
    stage.camera.position.set(0, 6.6, 8.2);
    stage.camera.updateProjectionMatrix();
  }
  const director = buildLab(stage.scene);

  const heroButtons = document.querySelectorAll<HTMLButtonElement>('[data-hero]');
  const critterButtons = document.querySelectorAll<HTMLButtonElement>('[data-critter]');
  function refreshButtons(): void {
    heroButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.hero === director.heroAction)));
    critterButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.critter === director.critterMode)));
  }
  heroButtons.forEach((b) => b.addEventListener('click', () => {
    director.setHero(b.dataset.hero as HeroAction);
    refreshButtons();
  }));
  critterButtons.forEach((b) => b.addEventListener('click', () => {
    director.setCritter(b.dataset.critter as CritterMode);
    refreshButtons();
  }));
  refreshButtons();

  // fps는 1초마다, 렌더 통계는 매 프레임 렌더 직후에 읽어요
  let frames = 0;
  let acc = 0;
  let fps = 0;
  let calls = 0;
  let triangles = 0;
  const info = stage.renderer.info;

  const stats = (): LabStats => ({
    fps, calls, triangles,
    geometries: info.memory.geometries,
    textures: info.memory.textures,
    materials: materialCount(),
    pixelRatio: stage.renderer.getPixelRatio(),
    width: canvas.clientWidth,
    height: canvas.clientHeight,
    heroAction: director.heroAction,
    critterMode: director.critterMode,
    arrived: director.arrived(),
    impacts: director.impacts,
    azimuth: stage.controls.getAzimuthalAngle(),
  });
  window.__lab = {
    stats,
    setHero: (a) => { director.setHero(a); refreshButtons(); },
    setCritter: (m) => { director.setCritter(m); refreshButtons(); },
  };

  stage.start((dt) => {
    director.update(dt);
    frames++;
    acc += dt;
    if (acc >= 1) {
      fps = Math.round(frames / acc);
      frames = 0;
      acc = 0;
      statsBox.textContent = `${fps} fps · 드로콜 ${calls} · 삼각형 ${triangles.toLocaleString()} · 재질 ${materialCount()}`;
    }
  }, () => {
    calls = info.render.calls;
    triangles = info.render.triangles;
  });
} catch (error) {
  showNotice('이 브라우저에서는 3D 화면(WebGL2)을 열 수 없어요.');
  console.error(error);
}
