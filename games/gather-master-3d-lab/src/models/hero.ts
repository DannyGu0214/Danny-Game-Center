// 사람 주인공(약 3등신, 키 1.1m). 관절마다 이름 붙은 피벗 Group을 두고, 절차적 애니메이션이 피벗만 돌려요.
// 뼈대(SkinnedMesh) 없이도 같은 피벗 이름으로 나중에 glTF 뼈대 모델로 바꿀 수 있게 맞춰 뒀어요.
import * as THREE from 'three';
import { mat, mesh, PALETTE } from './kit.ts';

export type ToolKind = 'none' | 'axe' | 'pickaxe';

export interface Hero {
  root: THREE.Group; // 바닥 위치·방향
  body: THREE.Group; // 출렁임·스쿼시
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  eyes: THREE.Mesh[];
  shoulderL: THREE.Group;
  shoulderR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  setTool(kind: ToolKind): void;
}

export function createHero(): Hero {
  const skin = mat(PALETTE.skin);
  const shirt = mat(PALETTE.shirt);
  const overall = mat(PALETTE.overall);
  const shoe = mat(PALETTE.shoe);
  const hair = mat(PALETTE.hair);
  const ink = mat(PALETTE.ink, { rough: 0.4 });
  const cheekMat = mat(PALETTE.cheek);

  const root = new THREE.Group();
  root.name = 'hero';
  const body = new THREE.Group();
  root.add(body);

  const hips = new THREE.Group();
  hips.name = 'hips';
  hips.position.y = 0.3;
  body.add(hips);

  // 몸통: 멜빵바지 + 윗옷 두 덩어리
  const torso = new THREE.Group();
  torso.name = 'torso';
  hips.add(torso);
  const belly = mesh(new THREE.CapsuleGeometry(0.145, 0.1, 6, 14), overall, 'belly');
  belly.position.y = 0.11;
  belly.scale.set(1, 1, 0.85);
  const chest = mesh(new THREE.CapsuleGeometry(0.135, 0.06, 6, 14), shirt, 'chest');
  chest.position.y = 0.24;
  chest.scale.set(1.05, 1, 0.85);
  const strapGeo = new THREE.BoxGeometry(0.035, 0.16, 0.02);
  const strapL = mesh(strapGeo, overall);
  strapL.position.set(-0.07, 0.25, 0.112);
  const strapR = mesh(strapGeo, overall);
  strapR.position.set(0.07, 0.25, 0.112);
  torso.add(belly, chest, strapL, strapR);

  // 머리: 큰 공 + 머리카락 덮개 + 앞머리, 점 눈·볼터치·작은 입
  const head = new THREE.Group();
  head.name = 'head';
  head.position.y = 0.36;
  torso.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.2, 20, 16), skin, 'skull');
  skull.position.y = 0.17;
  skull.scale.set(1.05, 0.97, 1);
  const hairCap = mesh(new THREE.SphereGeometry(0.212, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hair, 'hairCap');
  hairCap.position.y = 0.185;
  hairCap.rotation.x = -0.28;
  hairCap.scale.set(1.06, 1, 1.02);
  const fringe = mesh(new THREE.SphereGeometry(0.09, 12, 8), hair, 'fringe');
  fringe.position.set(0.07, 0.3, 0.14);
  fringe.scale.set(1.4, 0.6, 0.7);
  fringe.rotation.z = -0.3;
  const tuft = mesh(new THREE.ConeGeometry(0.035, 0.1, 6), hair, 'tuft');
  tuft.position.set(-0.03, 0.4, 0.02);
  tuft.rotation.z = 0.5;
  head.add(skull, hairCap, fringe, tuft);

  const eyeGeo = new THREE.SphereGeometry(0.028, 10, 8);
  const eyes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const eye = mesh(eyeGeo, ink, side < 0 ? 'eyeL' : 'eyeR');
    eye.castShadow = false;
    eye.position.set(side * 0.075, 0.17, 0.185);
    eye.scale.set(0.85, 1.25, 0.5);
    const cheek = mesh(new THREE.CircleGeometry(0.03, 12), cheekMat);
    cheek.castShadow = false;
    cheek.position.set(side * 0.12, 0.115, 0.178);
    cheek.rotation.y = side * 0.55;
    head.add(eye, cheek);
    eyes.push(eye);
  }
  const mouth = mesh(new THREE.TorusGeometry(0.018, 0.006, 4, 10, Math.PI), ink, 'mouth');
  mouth.castShadow = false;
  mouth.position.set(0, 0.105, 0.195);
  mouth.rotation.z = Math.PI;
  head.add(mouth);

  // 팔: 어깨 피벗 → 소매·팔·손
  const armGeo = new THREE.CapsuleGeometry(0.045, 0.1, 4, 10);
  const sleeveGeo = new THREE.SphereGeometry(0.06, 12, 8);
  const handGeo = new THREE.SphereGeometry(0.05, 12, 8);
  function arm(side: number): { shoulder: THREE.Group; hand: THREE.Group } {
    const shoulder = new THREE.Group();
    shoulder.name = side < 0 ? 'shoulderL' : 'shoulderR';
    shoulder.position.set(side * 0.175, 0.27, 0);
    shoulder.rotation.z = side * 0.12;
    const sleeve = mesh(sleeveGeo, shirt);
    const limb = mesh(armGeo, skin);
    limb.position.y = -0.1;
    const hand = new THREE.Group();
    hand.name = side < 0 ? 'handL' : 'handR';
    hand.position.y = -0.19;
    hand.add(mesh(handGeo, skin));
    shoulder.add(sleeve, limb, hand);
    torso.add(shoulder);
    return { shoulder, hand };
  }
  const left = arm(-1);
  const right = arm(1);

  // 다리: 엉덩이 피벗 → 바지·신발
  const legGeo = new THREE.CapsuleGeometry(0.06, 0.1, 4, 10);
  const shoeGeo = new THREE.SphereGeometry(0.07, 12, 8);
  function leg(side: number): THREE.Group {
    const pivot = new THREE.Group();
    pivot.name = side < 0 ? 'legL' : 'legR';
    pivot.position.set(side * 0.075, 0.02, 0);
    const limb = mesh(legGeo, overall);
    limb.position.y = -0.12;
    const foot = mesh(shoeGeo, shoe);
    foot.position.set(0, -0.25, 0.03);
    foot.scale.set(0.9, 0.6, 1.3);
    pivot.add(limb, foot);
    hips.add(pivot);
    return pivot;
  }
  const legL = leg(-1);
  const legR = leg(1);

  // 도구: 손 아래로 손잡이, 날은 +z(내려치는 방향)
  const handle = mat(PALETTE.woodDark);
  const metal = mat(PALETTE.metal, { rough: 0.45, metal: 0.3, flat: true });
  const axe = new THREE.Group();
  axe.name = 'axe';
  const axeHandle = mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.36, 6), handle);
  axeHandle.position.y = -0.14;
  const axeHead = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.025, 3, 1, false, 0, Math.PI), metal);
  axeHead.position.set(0, -0.29, 0.015);
  axeHead.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  axe.add(axeHandle, axeHead);
  const pick = new THREE.Group();
  pick.name = 'pickaxe';
  const pickHandle = mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.38, 6), handle);
  pickHandle.position.y = -0.15;
  const pickHead = mesh(new THREE.CapsuleGeometry(0.022, 0.24, 2, 6), metal);
  pickHead.position.set(0, -0.31, 0);
  pickHead.rotation.x = Math.PI / 2;
  pickHead.scale.set(1, 1, 0.7);
  pick.add(pickHandle, pickHead);
  axe.rotation.x = 0.25;
  pick.rotation.x = 0.25;
  right.hand.add(axe, pick);

  function setTool(kind: ToolKind): void {
    axe.visible = kind === 'axe';
    pick.visible = kind === 'pickaxe';
  }
  setTool('none');

  return {
    root, body, hips, torso, head, eyes,
    shoulderL: left.shoulder, shoulderR: right.shoulder, legL, legR, setTool,
  };
}
