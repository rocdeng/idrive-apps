'use strict';

// 从 CarLife 百度地图分屏导航卡片底部及巡航模式地图左上角提取车道图标（支持 1088×480 BT.601 图集及 RGB/RGBA）。
// 输出格式与 hud_navigation.js 的 lanes 数组完全一致：
// [{ directions: [...], kind: null, recommended: bool, follow: [...], leftBoundary: null }]

function makeLumaReader(pixels, width, height, channels) {
    if (channels === 0) {
        return function(x, y) {
            return pixels[y * width + x];
        };
    }
    return function(x, y) {
        var p = (y * width + x) * channels;
        return Math.round(0.299 * pixels[p] + 0.587 * pixels[p + 1] + 0.114 * pixels[p + 2]);
    };
}

function classifyLaneBlob(lumaAt, colBg, rx0, bx0, bx1, by0, by1) {
    var bh = by1 - by0 + 1;
    function delta(x, y) { return lumaAt(x, y) - colBg[x - rx0]; }
    var dimT = 36;
    var brightT = 120;

    // 1. 找下半段竖直主杆所在的列中心 sx（取与最高命中接近的最宽连续主杆中点，避免宽杆偏到内侧边缘）
    var lowerY0 = by0 + Math.floor(bh * 0.52);
    var lowerRows = by1 - lowerY0 + 1;
    var bw = bx1 - bx0 + 1;
    var colHits = new Int32Array(bw);
    var bestCount = 0;
    for (var x = bx0; x <= bx1; x++) {
        var cnt = 0;
        for (var y = lowerY0; y <= by1; y++) {
            if (delta(x, y) >= dimT) cnt++;
        }
        colHits[x - bx0] = cnt;
        if (cnt > bestCount) bestCount = cnt;
    }
    if (bestCount < Math.max(4, Math.floor(lowerRows * 0.45))) return null;
    var midX = (bx0 + bx1) / 2;
    var stemThresh = Math.max(1, bestCount - Math.max(1, Math.floor(lowerRows * 0.12)));
    var bestStemCx = -1, bestStemW = 0;
    var runStart = -1;
    for (var i = 0; i <= bw; i++) {
        if (i < bw && colHits[i] >= stemThresh) {
            if (runStart < 0) runStart = i;
        } else if (runStart >= 0) {
            var rw = i - runStart;
            var rcx = bx0 + (runStart + i - 1) / 2;
            if (rw > bestStemW || (rw === bestStemW && Math.abs(rcx - midX) < Math.abs(bestStemCx - midX))) {
                bestStemW = rw;
                bestStemCx = rcx;
            }
            runStart = -1;
        }
    }
    if (bestStemCx < 0) return null;
    var sx = Math.round(bestStemCx);

    // 2. 分别统计直行箭头头部、右侧分支、左侧/掉头分支的任意像素与高亮像素
    var wingR = Math.max(3, Math.round(bh * 0.16));
    var tipY1 = by0 + Math.floor(bh * 0.36);
    var topTipAny = 0, topTipBright = 0;
    var topApexAny = 0;
    var apexY1 = by0 + Math.max(1, Math.floor(bh * 0.08));
    var apexR = Math.max(2, Math.round(bh * 0.06));
    for (var ty = by0; ty <= tipY1; ty++) {
        for (var tx = Math.max(bx0, sx - wingR); tx <= Math.min(bx1, sx + wingR); tx++) {
            var v = delta(tx, ty);
            if (v >= dimT) {
                topTipAny++;
                if (v >= brightT) topTipBright++;
                if (ty <= apexY1 && Math.abs(tx - sx) <= apexR) topApexAny++;
            }
        }
    }
    var hasStraight = topApexAny >= 2 && topTipAny >= Math.max(12, Math.round(bh * bh * 0.025));

    // 右侧分支（x >= sx + sideOff）
    var sideOff = Math.max(4, Math.round(bh * 0.14));
    var branchY0 = by0 + Math.floor(bh * 0.18);
    var branchY1 = by1 - Math.floor(bh * 0.10);
    var rightAny = 0, rightBright = 0;
    for (var ry = branchY0; ry <= branchY1; ry++) {
        for (var rx = sx + sideOff; rx <= bx1; rx++) {
            var rv = delta(rx, ry);
            if (rv >= dimT) {
                rightAny++;
                if (rv >= brightT) rightBright++;
            }
        }
    }
    var minBranchPx = Math.max(10, Math.round(bh * bh * 0.02));
    var hasRight = rightAny >= minBranchPx;

    // 左侧分支 / 掉头分支（x <= sx - sideOff）
    var leftAny = 0, leftBright = 0, leftUpperAny = 0, leftLowerAny = 0;
    var leftMinY = by1 + 1, leftMaxY = by0 - 1;
    var uturnUpperY1 = by0 + Math.floor(bh * 0.48);
    var uturnLowerY0 = by0 + Math.floor(bh * 0.65);
    for (var ly = branchY0; ly <= branchY1; ly++) {
        for (var lx = bx0; lx <= sx - sideOff; lx++) {
            var lv = delta(lx, ly);
            if (lv >= dimT) {
                leftAny++;
                if (lv >= brightT) leftBright++;
                if (ly < leftMinY) leftMinY = ly;
                if (ly > leftMaxY) leftMaxY = ly;
                if (ly <= uturnUpperY1) leftUpperAny++;
                if (ly >= uturnLowerY0) leftLowerAny++;
            }
        }
    }
    var hasLeftOrUturn = leftAny >= minBranchPx;
    var hasUturn = false, hasLeft = false;
    if (hasLeftOrUturn) {
        // 掉头箭头与左转箭头的关键区别：
        // 1) 掉头从上半拱起并垂直到下半区，左侧纵向跨度明显（>= 48% 高度），且上下半区都有像素；
        // 2) 掉头在左侧纵向中点附近与主杆之间是中空的（拱顶在上方），而左转（含低位左转+直行）
        //    在左侧纵向中点必然有一条水平杆横穿 gapX 连向主杆。
        var leftSpan = leftMaxY >= leftMinY ? (leftMaxY - leftMinY + 1) : 0;
        var midLeftY = Math.round((leftMinY + leftMaxY) / 2);
        var gapX = sx - Math.max(3, Math.round(bh * 0.13));
        var midShaftHits = 0, gapEmpty = 0, gapTotal = 0;
        if (gapX > bx0) {
            for (var sy = Math.max(by0, midLeftY - 2); sy <= Math.min(by1, midLeftY + 2); sy++) {
                if (delta(gapX, sy) >= dimT) midShaftHits++;
            }
            for (var gy = by0 + Math.floor(bh * 0.48); gy <= by1 - 2; gy++) {
                gapTotal++;
                if (delta(gapX, gy) < dimT) gapEmpty++;
            }
        }
        var isPureUturn = leftSpan >= Math.round(bh * 0.48) &&
            leftUpperAny >= 3 &&
            leftLowerAny >= Math.max(6, Math.round(leftAny * 0.25)) &&
            midShaftHits <= 1 &&
            gapTotal > 0 && gapEmpty >= gapTotal * 0.75;
        // 百度“左转+掉头”组合图标：上半段有左转横杆/箭翼，下半段另起一条掉头弧并垂直到最底，
        // 中部仍有连向主杆的弧顶，但下半段 gapX 处保持中空。
        var comboGapEmpty = 0, comboGapTotal = 0;
        if (gapX > bx0) {
            for (var cgy = by0 + Math.floor(bh * 0.58); cgy <= by1 - 2; cgy++) {
                comboGapTotal++;
                if (delta(gapX, cgy) < dimT) comboGapEmpty++;
            }
        }
        var upperLeftY1 = by0 + Math.floor(bh * 0.34);
        var lowerUturnY0 = by0 + Math.floor(bh * 0.68);
        var upperLeftPx = 0, lowerUturnPx = 0;
        for (var cy = branchY0; cy <= branchY1; cy++) {
            for (var cx = bx0; cx <= sx - sideOff; cx++) {
                if (delta(cx, cy) >= dimT) {
                    if (cy <= upperLeftY1) upperLeftPx++;
                    if (cy >= lowerUturnY0) lowerUturnPx++;
                }
            }
        }
        var isLeftAndUturn = !isPureUturn &&
            leftSpan >= Math.round(bh * 0.72) &&
            upperLeftPx >= Math.max(10, Math.round(bh * bh * 0.015)) &&
            lowerUturnPx >= Math.max(10, Math.round(bh * bh * 0.015)) &&
            comboGapTotal > 0 && comboGapEmpty >= comboGapTotal * 0.70;
        if (isPureUturn) {
            hasUturn = true;
        } else if (isLeftAndUturn) {
            hasLeft = true;
            hasUturn = true;
        } else {
            hasLeft = true;
        }
    }

    var dirs = [];
    var follow = [];
    if (hasUturn) {
        dirs.push('uturn');
        if (leftBright >= leftAny * 0.40) follow.push('uturn');
    }
    if (hasLeft) {
        dirs.push('left');
        if (leftBright >= leftAny * 0.40) follow.push('left');
    }
    if (hasStraight) {
        dirs.push('straight');
        if (topTipBright >= topTipAny * 0.40) follow.push('straight');
    }
    if (hasRight) {
        dirs.push('right');
        if (rightBright >= rightAny * 0.40) follow.push('right');
    }
    if (!dirs.length) return null;

    return {
        directions: dirs,
        kind: null,
        recommended: follow.length > 0,
        follow: follow,
        leftBoundary: null
    };
}

