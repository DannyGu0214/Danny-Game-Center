# 줍줍 마스터 (Gather Master) — 3D 시제품 (폴더 이름 `gather-master`)

Vite + TypeScript + npm `three`로 만든 P1 그레이박스예요. 40×40m 섬 조각에서 캐고, 작업대에서 만들고, 상점이나 판매함에 팔아요. 구성 기준은 [파이프라인 문서](../../docs/game-dev/pipeline.md)의 3D 시제품 절이에요. 아직 배포하지 않았고 게임센터 첫 화면에도 연결하지 않았어요.

설계는 [`DESIGN.md`](DESIGN.md), 진행 계획은 [`PLAN.md`](PLAN.md), 화풍은 [`docs/art-style.md`](docs/art-style.md)에 있어요(화풍 적용은 P4).

## 조작

| 동작 | PC | 휴대폰·태블릿 |
|---|---|---|
| 이동·캐기 | 땅이나 나무·바위·나뭇가지·갈대 클릭(다가가 알아서 캐요) | 탭 |
| 만들기·팔기·판매함 | 작업대·상점·판매함 클릭, 또는 오른쪽 "→ 작업대·상점·판매함" | 탭 |
| 회전 | 왼쪽 버튼 끌기, `Q`/`E`(45°) | 한 손가락 끌기 |
| 확대·축소 | 휠 | 두 손가락 |
| 닫기 | `Esc`, ✕ | ✕ |

화면 왼쪽 "기록"에서 첫 사건 시간과 분당 코인·XP를 보고, "처음부터 다시"(두 번 누르기)로 새 게임을 시작해요.
저장은 브라우저에 아침마다, 30초마다, 화면을 닫거나 가릴 때 해요. `?debug=1`이면 시험 장치 `window.__gm`이 열려요.

## 명령

```
npm ci              # package-lock.json 기준 설치(이 폴더 안에만)
npm run dev         # 개발 서버 http://127.0.0.1:5183/
npm run typecheck
npm test            # sim 규칙 시험(node --test)
npm run build       # dist/ 생성
npm run preview     # 빌드 결과 확인 http://127.0.0.1:4183/
npm run e2e         # 빌드 → 미리보기 → 스모크. 설치된 Chrome 필요
node tools/sim.ts --table   # 경제 봇 표
```

Node 26 이상을 기준으로 해요(`.ts` 시험을 그대로 실행해요).

## 구조

| 경로 | 역할 |
|---|---|
| `src/sim/` | 화면과 분리한 규칙. `three`를 import하지 않아요 |
| `src/render/` | `stage.ts`(렌더러·추적 카메라·컨텍스트 손실), `terrain.ts`, `nodes.ts`(자원), `actors.ts`(주인공·자리) |
| `src/input.ts` · `src/ui/` | 클릭·탭 고르기 · HUD, 패널, 화면 문구 |
| `src/main.ts` | 규칙과 화면 연결 |
| `test/` · `e2e/` | 규칙 시험, 브라우저 스모크 |

파이프라인 문서의 예시와 달리 `src/core/` 대신 `src/render/`를 써요.

`.ts` 파일을 import할 때는 확장자까지 적어요. 타입 검사 범위는 `src/`, `test/`, `tools/`, `vite.config.ts`예요. `playwright.config.ts`와 `e2e/`는 `@types/node` 없이 설치해서 `typecheck`에서 빠져 있어요(실행할 때 Playwright가 변환해요).

## 배포(아직 안 함)

- `base: './'`라서 `dist/`는 하위 경로 어디에 놓아도 열려요.
- 지금은 `dist/`를 `.gitignore`에 넣어 커밋하지 않아요.
- 배포할 때(A안): `.gitignore`에서 `dist/`를 빼고, `npm run build` 결과를 커밋하고, 게임센터 첫 화면에서 `games/<이름>/dist/`로 연결해요. Pages 설정은 바꾸지 않아요.
- 폴더 이름은 임시라서, 게임 이름을 정하면 폴더, `package.json`의 `name`, `package-lock.json`을 함께 바꿔요.
- PWA(서비스 워커)는 시제품에 넣지 않았어요.
