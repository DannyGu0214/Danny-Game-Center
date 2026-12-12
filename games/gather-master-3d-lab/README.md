# 줍줍 마스터 3D 실험실 (`gather-master-3d-lab`)

3D 모델링·동작 애니메이션 방식을 시험하는 페이지예요. 연구 결과와 추천 조합은 [`../gather-master/docs/3d-model-animation.md`](../gather-master/docs/3d-model-animation.md)에 있어요. 게임이 아니고, 게임센터 첫 화면에도 연결하지 않았어요.

- 뼈대: `claude/proto-3d-scaffold`의 `games/proto-3d`(Vite 8 + TS 7 + three 0.187)를 복사했어요. 패키지는 같은 lockfile 범위예요.
- 모든 모델은 코드로 만들었어요(텍스처·외부 에셋·유료 생성 없음).

## 조작

| 동작 | 방법 |
|---|---|
| 카메라 회전 | 한 손가락(마우스)으로 끌기 |
| 확대·축소 | 두 손가락 벌리기·오므리기, 마우스 휠 |
| 주인공 동작 | 아래 버튼 대기 · 걷기 · 채집(나무로 걸어가 도끼질) · 채광(바위로 걸어가 곡괭이질) |
| 몽실 동작 | 대기(그 자리) · 따라오기(주인공 뒤를 깡충깡충) |

위쪽에 fps·드로콜·삼각형·재질 수가 1초마다 보여요. 검사용으로 `window.__lab.stats()`를 열어 뒀어요.

## 명령

```
npm ci              # package-lock.json 기준 설치
npm run dev         # http://127.0.0.1:5184/ (기기 확인: npx vite --host 100.96.48.64 --port 5184)
npm run typecheck
npm test            # 동작 곡선 시험(node --test)
npm run build
npx playwright test # smoke + 휴대폰 390·iPad 820 모사 캡처·수치 → ../gather-master/docs/3d-lab/
```

## 구조

| 경로 | 역할 |
|---|---|
| `src/sim/curves.ts` | 동작 곡선(대기·걷기·휘두르기·깡충). three 없음, 시험 대상 |
| `src/models/` | `kit.ts`(재질 공유·울퉁불퉁 덩어리·정적 병합), `hero.ts`, `critter.ts`, `props.ts`(나무·바위·작업대·들판) |
| `src/anim/` | `director.ts`(동작 상태·가중치 섞기·포즈 적용), `particles.ts`(파편 인스턴싱) |
| `src/render/` | `stage.ts`(렌더러·그림자·카메라·터치 회전), `scene.ts`(배치·조명) |
