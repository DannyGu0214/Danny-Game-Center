// DOM 오버레이: 코인·시계·기술·가방·패널·토스트·기록. 상태를 읽기만 하고, 요청은 send로만 보내요.
import { countItem } from '../sim/bag.ts';
import { BOX, ITEMS, MAX_LEVEL_PROTOTYPE, RECIPES, RESOURCES, SHOP, STATIONS, xpToNext } from '../sim/data.ts';
import { boxQuote, canCraft, shopQuote, visibleRecipes } from '../sim/state.ts';
import { SKILLS } from '../sim/types.ts';
import type { GameState, Intent, ItemId, StationSpawn } from '../sim/types.ts';
import type { World } from '../sim/world.ts';
import { itemName, levelNeed, recipeName, SKILL_NAMES } from './text.ts';

/** 시제품에서 쓸 데가 없는 레시피: 사다리(고원 없음), 돌 물뿌리개(농사 없음) */
const HIDDEN_RECIPES = new Set(['ladder', 'stone-can']);
const TOAST_MS = 2600;

export type PanelId = StationSpawn['id'];

export interface Hud {
  openPanel(id: PanelId): void;
  closePanel(): void;
  toast(message: string): void;
  /** 화면 좌표에서 잠깐 떠오르는 글자 */
  float(message: string, x: number, y: number): void;
  update(state: GameState): void;
  debug(rows: [string, string][]): void;
}

const el = <T extends HTMLElement = HTMLElement>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`화면 요소가 없어요: ${selector}`);
  return found;
};

/** 바뀐 때만 DOM에 써요(누르는 중인 단추가 갈아치워지지 않게) */
const written = new WeakMap<Element, string>();
function write(target: Element, html: string): void {
  if (written.get(target) === html) return;
  written.set(target, html);
  target.innerHTML = html;
}

export const duration = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** 이만큼 판매함에 더 넣으면 오늘 밤 정산이 얼마나 느는지 */
const boxGain = (state: GameState, item: ItemId, qty: number) =>
  boxQuote({ ...state, boxes: [...state.boxes, [{ item, qty }]] }) - boxQuote(state);

const heldItems = (state: GameState) => ITEMS.map((i) => ({ id: i.id, qty: countItem(state.bag, i.id) })).filter((i) => i.qty > 0);

function craftHtml(state: GameState, world: World): string {
  const list = visibleRecipes(state).filter((r) => r.station === 'workbench' && !HIDDEN_RECIPES.has(r.id));
  if (list.length === 0) return '<p class="hint">재료를 하나라도 주우면 만들 수 있는 게 보여요.</p>';
  const crafting = state.player.activity.kind === 'crafting' ? state.player.activity.recipeId : null;
  return list.map((r) => {
    const reason = canCraft(state, world, r.id);
    const needs = r.inputs.map((i) => {
      const have = countItem(state.bag, i.item);
      return `<span class="${have >= i.qty ? 'ok' : 'lack'}">${itemName(i.item)} ${have}/${i.qty}</span>`;
    }).join(' · ');
    const note = crafting === r.id ? '만드는 중…'
      : reason === 'need-level' ? `${levelNeed(r)} 필요`
        : reason === 'blocked' ? (r.output.kind === 'tool' ? '이미 있어요' : '더 놓을 수 없어요')
          : reason === 'bag-full' ? '가방에 자리가 없어요' : `제작 XP +${r.xp}`;
    return `<div class="row"><div><b>${recipeName(r)}</b><small>${needs}</small><small>${note}</small></div>
      <button data-recipe="${r.id}" class="${reason === null && crafting === null ? 'ready' : ''}">만들기</button></div>`;
  }).join('') + (crafting ? '<div class="progress"><i id="craft-bar"></i></div>' : '');
}

