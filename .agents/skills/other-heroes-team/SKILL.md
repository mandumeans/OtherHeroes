---
name: other-heroes-team
description: "Other Heroes(그 외의 영웅들) 멀티에이전트 팀의 5단계 Contract-First 개발 파이프라인, 역할 경계, 핸드오프 프로토콜 및 모델 티어링 규약."
---

# Other Heroes Team Orchestration Skill

## 1. 팀 구성 및 모델 티어링 (안 A: 균형 실속형)

| 역할 | 에이전트 | 모델 ID | 주 산출물 |
| :--- | :--- | :--- | :--- |
| 총괄 PM | `@coordinator` | `gemini-4-carbon-high` | 파이프라인 지휘, 최종 승인/반려 |
| 수석 기획·설계 | `@game-designer` | `gemini-4-carbon-high` | `game-spec.json`, `src/types.js` |
| 레트로 도트 아티스트 | `@pixel-artist` | `gemini-4-hydrogen-medium` | `assets/tileset_clean.png`, `assets/spritesheet_clean.png`, `src/assets-bundle.js` |
| 코어 엔진 개발 | `@game-engine-dev` | `gemini-4-hydrogen-low` | `src/engine.js`, `src/test-engine.js` |
| Phaser 3 / UI / 오디오 | `@ui-ux-dev` | `gemini-4-hydrogen-high` | `src/audio.js`, `src/scene.js`, `src/ui.js`, `style.css`, `index.html` |
| 적대적 QA 감사 | `@qa-adversary` | `gemini-4-carbon-high` | `tests/qa-simulation.js`, `tests/mqs-audit.js` |

---

## 2. 5단계 Contract-First 파이프라인

1. **Phase 1 — 스펙 & 타입 계약 확정 (`@game-designer`)**
   * `game-spec.json`과 `src/types.js`를 완성하고 `@coordinator`가 6대 코어 메카닉 누락 여부를 검토합니다.
   * **게이트**: Phase 1 승인 전에는 엔진/UI 구현 금지.
2. **Phase 2 — 16-bit AI PNG 타일셋 & 스프라이트 번들링 (`@pixel-artist`)**
   * `image-generator`로 4×4 타일셋(`tileset_raw.png`)과 4×4 스프라이트 시트(`spritesheet_raw.png`)를 생성하고 정제·투명화하여 `src/assets-bundle.js`로 패킹합니다.
   * **게이트**: PNG 매직 헤더(`89 50 4E 47`)와 투명 알파 채널 확인.
3. **Phase 3 — 엔진 & 씬/UI/사운드 병렬 구현 (`@game-engine-dev` + `@ui-ux-dev`)**
   * `@game-engine-dev`는 DOM 없는 순수 리듀서 `src/engine.js`와 결정론적 단위 테스트 `src/test-engine.js`를 완성합니다.
   * `@ui-ux-dev`는 `src/assets-bundle.js`와 `src/types.js` 계약에 맞춰 Phaser 3 씬, HUD, 세계 방송 티커, 조우 모달, 사후 연대기 화면, Web Audio 신스를 구현합니다.
   * `HERDR_ENV=1` 환경에서는 `.agents/skills/herdr-orchestration/SKILL.md`를 사용해 두 에이전트를 병렬 패널로 실행할 수 있습니다.
4. **Phase 4 — 적대적 MQS & 1,000회 대륙 시뮬레이션 (`@qa-adversary`)**
   * `node src/test-engine.js`, `node tests/qa-simulation.js`, `node tests/mqs-audit.js`를 순차 실측 실행합니다.
   * 결함 발견 시 원인 파일과 담당 에이전트를 정확히 지목해 `REJECT`를 발행합니다.
5. **Phase 5 — 수정 루프 & 최종 승인 (`@coordinator`)**
   * 모든 `REJECT` 항목이 해소되고 전 검증 스크립트가 exit code 0으로 통과하면 최종 납품을 선언합니다.

---

## 3. UMD & Zero-CORS 파일 로드 순서 표준 (`index.html`)
로컬 더블클릭(`file://`) 환경에서 CORS 오류 없이 동작하도록 모든 JS 파일은 UMD(Node `module.exports` + Browser `window.*`) 패턴으로 작성하고 `index.html`에서 일반 `<script>` 태그로 아래 순서를 엄수해 로드합니다:
1. `phaser` (로컬 또는 안정 UMD 스크립트, `<script type="module">` 절대 금지)
2. `src/types.js` (`window.OtherHeroesTypes`)
3. `src/assets-bundle.js` (`window.SnowmanAssetBundle`)
4. `src/engine.js` (`window.OtherHeroesEngine`)
5. `src/audio.js` (`window.OtherHeroesAudio`)
6. `src/scene.js` (`window.OtherHeroesScene`)
7. `src/ui.js` (`window.OtherHeroesUI`)
