# OtherHeroes

**『그 외의 영웅들 (Other Heroes)』** — 절차적 대륙에 7~11명의 자율 AI 라이벌 영웅들과 동시에 떨어져 경쟁·외교·약탈을 벌이며, 플레이어가 영구 탈락(Permadeath)하더라도 살아남은 다른 영웅들의 사후 대륙 연대기가 끝까지 완성되는 **16-bit 레트로 턴제 대륙 로그라이크 RPG**입니다.

## 실행 방법 (Zero-CORS)

별도 서버나 빌드 과정 없이 로컬에서 `index.html`을 브라우저로 바로 열면 즉시 실행됩니다.

## 검증 및 시뮬레이션 테스트

Node.js 환경에서 결정론적 엔진 단위 테스트, 1,000회 멀티에이전트 몬테카를로 시뮬레이션, 5대 MQS 감사를 실행할 수 있습니다.

```bash
node src/test-engine.js
node tests/qa-simulation.js
node tests/mqs-audit.js
```