function shopHtml(state: GameState): string {
  const items = heldItems(state);
  if (items.length === 0) return '<p class="hint">팔 물건이 없어요. 캐거나 만들어 와요.</p>';
  const boxNote = state.placeables.consignBoxes > 0 ? '판매함 아침' : '판매함 아침(만들면)';
  return items.map(({ id, qty }) => `<div class="row"><div><b>${itemName(id)} ×${qty}</b>
    <small>1개: 지금 팔기 <em>${shopQuote(state, id, 1)}코인</em> / ${boxNote} <em>${boxGain(state, id, 1)}코인</em></small>
    <small>전부: 지금 팔기 ${shopQuote(state, id, qty)}코인 / ${boxNote} ${boxGain(state, id, qty)}코인</small>
    <small>오늘 판 개수 ${state.shopSoldToday[id] ?? 0}/${SHOP.dailyCapPerItem} (넘으면 반값)</small></div>
    <div class="buttons"><button data-sell="${id}">1개 팔기</button><button data-sell-all="${id}" data-qty="${qty}">모두 팔기</button></div></div>`).join('');
}

function boxHtml(state: GameState): string {
  const box = state.boxes[0];
  if (!box) return '<p class="hint">여기는 판매함 자리예요. 작업대에서 위탁판매함(판자 4 · 밧줄 2, 제작 Lv2)을 만들면 놓여요.</p>';
  const items = heldItems(state).map(({ id, qty }) => {
    const room = box.reduce((n, s) => n + (s.item === id ? BOX.stackPerSlot - s.qty : 0), (BOX.slots - box.length) * BOX.stackPerSlot);
    const all = Math.max(1, Math.min(qty, room));
    return `<div class="row"><div><b>${itemName(id)} ×${qty}</b>
      <small>1개: 지금 팔기(상점) ${shopQuote(state, id, 1)}코인 / 판매함 아침 <em>${boxGain(state, id, 1)}코인</em></small></div>
      <div class="buttons"><button data-deposit="${id}">1개 넣기</button><button data-deposit-all="${id}" data-qty="${all}">모두 넣기</button></div></div>`;
  }).join('');
  const inside = box.map((s, i) => `<div class="row"><div>${itemName(s.item)} ×${s.qty}</div><button data-withdraw="${i}">꺼내기</button></div>`).join('');
  return `<p>내일 아침 6시에 받을 코인 <em>${boxQuote(state)}코인</em><small>같은 물건은 하룻밤 ${BOX.decayAfter}개까지 제값이고, 그다음부터는 반값이에요.</small></p>
    ${items || '<p class="hint">넣을 물건이 없어요.</p>'}<h3>들어 있는 것 ${box.length}/${BOX.slots}칸</h3>${inside || '<p class="hint">비어 있어요.</p>'}`;
}

const TITLES: Partial<Record<PanelId, string>> = { workbench: '작업대', shop: '위탁상점 — 바로 받아요', 'box-spot': '위탁판매함 — 아침에 받아요', bed: '텐트' };

