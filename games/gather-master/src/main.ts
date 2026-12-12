// 규칙(sim)과 화면을 이어요. 장면은 상태를 읽기만 하고, 입력은 Intent로만 보내요.
// 프레임마다 tick → 사건 처리 → 화면 맞추기 순서예요.
import * as THREE from 'three';
import { createInput } from './input.ts';
import type { Pick } from './input.ts';
import { createActors } from './render/actors.ts';
import { createNodes } from './render/nodes.ts';
import { createStage } from './render/stage.ts';
import { createTerrain } from './render/terrain.ts';
import { addItems } from './sim/bag.ts';
import { CLOCK_PROTOTYPE, NODE_KINDS, RECIPES, RESOURCES } from './sim/data.ts';
import { P1_MAP } from './sim/map-p1.ts';
import { deserialize, serialize } from './sim/save.ts';
import { addXp } from './sim/skills.ts';
import { applyIntent, createState, tick } from './sim/state.ts';
import { SKILLS } from './sim/types.ts';
import type { GameState, Ingredient, Intent, ItemId, SimEvent, SkillId, StationSpawn } from './sim/types.ts';
import { approachCell, isPassable, worldToCell } from './sim/world.ts';
import type { World } from './sim/world.ts';
import { createHud, duration } from './ui/hud.ts';
import type { PanelId } from './ui/hud.ts';
import { itemName, recipeName, rejectText, SKILL_NAMES } from './ui/text.ts';

const SAVE_KEY = 'gather-master:save';
const SAVE_EVERY_SECONDS = 30;
const SPOT_LABELS: Record<string, string> = { workbench: '작업대', shop: '상점', bed: '텐트', 'box-spot': '판매함 자리' };

function element<T extends HTMLElement>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`화면 요소가 없어요: ${selector}`);
  return found;
}

const canvas = element<HTMLCanvasElement>('#stage');
const notice = element<HTMLDivElement>('#notice');

function showNotice(message: string): void {
  notice.textContent = message;
  notice.hidden = message === '';
}

