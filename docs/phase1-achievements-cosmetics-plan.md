# Phase 1 (v1.5) 설계서 — 도전과제 & 위업 코스메틱 해금 시스템

> **대상 버전**: v1.5.0  
> **목표**: 반복 플레이 동기와 성취감을 높이는 영구 도전과제(Achievements) 및 순수 비주얼·사운드 코스메틱(스킨·이펙트·칭호·팡파르) 해금 시스템 설계

---

## 1. 핵심 설계 원칙

1. **성능 무관(Zero Pay-to-Win / Pure Cosmetic)**: 모든 해금 보상은 전투 수치(`ATK/HP/ARMOR`)나 승률에 일절 영향을 주지 않으며, 시각·청각·연대기 과시 요소만 제공한다.
2. **순수 엔진 격리 유지**: `src/engine.js`는 브라우저(`localStorage`, DOM)에 의존하지 않는 순수 결정론적 엔진으로 유지한다. 도전과제 판정은 신규 UMD 모듈 `src/achievements.js`가 `prevState` / `nextState` 스냅샷을 받아 평가하고 영속 저장한다.
3. **Zero-CORS 로컬 즉시 실행**: 외부 서버 없이 `localStorage`에 영구 저장하며, JSON 코드 복사/불러오기(백업) 기능을 함께 제공한다.
4. **기존 에셋 재활용 + 점진적 확장**: v1.5 1차에서는 Phaser 3 `tint`, 전용 발밑 오라 링, 타격 슬래시 VFX(`spritesheet_ext`), Web Audio 16-bit 멜로디 변주를 조합해 즉시 동작시키고, 추후 전용 스킨 스프라이트 시트(`spritesheet_skins.png`)를 꽂을 수 있는 슬롯 구조를 미리 열어둔다.

---

## 2. 도전과제(Achievements) 카탈로그 (총 20종)

### 2.1 난이도 정복 (3종)
| ID | 도전과제명 | 달성 조건 | 해금 보상 |
| :--- | :--- | :--- | :--- |
| `win_easy` | 아르카디아의 개척자 | `EASY` 이상 난이도로 첫 우승 | 칭호 **`[대륙의 개척자]`** |
| `win_normal` | 아르카디아의 패자 | `NORMAL` 이상 난이도로 우승 | 발밑 오라 **`황금 왕관 링`** |
| `win_hard` | 불멸의 정복왕 | `HARD` 난이도로 우승 | 타격 이펙트 **`황금 번개 슬래시`** + 칭호 **`[불멸의 정복왕]`** |

### 2.2 영웅별 우승 마스터리 (8종)
각 영웅으로 난이도 무관 1회 우승 시 해당 영웅 전용 **외형 스킨** 해금:
| ID | 영웅 | 해금 스킨명 | 시각 연출 (1차 구현) |
| :--- | :--- | :--- | :--- |
| `master_paladin` | 레온하르트 (성기사) | **황금 갑주 성기사** | 황금빛 하이라이트 틴트 + 성광 오라 링 |
| `master_berserker` | 카르간 (광전사) | **혈월 광전사** | 진홍빛 틴트 + 화염 불꽃 입자 |
| `master_rogue` | 닉스 (도적) | **심연 그림자 닉스** | 자수정 틴트 + 보라 그림자 잔상 |
| `master_archmage` | 이졸데 (대마도사) | **성운의 대현자** | 청백색 비전 틴트 + 별빛 오라 |
| `master_ranger` | 실반 (정찰가) | **백은빛 숲의 감시자** | 에메랄드 틴트 + 나뭇잎 바람 오라 |
| `master_diplomat` | 발렌틴 경 (외교관) | **제국 대재상** | 로얄 골드 틴트 + 백합 문장 오라 |
| `master_darkknight` | 벨리온 (암흑기사) | **망령 군주** | 칠흑/청록 틴트 + 영혼 불꽃 오라 |
| `master_alchemist` | 오르비스 (연금술사) | **현자의 돌 연금술사** | 호박색 틴트 + 황금 연성진 오라 |

### 2.3 위업 · 전투 · 외교 챌린지 (9종)
| ID | 도전과제명 | 달성 조건 | 해금 보상 |
| :--- | :--- | :--- | :--- |
| `feat_pentagon` | 오성신기의 주인 | 5대 도시 성물 파츠로 『오성신기 펜타곤』 합체 | 발밑 오라 **`오성 마법진`** |
| `feat_bahamut` | 용살자 | 『심연의 재앙룡 바하무트』 막타 토벌 | 타격 이펙트 **`용염 슬래시`** + 칭호 **`[용살자]`** |
| `feat_nosferatu` | 혈월을 베는 자 | 히든 보스 『진조 노스페라투』 토벌 | 타격 이펙트 **`혈월 참격`** + 칭호 **`[진조 토벌자]`** |
| `feat_peaceful_win` | 피 없는 대관식 | 도시 약탈 0회 · 현상금 0G 상태로 우승 | 승리 팡파르 **`왕실 오르간 팡파르`** + 칭호 **`[평화의 군주]`** |
| `feat_blood_bond` | 피로 맺은 전우 | 동맹·연합으로 공동의 적 처치해 호감도(`allyBonds`) 60 이상 달성 | 칭호 **`[신뢰의 맹주]`** |
| `feat_relic_hunter` | 고대 영물 수집가 | 한 판에서 고대 영물 3개 이상 동시 보유 | 발밑 오라 **`영물 공명 링`** |
| `feat_city_emperor` | 대륙의 종주 | 한 판에서 도시국가 3곳 이상 동시 종주국 달성 | 칭호 **`[만국의 종주]`** |
| `feat_survivor` | 역전의 명수 | HP 15% 이하 상태에서 라이벌 또는 보스 격파 | 타격 이펙트 **`불사조 섬광`** |
| `feat_chronicle` | 역사의 목격자 | 영구 탈락 후 사후 대륙 연대기 끝까지 감상 (첫 패배 위업) | 승리/엔딩 팡파르 **`고전 연대기 테마`** |

