---
name: retro-sound-synth
description: "외부 오디오 파일 없이 로컬(file://)에서 즉시 동작하는 Other Heroes 전용 Web Audio API 16-bit 레트로 판타지 SFX(12종 이상) 및 선택적 BGM 신시사이저 구현 스킬."
---

# Retro 16-bit Fantasy Web Audio Synthesizer Skill

## 1. Zero-CORS 원칙 & 초기화
* 외부 `.mp3` / `.wav` 파일을 절대 로드하지 않습니다. 모든 사운드는 브라우저 내장 `AudioContext` + Oscillator(`square`, `triangle`, `sawtooth`) + 노이즈 버퍼로 프로시저럴 합성합니다.
* 첫 사용자 제스처(클릭 또는 키 입력) 시 `AudioContext.resume()`을 자동 호출하고, 헤더에 **음소거(`toggleMute`) 버튼**을 제공합니다.
* Node.js 테스트 환경에서도 안전하게 로드되도록 `window.OtherHeroesAudio` UMD 모듈로 작성합니다.

---

## 2. 필수 구현 12종 이상 레트로 판타지 SFX 카탈로그
| 메서드 | 상황 | 신스 설계 가이드 |
| :--- | :--- | :--- |
| `playStep()` | 1칸 이동 | 짧은 저음 `triangle` 펄스(140→90Hz, 45ms) |
| `playAutoTick()` | 자동탐험 틱 | 가볍고 경쾌한 `square` 틱(520Hz, 25ms, 저볼륨) |
| `playBumpHit()` | 1:1 전투 타격 | 화이트 노이즈 타격음 + 하강 `sawtooth`(260→80Hz, 110ms) |
| `playShieldBlock()` | 보호막 피해 무효 | 금속성 고음 공명 2화음(`triangle` 880+1320Hz, 140ms) |
| `playHeroPower()` | 고유 영능 발동 | 상승 아르페지오 4음(`square` C5-E5-G5-C6, 220ms) |
| `playHeal()` | 체력 회복 / 샘 | 부드러운 `triangle` 3화음 상승(F4-A4-C5, 240ms) |
| `playRelicFound()` | 보물/전설 유물 획득 | 고전 RPG 4음 팡파르(G4-B4-D5-G5, 380ms) |
| `playWorldBroadcast()` | 실시간 세계 방송 | 짧은 트럼펫/전령 신호음 2음(`sawtooth` D5→A5, 200ms) |
| `playEncounterAlert()` | AI 라이벌 직접 조우 | 긴장감 있는 단조 2음 경보(`square` E5-Bb4, 210ms) |
| `playCityAlly()` | 도시국가 종주국 달성 | 장엄한 메이저 코드 화음(C4-E4-G4-C5, 420ms) |
| `playCityPlunder()` | 도시국가 약탈 & 현상금 | 묵직한 war-horn 저음 + 불협 경보(A2+Eb3, 350ms) |
| `playHeroDeath()` | 영구 탈락 장송 종소리 | 깊은 저음 종소리 + 단조 하강 3음(A3-F3-D3, 650ms) |
| `playChronicleTurn()` | 사후 연대기 이벤트 전개 | 부드러운 양피지/하프 틱(`triangle` 660Hz, 60ms) |
| `playVictoryFanfare()` | 플레이어 최종 승리 | 6음 16-bit 승전 팡파르 |