function scanStrip(lumaAt, width, height, rx0, rx1, ry0, ry1) {
    var sw = rx1 - rx0 + 1;
    // 1. 按列取上下边底色（兼容导航卡片自带的横向进度底色分区）
    var colBg = new Uint8Array(sw);
    var bgSum = 0, darkCols = 0;
    for (var i = 0; i < sw; i++) {
        var x = rx0 + i;
        var t0 = lumaAt(x, ry0), t1 = lumaAt(x, ry0 + 1);
        var b0 = lumaAt(x, ry1 - 1), b1 = lumaAt(x, ry1);
        var bg = (t0 + t1 + b0 + b1) >> 2;
        colBg[i] = bg;
        bgSum += bg;
        if (bg >= 12 && bg <= 118) darkCols++;
    }
    if (darkCols < sw * 0.85) return null;

    // 校验左右留白区纵向平滑（排除地图道路、专辑封面、天气文字等非纯底卡片）
    var flankW = Math.max(12, Math.floor(sw * 0.12));
    var smooth = 0, checks = 0;
    for (var fi = 0; fi < flankW; fi += 3) {
        var lx = rx0 + fi, rx = rx1 - fi;
        for (var fy = ry0 + 2; fy <= ry1 - 3; fy += 2) {
            checks += 2;
            if (Math.abs(lumaAt(lx, fy) - colBg[fi]) <= 14) smooth++;
            if (Math.abs(lumaAt(rx, fy) - colBg[sw - 1 - fi]) <= 14) smooth++;
        }
    }
    if (checks > 0 && smooth < checks * 0.82) return null;

    // 2. 按列投影提取前景连通块
    var dimT = 36;
    var yTop = ry0 + 1, yBot = ry1 - 1;
    var blobs = [];
    var inBlob = false, bx0 = 0, emptyRun = 0;
    for (var col = rx0 + 2; col <= rx1 - 2; col++) {
        var cbg = colBg[col - rx0];
        var hits = 0;
        for (var row = yTop; row <= yBot; row++) {
            if (lumaAt(col, row) - cbg >= dimT) hits++;
        }
        if (hits >= 2) {
            if (!inBlob) { inBlob = true; bx0 = col; }
            emptyRun = 0;
        } else if (inBlob) {
            emptyRun++;
            if (emptyRun >= 2) {
                blobs.push({ x0: bx0, x1: col - emptyRun });
                inBlob = false;
                emptyRun = 0;
            }
        }
    }
    if (inBlob) blobs.push({ x0: bx0, x1: rx1 - 2 - emptyRun });
    // 单车道也识别：百度在只有一条可走车道时只画一个组合箭头（如左转亮、直行和右转暗）。
    if (blobs.length < 1 || blobs.length > 8) return null;

    // 3. 校验每个块的紧致包围盒高度、对齐与居中分布
    var minH = Math.max(16, Math.floor(height * 0.052));
    var maxH = Math.ceil(height * 0.078);
    var minW = Math.max(6, Math.floor(width * 0.008));
    var maxW = Math.ceil(width * 0.038);
    var minTop = Infinity, maxTop = -Infinity, minBot = Infinity, maxBot = -Infinity;
    for (var b = 0; b < blobs.length; b++) {
        var bl = blobs[b];
        var bt = yBot, bb = yTop;
        for (var yy = yTop; yy <= yBot; yy++) {
            for (var xx = bl.x0; xx <= bl.x1; xx++) {
                if (lumaAt(xx, yy) - colBg[xx - rx0] >= dimT) {
                    if (yy < bt) bt = yy;
                    if (yy > bb) bb = yy;
                }
            }
        }
        var bw = bl.x1 - bl.x0 + 1, bh = bb - bt + 1;
        if (bh < minH || bh > maxH || bw < minW || bw > maxW) return null;
        bl.y0 = bt; bl.y1 = bb;
        if (bt < minTop) minTop = bt;
        if (bt > maxTop) maxTop = bt;
        if (bb < minBot) minBot = bb;
        if (bb > maxBot) maxBot = bb;
    }
    if (maxBot - minBot > Math.max(3, Math.ceil(height * 0.008))) return null;
    if (maxTop - minTop > Math.max(6, Math.ceil(height * 0.015))) return null;

    var groupCenter = (blobs[0].x0 + blobs[blobs.length - 1].x1) / 2;
    var stripCenter = (rx0 + rx1) / 2;
    if (Math.abs(groupCenter - stripCenter) > sw * 0.22) return null;

    // 4. 逐个分类箭头方向与推荐状态
    var lanes = [];
    for (var k = 0; k < blobs.length; k++) {
        var lane = classifyLaneBlob(lumaAt, colBg, rx0, blobs[k].x0, blobs[k].x1, blobs[k].y0, blobs[k].y1);
        if (!lane) return null;
        lanes.push(lane);
    }
    return lanes;
}