---

## 3. 데이터 스키마 & 모듈 구조

### 3.1 신규 파일: `src/achievements.js` (Zero-CORS UMD)
- 전역 노출: `window.OtherHeroesAchievements` / `module.exports`
- 저장 키: `localStorage['other_heroes_meta_v1']`
- 저장 스키마:
```json
{
  "version": 1,
  "unlocked": {
    "win_easy": { "unlockedAt": "2026-12-27T04:35:00Z", "seed": 20260707, "heroId": "paladin" }
  },
  "stats": {
    "gamesPlayed": 0,
    "wins": 0,
    "bahamutKills": 0,
    "nosferatuKills": 0,
    "pentagonsForged": 0
  },
  "equipped": {
    "skinsByHero": { "paladin": "default" },
    "footAura": "default",
    "hitVfx": "default",
    "title": "none",
    "fanfare": "default"
  }
}
```

### 3.2 이벤트 평가 훅 (`evaluateProgress(prevState, nextState)`)
- **인게임 실시간 평가**: `src/ui.js`의 `dispatchAction()` 직후 호출 → `feat_pentagon`, `feat_bahamut`, `feat_nosferatu`, `feat_blood_bond`, `feat_relic_hunter`, `feat_city_emperor`, `feat_survivor` 등을 즉시 감지하고 **도전과제 해금 토스트 배너** 출력.
- **엔딩 정산 평가**: `VICTORY` 또는 `POST_MORTEM_COMPLETE` 진입 시 호출 → `win_easy/normal/hard`, `master_*`, `feat_peaceful_win`, `feat_chronicle` 판정 후 엔딩 모달에 **"신규 해금 위업"** 카드 표시.

---

## 4. UI / Scene / Audio 연동 설계

1. **`index.html` & `src/ui.js`**:
   - 상단 헤더 또는 영웅 선택 모달에 **`🏆 위업·코스메틱`** 버튼 추가 → 전용 모달(`#achievements-modal`) 오픈.
   - 모달 내부 2개 탭:
     - **도전과제 탭**: 진행률 바(`달성 4 / 20`), 카테고리 필터(난이도 / 영웅 / 위업), 잠금/해금 카드 목록.
     - **코스메틱 장착 탭**: 영웅별 스킨, 발밑 오라, 타격 이펙트, 칭호, 팡파르 선택 및 즉시 미리보기 + 백업 JSON 내보내기/불러오기.
   - 영웅 이름 표기(`#player-fullname`, 연대기 엔딩 카드)에 장착된 **칭호** 반영.
2. **`src/scene.js`**:
   - `syncUnits()`에서 플레이어 영웅 렌더링 시 `OtherHeroesAchievements.getEquippedCosmetics(player.classId)`를 조회해:
     - 스킨 틴트/보조 오라 적용
     - `playerFootRing` 색상·스타일 변경
   - `playCombatSequence()`에서 플레이어 타격 시 장착된 `hitVfx` 색상/프레임 적용.
3. **`src/audio.js`**:
   - `playAchievementUnlock()` (16-bit 업적 해금 아르페지오 SFX) 추가.
   - `playVictoryFanfare(variant)`에 `왕실 오르간`, `고전 연대기` 변주 멜로디 추가.

---

## 5. 구현 단계 (실행 계획)

1. **Step 1 — 코어 모듈 (`src/achievements.js`)**: 20종 도전과제 정의, `localStorage` 안전 읽기/쓰기(프라이빗 브라우징 예외 처리), `evaluateProgress()` 순수 판정 로직 + 단위 테스트.
2. **Step 2 — 오디오 & 씬 연출 (`src/audio.js`, `src/scene.js`)**: 업적 해금 SFX, 팡파르 변주, 플레이어 스킨·발밑 오라·타격 VFX 반영.
3. **Step 3 — UI 모달 & 토스트 (`index.html`, `style.css`, `src/ui.js`)**: 위업·코스메틱 모달, 인게임 해금 토스트, 엔딩 모달 신규 해금 요약, 칭호 표시.
4. **Step 4 — 검증**: `node --check`, `src/achievements.js` 단위 테스트, 로컬 `file://` 실행 및 Zero-CORS 확인.
