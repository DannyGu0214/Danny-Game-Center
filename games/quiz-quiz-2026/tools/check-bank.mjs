// 문제은행 자동 검사(설계 10.7절 ④). 형식, 중복, 길이, 말투, 출처, 허용 답, 채점표 합계와 등급을 본다.
// 실행: node tools/check-bank.mjs  (npm test에도 들어 있다)
import { BANK, SOURCES } from '../bank/index.js';
import { tierOfScore, CATS } from '../logic.js';
import { normalize } from '../hangul.js';

export function checkBank(bank = BANK, sources = SOURCES) {
  const errs = [], ids = new Set(), texts = new Map(), srcIds = new Set(sources.map((s) => s.id));
  const cats = new Set(CATS.map((c) => c.id));
  const err = (q, msg) => errs.push(`${q.id ?? '?'}: ${msg}`);
  const formal = /(합니다|습니다|입니까|십시오|됩니까)/;
  for (const q of bank) {
    if (!/^[a-z]{3}-\d{4}$/.test(q.id ?? '')) err(q, 'id 형식');
    if (ids.has(q.id)) err(q, 'id 중복'); ids.add(q.id);
    if (!cats.has(q.cat)) err(q, `분야 ${q.cat}`);
    if (!q.fact) err(q, '사실 카드 id 없음');
    if (!['E1-2', 'E3-4', 'E5-6', 'M', 'X'].includes(q.when)) err(q, `교과 시점 ${q.when}`);
    if (!Array.isArray(q.score) || q.score.length !== 4) err(q, '채점표는 4칸');
    else {
      const max = [3, 2, 2, 2];
      q.score.forEach((v, i) => { if (!Number.isInteger(v) || v < 0 || v > max[i]) err(q, `채점표 ${i + 1}번째 값 ${v}`); });
      if (tierOfScore(q.score) !== q.tier && !q.tierWhy) err(q, `채점표 합계 등급 ★${tierOfScore(q.score)} ≠ tier ★${q.tier} (tierWhy 없음)`);
    }
    if (![1, 2, 3, 4, 5].includes(q.tier)) err(q, `등급 ${q.tier}`);
    const len = [...(q.q ?? '').replace(/\*\*/g, '')].length, lim = q.tier <= 2 ? 40 : 60;
    if (!len) err(q, '문제 없음'); else if (len > lim) err(q, `문제가 ${len}자(★${q.tier}는 ${lim}자 안)`);
    if (!q.explain || q.explain.length < 15) err(q, '해설 없음');
    for (const t of [q.q, q.explain, ...(q.choices ?? [])]) if (t && formal.test(t)) err(q, `'합니다'체: ${t.match(formal)[0]}`);
    if (/모두 정답|정답 없음/.test((q.choices ?? []).join())) err(q, '"모두 정답"·"정답 없음" 보기');
    if (!q.src?.length || q.src.some((s) => !srcIds.has(s))) err(q, `출처 id ${q.src}`);
    if (!['draft', 'checked', 'live', 'flagged', 'retired'].includes(q.status)) err(q, `상태 ${q.status}`);
    if (q.type === 'choice') {
      if (q.choices?.length !== 4) err(q, '보기는 4개');
      else if (new Set(q.choices.map((c) => c.trim())).size !== 4) err(q, "보기 중복"); // 띄어쓰기만 다른 보기(몇일·몇 일)는 맞춤법 문제라 허용
      if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) err(q, '정답 번호');
      if ((q.lure ?? []).some((i) => i === q.answer || i < 0 || i > 3)) err(q, '매력적인 오답 번호');
    } else if (q.type === 'short') {
      if (typeof q.answer !== 'string' || !q.answer) err(q, '주관식 정답');
      const ok = [q.answer, ...(q.accept ?? [])].map(normalize);
      for (const k of Object.keys(q.near ?? {})) if (ok.includes(normalize(k))) err(q, `아까운 답 '${k}'이 정답과 같아요`);
      if ([...normalize(q.answer)].length > 8) err(q, '글자 조각 정답은 8자 안');
    } else if (q.type === 'number') {
      if (!Number.isInteger(q.answer) || q.answer < 0) err(q, '숫자 정답');
    } else err(q, `형식 ${q.type}`);
    const key = normalize(q.q);
    if (texts.has(key)) err(q, `같은 문제: ${texts.get(key)}`); texts.set(key, q.id);
  }
  // "아닌 것은?"은 분야마다 10% 이하
  for (const c of cats) {
    const all = bank.filter((q) => q.cat === c), neg = all.filter((q) => /아닌|않는/.test(q.q));
    if (all.length >= 10 && neg.length / all.length > 0.1) errs.push(`${c}: 부정형 문제가 ${neg.length}/${all.length}`);
    for (const q of neg) if (!/\*\*(아닌|않는)\*\*/.test(q.q)) err(q, '부정형은 **굵게** 표시');
  }
  return errs;
}

export function summary(bank = BANK) {
  const by = (f) => bank.reduce((o, q) => ((o[f(q)] = (o[f(q)] ?? 0) + 1), o), {});
  return { total: bank.length, cat: by((q) => q.cat), tier: by((q) => q.tier), type: by((q) => q.type) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const errs = checkBank();
  console.log(JSON.stringify(summary()));
  if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
  console.log('문제은행 검사 통과');
}
