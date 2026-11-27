// 장면 구성: 들판, 지형물 3종, 주인공, 동반 생물, 조명.
import * as THREE from 'three';
import { createDirector, type Director } from '../anim/director.ts';
import { createParticles } from '../anim/particles.ts';
import { createCritter } from '../models/critter.ts';
import { createHero } from '../models/hero.ts';
import { createField, createRock, createTree, createWorkbench } from '../models/props.ts';

export function buildLab(scene: THREE.Scene): Director {
  scene.add(createField());

  const tree = createTree();
  tree.root.position.set(-2.2, 0, -0.7);
  const rock = createRock();
  rock.root.position.set(2.2, 0, -0.6);
  rock.root.rotation.y = -0.4;
  const bench = createWorkbench();
  bench.root.position.set(0, 0, -2.6);
  // 배경을 채우는 나무·바위 몇 개(같은 함수, 다른 시드)
  for (const [x, z, s, seed] of [[-4.6, -3.6, 1.2, 9], [4.4, -3.9, 1.05, 12], [-5.2, 1.5, 0.9, 21], [5.3, 2.2, 0.8, 30]] as const) {
    const t = createTree(seed);
    t.root.position.set(x, 0, z);
    t.root.scale.setScalar(s);
    scene.add(t.root);
  }
  const pebble = createRock(17);
  pebble.root.position.set(-3.6, 0, 3.4);
  pebble.root.scale.setScalar(0.6);

  const hero = createHero();
  const critter = createCritter();
  const particles = createParticles();
  scene.add(tree.root, rock.root, bench.root, pebble.root, hero.root, critter.root, particles.group);

  // 밝은 한낮: 하늘·땅 반사광 + 그림자를 드리우는 해 하나
  scene.add(new THREE.HemisphereLight(0xe6f6ff, 0x9fcf80, 1.5));
  const sun = new THREE.DirectionalLight(0xfff3dd, 2.4);
  sun.position.set(4, 8, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -7;
  sun.shadow.camera.right = 7;
  sun.shadow.camera.top = 7;
  sun.shadow.camera.bottom = -7;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 20;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  return createDirector({ hero, critter, tree, rock, particles });
}
