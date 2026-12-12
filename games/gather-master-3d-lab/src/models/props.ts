// 지형물 3종(나무·바위·작업대)과 밝은 들판(땅·풀·꽃 인스턴싱).
import * as THREE from 'three';
import { lumpy, mat, mergeMeshes, mesh, PALETTE, rng } from './kit.ts';

export interface Prop {
  root: THREE.Group;
  /** 맞았을 때 흔들 부분(나무 잎·바위 몸통) */
  shake: THREE.Object3D;
}

/** 둥근 잎 덩어리 3개를 얹은 나무. 키 약 2.2m */
export function createTree(seed = 3): Prop {
  const root = new THREE.Group();
  root.name = 'tree';
  const r = rng(seed);
  const trunk = mesh(lumpy(new THREE.CylinderGeometry(0.11, 0.17, 0.9, 8, 3), 0.06, seed), mat(PALETTE.trunk, { flat: true }), 'trunk');
  trunk.position.y = 0.45;
  const roots = mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.12, 8), mat(PALETTE.trunk, { flat: true }));
  roots.position.y = 0.06;
  const crown = new THREE.Group();
  crown.name = 'crown';
  crown.position.y = 0.9;
  const blobs: [number, number, number, number, number][] = [
    [0, 0.55, 0, 0.55, PALETTE.leafA], [-0.32, 0.32, 0.12, 0.38, PALETTE.leafB], [0.3, 0.36, -0.1, 0.4, PALETTE.leafA],
    [0.05, 0.3, 0.32, 0.32, PALETTE.leafB],
  ];
  for (const [x, y, z, rad, color] of blobs) {
    const b = mesh(lumpy(new THREE.IcosahedronGeometry(rad, 2), 0.07, Math.floor(r() * 1000)), mat(color), 'leaves');
    b.position.set(x, y, z);
    crown.add(b);
  }
  // 열매 몇 개(채집 대상이라는 표시)
  const fruitGeo = new THREE.SphereGeometry(0.05, 8, 6);
  const fruitMat = mat(0xff8a7a, { rough: 0.5 });
  for (let i = 0; i < 4; i++) {
    const a = r() * Math.PI * 2;
    const f = mesh(fruitGeo, fruitMat);
    f.position.set(Math.cos(a) * 0.45, 0.25 + r() * 0.35, Math.sin(a) * 0.45);
    crown.add(f);
  }
  root.add(roots, trunk, crown);
  mergeMeshes(root);
  mergeMeshes(crown);
  return { root, shake: crown };
}

/** 각진 저폴리 바위 + 작은 돌 둘. 광맥 표시로 반짝이 결정 */
export function createRock(seed = 7): Prop {
  const root = new THREE.Group();
  root.name = 'rock';
  const body = new THREE.Group();
  body.name = 'rockBody';
  const main = mesh(lumpy(new THREE.IcosahedronGeometry(0.42, 1), 0.16, seed), mat(PALETTE.rock, { flat: true }), 'boulder');
  main.position.y = 0.3;
  main.scale.set(1.15, 0.8, 1);
  const side = mesh(lumpy(new THREE.IcosahedronGeometry(0.2, 0), 0.2, seed + 1), mat(PALETTE.rockDark, { flat: true }));
  side.position.set(0.42, 0.12, 0.1);
  const pebble = mesh(lumpy(new THREE.IcosahedronGeometry(0.12, 0), 0.2, seed + 2), mat(PALETTE.rock, { flat: true }));
  pebble.position.set(-0.38, 0.07, 0.22);
  const gem = mat(0x9fd8ff, { rough: 0.2, flat: true });
  for (const [x, y, z, s] of [[0.12, 0.55, 0.25, 0.07], [-0.15, 0.45, 0.3, 0.05], [0.25, 0.38, 0.32, 0.045]] as const) {
    const g = mesh(new THREE.OctahedronGeometry(s, 0), gem);
    g.position.set(x, y, z);
    g.rotation.set(0.4, x * 5, 0.2);
    body.add(g);
  }
  body.add(main, side, pebble);
  mergeMeshes(body);
  root.add(body);
  return { root, shake: body };
}

