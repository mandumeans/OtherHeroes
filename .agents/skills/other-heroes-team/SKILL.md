---
name: other-heroes-team
description: "Other Heroes(그 외의 영웅들) Gemini Pro 쿼터 절약형 정예 3인 팀(@coordinator, @builder, @qa-adversary)의 Fast-Track 분기, 3단계 파이프라인, 모델 티어링 및 UMD 로드 규약."
---

# Other Heroes Lean 3-Agent Team Skill

## 1. 정예 3인 구성 & Gemini Pro 쿼터 절약 모델 티어링

| 역할 | 에이전트 | 모델 ID (`agy models` 검증) | 주 산출물 |
| :--- | :--- | :--- | :--- |
| 총괄 PM · 수석 기획 | `@coordinator` | `gemini-4-carbon-low` | `game-spec.json`, `src/types.js`, 소규모 Fast-Track 직접 수정, 최종 승인 |
| 풀스택 게임 빌더 | `@builder` | `gemini-4-hydrogen-medium` | `src/engine.js`, `src/test-engine.js`, `src/audio.js`, `src/scene.js`, `src/ui.js`, `style.css`, `index.html`, *(온디맨드)* `src/assets-bundle.js` |
| 적대적 QA 감사 | `@qa-adversary` | `gemini-4-hydrogen-low` | `tests/qa-simulation.js`, `tests/mqs-audit.js` |

---

## 2. 작업 규모별 라우팅 (토큰 절약 우선)

* **Fast-Track (소규모 버그 픽스 · 밸런스 수치/텍스트/CSS 조정 · 1~2파일 패치)**:
  * 워커를 스폰하지 않고 **`@coordinator`가 직접 수정** 후 `node src/test-engine.js && node tests/mqs-audit.js`로 즉시 검증합니다.
* **Standard 3-Step Pipeline (신규 시스템 추가 · 대규모 연출/로직 개편 · 신규 도트 생성)**:
  1. **Step 1 (`@coordinator`)**: 필요한 경우 `game-spec.json`과 `src/types.js` 계약을 최소 범위로 갱신합니다.
  2. **Step 2 (`@builder`)**: 순수 엔진과 Phaser 3 씬·UI·오디오를 단일 컨텍스트에서 일괄 구현합니다. *(기존 `assets/tileset_clean.png`, `assets/spritesheet_clean.png`가 정상이면 그래픽 변경 요청 없이는 절대 재생성하지 않습니다.)*
  3. **Step 3 (`@qa-adversary`)**: `node src/test-engine.js && node tests/mqs-audit.js && node tests/qa-simulation.js`를 실측 실행합니다. 결함 발견 시 원인 파일과 구체적 실패 항목만 `@builder`에 반환합니다.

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
