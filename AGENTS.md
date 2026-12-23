# AGENTS.md — Other Heroes (그 외의 영웅들) 멀티에이전트 오케스트레이션 규칙

이 프로젝트는 **스노우맨 하네스(Snowman Harness)**에 의해 설계·최적화된 **『그 외의 영웅들 (Other Heroes)』** — 16-bit 정사각 타일 레트로 턴제 대륙 로그라이크 RPG 멀티에이전트 개발 환경입니다.
**Gemini Pro 쿼터 효율화**를 위해 기존 6인 체제를 **정예 3인 체제(Neon-Low 두뇌 1 + Helium 실무 2)**로 통합·경량화했습니다.

---

## 👥 정예 3인 에이전트 로스터 & Gemini Pro 쿼터 절약 모델 티어링

| 에이전트 | 역할 (통합 구성) | 모델 ID (`agy models` 검증) | 핵심 책임 |
| :--- | :--- | :--- | :--- |
| [`@coordinator`](.agents/agents/coordinator.md) | 총괄 PM + 수석 4X·로그라이크 기획자 *(구 `coordinator` + `game-designer`)* | **`gemini-4-neon-low`** | 6대 코어 시스템·밸런스·데이터 계약(`game-spec.json`, `src/types.js`) 관리, **소규모 수정 Fast-Track 직접 처리**, 파이프라인 지휘 및 최종 승인 |
| [`@builder`](.agents/agents/builder.md) | 풀스택 게임 빌더 *(구 `game-engine-dev` + `ui-ux-dev` + 온디맨드 `pixel-artist`)* | **`gemini-helium-medium`** | 순수 결정론적 턴제 엔진(`src/engine.js`, `src/test-engine.js`) + Phaser 3 타일맵·세계 방송 티커·조우/연대기 UI·16-bit 사운드(`src/audio.js`, `src/scene.js`, `src/ui.js`, `style.css`, `index.html`) + *(필요 시에만)* 16-bit AI 도트 번들링 |
| [`@qa-adversary`](.agents/agents/qa-adversary.md) | 적대적 QA & 밸런스 검증관 *(독립 유지)* | **`gemini-helium-low`** | `node src/test-engine.js`, `tests/mqs-audit.js`, `tests/qa-simulation.js` 실측 실행 및 5대 MQS 미달 시 즉시 `REJECT` |

---

## ⚡ 작업 규모별 실행 경로 (토큰 절약 핵심 규칙)

1. **Fast-Track (소규모 버그 픽스 · 밸런스 수치/텍스트/UI 미세 조정 · 단일 파일 변경)**:
   * 별도 워커 에이전트를 띄우지 않고 **`@coordinator`가 직접 수정** 후 `node src/test-engine.js && node tests/mqs-audit.js`를 실행해 즉시 완료합니다.
2. **Standard 3-Step Pipeline (신규 메카닉 추가 · 다중 파일 리팩토링 · 신규 에셋 생성)**:
   * **Step 1 (`@coordinator`)**: 필요한 경우 `game-spec.json` / `src/types.js` 계약 업데이트.
   * **Step 2 (`@builder`)**: 순수 엔진·Phaser 3 씬·UI·오디오를 단일 컨텍스트에서 일괄 구현 *(기존 PNG 에셋이 있으면 그래픽 변경 요청 없이는 절대 재생성 금지)*.
   * **Step 3 (`@qa-adversary`)**: 5대 MQS 감사 및 1,000회 대륙 몬테카를로 시뮬레이션 실측 검증. 전 항목 `PASS` 시 `@coordinator`가 최종 완료 보고.

---

## 🔄 Git 자동 커밋 & 푸시 정책 (리모트 컨트롤 대응)

* **리모트 컨트롤 세션 또는 원격 지시로 코드/문서를 수정 완료한 경우**, 별도 요청이 없더라도 문법 검증(`node --check`) 통과 후 **변경 사항을 즉시 `git add` → `git commit` → `git push`까지 자동으로 완료**합니다.
* 커밋 메시지는 변경 핵심을 요약한 명확한 한국어 또는 영어로 작성합니다.

---

## 🧭 프로젝트 전용 스킬 맵 (`.agents/skills/`)

* `other-heroes-team` — 정예 3인 파이프라인, Fast-Track 분기, 계약 우선 원칙, UMD 로드 순서
* `continent-roguelike-mechanics` — 절차적 대륙, 1턴=1행동+자동탐험, AI 라이벌 자율 행동/조우/세계 방송, 도시국가 종주국/약탈, 1:1 공/체+영능 전투, 영구 탈락 & 사후 연대기 메카닉 명세
* `ai-sprite-pipeline` — Nano Banana(`image-generator`) 16-bit 정사각 타일셋/스프라이트 생성, BFS Flood-Fill 투명화, Zero-CORS PNG 번들링 *(온디맨드)*
* `phaser-tilemap-ui` — Phaser 3 정사각 탑다운 타일맵, 안개(Fog of War), 세계 방송 티커, 조우 모달, 사후 연대기 오버레이 구현 규범
* `retro-sound-synth` — Web Audio API 기반 16-bit 판타지 BGM/SFX 프로시저럴 신시사이저
* `qa-mqs-gate` — 5대 적대적 MQS 감사 및 1,000회 대륙 시뮬레이션 검증 게이트
* `herdr-orchestration` — Herdr(`herdr 0.9.5+`) 기반 단일 워커 패널 재사용 경량 실행 프로토콜