/** 작업대: 두꺼운 상판 + 다리 4개 + 위에 망치와 판자 */
export function createWorkbench(): Prop {
  const root = new THREE.Group();
  root.name = 'workbench';
  const wood = mat(PALETTE.wood);
  const dark = mat(PALETTE.woodDark);
  const top = mesh(new THREE.BoxGeometry(1.0, 0.1, 0.55), wood, 'benchTop');
  top.position.y = 0.55;
  const legGeo = new THREE.BoxGeometry(0.08, 0.5, 0.08);
  for (const [x, z] of [[-0.42, -0.2], [0.42, -0.2], [-0.42, 0.2], [0.42, 0.2]] as const) {
    const leg = mesh(legGeo, dark);
    leg.position.set(x, 0.25, z);
    root.add(leg);
  }
  const shelf = mesh(new THREE.BoxGeometry(0.9, 0.04, 0.45), dark);
  shelf.position.y = 0.16;
  const plank = mesh(new THREE.BoxGeometry(0.45, 0.04, 0.14), mat(0xe8c08e));
  plank.position.set(-0.18, 0.62, 0.05);
  plank.rotation.y = 0.2;
  const hammer = new THREE.Group();
  const hHandle = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.26, 6), dark);
  hHandle.rotation.z = Math.PI / 2;
  const hHead = mesh(new THREE.BoxGeometry(0.06, 0.06, 0.12), mat(PALETTE.metal, { rough: 0.45, metal: 0.3 }));
  hHead.position.x = 0.13;
  hammer.add(hHandle, hHead);
  hammer.position.set(0.22, 0.62, -0.05);
  hammer.rotation.y = -0.5;
  root.add(top, shelf, plank, hammer);
  mergeMeshes(root);
  return { root, shake: top };
}

/** 둥근 섬 들판. 풀·꽃은 InstancedMesh 3개로 그려요(드로콜 3) */
export function createField(radius = 7): THREE.Group {
  const g = new THREE.Group();
  g.name = 'field';
  const ground = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.96, 0.5, 48), mat(PALETTE.grass));
  ground.position.y = -0.25;
  ground.receiveShadow = true;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.96, radius * 0.9, 0.6, 48), mat(PALETTE.soil));
  rim.position.y = -0.8;
  const path = new THREE.Mesh(new THREE.CircleGeometry(2.3, 40), mat(0xc8e59a));
  path.rotation.x = -Math.PI / 2;
  path.position.y = 0.005;
  path.receiveShadow = true;
  g.add(ground, rim, path);

  const r = rng(42);
  const dummy = new THREE.Object3D();
  function scatter(geo: THREE.BufferGeometry, material: THREE.Material, count: number, minR: number, scale: [number, number]): THREE.InstancedMesh {
    const inst = new THREE.InstancedMesh(geo, material, count);
    for (let i = 0; i < count; i++) {
      const a = r() * Math.PI * 2;
      const d = minR + Math.sqrt(r()) * (radius - 0.4 - minR);
      dummy.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
      const s = scale[0] + r() * (scale[1] - scale[0]);
      dummy.scale.set(s, s * (0.8 + r() * 0.5), s);
      dummy.rotation.set(0, r() * Math.PI * 2, (r() - 0.5) * 0.3);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.receiveShadow = true;
    return inst;
  }
  const tuft = new THREE.ConeGeometry(0.06, 0.22, 4);
  tuft.translate(0, 0.11, 0);
  g.add(scatter(tuft, mat(PALETTE.grassDark, { flat: true }), 260, 1.2, [0.7, 1.3]));
  const flower = new THREE.IcosahedronGeometry(0.06, 0);
  flower.translate(0, 0.1, 0);
  g.add(scatter(flower, mat(PALETTE.flowerA, { flat: true }), 40, 2.4, [0.8, 1.2]));
  g.add(scatter(flower, mat(PALETTE.flowerB, { flat: true }), 40, 2.4, [0.8, 1.2]));
  return g;
}
