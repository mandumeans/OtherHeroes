---
name: qa-mqs-gate
description: "Other Heroes(그 외의 영웅들) 5대 적대적 MQS 감사(tests/mqs-audit.js) 및 1,000회 멀티에이전트 대륙 몬테카를로 시뮬레이션(tests/qa-simulation.js) 통과 게이트 명세."
---

# Adversarial QA & 1,000-Run Continent Monte Carlo Gate

이 게이트는 `@qa-adversary`가 Phase 4에서 반드시 **실측 실행(Node.js exit code 0)**으로 검증해야 하는 최종 합격 기준입니다.

---

## 1. 5대 MQS 정적·동적 자동 감사 (`tests/mqs-audit.js`)

| 기준 | 자동 검증 항목 | 위반 시 판정 |
| :--- | :--- | :--- |
| **MQS-1 Zero-CORS** | `index.html`에 `<script type="module">` 0건, 참조 JS/CSS 파일 100% 실존, 모든 `src/*.js` 파일 `node --check` 문법 통과 | `REJECT` (`@ui-ux-dev`) |
| **MQS-2 AI PNG 에셋** | `assets/tileset_clean.png` & `assets/spritesheet_clean.png` 실존 + PNG 매직 헤더(`89 50 4E 47`) 검증 + `spritesheet_clean.png` 투명 픽셀 존재 확인 + `src/assets-bundle.js` 일치 + `src/scene.js` 내 `fillRect` 캐릭터/타일 하드코딩 부재 | `REJECT` (`@pixel-artist` 또는 `@ui-ux-dev`) |
| **MQS-3 6대 메카닉** | `game-spec.json`, `src/types.js`, `src/engine.js`, `src/ui.js`에 ① 절차적 대륙+자동탐험, ② 자율 AI 7~9명, ③ 1:1 `ATK/HP`+영능(패싸움 없음), ④ 도시국가 종주국/약탈, ⑤ 세계 방송+흔적+조우 모달, ⑥ 영구 탈락+사후 연대기 실제 구현 확인 | `REJECT` (`@game-engine-dev` 또는 `@ui-ux-dev`) |
| **MQS-4 16-bit 오디오** | `src/audio.js` 내 12종 이상 SFX 메서드 존재, 외부 mp3/wav 로드 부재, 음소거 토글 확인 | `REJECT` (`@ui-ux-dev`) |
| **MQS-5 실측 테스트** | `node src/test-engine.js` 및 `node tests/qa-simulation.js` 모두 exit code 0 통과 | `REJECT` (해당 담당자) |

---

## 2. 1,000회 대륙 몬테카를로 밸런스 시뮬레이션 (`tests/qa-simulation.js`)

결정론적 시드(`seed = 1..1000`)로 순수 엔진 `src/engine.js`를 헤드리스 고속 구동하여 3대 플레이어 아키타입의 성적과 대륙 생태계를 실측합니다:

1. **외교·탐험가 (Diplomat Explorer — 350회)**:
   * 자동탐험 우선, 도시국가 퀘스트/종주국 공략, 유물 수집, 우호 조우(지도 교환/임시 동맹) 선호, HP 낮을 때 회복.
2. **약탈·전투광 (Raider Duelist — 350회)**:
   * 영능 적극 사용, 도시국가 선전포고/약탈, AI 라이벌과 1:1 결투·현상금 사냥 집중.
3. **무대응·방치형 (Idle Wanderer — 300회)**:
   * 영능·도시국가 상호작용·조우 전략 없이 단순 무작위 이동만 반복.

### 필수 통과 단언 (Assertions — 하나라도 실패 시 즉시 `REJECT`)
1. **불변 조건 위반 0건**: 1,000판 전 턴에 걸쳐 `NaN`, 좌표 맵 이탈, 음수 골드, 사망한 영웅이 다시 이동/공격하는 버그, 무한 루프 **0건**.
2. **AI 생태계 활력도**: 판당 평균 **세계 방송 8건 이상**, AI 라이벌 간 실제 탈락/종주국 교체/유물 획득이 매 판 활발히 발생할 것(정지된 가짜 AI 차단).
3. **전략 변별력 입증**: `Diplomat`과 `Raider` 아키타입의 평균 생존 턴·승률·위업 점수가 `Idle` 대비 통계적으로 명확히 우월할 것 (`avgScore(active) > avgScore(idle) * 1.4`).
4. **긴장감 있는 밸런스 구간**: 능동 아키타입(`Diplomat`/`Raider`)의 종합 승률이 `12% ~ 78%` 구간 안에 들어올 것 (너무 쉬워서 95% 무쌍이거나, 너무 억까라 0% 즉사하면 밸런스 수정 반려).
5. **사후 대륙 연대기 100% 완결**: 플레이어가 영구 탈락한 모든 에피소드에서 `state.postMortemChronicle`이 반드시 생성되며, `winner`와 `aftermathEvents.length >= 3`, `heroFates.length >= 7`을 만족할 것.
