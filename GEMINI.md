# GEMINI.md — Other Heroes (그 외의 영웅들) 개발 및 품질 지침

## 📌 프로젝트 정체성 및 상용 레퍼런스 벤치마크
* **프로젝트명**: **『그 외의 영웅들 (Other Heroes)』**
* **한 줄 컨셉**: 거대한 절차적 대륙에 나와 7~11명의 AI 라이벌 영웅이 동시에 떨어져 경쟁·협력·약탈을 벌이며, 내가 영구 탈락(Permadeath)하더라도 살아남은 다른 영웅들의 엔딩 연대기가 자동으로 완성되는 **16-bit 레트로 턴제 대륙 로그라이크 RPG**.
* **벤치마크 기준**:
  * **문명(Civilization 1~2)**의 대륙 개척·전장의 안개·도시국가(종주국/약탈)·다중 승리 조건
  * **던전 크롤 스톤 수프(DCSS / 돌죽)**의 1턴=1행동·자동탐험(`Auto-Explore`)·영구 사망 긴장감
  * **하스스톤(Hearthstone)**의 1초 만에 계산되는 직관적 1:1 `공격력(ATK) / 체력(HP)` 전투 및 고유 **영웅 능력(Hero Power)**
  * **GBA 파이어엠블렘 / 문명 2 / HoMM** 감성의 정사각(Square) 탑다운 16-bit 레트로 픽셀 아트
* **핵심 기술 스택**: HTML5, Phaser 3 (2D Engine), Nano Banana AI PNG Tilemap & Sprite Atlas (`image-generator`), Web Audio API 16-Bit Synthesizer, Pure Deterministic Turn-Based FSM Engine

---

## 🛡️ 불변의 5대 최저 품질 기준 (Minimum Quality Standards, MQS)

1. **[MQS-1] 로컬 즉시 실행 무결성 (Zero-CORS & Zero-Error)**
   * `index.html`을 로컬 파일 탐색기에서 더블클릭(`file://`)으로 열었을 때 CORS 에러(`<script type="module" src=...>` 금지)나 콘솔 런타임 에러가 단 1건도 발생해서는 안 됩니다.
2. **[MQS-2] 정식 16-bit AI PNG 타일셋 & 스프라이트 시트 필수 (`fillRect` 하드코딩 금지)**
   * 코드 안에서 `ctx.fillRect()`, 단색 사각형, ASCII 문자만으로 타일·영웅·도시국가·몬스터를 대충 그리는 행위를 **절대 금지**합니다.
   * 반드시 `@pixel-artist`가 `.agents/skills/ai-sprite-pipeline/SKILL.md`에 따라 생성·투명화·패킹한 정식 PNG 아틀라스(`assets/tileset_clean.png`, `assets/spritesheet_clean.png`, `src/assets-bundle.js`)를 Phaser 3에 로드해 렌더링해야 합니다.
3. **[MQS-3] 『그 외의 영웅들』 6대 코어 메카닉 필수 구현 (축소·생략 금지)**
   * 단순 1인 던전 이동이나 껍데기 전투로 축소하는 것을 금지합니다. 아래 6대 시스템이 유기적으로 맞물려야 합니다:
     1. **절차적 정사각 대륙 + 전장의 안개 + 1턴=1행동 & 자동탐험(`O`키/버튼)**
     2. **자율 AI 라이벌 7~11명 동시 시뮬레이션** (성향별 이동·사냥·유적 선점·도시국가 외교·약탈·서로 간 전투/배신)
     3. **하스스톤식 1:1 단독 전투(`ATK / HP` + 키워드) & 고유 영웅 능력(Hero Power)** *(패싸움/다수 파티전 금지, 순수 1:1 영웅 대결)*
     4. **문명식 도시국가(City-States)**: 퀘스트 기반 **동맹/종주국** 혜택 vs 선전포고 **약탈·현상금(악명)** 양자택일
     5. **실시간 세계 방송(World Ticker) + 필드 흔적 + 직접 조우 이벤트 모달** (지도 교환·거래·임시 동맹·결투/약탈·지나가기)
     6. **영구 탈락(Permadeath) & 사후 대륙 연대기(Post-Mortem Chronicle)**: 플레이어 사망 즉시 남은 AI 라이벌들이 최종 승자가 나올 때까지 고속 시뮬레이션되어 연대기 스토리로 완결되고, 새 판을 시작할 수 있어야 함.
4. **[MQS-4] 16-bit 레트로 사운드 피드백 & 수치 무결성**
   * 외부 오디오 파일 없이 즉시 작동하는 Web Audio API 16-bit 효과음(12종 이상: 이동, 자동탐험 틱, 1:1 타격, 영능 발동, 세계 방송 팡파르, 조우 경보, 도시국가 종주/약탈, 유물 획득, 영구 사망 종소리 등)과 음소거 토글을 내장해야 합니다.
   * 모든 HP/ATK/골드/우호도/악명/좌표/쿨타임 계산에 `NaN` 및 범위 이탈 방지 클램핑을 적용해야 합니다.
5. **[MQS-5] 적대적 QA 실측 검증 통과 (`@qa-adversary`)**
   * 결정론적 단위 테스트(`src/test-engine.js`), 1,000회 멀티에이전트 대륙 시뮬레이션(`tests/qa-simulation.js`), 5대 MQS 감사(`tests/mqs-audit.js`)가 모두 100% `PASS`하기 전에는 작업 완료를 선언할 수 없습니다.

---

## ⚡ 작업 방식 원칙
* **Contract-First**: `@game-designer`가 `game-spec.json`과 `src/types.js`를 확정하기 전에 구현을 시작하지 않습니다.
* **Pure Engine Separation**: `src/engine.js`는 브라우저 DOM/Phaser에 전혀 의존하지 않는 순수 Node.js 호환 결정론적 리듀서(`dispatch(state, action, rng)`)로 작성합니다.
* **Herdr 멀티패널 지원**: `HERDR_ENV=1` 환경에서 실행 중일 경우 `@coordinator`는 `.agents/skills/herdr-orchestration/SKILL.md`에 따라 병렬 패널로 서브 에이전트를 조율할 수 있습니다.