export function createHud(world: World, send: (intent: Intent) => void, onSleep: () => void, onReset: () => void): Hud {
  const coins = el('#hud-coins');
  const clock = el('#hud-clock');
  const skills = el('#hud-skills');
  const bag = el('#bag');
  const panel = el('#panel');
  const panelTitle = el('#panel-title');
  const panelBody = el('#panel-body');
  const toastBox = el('#toast');
  const floats = el('#floats');
  const hint = el('#hint');
  const debugRows = el('#debug-rows');
  const debugBox = el<HTMLDetailsElement>('#debug');
  const reset = el<HTMLButtonElement>('#btn-reset');
  let open: PanelId | null = null;
  let toastTimer = 0;
  let resetTimer = 0;

  el('#btn-sleep').addEventListener('click', onSleep);
  el('#panel-close').addEventListener('click', () => close());
  panelBody.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest('button');
    if (!button) return;
    if (button.hasAttribute('data-sleep')) { onSleep(); return; }
    const d = button.dataset;
    if (d.recipe) send({ kind: 'craft', recipeId: d.recipe });
    else if (d.sell) send({ kind: 'sellShop', item: d.sell as ItemId, qty: 1 });
    else if (d.sellAll) send({ kind: 'sellShop', item: d.sellAll as ItemId, qty: Number(d.qty) });
    else if (d.deposit) send({ kind: 'depositBox', boxIndex: 0, item: d.deposit as ItemId, qty: 1 });
    else if (d.depositAll) send({ kind: 'depositBox', boxIndex: 0, item: d.depositAll as ItemId, qty: Number(d.qty) });
    else if (d.withdraw !== undefined) send({ kind: 'withdrawBox', boxIndex: 0, slot: Number(d.withdraw) });
  });
  reset.addEventListener('click', () => {
    clearTimeout(resetTimer);
    if (reset.dataset.armed) {
      delete reset.dataset.armed;
      reset.textContent = '처음부터 다시';
      onReset();
      return;
    }
    reset.dataset.armed = '1';
    reset.textContent = '저장이 지워져요. 한 번 더!';
    resetTimer = window.setTimeout(() => { delete reset.dataset.armed; reset.textContent = '처음부터 다시'; }, 4000);
  });

  // 좁은 화면에서 겹치지 않게 기록과 패널은 하나만 열어요
  debugBox.addEventListener('toggle', () => { if (debugBox.open) close(); });

  function close(): void {
    open = null;
    panel.hidden = true;
  }

  function renderPanel(state: GameState): void {
    if (!open) return;
    panelTitle.textContent = TITLES[open] ?? '';
    write(panelBody, open === 'workbench' ? craftHtml(state, world)
      : open === 'shop' ? shopHtml(state)
        : open === 'box-spot' ? boxHtml(state)
          : '<p>푹 자면 다음 날 아침 6시예요. 판매함 돈이 들어오고 캔 것들도 다시 자라요.</p><button data-sleep>잠자기</button>');
    const activity = state.player.activity;
    const bar = panelBody.querySelector<HTMLElement>('#craft-bar');
    if (bar && activity.kind === 'crafting') {
      const recipe = RECIPES.find((r) => r.id === activity.recipeId)!;
      bar.style.width = `${Math.min(100, (activity.timer / STATIONS.find((s) => s.id === recipe.station)!.craftSeconds) * 100)}%`;
    }
  }

  return {
    openPanel(id) {
      open = id;
      panel.hidden = false;
      debugBox.open = false;
    },
    closePanel: close,
    toast(message) {
      toastBox.textContent = message;
      toastBox.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => { toastBox.hidden = true; }, TOAST_MS);
    },
    float(message, x, y) {
      const node = document.createElement('div');
      node.className = 'float';
      node.textContent = message;
      node.style.left = `${x}px`;
      node.style.top = `${y}px`;
      floats.append(node);
      window.setTimeout(() => node.remove(), 900);
    },
    update(state) {
      write(coins, `🪙 ${state.coins}코인`);
      const total = (world.clock.morningHour * 60 + Math.floor(state.gameMinutes)) % 1440;
      write(clock, `${Math.floor(state.gameMinutes / 1440) + 1}일차 ${String(Math.floor(total / 60)).padStart(2, '0')}:${String(Math.floor(total / 10) * 10 % 60).padStart(2, '0')}`);
      write(skills, SKILLS.map((id) => {
        const s = state.skills[id];
        const max = s.level >= MAX_LEVEL_PROTOTYPE;
        const need = xpToNext(s.level);
        return `<div class="skill"><span><b>${SKILL_NAMES[id]}</b> Lv${s.level}</span>
          <div class="meter"><i style="width:${max ? 100 : Math.floor((s.xp / need) * 100)}%"></i></div>
          <small>${max ? '최고 레벨' : `다음까지 ${need - s.xp}`}</small></div>`;
      }).join(''));
      write(bag, state.bag.map((slot) => {
        if (!slot) return '<div class="slot"></div>';
        const skill = RESOURCES.find((r) => r.id === slot.item)?.skill ?? 'crafting';
        return `<div class="slot ${skill}" data-item="${slot.item}"><span>${itemName(slot.item)}</span><b>${slot.qty}</b></div>`;
      }).join(''));
      hint.hidden = state.telemetry.firstGather !== null || open !== null;
      renderPanel(state);
    },
    debug(rows) {
      write(debugRows, rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join(''));
    },
  };
}
