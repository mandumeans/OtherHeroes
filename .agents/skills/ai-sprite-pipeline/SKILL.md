---
name: ai-sprite-pipeline
description: "Nano Banana(image-generator) AI 이미지 생성과 정사각 16-bit 타일셋 정규화, 외곽선 보존형 BFS Flood-Fill 스프라이트 투명화, Zero-CORS PNG 번들링을 수행하는 Other Heroes 그래픽 파이프라인 스킬."
---

# Nano Banana 16-bit Retro Tilemap & Sprite Pipeline Skill

> **[절대 원칙: 코드 내 도형 하드코딩 금지]**  
> 자바스크립트 코드 안에서 `ctx.fillRect()` 사각형이나 텍스트 문자로 타일·영웅·도시국가·몬스터를 대충 그리는 행위를 절대 금지합니다. 모든 그래픽은 반드시 아래 4단계 AI PNG 파이프라인으로 제작합니다.

---

## Step 1: `image-generator` (Nano Banana)로 16-bit 레트로 원본 시트 2종 생성

1. **정사각 4×4 대륙 타일셋 시트 (`assets/tileset_raw.png`)**:
   * 프롬프트 가이드:
     `"Strict 4x4 grid 16-bit retro top-down RPG square terrain tileset in classic Civilization II / GBA Fire Emblem / SNES pixel art style, crisp pixel outlines, rich fantasy palette, NO text, NO labels, NO borders between tiles. Row 1: Lush green plains grass, Dense emerald pine forest, Rugged snow-capped mountain range, Scorched volcanic wasteland. Row 2: Deep blue ocean/river water with waves, Ancient stone ruins pavement, Golden treasure shrine ruins, Glowing turquoise healing spring. Row 3: Military fortress city-state castle, Coastal trade city-state harbor, Arcane wizard tower city-state, Golden temple faith city-state. Row 4: Industrial forge city-state with anvil smoke, Red-tent bandit camp, Dark skull ancient boss dungeon entrance, Burning plundered ruined city."`
2. **정사각 4×4 영웅·라이벌·몬스터·유물 스프라이트 시트 (`assets/spritesheet_raw.png`)**:
   * 프롬프트 가이드:
     `"Strict 4x4 grid 16-bit retro RPG pixel art character & icon sprite sheet on PURE SOLID WHITE background (#FFFFFF), bold dark pixel outlines, classic GBA Fire Emblem / SNES chibi top-down style, NO text, NO captions, NO shadows on ground. Row 1: Silver Paladin knight with shield, Fierce red-horned Berserker with axe, Cloaked shadow Rogue with daggers, Blue-robed Archmage with staff. Row 2: Green-hooded Ranger with bow, Noble Diplomat lord with scroll and cape, Purple-armored Dark Knight with greatsword, Goggled Alchemist with glowing flask. Row 3: Goblin bandit warrior, Armored Orc warlord, City-state halberd guard captain, Fearsome red Ancient Dragon boss. Row 4: Glowing golden Crown relic, Radiant legendary Sword relic, Skull bounty flag marker, Overflowing leather treasure loot bag."`

---

## Step 2: 타일셋 정규화 & 외곽선 보존형 BFS Flood-Fill 투명화

### 2-1. 타일셋 (`assets/tileset_clean.png`: `256×256`, `64×64` × 16프레임)
* 지형 타일은 투명 배경이 아닌 **빈틈없이 채워지는 정사각 타일**입니다.
* 원본 4×4 시트를 16등분한 뒤, 각 셀 외곽의 미세한 여백/구분선(약 4~6% 인셋)을 크롭하고 `NearestNeighbor` 보간으로 `64×64` 정사각 셀에 빈틈없이 채워 `256×256` PNG로 저장합니다.

### 2-2. 캐릭터·몬스터·유물 스프라이트 시트 (`assets/spritesheet_clean.png`: `384×384`, `96×96` × 16프레임)
* 단순 흰색 치환 금지(성기사 흰 망토, 갑옷 하이라이트, 눈동자가 구멍 뚫림).
* 반드시 **PowerShell (.NET `System.Drawing`) 또는 Node 스크립트**로 아래 3단계 정제 파이프라인을 수행합니다:
  1. **셀 테두리 BFS Flood-Fill**: 각 셀의 네 테두리(Border) 픽셀에서 시작하는 4방향 BFS 큐로 `R >= 215 && G >= 215 && B >= 215`인 **외부 배경만** `Alpha = 0`으로 제거.
  2. **Connected-Component 노이즈/캡션 제거**: 8방향 연결 요소 탐색으로 250px 미만의 작은 고립 픽셀 섬(혹시 생성된 영문 글자·점 노이즈)을 모두 `Alpha = 0` 제거.
  3. **바운딩 박스 정규화**: 남은 본체 스프라이트의 바운딩 박스를 구해 `96×96` 투명 셀의 하단 중앙에 `NearestNeighbor`로 배치하여 `384×384` PNG 저장.

---

## Step 3: Zero-CORS PNG 아틀라스 번들링 (`src/assets-bundle.js`)
로컬 더블클릭(`file://`) 시 CORS 차단 없이 즉시 로드되도록 두 PNG 바이너리의 매직 헤더(`89 50 4E 47`)와 IHDR 해상도를 검증한 뒤 Base64 Data-URI로 패킹합니다:

```javascript
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SnowmanAssetBundle = factory();
})(typeof self !== 'undefined' ? self : this, function() {
  return {
    TILESET_CONFIG: { frameWidth: 64, frameHeight: 64, columns: 4, rows: 4 },
    SPRITE_CONFIG: { frameWidth: 96, frameHeight: 96, columns: 4, rows: 4 },
    PNG_TEXTURES: {
      tileset_clean: { width: 256, height: 256, dataUri: "data:image/png;base64,..." },
      spritesheet_clean: { width: 384, height: 384, dataUri: "data:image/png;base64,..." }
    }
  };
});
```

---

## Step 4: Phaser 3 `BootScene` 등록 표준
```javascript
const tileImg = new Image();
tileImg.onload = () => {
  scene.textures.addSpriteSheet('tileset_clean', tileImg, { frameWidth: 64, frameHeight: 64 });
  const spriteImg = new Image();
  spriteImg.onload = () => {
    scene.textures.addSpriteSheet('spritesheet_clean', spriteImg, { frameWidth: 96, frameHeight: 96 });
    scene.scene.start('WorldScene');
  };
  spriteImg.src = window.SnowmanAssetBundle.PNG_TEXTURES.spritesheet_clean.dataUri;
};
tileImg.src = window.SnowmanAssetBundle.PNG_TEXTURES.tileset_clean.dataUri;
```
