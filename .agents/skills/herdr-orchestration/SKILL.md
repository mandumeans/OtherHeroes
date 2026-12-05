---
name: herdr-orchestration
description: "Herdr(0.9.5+, HERDR_ENV=1) 멀티패널 터미널 환경에서 Other Heroes 전문 에이전트들을 병렬 패널로 스폰·프롬프트·감시·취합하는 오케스트레이션 스킬."
---

# Herdr Multi-Panel Orchestration Skill (`Other Heroes`)

이 스킬은 `@coordinator`가 **Herdr 터미널 멀티플렉서(`HERDR_ENV=1`)** 안에서 실행 중일 때, 병렬 작업(특히 Phase 3의 `@game-engine-dev` + `@ui-ux-dev` 동시 개발)을 별도 패널로 지휘하기 위한 규약입니다.

---

## 1. 사전 환경 점검 (필수)
Herdr 명령을 내리기 전에 반드시 `HERDR_ENV=1` 여부를 확인하십시오:
* PowerShell: `$env:HERDR_ENV -eq "1"`
* Bash: `test "${HERDR_ENV:-}" = 1`
* 만약 `HERDR_ENV`가 `1`이 아니라면 Herdr 명령을 실행하지 말고 기본 내장 서브에이전트(`invoke_subagent`) 워크플로우로 폴백하십시오.

---

## 2. 패널별 모델 티어링 매핑 (안 A: 균형 실속형 — `AGENTS.md`와 100% 동기화)
`herdr agent start` 실행 시 `--kind agy`와 `-- --model <ID> --dangerously-skip-permissions`를 정확히 전달합니다:

| 에이전트 패널명 | 역할 | 실행 명령 템플릿 |
| :--- | :--- | :--- |
| `designer` | `@game-designer` | `herdr agent start designer --kind agy --pane <PANE_ID> -- --model gemini-4-carbon-high --dangerously-skip-permissions` |
| `artist` | `@pixel-artist` | `herdr agent start artist --kind agy --pane <PANE_ID> -- --model gemini-4-hydrogen-medium --dangerously-skip-permissions` |
| `enginedev` | `@game-engine-dev` | `herdr agent start enginedev --kind agy --pane <PANE_ID> -- --model gemini-4-hydrogen-low --dangerously-skip-permissions` |
| `uiuxdev` | `@ui-ux-dev` | `herdr agent start uiuxdev --kind agy --pane <PANE_ID> -- --model gemini-4-hydrogen-high --dangerously-skip-permissions` |
| `qa` | `@qa-adversary` | `herdr agent start qa --kind agy --pane <PANE_ID> -- --model gemini-4-carbon-high --dangerously-skip-permissions` |

*(주의: 에이전트 이름은 `[a-z][a-z0-9_-]{0,31}` 규칙을 따르며 세션 내 고유해야 합니다.)*

---

## 3. 표준 멀티패널 실행 절차 (예: Phase 3 병렬 개발)

1. **현재 레이아웃 확인 및 형제 패널 분할 (`--no-focus` 유지)**:
   ```bash
   herdr pane layout --pane "$HERDR_PANE_ID"
   herdr pane split --current --direction right --cwd "$PWD" --no-focus
   # 반환 JSON의 .result.pane.pane_id를 기록 (예: w1:p2)
   herdr pane split --pane <w1:p2> --direction down --cwd "$PWD" --no-focus
   # 반환 JSON의 .result.pane.pane_id를 기록 (예: w1:p3)
   ```
2. **각 패널에 전문 에이전트 기동**:
   ```bash
   herdr agent start enginedev --kind agy --pane <w1:p2> -- --model gemini-4-hydrogen-low --dangerously-skip-permissions
   herdr agent start uiuxdev --kind agy --pane <w1:p3> -- --model gemini-4-hydrogen-high --dangerously-skip-permissions
   ```
3. **작업 지시 전달 및 완료 대기**:
   * 각 에이전트에게 담당 `.agents/agents/*.md`와 계약서(`game-spec.json`, `src/types.js`)를 먼저 읽고 작업하도록 지시합니다.
   ```bash
   herdr agent prompt enginedev "Read .agents/agents/game-engine-dev.md and game-spec.json/src/types.js, then implement src/engine.js and src/test-engine.js." --wait --timeout 300000
   herdr agent prompt uiuxdev "Read .agents/agents/ui-ux-dev.md, game-spec.json, src/types.js, and src/assets-bundle.js, then implement src/audio.js, src/scene.js, src/ui.js, style.css, and index.html." --wait --timeout 300000
   ```
4. **출력 판독 및 통합 검증**:
   ```bash
   herdr agent get enginedev
   herdr agent read enginedev --source recent-unwrapped --lines 120
   herdr agent get uiuxdev
   herdr agent read uiuxdev --source recent-unwrapped --lines 120
   ```
   * 두 패널이 모두 `idle`/`done` 상태가 되고 산출물 파일 생성을 확인한 뒤 Phase 4(`qa` 패널)로 진입합니다.

---

## 4. 안전 수칙
* 사용자가 직접 만든 패널이나 워크스페이스를 임의로 닫지 마십시오.
* `agent prompt`가 `agent_blocked`를 반환하면 임의로 입력을 밀어 넣지 말고 `herdr agent read`로 차단 사유를 먼저 확인하십시오.
* `herdr server stop`이나 메인 Herdr 프로세스 종료를 절대 실행하지 마십시오.
