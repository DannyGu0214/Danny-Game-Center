// 화면 문구. 규칙의 id를 사람 말로 바꿔요.
import { ITEMS, RECIPES, RESOURCES, TOOL_TIERS } from '../sim/data.ts';
import { familySkill } from '../sim/skills.ts';
import type { ItemId, RecipeDef, RejectReason, SimEvent, SkillId, ToolFamily } from '../sim/types.ts';

export const SKILL_NAMES: Record<SkillId, string> = { gathering: '채집', mining: '채광', farming: '농사', crafting: '제작' };
const FAMILY_NAMES: Record<ToolFamily, string> = { axe: '도끼', pickaxe: '곡괭이', can: '물뿌리개' };

export const itemName = (id: ItemId): string => ITEMS.find((i) => i.id === id)!.name;

export function recipeName(recipe: RecipeDef): string {
  const out = recipe.output;
  if (out.kind === 'item') return itemName(out.item);
  if (out.kind === 'tool') return `${TOOL_TIERS.find((t) => t.tier === out.tier)!.name} ${FAMILY_NAMES[out.family]}`;
  return out.id === 'consign-box' ? '위탁판매함' : '사다리';
}

/** 받침에 맞춰 조사를 붙여요: josa('갈대', '은', '는') → '갈대는' */
export function josa(word: string, withFinal: string, without: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return word + (code >= 0 && code <= 11171 && code % 28 !== 0 ? withFinal : without);
}

/** 거절 사유 한 줄. resourceId·recipeId는 방금 요청한 대상이에요 */
export function rejectText(
  intent: Extract<SimEvent, { kind: 'rejected' }>['intent'], reason: RejectReason,
  context: { resourceId?: string | undefined; recipeId?: string | undefined },
): string {
  const resource = intent === 'gather' ? RESOURCES.find((r) => r.id === context.resourceId) : undefined;
  const recipe = intent === 'craft' ? RECIPES.find((r) => r.id === context.recipeId) : undefined;
  switch (reason) {
    case 'too-far': return '조금 더 가까이 가야 해요';
    case 'node-depleted': return '다 캤어요. 조금 있으면 다시 생겨요';
    case 'need-tool': return '더 좋은 도구가 있어야 해요';
    case 'need-level':
      if (resource) return `${josa(itemName(resource.id), '은', '는')} ${SKILL_NAMES[resource.skill]} Lv${resource.level}부터 캘 수 있어요`;
      return recipe ? `${recipeName(recipe)}: ${levelNeed(recipe)} 필요해요` : '레벨이 모자라요';
    case 'need-access': return '아직 들어갈 수 없어요';
    case 'need-items': return '재료가 모자라요';
    case 'need-station': return '먼저 제작대가 있어야 해요';
    case 'bag-full': return '가방이 가득 찼어요. 팔거나 판매함에 넣어 봐요';
    case 'box-full': return '판매함에 자리가 없어요';
    case 'no-box': return '판매함이 아직 없어요';
    case 'busy': return '만드는 중이에요. 잠깐만요';
    case 'blocked': return intent === 'moveTo' ? '거긴 갈 수 없어요' : '이미 있어서 더 만들 수 없어요';
    default: return '지금은 할 수 없어요';
  }
}

export function levelNeed(recipe: RecipeDef): string {
  const need = [`제작 Lv${recipe.craftLevel}`];
  if (recipe.output.kind === 'tool') {
    const skill = familySkill(recipe.output.family);
    need.push(`${SKILL_NAMES[skill]} Lv${recipe.familySkillLevel ?? 1}`);
  }
  return need.join(' · ');
}
