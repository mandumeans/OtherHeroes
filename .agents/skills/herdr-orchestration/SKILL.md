---
name: herdr-orchestration
description: "Herdr(0.9.5+, HERDR_ENV=1) 환경에서 Other Heroes Gemini Pro 절약형 정예 3인 팀을 최소 패널(단일 워커 패널 재사용)로 실행·감시·취합하는 경량 오케스트레이션 스킬."
---

# Herdr Lean Orchestration Skill (`Other Heroes`)

이 스킬은 `@coordinator`가 **Herdr 터미널 멀티플렉서(`HERDR_ENV=1`)** 안에서 실행 중일 때, **Gemini Pro 토큰 소모를 최소화하면서** `@builder`와 `@qa-adversary`를 최소 패널로 운용하기 위한 규약입니다.

---

## 1. 사전 환경 점검 & 최소 스폰 게이트
* PowerShell: `$env:HERDR_ENV -eq "1"`
* `HERDR_ENV`가 `1`이 아니라면 Herdr CLI를 호출하지 말고 기본 서브에이전트 방식으로 폴백합니다.
* **소규모 작업 Fast-Track**: 1~2개 파일 단순 수정·밸런스 조정은 워커 패널을 띄우지 말고 현재 `@coordinator` 패널에서 직접 처리 후 테스트만 실행하십시오.

---

## 2. 정예 3인 패널 & Gemini Pro 절약 모델 매핑 (`AGENTS.md`와 100% 동기화)

| 에이전트 패널명 | 역할 | 실행 명령 템플릿 |
| :--- | :--- | :--- |
| *(현재 메인 패널)* | `@coordinator` | `run-harness.cmd` (`--model gemini-4-carbon-low --dangerously-skip-permissions`) |
| `builder` | `@builder` | `herdr agent start builder --kind agy --pane <PANE_ID> -- --model gemini-4-hydrogen-medium --dangerously-skip-permissions` |
| `qa` | `@qa-adversary` | `herdr agent start qa --kind agy --pane <PANE_ID> -- --model gemini-4-hydrogen-low --dangerously-skip-permissions` |

*(주의: 에이전트 이름은 `[a-z][a-z0-9_-]{0,31}` 규칙을 따르며 세션 내 고유해야 합니다.)*

---

## 3. 경량 실행 절차 (단일 워커 패널 재사용 원칙)

1. **기존 에이전트 확인 및 재사용 (중복 스폰 금지)**:
   * `herdr agent list`로 `builder` 또는 `qa`가 이미 살아 있는지 확인합니다. 이미 존재하면 새로 `pane split` / `agent start` 하지 말고 바로 `herdr agent prompt`로 재활용하십시오.
2. **없을 때만 패널 1개 분할 (`--no-focus` 유지) & 기동**:
   ```powershell
   herdr pane split --current --direction right --cwd "$PWD" --no-focus
   # 반환 JSON의 .result.pane.pane_id를 기록 (예: w1:p2)
   herdr agent start builder --kind agy --pane <w1:p2> -- --model gemini-4-hydrogen-medium --dangerously-skip-permissions
   ```
3. **압축 프롬프트 전달 & 완료 대기**:
   ```powershell
   herdr agent prompt builder ".agents/agents/builder.md 규칙 준수. 변경 대상 파일만 부분 읽기 후 <작업 요약> 구현 및 node src/test-engine.js 통과 확인. 결과는 10줄 이내 요약." --wait --timeout 300000
   ```
4. **결과 판독**:
   ```powershell
   herdr agent get builder
   herdr agent read builder --source recent-unwrapped --lines 80
   ```
5. **제로-토큰(Zero-Token) 셸 검증 옵션**:
   * 단순 회귀 검증은 `@qa-adversary` 세션을 띄우는 대신 일반 셸에서 직접 실행해 토큰을 절약하십시오:
   ```powershell
   node src/test-engine.js && node tests/mqs-audit.js && node tests/qa-simulation.js
   ```

---

## 4. 안전 수칙
* 사용자가 직접 만든 패널이나 워크스페이스를 임의로 닫지 마십시오.
* `agent prompt`가 `agent_blocked`를 반환하면 임의로 입력을 밀어 넣지 말고 `herdr agent read`로 차단 사유를 먼저 확인하십시오.
* `herdr server stop`이나 메인 Herdr 프로세스 종료를 절대 실행하지 마십시오.