function makeBlueReader(pixels, width, height, channels) {
    if (channels === 0) {
        var chroma = width * height, plane = width >> 1;
        return function(x, y) {
            var luma = pixels[y * width + x];
            if (luma < 58) return false;
            var uv = chroma + (y >> 1) * width + (x >> 1);
            return pixels[uv] >= 162 && pixels[uv + plane] <= 112;
        };
    }
    return function(x, y) {
        var p = (y * width + x) * channels;
        var r = pixels[p], g = pixels[p + 1], b = pixels[p + 2];
        return b >= 170 && b - r >= 85 && b - g >= 55;
    };
}

// 识别 CarLife 百度地图巡航模式地图左上角（搜索框下方）的深底蓝色车道条。
// 兼容 auto-crop 后的 1088×480 地图帧（箭头位于顶部左侧）及未裁剪的 1920×720 截图。
function recognizeBaiduCruiseLanes(pixels, width, height, channels) {
    if (channels === undefined) channels = 3;
    if (!(pixels instanceof Uint8Array) || !Number.isInteger(width) || !Number.isInteger(height) ||
        width < 320 || height < 200 || width * height > 3840 * 2160 ||
        (channels === 0 ? width % 2 || height % 2 || pixels.length !== width * height * 1.5 :
            (channels !== 3 && channels !== 4) || pixels.length !== width * height * channels)) return [];

    var lumaAt = makeLumaReader(pixels, width, height, channels);
    var isBlue = makeBlueReader(pixels, width, height, channels);
    var scanX0 = 0;
    var scanX1 = Math.min(width - 1, Math.floor(width * 0.68));
    var scanY0 = 0;
    var scanY1 = Math.min(height - 1, Math.floor(height * 0.35));

    // 1. 按行统计蓝色像素，定位候选车道条的纵向带
    var minH = Math.max(18, Math.floor(height * 0.055));
    var maxH = Math.ceil(height * 0.16);
    var bands = [];
    var inBand = false, bStart = 0, bGap = 0;
    for (var y = scanY0; y <= scanY1; y++) {
        var rowBlue = 0;
        for (var x = scanX0; x <= scanX1; x += 2) {
            if (isBlue(x, y)) rowBlue++;
        }
        if (rowBlue >= 6) {
            if (!inBand) { inBand = true; bStart = y; }
            bGap = 0;
        } else if (inBand) {
            bGap++;
            if (bGap >= 3) {
                bands.push([bStart, y - bGap]);
                inBand = false;
                bGap = 0;
            }
        }
    }
    if (inBand) bands.push([bStart, scanY1 - bGap]);

    var minW = Math.max(8, Math.floor(width * 0.010));
    var maxW = Math.ceil(width * 0.065);

    for (var bi = 0; bi < bands.length; bi++) {
        var bandY0 = bands[bi][0], bandY1 = bands[bi][1];
        var bandH = bandY1 - bandY0 + 1;
        if (bandH < minH || bandH > maxH) continue;

        // 2. 在该纵向带内按列提取蓝色连通块
        var blobs = [];
        var inBlob = false, bx0 = 0, emptyRun = 0;
        for (var col = scanX0; col <= scanX1; col++) {
            var hits = 0;
            for (var row = bandY0; row <= bandY1; row++) {
                if (isBlue(col, row)) hits++;
            }
            if (hits >= 2) {
                if (!inBlob) { inBlob = true; bx0 = col; }
                emptyRun = 0;
            } else if (inBlob) {
                emptyRun++;
                if (emptyRun >= 2) {
                    blobs.push({ x0: bx0, x1: col - emptyRun });
                    inBlob = false;
                    emptyRun = 0;
                }
            }
        }
        if (inBlob) blobs.push({ x0: bx0, x1: scanX1 - emptyRun });
        if (blobs.length < 1) continue;

        // 3. 按水平间距把蓝色连通块聚成若干候选组（避免同行地图蓝标干扰车道条）
        var maxGap = Math.max(44, bandH * 2.2);
        var clusters = [];
        for (var ci = 0; ci < blobs.length; ci++) {
            var cur = blobs[ci];
            if (!clusters.length) {
                clusters.push([cur]);
            } else {
                var grp = clusters[clusters.length - 1];
                var prev = grp[grp.length - 1];
                var centerGap = ((cur.x0 + cur.x1) - (prev.x0 + prev.x1)) / 2;
                if (centerGap <= maxGap) grp.push(cur);
                else clusters.push([cur]);
            }
        }

        for (var gi = 0; gi < clusters.length; gi++) {
            var group = clusters[gi];
            if (group.length < 1 || group.length > 8) continue;

            // 4. 校验组内各块尺寸与顶/底对齐
            var valid = true;
            var minTop = Infinity, maxTop = -Infinity, minBot = Infinity, maxBot = -Infinity;
            for (var b = 0; b < group.length; b++) {
                var bl = group[b];
                var bt = bandY1, bb = bandY0;
                for (var yy = bandY0; yy <= bandY1; yy++) {
                    for (var xx = bl.x0; xx <= bl.x1; xx++) {
                        if (isBlue(xx, yy)) {
                            if (yy < bt) bt = yy;
                            if (yy > bb) bb = yy;
                        }
                    }
                }
                var bw = bl.x1 - bl.x0 + 1, bh = bb - bt + 1;
                if (bh < minH || bh > maxH || bw < minW || bw > maxW) { valid = false; break; }
                bl.y0 = bt; bl.y1 = bb;
                if (bt < minTop) minTop = bt;
                if (bt > maxTop) maxTop = bt;
                if (bb < minBot) minBot = bb;
                if (bb > maxBot) maxBot = bb;
            }
            if (!valid) continue;
            if (maxBot - minBot > Math.max(4, Math.ceil(height * 0.012))) continue;
            if (maxTop - minTop > Math.max(8, Math.ceil(height * 0.022))) continue;
            // 巡航车道条位于深色半透明底卡内，顶边不会贴着画面上边缘；排除 1:1 裁切顶部露出的测速环蓝色弧线。
            if (minTop < 6) continue;

            // 5. 校验上下深色半透明底卡，并用全分辨率亮度通道微调各块顶/底边界（消除 4:2:0 色度半采样偏移）
            var rx0 = Math.max(0, group[0].x0 - 8);
            var rx1 = Math.min(width - 1, group[group.length - 1].x1 + 8);
            var bgTopY = Math.max(0, minTop - 6);
            var bgBotY = Math.min(height - 1, maxBot + 6);
            var sw = rx1 - rx0 + 1;
            var colBg = new Uint8Array(sw);
            var darkCols = 0;
            for (var i = 0; i < sw; i++) {
                var sx = rx0 + i;
                var bg = (lumaAt(sx, bgTopY) + lumaAt(sx, bgBotY)) >> 1;
                colBg[i] = bg;
                if (bg >= 8 && bg <= 72) darkCols++;
            }
            if (darkCols < sw * 0.80) continue;

            // 6. 逐块分类方向（巡航模式无路线推荐，统一 recommended: false）
            var lanes = [];
            for (var k = 0; k < group.length; k++) {
                var gb = group[k];
                var ryTop = Math.max(bgTopY + 1, gb.y0 - 3);
                var ryBot = Math.min(bgBotY - 1, gb.y1 + 3);
                var ly0 = gb.y0, ly1 = gb.y1;
                for (var ry = ryTop; ry <= ryBot; ry++) {
                    for (var rx = gb.x0; rx <= gb.x1; rx++) {
                        if (lumaAt(rx, ry) - colBg[rx - rx0] >= 36) {
                            if (ry < ly0) ly0 = ry;
                            if (ry > ly1) ly1 = ry;
                        }
                    }
                }
                var lane = classifyLaneBlob(lumaAt, colBg, rx0, gb.x0, gb.x1, ly0, ly1);
                if (!lane) { lanes = null; break; }
                lane.recommended = false;
                lane.follow = [];
                lanes.push(lane);
            }
            if (lanes && lanes.length) return lanes;
        }
    }
    return [];
}

