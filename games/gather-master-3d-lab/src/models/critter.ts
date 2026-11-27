// 동반 생물 "몽실"(오리지널): 크림색 솜뭉치 몸 + 분홍 귀 두 개 + 짧은 꼬리 + 발 두 개.
// 몸 전체를 하나의 말랑한 덩어리로 보고 스쿼시·스트레치로 움직여요.
import * as THREE from 'three';
import { lumpy, mat, mesh, PALETTE } from './kit.ts';

export interface Critter {
  root: THREE.Group; // 바닥 위치·방향
  body: THREE.Group; // 뛰기 높이·스쿼시
  earL: THREE.Group;
  earR: THREE.Group;
  eyes: THREE.Mesh[];
}

export function createCritter(): Critter {
  const fur = mat(PALETTE.critter);
  const earMat = mat(PALETTE.critterEar);
  const ink = mat(PALETTE.ink, { rough: 0.4 });
  const cheekMat = mat(PALETTE.cheek);

  const root = new THREE.Group();
  root.name = 'critter';
  const body = new THREE.Group();
  root.add(body);

  // 몸: 살짝 울퉁불퉁한 공(털 뭉치 느낌) + 배 쪽 볼록
  const blob = mesh(lumpy(new THREE.IcosahedronGeometry(0.22, 3), 0.035, 11), fur, 'blob');
  blob.position.y = 0.21;
  blob.scale.set(1.08, 0.92, 1);
  const tummy = mesh(new THREE.SphereGeometry(0.12, 14, 10), fur);
  tummy.position.set(0, 0.16, 0.13);
  tummy.scale.set(1, 0.9, 0.6);
  body.add(blob, tummy);

  // 귀: 아래쪽 피벗에서 까딱
  const earGeo = new THREE.CapsuleGeometry(0.04, 0.09, 4, 8);
  function ear(side: number): THREE.Group {
    const pivot = new THREE.Group();
    pivot.name = side < 0 ? 'earL' : 'earR';
    pivot.position.set(side * 0.1, 0.37, -0.01);
    pivot.rotation.z = side * -0.35;
    const e = mesh(earGeo, earMat);
    e.position.y = 0.07;
    e.scale.set(1, 1, 0.6);
    pivot.add(e);
    body.add(pivot);
    return pivot;
  }
  const earL = ear(-1);
  const earR = ear(1);

  const eyeGeo = new THREE.SphereGeometry(0.026, 10, 8);
  const eyes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const eye = mesh(eyeGeo, ink, side < 0 ? 'eyeL' : 'eyeR');
    eye.castShadow = false;
    eye.position.set(side * 0.075, 0.26, 0.2);
    eye.scale.set(0.9, 1.2, 0.5);
    const cheek = mesh(new THREE.CircleGeometry(0.026, 12), cheekMat);
    cheek.castShadow = false;
    cheek.position.set(side * 0.125, 0.2, 0.185);
    cheek.rotation.y = side * 0.6;
    body.add(eye, cheek);
    eyes.push(eye);
  }
  const nose = mesh(new THREE.SphereGeometry(0.015, 8, 6), earMat);
  nose.position.set(0, 0.225, 0.218);
  body.add(nose);

  const tail = mesh(lumpy(new THREE.IcosahedronGeometry(0.06, 1), 0.08, 5), fur, 'tail');
  tail.position.set(0, 0.14, -0.22);
  const footGeo = new THREE.SphereGeometry(0.05, 10, 6);
  for (const side of [-1, 1]) {
    const foot = mesh(footGeo, earMat);
    foot.position.set(side * 0.09, 0.03, 0.06);
    foot.scale.set(1, 0.55, 1.2);
    body.add(foot);
  }
  body.add(tail);

  return { root, body, earL, earR, eyes };
}
