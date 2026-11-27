# 줍줍 마스터 3D 모델링·동작 애니메이션 방식 연구

- 작성: 2026-11-27. 시험 제작 결과는 [`games/gather-master-3d-lab/`](../../gather-master-3d-lab/)와 이 문서 5절에 있어요.
- 스타일 기준: 둥근 파스텔 톤의 생활 장르 느낌과 밝게 트인 3D 필드를 섞은 **오리지널**이에요([화풍 문서](art-style.md)는 기획 브랜치에 있어요). 특정 게임의 에셋·캐릭터·모양을 옮기지 않아요.
- 유료 호출은 하지 않았어요. 💳 표시는 "쓰기 전에 대니님 승인 필요"예요. 비용은 [pipeline.md 4절](../../../docs/game-dev/pipeline.md#4-유료-후보-비용표-)을 인용해요.
- 표기:
  - `[추측]` = 근거 없이 판단한 것
  - `[미확인]` = 찾아보지 못한 것
  - 시험 페이지 수치 = 이 저장소에서 실제로 잰 값

## 1. 결론: 추천 조합

> **모델 = 코드 절차 생성 저폴리(주인공·생물·지형물 전부)**, 필요할 때만 **CC0 팩 소품**으로 보강해요.
> **애니메이션 = 관절 피벗 계층 + 절차적 곡선**(스쿼시·스트레치·출렁임·휘두르기 곡선). 표정은 눈 스케일·재질 교체로 해요.
> **승격 경로**: P4에서 복장 슬롯·표정이 늘어 코드 모델이 버거워지면 **Blender 수작업 GLB(뼈대 + AnimationMixer)**로 옮겨요. 이때 관절 이름(`hips`·`torso`·`head`·`shoulderL/R`·`legL/R`)을 그대로 뼈 이름으로 써서 동작 코드를 다시 쓰지 않게 해요.

이유:

| 기준 | 이 조합이 맞는 이유 |
|---|---|
| 비용 | **$0**. 계정·키·구독이 필요 없어요 |
| 품질 | 둥글고 단순한 화풍은 구·캡슐·울퉁불퉁한 공이 오히려 잘 맞아요. 시험 페이지 캡처([5절](#5-시험-제작-결과))에서 주인공·몽실·나무·바위·작업대가 같은 톤으로 묶여요 |
| 모바일 성능 | 장면 전체가 **드로콜 112~124, 삼각형 약 2.2만~2.5만**이에요. 스킬 예산(모바일 드로콜 150 이하, 삼각형 30만 이하)에 들어가요. 텍스처는 0장이에요 |
| 작업량 | 모델 5종, 동작 6개, 파편, 들판을 **TS 1,217줄**로 하루 안에 만들었어요. 동작 곡선은 `node --test`로 검사돼요 |
| 파이프라인 적합도 | Vite + TS + three 0.187 뼈대에 그대로 얹혀요. 하위 칸(sonnet)이 코드 리뷰로 고칠 수 있고, 에셋 의뢰(agent-bridge)를 기다리지 않아요 |
| 저작권 | 모든 모양을 코드로 직접 만들었어요. 외부 에셋 라이선스를 따질 것이 없어요 |

약한 점은 4절에 적었어요. 손가락·옷 주름 같은 세부와 수십 개의 복장 조합은 코드로 만들기 버거워요.

## 2. 모델 제작 방식 비교

| 방식 | 비용 | 품질(우리 화풍) | 모바일 성능 | 작업량 | 파이프라인 적합도 |
|---|---|---|---|---|---|
| **A. 코드 절차 생성 저폴리** ✅ | $0 | 중상. 둥근 기본형 조합이 화풍과 맞아요. 세부 표현은 약해요 | 상. 재질 공유·정적 병합·인스턴싱을 코드로 바로 해요 | 중. 모델 하나에 수십~수백 줄 | 상. TS 코드라 리뷰·테스트·되돌리기가 쉬워요 |
| B. Blender 수작업(+ MCP) | $0(Blender). MCP 고급 생성은 💳 | 상. 손으로 빚은 형태와 뼈대를 만들어요 | 중상. 내보낼 때 면 수를 조절해야 해요 | 상. 사람의 손이 많이 가고 에이전트 단독 작업이 어려워요 | 중. Blender 설치, GLB 내보내기, 로더 경로가 필요해요 |
| C. 이미지→3D | Tripo 💳 모델당 $0.30~0.50 / img2threejs $0(구독 토큰) | 중. 결과가 들쭉날쭉하고 화풍 통일이 어려워요 `[추측]` | 중하. 생성 메시는 면이 많아 줄여야 해요 | 하~중. 생성은 빠르지만 손질이 필요해요 | 중. Tripo는 유료와 무료 등급 권리 문제, img2threejs는 시간이 커요 |
| D. 무료 에셋 팩(CC0) | $0 | 중. 팩마다 화풍이 달라 섞으면 어긋나요 | 상. 대부분 저폴리 glTF예요 | 하. 받아서 넣기만 해요 | 중. 우리 고유 모양이 아니고, 큰 파일은 LFS가 필요해요 |

### A. 코드 절차 생성 저폴리 (채택)

- 근거:
  - three.js 기본 도형(`CapsuleGeometry`·`IcosahedronGeometry` 등, [문서](https://threejs.org/docs/#api/en/geometries/CapsuleGeometry))
  - 정적 병합 `mergeGeometries`([BufferGeometryUtils](https://threejs.org/docs/#examples/en/utils/BufferGeometryUtils))
  - 반복 소품 `InstancedMesh`([문서](https://threejs.org/docs/#api/en/objects/InstancedMesh))
  - 프로젝트 스킬 `threejs-aaa-graphics-builder`의 "Hero character" 레시피: 관절별로 나눈 몸, 이름 붙은 피벗, 재질 구역(`.claude/skills/threejs-aaa-graphics-builder/references/authoring-recipes.md`)
- **채택** — 비용 0, 화풍 적합, 시험 페이지에서 예산 안 수치를 실제로 쟀어요(5절).
- **기각** — (해당 없음) 주인공 복장 슬롯 5개 × 여러 벌을 코드로만 만드는 것은 P4에서 다시 판단해요.
- **주의** — 메시가 많아지면 그림자 패스까지 드로콜이 2배가 돼요. 시험 첫 판은 154~177로 예산을 넘었어요. 움직이지 않는 지형물은 재질별로 병합해서 112~124로 내렸어요.

### B. Blender 수작업 · MCP

- 근거:
  - Blender로 만든 결과물은 만든 사람의 것이고, GPL은 프로그램에만 적용돼요([Blender 라이선스](https://www.blender.org/about/license/), [매뉴얼](https://docs.blender.org/manual/en/latest/getting_started/about/license.html)).
  - glTF 2.0 내보내기는 기본 내장돼 있고, 뼈대·모프·동작을 같이 내보내요([glTF 애드온](https://docs.blender.org/manual/en/latest/addons/import_export/scene_gltf2.html)).
  - `mcp-for-blender`는 기본으로 익명 사용 기록을 보내고, `DISABLE_TELEMETRY=true`로 꺼요. Premium은 💳 월 $10~100이에요([카탈로그](../../../docs/game-dev/gamedev-skills-catalog.md#video-mcp-for-blender), [pipeline.md 4절](../../../docs/game-dev/pipeline.md#4-유료-후보-비용표-)).
- **채택** — P4 승격 경로로만 둬요. 주인공 복장·표정 수가 커지거나 뼈대 동작이 필요해질 때예요.
- **기각** — 지금은 쓰지 않아요. 이 맥북에 Blender가 없고(`/Applications`·PATH 확인), 설치는 승인이 필요해요. 에이전트가 형태를 손으로 다듬기 어려워요.
- **주의** — MCP를 쓰면 사용 통계를 끄고 써요. 내보낸 GLB의 크기·면 수·뼈 이름을 스킬 `technical-art.md`의 가져오기 점검표로 확인해요.

### C. 이미지→3D (Tripo 💳 · img2threejs)

- 근거:
  - Tripo 단가: 이미지→3D 기본 $0.30, HD 옵션까지 $0.50, 동물 9종 약 $12(art-style 추정)([가격](https://developers.tripo3d.ai/en/pricing), [pipeline.md 4절](../../../docs/game-dev/pipeline.md#threejs-game-skills-생성기-비용-정정)).
  - Tripo 도움말은 **무료 사용자의 입력·출력 권리를 Tripo가 가진다**고 적어요. 상업 이용은 유료 등급이 필요해요([도움말](https://www.tripo3d.ai/help/privacy-policy/how-to-use-tripo-models-commercially), [약관](https://www.tripo3d.ai/terms)).
  - img2threejs는 사진 한 장을 TS `THREE.Group` 코드로 바꿔요(Apache-2.0, 외부 유료 API 없음)([카탈로그](../../../docs/game-dev/gamedev-skills-catalog.md#video-img2threejs), [저장소](https://github.com/img2threejs/img2threejs)).
- **채택** — 보류예요. 코드로 만들기 어려운 특이한 형태(큰 기념물, 장식 가구)가 생기면 img2threejs를 먼저 검토해요. 결과가 코드라 A 방식과 섞여요.
- **기각** — 지금 Tripo로 주인공·생물을 만들지 않아요. 비용·권리 확인이 필요하고, 생성 메시를 우리 화풍과 피벗 구조에 맞추는 손질이 커요 `[추측]`.
- **주의** — Tripo를 API(종량제)로 쓸 때 "유료 사용자" 권리가 적용되는지 [미확인]이에요. 쓰기 전에 약관 사본을 날짜와 함께 남겨요.

### D. 무료 에셋 팩 (CC0)

- 근거:
  - Quaternius 캐릭터·동작 팩은 CC0이고 glTF를 줘요([Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html), [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html)). 일부 팩은 Patreon 유료예요.
  - Kenney 3D 키트는 CC0이고 출처 표기가 필요 없어요([Retro Medieval Kit](https://kenney.nl/assets/retro-medieval-kit), [Platformer Kit](https://kenney-assets.itch.io/platformer-kit)).
- **채택** — 소품 보강용 후보예요(울타리·통·상자 같은 배경 소품). 받기는 에셋 의뢰(`web_task`) 경로로 해요.
- **기각** — 주인공·동반 생물에는 쓰지 않아요. 우리 고유 캐릭터가 필요하고, 팩마다 비율·색이 달라요.
- **주의** — CC0도 팩 페이지에서 라이선스를 받는 날 다시 확인해요. CC0는 보증이 없어요. 파일은 Git LFS로 커밋해요.

## 3. 애니메이션 방식 비교

| 방식 | 비용 | 품질 | 모바일 성능 | 작업량 | 파이프라인 적합도 |
|---|---|---|---|---|---|
| **가. 코드 절차 애니메이션**(피벗 회전 + 스쿼시·스트레치·출렁임) ✅ | $0 | 중상. 통통 튀는 귀여운 움직임에 강해요. 무게감 있는 사람 동작은 약해요 | 상. 행렬 몇 개만 바꾸고 스키닝 비용이 없어요 | 중. 동작 하나에 곡선 20~40줄 | 상. 순수 함수라 테스트가 돼요(시험 페이지 6개 통과) |
| 나. 뼈대 리깅 + `AnimationMixer` | $0(Blender) | 상. 손·발 접촉이 자연스럽고 교차 페이드가 돼요 | 중상. 스키닝 비용이 있어요. 캐릭터가 적으면 문제없어요 `[추측]` | 상. 리깅·키프레임을 손으로 만들어요 | 중. GLB 경로와 `SkeletonUtils.clone`이 필요해요 |
| 다. 모프 타깃 | $0 | 표정·입 모양에 좋아요. 몸 동작에는 맞지 않아요 | 중. 꼭짓점 수 × 타깃 수만큼 메모리가 들어요 | 중. 타깃 모양을 따로 만들어요 | 중. 코드 모델에서는 직접 만들어야 해요 |
| 라. 자동 리깅(Tripo 💳 · Mixamo) | Tripo 리깅 $0.25 + 동작 $0.10씩 / Mixamo $0(Adobe ID) | 중상. 사람형에 맞는 기성 동작이 많아요 | 나와 같아요 | 하. 몇 번 클릭이면 돼요 | 중하. 사람형 뼈대 기준이라 동물·통통한 비율에는 맞지 않을 수 있어요 `[추측]` |

### 가. 코드 절차 애니메이션 (채택)

- 근거:
  - 시험 페이지 `src/sim/curves.ts`: 대기(숨쉬기·깜빡임), 걷기(대칭 다리·반대 팔·출렁임), 휘두르기(들어 올리기 → 가속 내려치기 → 반동), 깡충(공중 늘어남·착지 눌림).
  - `test/curves.test.ts` 6개가 대칭·맞는 순간 1회·깜빡임 비율·프레임 독립 감쇠를 검사해요.
  - 스킬 `threejs-gameplay-systems`의 game-feel(맞는 순간 반동·흔들림) 원칙을 따랐어요.
- **채택** — 주인공 4동작 + 생물 2동작을 이 방식으로 만들고, 동작 사이는 가중치(0..1)로 섞어 툭 끊기지 않게 했어요.
- **기각** — (해당 없음) 사람의 섬세한 손동작(낚시·악기)은 이 방식으로 만들지 않아요.
- **주의** — 동작이 많아지면 곡선 코드가 커져요. 동작이 10개를 넘으면 나 방식으로 옮길지 다시 판단해요 `[추측: 기준값]`.

### 나. 뼈대 리깅 + AnimationMixer

- 근거:
  - three.js 동작 시스템은 뼈·모프·재질·변환을 같은 키프레임 트랙으로 움직여요([매뉴얼](https://threejs.org/manual/en/animation-system.html), [`AnimationMixer`](https://threejs.org/docs/#api/en/animation/AnimationMixer), [`SkinnedMesh`](https://threejs.org/docs/#api/en/objects/SkinnedMesh)).
  - 복제할 때는 `SkeletonUtils.clone`을 써요([문서](https://threejs.org/docs/#examples/en/utils/SkeletonUtils), 카탈로그의 [threejs-gltf-loading](../../../docs/game-dev/gamedev-skills-catalog.md#skill-threejs-gltf-loading)).
- **채택** — B(Blender) 승격 때 같이 써요. 관절 이름을 지금 피벗 이름과 맞추면 동작 코드가 `bone.rotation`만 바꿔 넣는 것으로 옮겨져요.
- **기각** — 지금은 쓰지 않아요. 리깅을 만들 도구(Blender)와 사람 손이 필요해요.
- **주의** — 같은 캐릭터를 여러 개 놓을 때 `clone()`만 쓰면 뼈대를 공유해서 깨져요. 반드시 `SkeletonUtils.clone`을 써요.

### 다. 모프 타깃

- 근거: 모프 가중치는 `morphTargetInfluences`·`morphTargetDictionary`로 바꾸고, 믹서 트랙으로도 움직여요([Mesh 문서](https://threejs.org/docs/#api/en/objects/Mesh), [매뉴얼](https://threejs.org/manual/en/animation-system.html)).
- **채택** — P4 표정 5종(art-style 3-1절)에 쓸 후보예요. 지금은 눈 스케일(깜빡임)과 얼굴 부품 교체로 충분해요.
- **기각** — 몸 동작에는 쓰지 않아요. 프레임마다 모양을 따로 만들어야 해서 비싸요.
- **주의** — 오래된 포럼 글에는 SkinnedMesh에서 모프가 안 된다는 말이 있어요. 지금 three 0.187에서 되는지는 쓰기 전에 확인해요 [미확인].

### 라. 자동 리깅 (Tripo 💳 · Mixamo)

- 근거:
  - Tripo 자동 리깅은 회당 $0.25, 동작 적용은 동작당 $0.10이에요. 일괄 명령 기본값이면 캐릭터 하나에 $0.85~1.35예요([pipeline.md 정정 절](../../../docs/game-dev/pipeline.md#threejs-game-skills-생성기-비용-정정)).
  - Mixamo는 Adobe ID만 있으면 무료예요. 게임을 포함해 상업 프로젝트에 로열티 없이 쓸 수 있다고 FAQ가 적어요([Mixamo FAQ](https://helpx.adobe.com/ca/creative-cloud/faq/mixamo-faq.html)).
  - 커뮤니티 답변에 따르면 원본 FBX를 따로 다시 배포하는 것은 안 돼요([Adobe 커뮤니티](https://community.adobe.com/questions-696/mixamo-faq-licensing-royalties-ownership-eula-and-tos-589400)).
- **채택** — 보류예요. Blender 승격 뒤 주인공(사람형)의 기본 걷기·달리기를 빨리 얻고 싶을 때 Mixamo를 검토해요.
- **기각** — 동반 생물(네발·공 모양)에는 쓰지 않아요. 사람형 자동 리깅이 맞지 않을 것으로 봐요 `[미확인]`. Tripo는 💳라 지금 쓰지 않아요.
- **주의** — Mixamo 약관은 내려받는 날의 Adobe 약관을 따라요. 정식 약관 문서를 대니님이 확인해요. 우리 저장소는 공개라서 FBX·GLB를 그대로 커밋하는 것이 "재배포"에 해당하는지 [미확인]이에요.

## 4. 추천 조합의 약한 점과 대응

| 약한 점 | 대응 |
|---|---|
| 손·옷 주름 같은 세부가 약해요 | 화풍이 세부를 줄이는 쪽이라 괜찮아요. 꼭 필요하면 노멀맵 대신 작은 덩어리를 덧붙여요 |
| 복장 5슬롯 × 여러 벌을 코드로 만드는 양 | 슬롯마다 "모양 함수 + 색" 조합으로 만들어요. 30벌을 넘으면 B(Blender)로 옮겨요 |
| 사람 동작의 무게감 | 휘두르기에 가속 곡선·반동·몸 눌림·대상 흔들림·파편을 넣어 보완했어요. 대니님 눈으로 판정이 필요해요 |
| 메시가 많아 드로콜이 늘어요 | 지형물은 재질별 병합, 풀·꽃·파편은 인스턴싱, 작은 얼굴 부품은 그림자에서 빼요 |

## 5. 시험 제작 결과

**만든 것** (`games/gather-master-3d-lab/`, 전부 코드, 텍스처 0장)
- 주인공: 3등신 1.1m, 멜빵바지와 도끼·곡괭이. 동작은 대기·걷기·채집·채광 4개예요.
- 동반 생물 "몽실": 크림색 솜뭉치, 분홍 귀. 동작은 대기와 따라오기(깡충, 스쿼시·스트레치) 2개예요.
- 지형물: 나무(둥근 잎 덩어리 4개·열매), 바위(각진 덩어리·결정), 작업대(판자·망치).
- 들판: 풀 260 · 꽃 80 인스턴싱. 맞는 순간 잎 조각·불꽃 파편이 튀어요.

**측정**

| 화면 | 드로콜 | 삼각형 | 지오메트리 | 재질 | fps(창 띄움) | fps(헤드리스) |
|---|---:|---:|---:|---:|---:|---:|
| 휴대폰 모사 390×844, DPR 3(픽셀비 상한 2) | 112~116 | 22,448~22,616 | 63~67 | 29 | **60** | 16~25 |
| iPad 모사 820×1180, DPR 2 | 120~124 | 24,720~24,888 | 63~67 | 29 | **60** | 10~12 |
| 첫 판(병합 전) | 154~177 | 21,692~23,576 | 85~89 | 29 | — | — |

- fps의 "창 띄움"은 이 맥북(Apple M5)에서 연 Chrome에 휴대폰 크기를 흉내 낸 값이에요. 실제 휴대폰에서 잰 값이 아니에요. 이 측정은 세로 화면 시야각·소품 위치를 고치기 한 판 전에 했어요(드로콜 115·123, 거의 같음).
- 헤드리스는 빈 페이지도 rAF가 초당 14번이라 장면 성능의 지표가 아니에요.
- 번들은 JS 595KB(gzip 149KB)이고 대부분 three예요.
- 캡처는 [`3d-lab/`](3d-lab/)에 있어요(휴대폰·iPad × 대기·걷기·채집·채광 8장, 수치 JSON 2개).

**검증 명령**
- `npm run typecheck`: 오류 0
- `npm test`: 곡선 6개 통과
- `npm run build`: 성공
- `npx playwright test`: smoke + 화면 2종 통과
  - 버튼 6개 전환
  - 채집·채광의 맞는 순간 발생
  - CDP 한 손가락 터치 끌기로 카메라 회전(방위각 0.54~0.95rad 바뀜)
  - 드로콜 ≤150·삼각형 ≤30만 단정
  - 콘솔 오류 0

## 6. 남은 불확실성

- ⚪ 실제 휴대폰·iPad 기기에서 fps를 재지 않았어요. dev 서버(Tailscale 주소)로 대니님 기기에서 열어 봐야 해요.
- ⚪ "동물의 숲·팔월드 섞은 느낌"에 맞는지는 대니님 눈으로 판정해야 해요. 컨셉 시안(`claude/gather-master-concept`)은 작업 시점에 아직 파일이 없어서 참고하지 못했어요.
- ⚪ 몽실과 주인공 모양이 기존 게임 캐릭터와 겹치지 않는지 대조하지 않았어요.
- ⚪ Tripo API 결과물의 권리, Mixamo 파일의 공개 저장소 커밋, CC0 팩의 최신 라이선스는 쓰기 직전에 다시 확인해야 해요.
- 🟡 이 문서는 `main`에서 갈라진 브랜치에 새로 만든 `games/gather-master/docs/`에 있어요. 기획 브랜치(`claude/gather-master-design`)를 합칠 때 같은 폴더로 합쳐져요(파일 이름은 겹치지 않아요).