function recognizeBaiduLanes(pixels, width, height, channels) {
    if (channels === undefined) channels = 3;
    if (!(pixels instanceof Uint8Array) || !Number.isInteger(width) || !Number.isInteger(height) ||
        width < 320 || height < 200 || width * height > 3840 * 2160 ||
        (channels === 0 ? width % 2 || height % 2 || pixels.length !== width * height * 1.5 :
            (channels !== 3 && channels !== 4) || pixels.length !== width * height * channels)) return [];

    var lumaAt = makeLumaReader(pixels, width, height, channels);
    var ry0 = Math.floor(height * 0.244);
    var ry1 = Math.min(height - 1, Math.ceil(height * 0.325));
    // CarLife 分屏左卡（右图导航）与分屏右卡（左图导航）
    var regions = [
        [Math.floor(width * 0.095), Math.floor(width * 0.352)],
        [Math.floor(width * 0.648), Math.floor(width * 0.905)]
    ];
    for (var i = 0; i < regions.length; i++) {
        var lanes = scanStrip(lumaAt, width, height, regions[i][0], regions[i][1], ry0, ry1);
        if (lanes && lanes.length) return lanes;
    }
    return recognizeBaiduCruiseLanes(pixels, width, height, channels);
}

function recognizeBaiduLanesStrip(strip, width, fullHeight, stripY0, stripH) {
    if (!(strip instanceof Uint8Array) || !Number.isInteger(width) || !Number.isInteger(fullHeight) ||
        !Number.isInteger(stripY0) || !Number.isInteger(stripH) ||
        width < 320 || fullHeight < 200 || stripY0 < 0 || stripH <= 0 ||
        stripY0 + stripH > fullHeight || strip.length !== width * stripH) return [];

    var ry0 = Math.floor(fullHeight * 0.244);
    var ry1 = Math.min(fullHeight - 1, Math.ceil(fullHeight * 0.325));
    if (ry0 < stripY0 || ry1 >= stripY0 + stripH) return [];

    var lumaAt = function(x, y) {
        return strip[(y - stripY0) * width + x];
    };
    var regions = [
        [Math.floor(width * 0.095), Math.floor(width * 0.352)],
        [Math.floor(width * 0.648), Math.floor(width * 0.905)]
    ];
    for (var i = 0; i < regions.length; i++) {
        var lanes = scanStrip(lumaAt, width, fullHeight, regions[i][0], regions[i][1], ry0, ry1);
        if (lanes && lanes.length) return lanes;
    }
    return [];
}

module.exports = {
    recognizeBaiduLanes: recognizeBaiduLanes,
    recognizeBaiduLanesStrip: recognizeBaiduLanesStrip,
    recognizeBaiduCruiseLanes: recognizeBaiduCruiseLanes
};
