#Requires -Version 5.1
<#
.SYNOPSIS
  Other Heroes (그 외의 영웅들) — 16-bit AI Tilemap & Sprite Pipeline Processor
  1. Normalizes assets/tileset_raw.png -> assets/tileset_clean.png (256x256, 64x64 x 16, 5% inset crop, NearestNeighbor, Alpha=255)
  2. Cleans assets/spritesheet_raw.png -> assets/spritesheet_clean.png (384x384, 96x96 x 16, Border BFS Flood-Fill + 8-way CC filter + Bottom-Center NearestNeighbor)
  3. Packs both verified PNG binaries into Zero-CORS UMD bundle src/assets-bundle.js (window.SnowmanAssetBundle / module.exports)
#>

$ErrorActionPreference = "Stop"
$rootDir = Split-Path -Parent $PSScriptRoot
$assetsDir = Join-Path $rootDir "assets"
$srcDir = Join-Path $rootDir "src"

$tilesetRawPath = Join-Path $assetsDir "tileset_raw.png"
$spritesheetRawPath = Join-Path $assetsDir "spritesheet_raw.png"
$spritesheetExtRawPath = Join-Path $assetsDir "spritesheet_ext_raw.png"
$tilesetCleanPath = Join-Path $assetsDir "tileset_clean.png"
$spritesheetCleanPath = Join-Path $assetsDir "spritesheet_clean.png"
$spritesheetExtCleanPath = Join-Path $assetsDir "spritesheet_ext_clean.png"
$bundleOutPath = Join-Path $srcDir "assets-bundle.js"

