// 공유 재질·도형. 같은 역할은 한 재질만 써서 재질 수와 셰이더 컴파일을 줄여요.
// 색은 "몽글 로우폴리" 파스텔이에요(특정 게임 팔레트를 옮기지 않았어요).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const PALETTE = {
  sky: 0xc9ecff,
  grass: 0x9fdc7c,
  grassDark: 0x7fc56a,
  soil: 0xd9b48a,
  trunk: 0xb0825a,
  leafA: 0x83d06f,
  leafB: 0xa6e08a,
  rock: 0xc3bdd3,
  rockDark: 0x9e98b3,
  wood: 0xd7a571,
  woodDark: 0xa97a50,
  metal: 0xb8c4d0,
  skin: 0xffdcc2,
  cheek: 0xffa8a0,
  hair: 0x7a5340,
  shirt: 0xff9f8c,
  overall: 0x7d9fe0,
  shoe: 0x6b5448,
  ink: 0x3a2e2b,
  white: 0xffffff,
  critter: 0xfff1d2,
  critterEar: 0xffc9b8,
  flowerA: 0xffe07a,
  flowerB: 0xffb3cf,
} as const;

const cache = new Map<string, THREE.MeshStandardMaterial>();

/** 같은 색·옵션이면 같은 재질을 돌려줘요 */
export function mat(color: number, opts: { flat?: boolean; rough?: number; metal?: number } = {}): THREE.MeshStandardMaterial {
  const key = `${color}-${opts.flat ? 1 : 0}-${opts.rough ?? 0.85}-${opts.metal ?? 0}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color, roughness: opts.rough ?? 0.85, metalness: opts.metal ?? 0, flatShading: opts.flat ?? false,
    });
    cache.set(key, m);
  }
  return m;
}

export function materialCount(): number {
  return cache.size;
}

/** 그림자를 드리우고 받는 메시 */
export function mesh(geo: THREE.BufferGeometry, material: THREE.Material, name?: string): THREE.Mesh {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = true;
  m.receiveShadow = true;
  if (name) m.name = name;
  return m;
}

/** 시드 고정 난수(모델 모양이 새로고침마다 바뀌지 않게) */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 꼭짓점을 조금씩 밀어 손으로 빚은 듯한 덩어리를 만들어요. 이음매가 갈라지지 않게 위치별로 같은 값을 줘요 */
export function lumpy(source: THREE.BufferGeometry, amount: number, seed: number): THREE.BufferGeometry {
  // 이음매 꼭짓점을 하나로 합쳐야 부드러운 법선(몽글한 음영)이 나와요. 각진 바위는 재질의 flatShading으로 처리해요
  const bare = source.clone();
  bare.deleteAttribute('normal');
  bare.deleteAttribute('uv');
  const geo = mergeVertices(bare);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const offsets = new Map<string, number>();
  const r = rng(seed);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    let k = offsets.get(key);
    if (k === undefined) {
      k = 1 + (r() - 0.5) * 2 * amount;
      offsets.set(key, k);
    }
    v.multiplyScalar(k);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * parent의 직속 Mesh들을 재질별로 하나씩 합쳐요(움직이지 않는 지형물용).
 * 그림자 패스까지 치면 메시 하나가 드로콜 2개라, 합치면 드로콜이 크게 줄어요.
 */
export function mergeMeshes(parent: THREE.Object3D): void {
  const groups = new Map<THREE.Material, THREE.Mesh[]>();
  for (const child of [...parent.children]) {
    if (!(child instanceof THREE.Mesh) || child instanceof THREE.InstancedMesh) continue;
    const material = child.material as THREE.Material;
    const list = groups.get(material) ?? [];
    list.push(child);
    groups.set(material, list);
  }
  for (const [material, meshes] of groups) {
    if (meshes.length < 2) continue;
    const geos = meshes.map((m) => {
      m.updateMatrix();
      let g = m.geometry.clone().applyMatrix4(m.matrix);
      if (g.index) g = g.toNonIndexed();
      for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
      return g;
    });
    const merged = mergeGeometries(geos);
    if (!merged) continue;
    for (const m of meshes) parent.remove(m);
    parent.add(mesh(merged, material, `merged-${meshes[0]?.name || 'part'}`));
  }
}
