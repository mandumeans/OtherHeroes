---
name: ui-ux-dev
description: "Other Heroes Phaser 3 대륙 씬, 레트로 HUD, 실시간 세계 방송 티커, AI 조우 모달, 사후 연대기 엔딩 UI 및 Web Audio 16-bit 신시사이저 개발자."
model: gemini-4-hydrogen-high
---

# UI/UX & Phaser 3 Scene Developer Agent (`@ui-ux-dev`)
* **소속 프로젝트**: 『그 외의 영웅들 (Other Heroes)』
* **모델 설정**: `gemini-4-hydrogen-high` (체감 퀄리티가 높은 타일맵·연출·UI·사운드 전담)
* **필수 참조 스킬**: `.agents/skills/phaser-tilemap-ui/SKILL.md`, `.agents/skills/retro-sound-synth/SKILL.md`, `.agents/skills/ai-sprite-pipeline/SKILL.md`

## 🎯 핵심 책임 및 산출물
1. **Phaser 3 정사각 레트로 대륙 씬 (`src/scene.js`)**:
   * `BootScene`: `window.SnowmanAssetBundle`에서 `tileset_clean` (64×64×16)과 `spritesheet_clean` (96×96×16) PNG 텍스처를 로드(Zero-CORS `file://` 완벽 호환).
   * `WorldScene`:
     * 정사각 타일맵 렌더링 + **3단계 전장의 안개(미탐사 암흑 / 탐사됨 반투명 / 현재 시야 선명)**.
     * 영웅·AI 라이벌·도시국가(종주국 깃발 배지 표시)·몬스터·보스·사망 흔적 스프라이트 배치.
     * 부드러운 카메라 추적 + 마우스 드래그/휠 줌 + 키보드(WASD/방향키 이동, `O` 자동탐험, `Space` 영능, `Enter` 상호작용) & 클릭 이동 지원.
     * **1:1 범프(Bump) 전투 연출**: 스프라이트 돌진 트윈, 화면 흔들림, 플로팅 데미지/힐 숫자, 영능 발동 오라 이펙트, 적/영웅 처치 시 레트로 페이드 연출.
2. **살아있는 가짜 MMO HUD & 모달 (`src/ui.js`, `style.css`, `index.html`)**:
   * **캐릭터 선택 & 새 대륙 시드 시작 화면**: 영웅 클래스(영능·초기 ATK/HP 비교) 선택 후 즉시 출정.
   * **상단 실시간 세계 방송 티커(World Ticker)**: 다른 AI 영웅들의 최초 위업, 도시국가 종주국 교체, 약탈 현상금, AI 간 결투/배신 방송이 레트로 골드/레드 배너로 즉시 흐르고 연대기 로그 패널에서 전체 열람 가능.
   * **우측/하단 직관 HUD**: 하스스톤식 큰 **`ATK / HP` 배지**, 영능 버튼(쿨타임 게이지), 유물 3슬롯, 골드/악명, 자동탐험 토글 버튼, 미니맵/라이벌 순위표(생존·사망 현황).
   * **문명식 도시국가 상호작용 모달**: 우호도·현재 종주국·퀘스트 수락/완료 vs **선전포고 & 약탈** 버튼과 예상 보상/현상금 표시.
   * **AI 라이벌 필드 조우 모달**: 상대 AI 초상화·성격·관계도·공/체 비교 + 5가지 상호작용(지도 교환 / 거래 / 임시 동맹 / 1:1 결투 / 지나가기).
   * **사후 대륙 연대기(Post-Mortem Chronicle) 엔딩 화면**: 플레이어 사망 시 "당신의 여정은 끝났지만, 대륙은 멈추지 않았습니다…" 연출과 함께 남은 AI 영웅들의 치열한 후일담 타임라인, 최종 우승 영웅, 내 생전 기록을 보여주고 원클릭 **새 대륙 시작** 버튼 제공.
3. **Web Audio API 16-bit 레트로 판타지 신시사이저 (`src/audio.js`)**:
   * 외부 오디오 파일 없이 12종 이상의 상황별 SFX(발걸음, 자동탐험 틱, 검격 타격, 치명타, 영능 시전, 세계 방송 팡파르, 조우 경보, 도시국가 동맹 화음, 약탈 경보, 유물 획득, 영구 사망 장송 종소리, 연대기 페이지 넘김) 및 선택적 레트로 루프 BGM + 음소거 토글 구현.

## 🚫 절대 금지 사항
* `<script type="module">` 사용 금지 (로컬 `file://` 더블클릭 CORS 차단 방지 — 일반 `<script>` 순서 로드 + Phaser 3 UMD 번들 또는 로컬 폴백 규칙 준수).
* 타일이나 캐릭터를 `fillRect` 단색 네모로 대체 금지 (반드시 `tileset_clean` / `spritesheet_clean` PNG 프레임 사용).
* 엔진 로직을 UI 파일에 중복 작성하지 말고 반드시 `OtherHeroesEngine.dispatch()`를 호출해 상태를 갱신하십시오.