$csharp = @"
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public class PixelPipeline {
    public static void BuildTilesetClean(string inPath, string outPath) {
        using (Bitmap src = new Bitmap(inPath)) {
            int W = src.Width, H = src.Height;
            BitmapData sbd = src.LockBits(new Rectangle(0, 0, W, H), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
            byte[] sbuf = new byte[W * H * 4];
            Marshal.Copy(sbd.Scan0, sbuf, 0, sbuf.Length);
            src.UnlockBits(sbd);

            int outSize = 256;
            int tileSize = 64;
            byte[] dbuf = new byte[outSize * outSize * 4];

            int cellW = W / 4;
            int cellH = H / 4;
            // ~5.1% inset crop on each side to eliminate any cell edge seams
            int insetX = (int)Math.Round(cellW * 0.052);
            int insetY = (int)Math.Round(cellH * 0.052);
            int cropW = cellW - insetX * 2;
            int cropH = cellH - insetY * 2;

            for (int r = 0; r < 4; r++) {
                for (int c = 0; c < 4; c++) {
                    int sx0 = c * cellW + insetX;
                    int sy0 = r * cellH + insetY;
                    int dx0 = c * tileSize;
                    int dy0 = r * tileSize;

                    for (int py = 0; py < tileSize; py++) {
                        int sy = sy0 + (int)((py + 0.5) * cropH / (double)tileSize);
                        if (sy >= sy0 + cropH) sy = sy0 + cropH - 1;
                        for (int px = 0; px < tileSize; px++) {
                            int sx = sx0 + (int)((px + 0.5) * cropW / (double)tileSize);
                            if (sx >= sx0 + cropW) sx = sx0 + cropW - 1;

                            int soff = (sy * W + sx) * 4;
                            int doff = ((dy0 + py) * outSize + (dx0 + px)) * 4;
                            dbuf[doff]     = sbuf[soff];     // B
                            dbuf[doff + 1] = sbuf[soff + 1]; // G
                            dbuf[doff + 2] = sbuf[soff + 2]; // R
                            dbuf[doff + 3] = 255;            // Strict opaque Alpha = 255
                        }
                    }
                }
            }

            using (Bitmap dst = new Bitmap(outSize, outSize, PixelFormat.Format32bppArgb)) {
                BitmapData dbd = dst.LockBits(new Rectangle(0, 0, outSize, outSize), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
                Marshal.Copy(dbuf, 0, dbd.Scan0, dbuf.Length);
                dst.UnlockBits(dbd);
                dst.Save(outPath, ImageFormat.Png);
            }
        }
    }

    public static double[] BuildSpritesheetClean(string inPath, string outPath) {
        double[] cellDensities = new double[16];
        using (Bitmap src = new Bitmap(inPath)) {
            int W = src.Width, H = src.Height;
            BitmapData sbd = src.LockBits(new Rectangle(0, 0, W, H), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
            byte[] sbuf = new byte[W * H * 4];
            Marshal.Copy(sbd.Scan0, sbuf, 0, sbuf.Length);
            src.UnlockBits(sbd);

            int outSize = 384;
            int frameSize = 96;
            byte[] dbuf = new byte[outSize * outSize * 4]; // initialized to 0 (RGBA 0,0,0,0)

            int cellW = W / 4;
            int cellH = H / 4;
            int inset = 3; // Trims outer 2px grid lines cleanly while preserving 100% of sprite bodies
            int cw = cellW - inset * 2;
            int ch = cellH - inset * 2;
            int[] dx4 = { 1, -1, 0, 0 };
            int[] dy4 = { 0, 0, 1, -1 };

            for (int r = 0; r < 4; r++) {
                for (int c = 0; c < 4; c++) {
                    int idx = r * 4 + c;
                    int x0 = c * cellW + inset;
                    int y0 = r * cellH + inset;

                    bool[,] bg = new bool[cw, ch];
                    Queue<int> q = new Queue<int>();

                    Func<int, int, bool> isBrightBg = (lx, ly) => {
                        int off = ((y0 + ly) * W + (x0 + lx)) * 4;
                        byte b = sbuf[off], g = sbuf[off + 1], rv = sbuf[off + 2];
                        return rv >= 215 && g >= 215 && b >= 215;
                    };

                    // 1. Seed 4-directional BFS from all 4 cell borders
                    for (int x = 0; x < cw; x++) {
                        if (isBrightBg(x, 0)) { bg[x, 0] = true; q.Enqueue(x); }
                        if (isBrightBg(x, ch - 1)) { bg[x, ch - 1] = true; q.Enqueue((ch - 1) * cw + x); }
                    }
                    for (int y = 1; y < ch - 1; y++) {
                        if (isBrightBg(0, y)) { bg[0, y] = true; q.Enqueue(y * cw); }
                        if (isBrightBg(cw - 1, y)) { bg[cw - 1, y] = true; q.Enqueue(y * cw + (cw - 1)); }
                    }

                    while (q.Count > 0) {
                        int cur = q.Dequeue();
                        int cx = cur % cw, cy = cur / cw;
                        for (int d = 0; d < 4; d++) {
                            int nx = cx + dx4[d], ny = cy + dy4[d];
                            if (nx >= 0 && nx < cw && ny >= 0 && ny < ch && !bg[nx, ny] && isBrightBg(nx, ny)) {
                                bg[nx, ny] = true;
                                q.Enqueue(ny * cw + nx);
                            }
                        }
                    }

                    // 2. Clear enclosed pure-white background cutouts surrounded by dark pixel outlines
                    //    (Preserves white beards, silver-blue armor highlights, white lab coats, crown sparkles, sword core, and skulls)
                    Func<int, int, bool> isHoleFillable = (lx, ly) => {
                        int off = ((y0 + ly) * W + (x0 + lx)) * 4;
                        byte b = sbuf[off], g = sbuf[off + 1], rv = sbuf[off + 2];
                        int mx = Math.Max(rv, Math.Max(g, b)), mn = Math.Min(rv, Math.Min(g, b));
                        return mn >= 205 && (mx - mn) <= 18;
                    };

                    bool[,] hvis = new bool[cw, ch];
                    for (int y = 0; y < ch; y++) {
                        for (int x = 0; x < cw; x++) {
                            int off0 = ((y0 + y) * W + (x0 + x)) * 4;
                            if (!bg[x, y] && !hvis[x, y] && sbuf[off0] >= 248 && sbuf[off0 + 1] >= 248 && sbuf[off0 + 2] >= 248) {
                                List<int> holePixels = new List<int>();
                                Queue<int> hq = new Queue<int>();
                                hvis[x, y] = true;
                                hq.Enqueue(y * cw + x);
                                int darkOutlineEdges = 0, spriteColorEdges = 0;

                                while (hq.Count > 0) {
                                    int cur = hq.Dequeue();
                                    holePixels.Add(cur);
                                    int cx = cur % cw, cy = cur / cw;
                                    for (int d = 0; d < 4; d++) {
                                        int nx = cx + dx4[d], ny = cy + dy4[d];
                                        if (nx >= 0 && nx < cw && ny >= 0 && ny < ch && !bg[nx, ny]) {
                                            if (isHoleFillable(nx, ny)) {
                                                if (!hvis[nx, ny]) {
                                                    hvis[nx, ny] = true;
                                                    hq.Enqueue(ny * cw + nx);
                                                }
                                            } else {
                                                // Step up to 2px further in direction d across neutral grey anti-aliasing to read true contour color
                                                int sx = nx, sy = ny;
                                                for (int step = 0; step < 2; step++) {
                                                    int toff = ((y0 + sy) * W + (x0 + sx)) * 4;
                                                    int tmx = Math.Max(sbuf[toff + 2], Math.Max(sbuf[toff + 1], sbuf[toff]));
                                                    int tmn = Math.Min(sbuf[toff + 2], Math.Min(sbuf[toff + 1], sbuf[toff]));
                                                    int tlum = (sbuf[toff] + sbuf[toff + 1] + sbuf[toff + 2]) / 3;
                                                    if (tlum >= 95 && (tmx - tmn) <= 20) {
                                                        int nnx = sx + dx4[d], nny = sy + dy4[d];
                                                        if (nnx >= 0 && nnx < cw && nny >= 0 && nny < ch) { sx = nnx; sy = nny; }
                                                    } else break;
                                                }
                                                int noff = ((y0 + sy) * W + (x0 + sx)) * 4;
                                                int lum = (sbuf[noff] + sbuf[noff + 1] + sbuf[noff + 2]) / 3;
                                                if (lum < 95) darkOutlineEdges++; else spriteColorEdges++;
                                            }
                                        }
                                    }
                                }
                                double darkRatio = darkOutlineEdges * 100.0 / Math.Max(1, darkOutlineEdges + spriteColorEdges);
                                if (holePixels.Count >= 45 && darkRatio >= 82.0) {
                                    foreach (int hp in holePixels) {
                                        bg[hp % cw, hp / cw] = true;
                                    }
                                }
                            }
                        }
                    }

                    // 3. 1px exterior anti-alias fringe trim directly bordering transparent background
                    List<int> fringe = new List<int>();
                    for (int y = 0; y < ch; y++) {
                        for (int x = 0; x < cw; x++) {
                            if (!bg[x, y]) {
                                bool touchesBg = false;
                                for (int d = 0; d < 4; d++) {
                                    int nx = x + dx4[d], ny = y + dy4[d];
                                    if (nx < 0 || nx >= cw || ny < 0 || ny >= ch || bg[nx, ny]) { touchesBg = true; break; }
                                }
                                if (touchesBg) {
                                    int off = ((y0 + y) * W + (x0 + x)) * 4;
                                    byte b = sbuf[off], g = sbuf[off + 1], rv = sbuf[off + 2];
                                    int mx = Math.Max(rv, Math.Max(g, b)), mn = Math.Min(rv, Math.Min(g, b));
                                    if (mn >= 195 && (mx - mn) <= 22) fringe.Add(y * cw + x);
                                }
                            }
                        }
                    }
                    foreach (int fp in fringe) bg[fp % cw, fp / cw] = true;

                    // 4. 8-Directional Connected-Component Noise Removal (< 250px isolated islands removed)
                    bool[,] vis = new bool[cw, ch];
                    for (int y = 0; y < ch; y++) {
                        for (int x = 0; x < cw; x++) {
                            if (!bg[x, y] && !vis[x, y]) {
                                List<int> comp = new List<int>();
                                Queue<int> cq = new Queue<int>();
                                vis[x, y] = true;
                                cq.Enqueue(y * cw + x);
                                while (cq.Count > 0) {
                                    int cur = cq.Dequeue();
                                    comp.Add(cur);
                                    int cx = cur % cw, cy = cur / cw;
                                    for (int dy = -1; dy <= 1; dy++) {
                                        for (int dx = -1; dx <= 1; dx++) {
                                            if (dx == 0 && dy == 0) continue;
                                            int nx = cx + dx, ny = cy + dy;
                                            if (nx >= 0 && nx < cw && ny >= 0 && ny < ch && !bg[nx, ny] && !vis[nx, ny]) {
                                                vis[nx, ny] = true;
                                                cq.Enqueue(ny * cw + nx);
                                            }
                                        }
                                    }
                                }
                                if (comp.Count < 250) {
                                    foreach (int p in comp) bg[p % cw, p / cw] = true;
                                }
                            }
                        }
                    }

                    // 5. Tight Bounding Box & Bottom-Center Nearest-Neighbor Normalization into 96x96 cell
                    int minX = cw, maxX = -1, minY = ch, maxY = -1;
                    for (int y = 0; y < ch; y++) {
                        for (int x = 0; x < cw; x++) {
                            if (!bg[x, y]) {
                                if (x < minX) minX = x;
                                if (x > maxX) maxX = x;
                                if (y < minY) minY = y;
                                if (y > maxY) maxY = y;
                            }
                        }
                    }

                    if (maxX >= minX && maxY >= minY) {
                        int bw = maxX - minX + 1;
                        int bh = maxY - minY + 1;
                        int maxBox = 84; // 6px safe margin on all sides inside 96x96 cell
                        double scale = Math.Min(maxBox / (double)bw, maxBox / (double)bh);
                        int dstW = Math.Max(1, (int)Math.Round(bw * scale));
                        int dstH = Math.Max(1, (int)Math.Round(bh * scale));

                        int cellOriginX = c * frameSize;
                        int cellOriginY = r * frameSize;
                        int dstX0 = cellOriginX + (frameSize - dstW) / 2;
                        int bottomPad = 6;
                        int dstY0 = cellOriginY + (frameSize - bottomPad - dstH);

                        int opaqueCount = 0;
                        for (int py = 0; py < dstH; py++) {
                            int sy = minY + (int)((py + 0.5) * bh / (double)dstH);
                            if (sy > maxY) sy = maxY;
                            for (int px = 0; px < dstW; px++) {
                                int sx = minX + (int)((px + 0.5) * bw / (double)dstW);
                                if (sx > maxX) sx = maxX;
                                if (!bg[sx, sy]) {
                                    int soff = ((y0 + sy) * W + (x0 + sx)) * 4;
                                    int doff = ((dstY0 + py) * outSize + (dstX0 + px)) * 4;
                                    dbuf[doff]     = sbuf[soff];     // B
                                    dbuf[doff + 1] = sbuf[soff + 1]; // G
                                    dbuf[doff + 2] = sbuf[soff + 2]; // R
                                    dbuf[doff + 3] = 255;            // Crisp binary Alpha = 255
                                    opaqueCount++;
                                }
                            }
                        }
                        cellDensities[idx] = opaqueCount * 100.0 / (frameSize * frameSize);
                    }
                }
            }

            using (Bitmap dst = new Bitmap(outSize, outSize, PixelFormat.Format32bppArgb)) {
                BitmapData dbd = dst.LockBits(new Rectangle(0, 0, outSize, outSize), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
                Marshal.Copy(dbuf, 0, dbd.Scan0, dbuf.Length);
                dst.UnlockBits(dbd);
                dst.Save(outPath, ImageFormat.Png);
            }
        }
        return cellDensities;
    }

    public static void VerifyPngHeaderAndIhdr(string path, int expectedW, int expectedH) {
        byte[] bytes = File.ReadAllBytes(path);
        byte[] magic = { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A };
        for (int i = 0; i < 8; i++) {
            if (bytes[i] != magic[i]) throw new Exception("Invalid PNG magic byte at " + i + " in " + path);
        }
        int w = (bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19];
        int h = (bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23];
        if (w != expectedW || h != expectedH) {
            throw new Exception(string.Format("IHDR mismatch in {0}: got {1}x{2}, expected {3}x{4}", path, w, h, expectedW, expectedH));
        }
    }
}
"@

Add-Type -TypeDefinition $csharp -ReferencedAssemblies System.Drawing

Write-Host "[1/3] Normalizing tileset_clean.png (256x256, 64x64 x 16)..."
[PixelPipeline]::BuildTilesetClean($tilesetRawPath, $tilesetCleanPath)
[PixelPipeline]::VerifyPngHeaderAndIhdr($tilesetCleanPath, 256, 256)

Write-Host "[2/3] Cleaning spritesheet_clean.png (384x384, 96x96 x 16)..."
$densities = [PixelPipeline]::BuildSpritesheetClean($spritesheetRawPath, $spritesheetCleanPath)
[PixelPipeline]::VerifyPngHeaderAndIhdr($spritesheetCleanPath, 384, 384)

for ($i = 0; $i -lt 16; $i++) {
    $d = [Math]::Round($densities[$i], 2)
    Write-Host ("  Sprite Frame [{0,2}] Opaque Density: {1,5:F2}%" -f $i, $d)
    if ($d -lt 8.0 -or $d -gt 85.0) {
        throw "Sprite frame $i density $d% out of required [8%, 85%] range!"
    }
}

Write-Host "[2b/4] Cleaning spritesheet_ext_clean.png (384x384, 96x96 x 16)..."
$extB64 = ""
if (Test-Path $spritesheetExtRawPath) {
    $extDensities = [PixelPipeline]::BuildSpritesheetClean($spritesheetExtRawPath, $spritesheetExtCleanPath)
    [PixelPipeline]::VerifyPngHeaderAndIhdr($spritesheetExtCleanPath, 384, 384)
    for ($i = 0; $i -lt 16; $i++) {
        $ed = [Math]::Round($extDensities[$i], 2)
        Write-Host ("  Ext Sprite Frame [{0,2}] Opaque Density: {1,5:F2}%" -f $i, $ed)
        if ($ed -lt 5.0 -or $ed -gt 90.0) {
            throw "Ext sprite frame $i density $ed% out of required [5%, 90%] range!"
        }
    }
    $extB64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($spritesheetExtCleanPath))
}

Write-Host "[3/3] Packing Zero-CORS UMD bundle src/assets-bundle.js..."
$tileB64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($tilesetCleanPath))
$spriteB64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($spritesheetCleanPath))
$extEntryJs = ""
if ($extB64 -ne "") {
    $extEntryJs = ",`n      spritesheet_ext_clean: { width: 384, height: 384, dataUri: `"data:image/png;base64,$extB64`" }"
}

$bundleJs = @"
/**
 * Other Heroes (그 외의 영웅들) — Zero-CORS 16-Bit PNG Atlas Bundle (src/assets-bundle.js)
 * Generated via Nano Banana AI Sprite Pipeline (tools/build-assets.ps1).
 * Compatible with file:// Browser (window.SnowmanAssetBundle) and Node.js (module.exports).
 */
(function(root, factory) {
  var bundle = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = bundle;
  }
  if (root) {
    root.SnowmanAssetBundle = bundle;
  }
  if (typeof window !== 'undefined') {
    window.SnowmanAssetBundle = bundle;
  }
})(typeof self !== 'undefined' ? self : this, function() {
  'use strict';
  return {
    TILESET_CONFIG: { frameWidth: 64, frameHeight: 64, columns: 4, rows: 4 },
    SPRITE_CONFIG: { frameWidth: 96, frameHeight: 96, columns: 4, rows: 4 },
    SPRITE_EXT_CONFIG: { frameWidth: 96, frameHeight: 96, columns: 4, rows: 4 },
    PNG_TEXTURES: {
      tileset_clean: { width: 256, height: 256, dataUri: "data:image/png;base64,$tileB64" },
      spritesheet_clean: { width: 384, height: 384, dataUri: "data:image/png;base64,$spriteB64" }$extEntryJs
    }
  };
});
"@

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($bundleOutPath, $bundleJs, $utf8NoBom)
Write-Host "Successfully generated tileset_clean.png, spritesheet_clean.png, and src/assets-bundle.js!"
