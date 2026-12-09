'use strict';

// 从 CarLife 百度地图分屏导航卡片底部提取车道图标（支持 1088×480 BT.601 图集及 RGB/RGBA）。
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

    // 1. 找下半段竖直主杆所在的列 sx
    var lowerY0 = by0 + Math.floor(bh * 0.52);
    var lowerRows = by1 - lowerY0 + 1;
    var bestCol = -1, bestCount = 0;
    var midX = (bx0 + bx1) / 2;
    for (var x = bx0; x <= bx1; x++) {
        var cnt = 0;
        for (var y = lowerY0; y <= by1; y++) {
            if (delta(x, y) >= dimT) cnt++;
        }
        if (cnt > bestCount || (cnt === bestCount && cnt > 0 && Math.abs(x - midX) < Math.abs(bestCol - midX))) {
            bestCount = cnt;
            bestCol = x;
        }
    }
    if (bestCol < 0 || bestCount < Math.max(4, Math.floor(lowerRows * 0.45))) return null;
    var sx = bestCol;

    // 2. 分别统计直行箭头头部、右侧分支、左侧/掉头分支的任意像素与高亮像素
    var wingR = Math.max(3, Math.round(bh * 0.16));
    var tipY1 = by0 + Math.floor(bh * 0.36);
    var topTipAny = 0, topTipBright = 0;
    var topApexAny = 0;
    var apexY1 = by0 + Math.floor(bh * 0.16);
    for (var ty = by0; ty <= tipY1; ty++) {
        for (var tx = Math.max(bx0, sx - wingR); tx <= Math.min(bx1, sx + wingR); tx++) {
            var v = delta(tx, ty);
            if (v >= dimT) {
                topTipAny++;
                if (v >= brightT) topTipBright++;
                if (ty <= apexY1 && Math.abs(tx - sx) <= Math.max(2, Math.round(bh * 0.10))) topApexAny++;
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
        if (leftSpan >= Math.round(bh * 0.48) &&
            leftUpperAny >= 3 &&
            leftLowerAny >= Math.max(6, Math.round(leftAny * 0.25)) &&
            midShaftHits <= 1 &&
            gapTotal > 0 && gapEmpty >= gapTotal * 0.75) {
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
    return [];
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

module.exports = { recognizeBaiduLanes: recognizeBaiduLanes, recognizeBaiduLanesStrip: recognizeBaiduLanesStrip };
