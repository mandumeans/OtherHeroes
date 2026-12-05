# AGENTS.md — Other Heroes (그 외의 영웅들) 멀티에이전트 오케스트레이션 규칙

이 프로젝트는 **스노우맨 하네스(Snowman Harness)**에 의해 설계·주입된 **『그 외의 영웅들 (Other Heroes)』** — 16-bit 정사각 타일 레트로 턴제 대륙 로그라이크 RPG("나 혼자 즐기는 가짜 MMO 문명 로그라이크") 멀티에이전트 개발 환경입니다.

---

## 👥 전문 에이전트 로스터 & Brain-Heavy 하이브리드 모델 티어링 (안 A: 균형 실속형)

| 에이전트 | 역할 | 모델 ID (`agy models` 검증) | 핵심 책임 |
| :--- | :--- | :--- | :--- |
| [`@coordinator`](.agents/agents/coordinator.md) | 총괄 PM / 벤치마크 수호 | **`gemini-4-carbon-high`** | 컨셉·벤치마크 수호, 5단계 파이프라인 & Herdr 멀티패널 지휘, MQS 최종 승인/반려 통제 |
| [`@game-designer`](.agents/agents/game-designer.md) | 수석 4X·로그라이크 기획자 | **`gemini-4-carbon-high`** | 6대 코어 시스템, 밸런스 수식, AI 자율 행동 FSM, `game-spec.json` & `src/types.js` 계약 선행 설계 |
| [`@pixel-artist`](.agents/agents/pixel-artist.md) | 16-bit 레트로 도트 디렉터 | **`gemini-4-hydrogen-medium`** | `image-generator`(Nano Banana)로 정사각 대륙 타일셋 & 4×4 영웅/라이벌/도시국가/몬스터 스프라이트 시트 생성, 외곽선 보존형 Flood-Fill 투명화 및 `src/assets-bundle.js` Zero-CORS 패킹 |
| [`@game-engine-dev`](.agents/agents/game-engine-dev.md) | 순수 턴제 시뮬레이션 엔진 개발자 | **`gemini-4-hydrogen-low`** | DOM 의존성 없는 결정론적 `dispatch(state, action, rng)` 엔진 (`src/engine.js`) — 절차적 대륙, 자동탐험, AI 라이벌 자율 시뮬레이션, 1:1 공/체+영능 전투, 도시국가 외교/약탈, 사후 연대기 Fast-Forward 시뮬레이터 및 `src/test-engine.js` 구현 |
| [`@ui-ux-dev`](.agents/agents/ui-ux-dev.md) | Phaser 3 대륙 씬 / HUD / 사운드 개발자 | **`gemini-4-hydrogen-high`** | Phaser 3 정사각 타일맵·전장의 안개·카메라·범프 전투 연출, 상단 실시간 **세계 방송 티커**, AI 조우 이벤트 모달, **사후 대륙 연대기(Post-Mortem Chronicle)** 엔딩 UI, Web Audio 16-bit 신시사이저(`src/audio.js`) 구현 |
| [`@qa-adversary`](.agents/agents/qa-adversary.md) | 적대적 품질 & 밸런스 검증자 | **`gemini-4-carbon-high`** | 5대 MQS 감사(`tests/mqs-audit.js`) 및 1,000회 멀티에이전트 대륙 시뮬레이션(`tests/qa-simulation.js`) 실측 검증 및 미달 시 즉시 반려(`REJECT`) |

---

## 🔁 표준 5단계 Contract-First 실행 파이프라인

1. **Phase 1 — 컨셉 확정 & 계약 선행 수립 (`@game-designer`)**:
   * `.agents/skills/continent-roguelike-mechanics/SKILL.md`를 기반으로 `game-spec.json`과 `src/types.js` 인터페이스를 최우선 확정합니다. 계약 확정 전에는 어떠한 구현 에이전트도 소스 코드를 작성할 수 없습니다.
2. **Phase 2 — 16-bit AI 레트로 도트 에셋 생성 & Zero-CORS 번들링 (`@pixel-artist`)**:
   * `.agents/skills/ai-sprite-pipeline/SKILL.md`에 따라 정사각 타일셋(`assets/tileset_clean.png`)과 캐릭터·도시국가·몬스터·유물 스프라이트 시트(`assets/spritesheet_clean.png`)를 생성·투명화하고 `src/assets-bundle.js`에 패킹합니다.
3. **Phase 3 — 코어 턴제 엔진 & Phaser 3 씬/UI/사운드 병렬 구현 (`@game-engine-dev` + `@ui-ux-dev`)**:
   * Herdr 멀티패널 환경(`HERDR_ENV=1`)이라면 `.agents/skills/herdr-orchestration/SKILL.md`에 따라 두 개발자를 병렬 패널로 분배하여 `src/engine.js`, `src/test-engine.js`와 `src/audio.js`, `src/scene.js`, `src/ui.js`, `style.css`, `index.html`을 동시 구현합니다.
4. **Phase 4 — 적대적 5대 MQS & 1,000회 대륙 몬테카를로 검증 (`@qa-adversary`)**:
   * `.agents/skills/qa-mqs-gate/SKILL.md`에 따라 `node src/test-engine.js`, `node tests/qa-simulation.js`, `node tests/mqs-audit.js`를 실측 실행합니다. 단 1건이라도 기준 미달 시 즉시 `REJECT`하고 담당 에이전트에게 구체적 재작업을 명령합니다.
5. **Phase 5 — 최종 승인 및 납품 (`@coordinator`)**:
   * 전 항목 `PASS` 실측 로그 확인 후 완료를 선언합니다.

---

## 🧭 프로젝트 전용 스킬 맵 (`.agents/skills/`)

* `other-heroes-team` — 5단계 파이프라인, 계약 우선 원칙, 에이전트 간 핸드오프 규칙
* `continent-roguelike-mechanics` — 절차적 대륙, 1턴=1행동+자동탐험, AI 라이벌 자율 행동/조우/세계 방송, 도시국가 종주국/약탈, 1:1 공/체+영능 전투, 영구 탈락 & 사후 연대기 메카닉 명세
* `ai-sprite-pipeline` — Nano Banana(`image-generator`) 16-bit 정사각 타일셋/스프라이트 생성, BFS Flood-Fill 투명화, Zero-CORS PNG 번들링
* `phaser-tilemap-ui` — Phaser 3 정사각 탑다운 타일맵, 안개(Fog of War), 세계 방송 티커, 조우 모달, 사후 연대기 오버레이 구현 규범
* `retro-sound-synth` — Web Audio API 기반 16-bit 판타지 BGM/SFX 프로시저럴 신시사이저
* `qa-mqs-gate` — 5대 적대적 MQS 감사 및 1,000회 대륙 시뮬레이션 검증 게이트
* `herdr-orchestration` — Herdr(`herdr 0.9.5+`) 기반 멀티패널 에이전트 실행·감시·취합 프로토콜