function start(): void {
  const query = new URLSearchParams(location.search);
  const world: World = { map: P1_MAP, clock: CLOCK_PROTOTYPE };
  const newSeed = () => Number(query.get('seed')) || Date.now() % 100000;

  const stage = createStage(canvas, (lost) => {
    showNotice(lost ? '그래픽 연결이 끊겼어요. 되살아나기를 기다리는 중이에요.' : '');
  });
  const terrain = createTerrain(stage.scene, world.map.grid);
  const nodes = createNodes(stage.scene, world.map);
  const actors = createActors(stage.scene, world.map);

  let stored: string | null = null;
  try { stored = localStorage.getItem(SAVE_KEY); } catch { /* 저장을 못 쓰는 환경이면 새 게임 */ }
  const loaded = deserialize(stored, world, newSeed());
  if (loaded.warning) console.warn(loaded.warning);
  let state: GameState = loaded.state;
  const save = () => {
    try { localStorage.setItem(SAVE_KEY, serialize(state, Date.now())); } catch { /* 저장이 안 돼도 놀이는 계속 */ }
  };
  let sinceSave = 0;

  /** 걸어가서 열려고 기다리는 패널 */
  let pending: { spot: PanelId; cell: { x: number; z: number } } | null = null;
  /** 거절 문구를 만들 때 쓸, 마지막으로 요청한 대상 */
  const asked: { resourceId?: string; recipeId?: string } = {};

  const hud = createHud(world, (intent) => send(intent), () => sleep(), () => reset(newSeed()));

  const projected = new THREE.Vector3();
  function toScreen(point: THREE.Vector3): { x: number; y: number; visible: boolean } {
    projected.copy(point).project(stage.camera);
    const rect = canvas.getBoundingClientRect();
    const x = rect.left + ((projected.x + 1) / 2) * rect.width;
    const y = rect.top + ((1 - projected.y) / 2) * rect.height;
    return { x, y, visible: projected.z < 1 && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom };
  }

  function handle(events: SimEvent[]): void {
    const messages: string[] = [];
    for (const e of events) {
      switch (e.kind) {
        case 'swing':
          nodes.shake(e.nodeId);
          break;
        case 'gathered': {
          const anchor = nodes.anchor(e.nodeId);
          if (anchor) {
            const at = toScreen(anchor);
            hud.float(`+${e.qty} ${itemName(e.item)}  ${SKILL_NAMES[e.skill]} +${e.xp}`, at.x, at.y);
          }
          break;
        }
        case 'levelUp': {
          const opened = RESOURCES.filter((r) => r.skill === e.skill && r.level === e.level
            && world.map.nodes.some((n) => NODE_KINDS.find((k) => k.id === n.kind)?.yields === r.id));
          messages.push(`${SKILL_NAMES[e.skill]} Lv${e.level}!${opened.length ? ` 이제 ${opened.map((r) => itemName(r.id)).join('·')}도 캘 수 있어요` : ''}`);
          break;
        }
        case 'crafted':
          messages.push(`${recipeName(RECIPES.find((r) => r.id === e.recipeId)!)} 완성! 제작 XP +${e.xp}`);
          break;
        case 'sold':
          messages.push(`${itemName(e.item)} ${e.qty}개를 팔아 ${e.coins}코인을 받았어요`);
          break;
        case 'boxSettled':
          messages.push(`판매함 정산 +${e.coins}코인`);
          break;
        case 'dayStarted':
          messages.push(`${e.day}일차 아침이에요`);
          save();
          break;
        case 'rejected':
          messages.push(rejectText(e.intent, e.reason, asked));
          break;
        default:
          break;
      }
    }
    if (messages.length > 0) hud.toast(messages.join(' · '));
  }

  /** 걸어서 도착했으면 기다리던 패널을 열어요 */
  function checkArrival(): void {
    if (!pending || state.player.activity.kind === 'walking') return;
    const here = worldToCell(state.player, world.map.grid.cellSize);
    if (here.x === pending.cell.x && here.z === pending.cell.z) hud.openPanel(pending.spot);
    pending = null;
  }

  function send(intent: Intent): SimEvent[] {
    if (intent.kind === 'craft') asked.recipeId = intent.recipeId;
    const wasCrafting = state.player.activity.kind === 'crafting';
    const events = applyIntent(state, world, intent);
    handle(events);
    if (wasCrafting && state.player.activity.kind !== 'crafting' && intent.kind !== 'craft') hud.toast('만들던 걸 그만뒀어요. 재료는 그대로예요');
    hud.update(state);
    return events;
  }

  function sleep(): void {
    pending = null;
    send({ kind: 'sleep' });
  }

  function reset(seed: number): void {
    state = createState(world, seed);
    pending = null;
    hud.closePanel();
    save();
    hud.update(state);
  }

  /** 대상 옆의 갈 수 있는 칸. 없으면 알려 주고 null */
  function approach(target: { x: number; z: number }): { x: number; z: number } | null {
    const cell = approachCell(world, worldToCell(state.player, world.map.grid.cellSize), target);
    if (!cell) hud.toast('거긴 갈 수 없어요');
    return cell;
  }

  function onTap(pick: Pick): void {
    pending = null;
    hud.closePanel();
    if (pick.kind === 'node') {
      const spawn = world.map.nodes.find((n) => n.id === pick.id)!;
      asked.resourceId = NODE_KINDS.find((k) => k.id === spawn.kind)!.yields;
      const activity = state.player.activity;
      if (activity.kind === 'gathering' && activity.nodeId === pick.id) return; // 캐는 중에 또 눌러도 이어서 캐요
      const cell = approach(spawn.cell);
      if (cell) send({ kind: 'moveTo', cell, then: { kind: 'gather', nodeId: pick.id } });
      return;
    }
    if (pick.kind === 'spot') {
      const spot = world.map.spots.find((s) => s.id === (pick.id as StationSpawn['id']))!;
      const cell = approach(spot.cell);
      if (!cell) return;
      const here = worldToCell(state.player, world.map.grid.cellSize);
      // 이미 그 앞에 서 있으면 걷지 않고 바로 열어요(만들던 것도 이어져요)
      if (state.player.activity.kind !== 'walking' && here.x === cell.x && here.z === cell.z) {
        hud.openPanel(spot.id);
        hud.update(state);
        return;
      }
      pending = { spot: spot.id, cell };
      send({ kind: 'moveTo', cell });
      checkArrival();
      hud.update(state);
      return;
    }
    if (!isPassable(world, pick.cell)) {
      hud.toast('거긴 갈 수 없어요');
      return;
    }
    send({ kind: 'moveTo', cell: pick.cell });
  }

  createInput({
    canvas, camera: stage.camera, grid: world.map.grid,
    targets: [...nodes.picks, ...actors.picks], terrain,
    onTap, onZoom: stage.zoom, onTurn: stage.turn, onRotate: stage.rotate,
    onEscape: () => hud.closePanel(),
  });

  // 화면 밖 시설도 한 번에 가요. 그 시설을 직접 누른 것과 똑같이 처리해요
  for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-goto]')) {
    button.addEventListener('click', () => onTap({ kind: 'spot', id: button.dataset.goto as StationSpawn['id'] }));
  }

  const labels = element('#labels');
  const spotLabels = world.map.spots.map((spot) => {
    const node = document.createElement('div');
    node.className = 'label';
    labels.append(node);
    return { id: spot.id, node };
  });
  function placeLabels(): void {
    for (const { id, node } of spotLabels) {
      const anchor = actors.anchor(id, 1);
      const at = anchor ? toScreen(anchor) : null;
      node.hidden = !at?.visible;
      if (!at?.visible) continue;
      const text = id === 'box-spot' && state.placeables.consignBoxes > 0 ? '판매함' : SPOT_LABELS[id] ?? id;
      if (node.textContent !== text) node.textContent = text;
      node.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`;
    }
  }

  const eye = new THREE.Vector3();
  const follow = (snap: boolean) => stage.follow(eye.set(actors.player.position.x, actors.player.position.y + 0.6, actors.player.position.z), snap);

  let fps = 0;
  let debugAge = 1;
  function updateDebug(dt: number): void {
    if (dt > 0) fps = fps === 0 ? 1 / dt : fps * 0.95 + (1 / dt) * 0.05;
    debugAge += dt;
    if (debugAge < 0.5) return;
    debugAge = 0;
    const t = state.telemetry;
    const minutes = state.realSeconds / 60;
    const rate = (v: number) => (minutes > 0 ? (v / minutes).toFixed(1) : '0');
    const first = (v: number | null) => (v === null ? '-' : `${v.toFixed(1)}초`);
    hud.debug([
      ['플레이 시간', duration(state.realSeconds)],
      ['첫 캐기', first(t.firstGather)], ['첫 레벨업', first(t.firstLevelUp)], ['첫 제작', first(t.firstCraft)],
      ['첫 판매', first(t.firstSale)], ['첫 도구', first(t.firstTool)],
      ['분당 코인', rate(t.coinsByChannel.shop + t.coinsByChannel.box)],
      ...SKILLS.map((s): [string, string] => [`분당 XP ${SKILL_NAMES[s]}`, rate(t.xpBySkill[s])]),
      ['판 개수 상점 / 판매함', `${t.salesByChannel.shop} / ${t.salesByChannel.box}`],
      ['draw call / fps', `${stage.drawCalls()} / ${fps.toFixed(0)}`],
    ]);
  }

  actors.sync(state, 0);
  nodes.sync(state, 0);
  follow(true);
  hud.update(state);

  stage.start((dt) => {
    handle(tick(state, world, dt));
    checkArrival();
    actors.sync(state, dt);
    nodes.sync(state, dt);
    follow(false);
    hud.update(state);
    placeLabels();
    updateDebug(dt);
    sinceSave += dt;
    if (sinceSave >= SAVE_EVERY_SECONDS) {
      sinceSave = 0;
      save();
    }
  });
  window.addEventListener('pagehide', save);
  // 휴대폰은 pagehide 없이 닫히기도 해서, 화면이 가려질 때도 저장해요
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });

  // 시험 장치: ?debug=1일 때만 열어요
  if (query.get('debug') === '1') {
    Object.assign(window, {
      __gm: {
        state: (): GameState => JSON.parse(JSON.stringify(state)) as GameState,
        send,
        advance(seconds: number): void {
          for (let i = 0; i < Math.round(seconds * 10); i++) {
            handle(tick(state, world, 0.1));
            checkArrival();
          }
          actors.sync(state, 0.1);
          nodes.sync(state, 0.1);
          hud.update(state);
        },
        grant(gift: { items?: Partial<Record<ItemId, number>> | Ingredient[]; xp?: Partial<Record<SkillId, number>>; coins?: number }): void {
          const items = Array.isArray(gift.items) ? gift.items
            : Object.entries(gift.items ?? {}).map(([item, qty]) => ({ item: item as ItemId, qty: qty as number }));
          if (!addItems(state.bag, items)) throw new Error('가방에 자리가 없어요');
          for (const { item } of items) if (!state.seenItems.includes(item)) state.seenItems.push(item);
          for (const [skill, amount] of Object.entries(gift.xp ?? {})) handle(addXp(state, skill as SkillId, amount as number));
          state.coins += gift.coins ?? 0;
          hud.update(state);
        },
        screenOf(id: string): { x: number; y: number; visible: boolean } | null {
          const anchor = nodes.anchor(id) ?? actors.anchor(id as StationSpawn['id']);
          return anchor ? toScreen(anchor) : null;
        },
        reset,
      },
    });
  }
}

try {
  start();
} catch (error) {
  showNotice('이 브라우저에서는 3D 화면(WebGL2)을 열 수 없어요.');
  console.error(error);
}
