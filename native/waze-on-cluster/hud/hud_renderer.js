/* 800×480 RGBA HUD。浏览器和 Node 使用同一份像素绘制代码。 */
(function(root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./hud_navigation.js'), require('./hud_arrows.js'));
    else root.HudRenderer = factory(root.HudNavigation, root.HudArrows);
}(this, function(nav, arrows) {
    'use strict';
    var W = 800, H = 480;
    // Pencil「箭头优化版 · 800 × 480 显示验证」的原生坐标，保留透明背景。
    var WHITE = [255, 255, 255], DIM = [158, 158, 158], GRAY = [217, 217, 217], TRACK = [41, 41, 41];
    var LANE_LINE = [167, 174, 174], RECOMMENDED = [84, 245, 165];
    function Surface(font) { this.pixels = new Uint8Array(W * H * 4); this.font = font; }
    Surface.prototype.pixel = function(x, y, color, alpha) {
        x = Math.floor(x); y = Math.floor(y);
        if (x < 0 || y < 0 || x >= W || y >= H || alpha <= 0) return;
        var p = (y * W + x) * 4, a = Math.min(1, alpha), old = this.pixels[p + 3] / 255;
        var result = a + old * (1 - a);
        for (var c = 0; c < 3; c++) this.pixels[p + c] = (color[c] * a + this.pixels[p + c] * old * (1 - a)) / result;
        this.pixels[p + 3] = result * 255;
    };
    Surface.prototype.rect = function(x, y, w, h, radius, color, alpha) {
        for (var py = Math.max(0, Math.floor(y)); py < Math.min(H, Math.ceil(y + h)); py++) {
            for (var px = Math.max(0, Math.floor(x)); px < Math.min(W, Math.ceil(x + w)); px++) {
                var dx = Math.max(x + radius - px - 0.5, 0, px + 0.5 - (x + w - radius));
                var dy = Math.max(y + radius - py - 0.5, 0, py + 0.5 - (y + h - radius));
                var coverage = radius ? Math.min(1, Math.max(0, radius + 0.5 - Math.sqrt(dx * dx + dy * dy))) :
                    Math.max(0, Math.min(px + 1, x + w) - Math.max(px, x)) *
                    Math.max(0, Math.min(py + 1, y + h) - Math.max(py, y));
                this.pixel(px, py, color, alpha * coverage);
            }
        }
    };
    Surface.prototype.borderedRect = function(x, y, w, h, radius, fillColor, fillAlpha, borderColor, borderWidth) {
        var r = Math.min(radius, w / 2, h / 2);
        for (var py = Math.max(0, Math.floor(y - 1)); py < Math.min(H, Math.ceil(y + h + 1)); py++) {
            for (var px = Math.max(0, Math.floor(x - 1)); px < Math.min(W, Math.ceil(x + w + 1)); px++) {
                var cx = px + 0.5, cy = py + 0.5;
                var qx = Math.abs(cx - (x + w / 2)) - (w / 2 - r);
                var qy = Math.abs(cy - (y + h / 2)) - (h / 2 - r);
                var sd = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
                var outer = Math.max(0, Math.min(1, 0.5 - sd));
                if (outer <= 0) continue;
                var inner = Math.max(0, Math.min(1, 0.5 - (sd + borderWidth)));
                var border = Math.max(0, outer - inner);
                if (inner > 0 && fillAlpha > 0) this.pixel(px, py, fillColor, fillAlpha * inner);
                if (border > 0) this.pixel(px, py, borderColor, border);
            }
        }
    };
    function sampleGradient(grad, t) {
        var a, b, u, alpha;
        if (t <= 0.42) {
            a = grad.top; b = grad.mid; u = t / 0.42; alpha = 1;
        } else {
            a = grad.mid; b = grad.bottom; u = (t - 0.42) / 0.58;
            alpha = 1 - (1 - grad.tailAlpha) * u;
        }
        return {
            rgb: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u],
            alpha: alpha
        };
    }
    // shape() 同步绘制，每行只读写当前裁剪区。所有箭头可以共用这一行。
    var coverage = new Float32Array(W);
    // clip 可选，[x0, y0, x1, y1] 像素；只画这个矩形里的部分。
    Surface.prototype.shape = function(contours, color, clip) {
        var c0 = clip || [0, 0, W, H];
        var clipX0 = Math.max(0, Math.round(c0[0])), clipX1 = Math.min(W, Math.round(c0[2]));
        var ys = [].concat.apply([], contours).map(function(p) { return p[1]; });
        var minY = Math.max(0, Math.round(c0[1]), Math.floor(Math.min.apply(null, ys)));
        var maxY = Math.min(H, Math.round(c0[3]), Math.ceil(Math.max.apply(null, ys)));
        var isGrad = color && !Array.isArray(color);
        var gradientHeight = Math.max(1, maxY - minY - 1);
        for (var y = minY; y < maxY; y++) {
            // 每行四条子扫描线，使箭头斜边在原生 HUD 分辨率上平滑。
            coverage.fill(0, clipX0, clipX1);
            for (var sy = 0; sy < 4; sy++) {
                var scan = y + (sy + 0.5) / 4, intersections = [];
                for (var c = 0; c < contours.length; c++) {
                    var points = contours[c];
                    for (var i = 0; i < points.length; i++) {
                        var a = points[i], b = points[(i + 1) % points.length];
                        if ((a[1] <= scan && b[1] > scan) || (b[1] <= scan && a[1] > scan))
                            intersections.push([a[0] + (scan - a[1]) * (b[0] - a[0]) / (b[1] - a[1]), b[1] > a[1] ? 1 : -1]);
                    }
                }
                intersections.sort(function(a, b) { return a[0] - b[0]; });
                // SVG 默认 nonzero 填充，保留方格旗的镂空和重叠路径的正确关系。
                var winding = 0, start = 0;
                for (var j = 0; j < intersections.length; j++) {
                    if (!winding) start = intersections[j][0];
                    winding += intersections[j][1];
                    if (winding) continue;
                    var end = intersections[j][0];
                    for (var x = Math.max(clipX0, Math.floor(start)); x < Math.min(clipX1, Math.ceil(end)); x++)
                        coverage[x] += Math.max(0, Math.min(x + 1, end) - Math.max(x, start)) / 4;
                }
            }
            var rowRgb = color, rowAlpha = 1;
            if (isGrad) {
                var g = sampleGradient(color, (y - minY) / gradientHeight);
                rowRgb = g.rgb; rowAlpha = g.alpha;
            }
            for (var cx = clipX0; cx < clipX1; cx++) if (coverage[cx]) this.pixel(cx, y, rowRgb, coverage[cx] * rowAlpha);
        }
    };
    Surface.prototype.measure = function(str, size) {
        var font = this.font;
        return Array.from(str).reduce(function(n, ch) { var g = font.glyph(ch); return n + (g ? g.advance : 64) * size / 64; }, 0);
    };
    Surface.prototype.fitText = function(str, size, maxWidth) {
        if (this.measure(str, size) <= maxWidth) return str;
        var chars = Array.from(str);
        while (chars.length && this.measure(chars.join('') + '…', size) > maxWidth) chars.pop();
        return chars.join('') + '…';
    };
    Surface.prototype.text = function(str, x, y, size, color, maxWidth, bold) {
        str = String(str || '');
        if (maxWidth) str = this.fitText(str, size, maxWidth);
        var start = x, self = this;
        Array.from(str).forEach(function(ch) {
            var g = self.font.glyph(ch);
            if (!g) { x += size; return; }
            var scale = size / 64, pxScale = size / (g.s || 64);
            var width = g.w * pxScale, height = g.h * pxScale;
            var left = x + g.x * scale, top = y + g.y * scale;
            // 将字形轮廓向四周扩一格，再缩放到显示尺寸，保留字号和字距。
            var spread = bold ? 1 : 0, pad = spread * pxScale;
            function coverage(xx, yy) {
                return xx < 0 || yy < 0 || xx >= g.w || yy >= g.h ? 0 : g.pixels[yy * g.w + xx];
            }
            var at = bold ? function(xx, yy) {
                return Math.max(coverage(xx, yy), coverage(xx - 1, yy), coverage(xx + 1, yy),
                    coverage(xx, yy - 1), coverage(xx, yy + 1));
            } : coverage;
            for (var py = Math.floor(top - pad); py < Math.ceil(top + height + pad); py++) {
                for (var px = Math.floor(left - pad); px < Math.ceil(left + width + pad); px++) {
                    var sx = (px + 0.5 - left) / pxScale - 0.5, sy = (py + 0.5 - top) / pxScale - 0.5;
                    if (sx < -0.5 - spread || sy < -0.5 - spread || sx > g.w - 0.5 + spread || sy > g.h - 0.5 + spread) continue;
                    var ix = Math.floor(sx), iy = Math.floor(sy), fx = sx - ix, fy = sy - iy;
                    var a = at(ix, iy) * (1 - fx) * (1 - fy) + at(ix + 1, iy) * fx * (1 - fy) +
                        at(ix, iy + 1) * (1 - fx) * fy + at(ix + 1, iy + 1) * fx * fy;
                    self.pixel(px, py, color, a / 255);
                }
            }
            x += g.advance * scale;
        });
        return x - start;
    };
    // 按 spec.md 绘制一个箭头：lit 是要走的分支名。先画暗的分支，再画亮的分支，让亮色盖住公共杆。
    // on 可以是颜色或渐变；暗色是 bg 与亮色按 35% 混合的不透明色，不用半透明。
    Surface.prototype.turnArrow = function(key, lit, x, y, w, h, on, opts) {
        var g = key && arrows.geometry(key);
        if (!g) return;
        var o = opts || {}, view = o.view || arrows.VIEW;
        var scale = Math.min(w / view[2], h / view[3]);
        var vx = x + (w - view[2] * scale) / 2, vy = y + (h - view[3] * scale) / 2;
        var ox = vx - view[0] * scale + g.tx * scale, oy = vy - view[1] * scale + g.ty * scale;
        // 和 SVG 一样裁掉视图外的部分，车道格子里的箭头不会画到相邻格子或分隔线上。
        var clip = [vx, vy, vx + view[2] * scale, vy + view[3] * scale];
        function place(contours) {
            return contours.map(function(c) { return c.map(function(p) { return [ox + p[0] * scale, oy + p[1] * scale]; }); });
        }
        if (!Array.isArray(on)) {
            // 主箭头共用一个渐变。分支和附加图形一起填充，公共杆的透明度只计算一次。
            var contours = g.branches.reduce(function(all, b) { return all.concat(b.contours); }, g.extra);
            this.shape(place(contours), on, clip);
            return;
        }
        var off = arrows.mix(o.bg || [0, 0, 0], on, arrows.DIM_RATIO);
        var known = !!lit && g.branches.some(function(b) { return b.name === lit; });
        function colorOf(b) { return g.isStatic || !lit ? on : known && b.name === lit ? on : off; }
        var self = this;
        g.branches.filter(function(b) { return colorOf(b) === off; })
            .concat(g.branches.filter(function(b) { return colorOf(b) !== off; }))
            .forEach(function(b) { self.shape(place(b.contours), colorOf(b), clip); });
        if (g.extra.length) this.shape(place(g.extra), on, clip);
    };
    // 车道图标放进车道格子：和车道箭头一样按 10 1 44 62 视图裁切。
    Surface.prototype.laneIcon = function(icon, x, y, w, h, color) {
        var view = arrows.LANE_VIEW, scale = Math.min(w / view[2], h / view[3]);
        var vx = x + (w - view[2] * scale) / 2, vy = y + (h - view[3] * scale) / 2;
        this.shape(icon.contours.map(function(c) {
            return c.map(function(p) { return [vx + (p[0] - view[0]) * scale, vy + (p[1] - view[1]) * scale]; });
        }), color, [vx, vy, vx + view[2] * scale, vy + view[3] * scale]);
    };
    // 所有 HUD 风格共用风格 1 的主箭头配色，渐变覆盖箭头的实际高度。
    var MAIN_ARROW_GRADIENT = { top: WHITE, mid: [235, 246, 255], bottom: [142, 174, 202], tailAlpha: 0.78 };
    function mainArrow(s, state, x, y, w, h) {
        s.turnArrow(arrows.keyFor(state.direction), null, x, y, w, h, MAIN_ARROW_GRADIENT);
        if (state.roundaboutExit === null || state.roundaboutExit > 9) return;
        var number = String(state.roundaboutExit);
        // 环岛圆环在 64×64 视图中的实际圆心为 (26-3.5, 30-7.0) = (22.5, 23.0)，内径 14（r=12, stroke=10）。
        // 把出口数字按字形墨迹正居中画在环岛圆孔内，不再额外叠右下角小圈。
        var scale = Math.min(w / 64, h / 64);
        var vx = x + (w - 64 * scale) / 2, vy = y + (h - 64 * scale) / 2;
        var cx = vx + 22.5 * scale, cy = vy + 23.0 * scale;
        var innerD = 14 * scale;
        var size = innerD * 0.84;
        var width = s.measure(number, size);
        var bounds = Array.from(number).reduce(function(b, ch) {
            var glyph = s.font && s.font.glyph(ch);
            if (!glyph) return b;
            return [Math.min(b[0], glyph.y / 64), Math.max(b[1], glyph.y / 64 + glyph.h / (glyph.s || 64))];
        }, [Infinity, -Infinity]);
        var mid = isFinite(bounds[0]) ? (bounds[0] + bounds[1]) / 2 : 0.5;
        s.text(number, cx - width / 2, cy - mid * size, size, WHITE, 0, true);
    }
    // 旧风格的主箭头盒子按图形本身铺满设计。新箭头在 64×64 视图里约占 y 2.5–56.5，
    // 这里放大视图，让图形高度仍等于盒子高度、水平居中。
    function mainArrowFilled(s, state, x, y, w, h) {
        var size = h * 64 / 54;
        mainArrow(s, state, x + (w - size) / 2, y - 2.5 * size / 64, size, size);
    }
    function trip(state) {
        var distance = '', time = '';
        if (state.remainingDistanceM !== null) {
            var d = nav.distance(state.remainingDistanceM);
            distance = d.value + (d.unit === 'km' ? ' 公里' : ' 米');
        }
        if (state.arrivalClock) time = state.arrivalClock + ' 到达';
        else if (state.remainingTimeS !== null) time = Math.ceil(state.remainingTimeS / 60) + ' 分钟';
        // 固定 +08:00，用于当前中国道路演示；不依赖运行主机的时区。
        // 画布显示剩余时间；只有缺少剩余秒数时才用明确提供的到达时刻。
        if (!time && state.arrivalUnix !== null) {
            var dt = new Date((state.arrivalUnix + 8 * 3600) * 1000);
            time = ('0' + dt.getUTCHours()).slice(-2) + ':' + ('0' + dt.getUTCMinutes()).slice(-2) + ' 到达';
        }
        return [distance, time];
    }
    // Pencil「453×200 安全区」映射到默认 454×272（y=104）HUD 图层，1.76× 超采样并支持实时缩放与位移。
    var HUD_LAYER_X = 173, HUD_LAYER_Y = 104, HUD_LAYER_W = 454, HUD_LAYER_H = 272;
    var SAFE_FRAME_X = 173.5, SAFE_FRAME_Y = 140;
    var SAFE_SCALE_X = W / HUD_LAYER_W, SAFE_SCALE_Y = H / HUD_LAYER_H;
    function safeX(x) { return (SAFE_FRAME_X + x - HUD_LAYER_X) * SAFE_SCALE_X; }
    function safeY(y) { return (SAFE_FRAME_Y + y - HUD_LAYER_Y) * SAFE_SCALE_Y; }
    function safeW(w) { return w * SAFE_SCALE_X; }
    function safeH(h) { return h * SAFE_SCALE_Y; }
    function safeFont(size) { return size * SAFE_SCALE_Y; }
    function textBounds(s, value) {
        return Array.from(value + '…').reduce(function(bounds, ch) {
            var glyph = s.font.glyph(ch);
            if (!glyph) return bounds;
            return [Math.min(bounds[0], glyph.y / 64),
                Math.max(bounds[1], glyph.y / 64 + glyph.h / (glyph.s || 64))];
        }, [Infinity, 0]);
    }
    // 按实际字形墨迹把一行字的垂直中心放到 cy（安全区坐标）。
    function centeredTextY(s, value, cy, size) {
        var bounds = Array.from(value).reduce(function(b, ch) {
            var glyph = s.font.glyph(ch);
            if (!glyph) return b;
            return [Math.min(b[0], glyph.y / 64), Math.max(b[1], glyph.y / 64 + glyph.h / (glyph.s || 64))];
        }, [Infinity, -Infinity]);
        return safeY(cy) - (isFinite(bounds[0]) ? (bounds[0] + bounds[1]) / 2 : 0.5) * size;
    }
    function etaSecondLine(s, value, y, size, maxWidth, first, firstY, firstSize) {
        var safeBottom = Math.floor(safeY(200));
        var bounds = textBounds(s, value);
        if (first) {
            // 先测第一行的实际字形底部。行距不足时压缩第二行字号，避免两行重叠。
            var firstBottom = safeY(firstY) + textBounds(s, first)[1] * firstSize + safeH(2);
            var height = bounds[1] - bounds[0];
            if (height > 0) size = Math.min(size, (safeBottom - firstBottom) / height);
        }
        if (size > 0) s.text(value, safeX(0), Math.min(safeY(y), safeBottom - bounds[1] * size), size, GRAY, safeW(maxWidth));
    }
    function drawSafeRing(s, cx, cy, w, h, color) {
        var rx = w / 2, ry = h / 2, inner = 1 - 4 / Math.min(rx, ry);
        for (var y = Math.floor(cy - ry); y < Math.ceil(cy + ry); y++) {
            for (var x = Math.floor(cx - rx); x < Math.ceil(cx + rx); x++) {
                var r = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
                var alpha = Math.min((r - inner) * 8, (1 - r) * 8, 1);
                s.pixel(x, y, color, Math.max(0, alpha));
            }
        }
    }
    function drawTrafficLamp(s, cx, cy, w, h, lampColor) {
        var rx = w / 2, ry = h / 2;
        for (var y = Math.floor(cy - ry - 1); y < Math.ceil(cy + ry + 1); y++) {
            for (var x = Math.floor(cx - rx - 1); x < Math.ceil(cx + rx + 1); x++) {
                var r = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
                if (r >= 1.08) continue;
                var outerCov = Math.max(0, Math.min(1, (1 - r) * 8));
                if (outerCov > 0) s.pixel(x, y, lampColor, outerCov);
            }
        }
    }
    // 绘制红绿灯方向小箭头（← / ↑ / →），以 (cx, cy) 为中心，尺寸 w×h（已换算到 800×480 画布像素）。
    function drawTrafficArrow(s, cx, cy, w, h, dir, color) {
        var angle = dir === 'left' ? Math.PI : dir === 'straight' ? -Math.PI / 2 : 0;
        var cos = Math.cos(angle), sin = Math.sin(angle);
        var rx = w * 0.44, ry = h * 0.44;
        // 局部坐标指向 +x：箭尾在 -0.9，箭尖在 +0.95。
        var pts = [
            [-0.90, -0.22], [0.05, -0.22], [-0.22, -0.68], [0.16, -0.68],
            [0.95, 0], [0.16, 0.68], [-0.22, 0.68], [0.05, 0.22], [-0.90, 0.22]
        ].map(function(p) {
            return [cx + (p[0] * cos - p[1] * sin) * rx, cy + (p[0] * sin + p[1] * cos) * ry];
        });
        s.shape([pts], color);
    }
    // 统一红绿灯图标：高饱和实心彩灯盘 + 高对比度粗箭头（绿灯/黄灯高亮底盘配深色箭头，红灯配纯白箭头），提升白天前挡 HUD 辨识度。
    function drawTrafficIcon(s, cx, cy, d, dir, color) {
        drawTrafficLamp(s, cx, cy, safeW(d), safeH(d), color);
        var lum = 0.299 * color[0] + 0.587 * color[1] + 0.114 * color[2];
        var fg = lum > 155 ? [14, 18, 16] : WHITE;
        if (dir) drawTrafficArrow(s, cx, cy, safeW(d * 0.62), safeH(d * 0.62), dir, fg);
        else drawGlowDot(s, cx, cy, safeW(d * 0.42), safeH(d * 0.42), fg);
    }
    // 导航模式遇到多灯时，按当前转向优先匹配同向灯；无匹配时回退首个主灯。
    function pickNavTrafficLight(state) {
        var list = state.trafficLights && state.trafficLights.length ? state.trafficLights :
            (state.trafficLight ? [state.trafficLight] : []);
        if (!list.length) return null;
        if (list.length === 1) return list[0];
        var dir = state.direction;
        var want = dir === 'left' || dir === 'slight_left' || dir === 'sharp_left' ? 'left' :
            dir === 'right' || dir === 'slight_right' || dir === 'sharp_right' ? 'right' :
            dir === 'straight' ? 'straight' : null;
        if (want) {
            for (var i = 0; i < list.length; i++) if (list[i].direction === want) return list[i];
        }
        return list[0];
    }
    function drawStyleAlerts(s, state, style) {
        var light = pickNavTrafficLight(state);
        var text = s.text.bind(s), rect = s.rect.bind(s);
        if (style === 2) {
            if (light) {
                var lColors = {red: [255, 76, 72], green: [64, 240, 152], yellow: [255, 198, 45]};
                var lc = lColors[light.color];
                rect(safeX(366), safeY(78), safeW(80), safeH(44), safeH(22), [27, 30, 35], 1);
                drawTrafficIcon(s, safeX(385), safeY(100), 26, light.direction, lc);
                if (light.seconds !== null) {
                    text(String(light.seconds), safeX(404), safeY(87), safeFont(22), lc, safeW(36));
                } else {
                    text(light.text || '注意', safeX(402), safeY(91), safeFont(14), lc, safeW(38));
                }
            }
            if (hasLimitSign(state)) {
                drawLimitSigns(s, state, 422, 32, 44, whiteSign(s));
            }
        }
    }
    function drawCruiseStatusRow(s, state, fs, style) {
        var lights = state.trafficLights && state.trafficLights.length ? state.trafficLights.slice(0, 3) :
            (state.trafficLight ? [state.trafficLight] : []);
        var hasSpeed = hasLimitSign(state);
        var colors = {red: [255, 76, 72], green: [64, 240, 152], yellow: [255, 198, 45]};
        // 453×200 安全区内，下层主状态行以 y=166 为中线；有巡航车道时独立悬浮在上层居中。
        var rowMid = 166;
        var thinSign = style === 1;
        var speedSize = thinSign ? 44 : 46;
        var camera = state.speedCamera;
        var splitSign = camera && !camera.textOnly && state.speedLimitKmh !== null && state.speedLimitKmh !== camera.limitKmh;
        var hasCamDist = !!(camera && !camera.textOnly && camera.distanceM !== null && camera.distanceM !== undefined);
        // 留出电子眼小牌及外圈的宽度，两个闪烁相位都用同一布局。
        var sideGap = splitSign && state.currentRoad ? speedSize * CAMERA_BADGE_SCALE / 2 + CAMERA_BADGE_HALO : 0;
        var roadOffset = hasSpeed ? speedSize + sideGap + (state.currentRoad ? 14 : 0) : 0;

        // 右侧透明无底框红绿灯：彩色圆环+箭头 + 同色加粗倒计时，多灯间用极细竖线分隔。
        var curRight = 445;
        for (var li = lights.length - 1; li >= 0; li--) {
            var light = lights[li];
            var color = colors[light.color] || colors.yellow;
            var iconD = lights.length > 2 ? 26 : 30;
            var lightText = light.seconds !== null ? String(light.seconds) : (light.text || '注意');
            var lightSize = safeFont(light.seconds !== null ? (lights.length > 2 ? 23 : 26) : (lights.length > 2 ? 15 : 16));
            var tw = s.measure(lightText, lightSize);
            var tx = safeX(curRight) - tw;
            s.text(lightText, tx, centeredTextY(s, lightText, rowMid, lightSize), lightSize, color, 0, light.seconds !== null);
            drawTrafficIcon(s, tx - safeW(iconD / 2 + 5), safeY(rowMid), iconD, light.direction, color);
            curRight = (tx - safeX(0)) / SAFE_SCALE_X - (iconD + 5);
            if (li > 0) {
                s.rect(safeX(curRight - 7), safeY(rowMid - 11), safeW(1.2), safeH(22), 0, [75, 84, 96], 0.8);
                curRight -= 15;
            }
        }

        var left = 12, right = lights.length ? curRight - 14 : 441;
        var roadSize = safeFont((lights.length ? 22 : 24) * fs);
        var road = s.fitText(state.currentRoad, roadSize, safeW(Math.max(0, right - left - roadOffset)));
        var roadW = s.measure(road, roadSize) / SAFE_SCALE_X;
        var groupWidth = roadOffset + roadW;
        // 无红绿灯时限速+路名整体居中；有红绿灯时靠左排布，与右侧红绿灯形成左右平衡。
        var groupX = lights.length ? left : Math.max(left, (453 - groupWidth) / 2);
        if (hasSpeed) {
            drawLimitSigns(s, state, groupX + speedSize / 2, rowMid, speedSize, whiteSign(s));
        }
        if (road) {
            s.text(road, safeX(groupX + roadOffset), centeredTextY(s, road, rowMid, roadSize), roadSize, WHITE);
        }

        // 上层独立巡航车道：独立居中、更大更清晰；下方用极细地平线与底栏分隔。
        var lanes = state.lanes || [];
        if (lanes.length) {
            var laneCell = Math.min(CRUISE_LANE_W, 388 / lanes.length);
            if (laneCell >= 14) {
                var lanesW = laneCell * lanes.length;
                drawCruiseLanes(s, state, (453 - lanesW) / 2, 84, laneCell);
                var lineX0 = hasSpeed && hasCamDist ? Math.max(16, groupX + speedSize + 24) : 16;
                if (437 > lineX0 + 40) {
                    s.rect(safeX(lineX0), safeY(118), safeW(437 - lineX0), safeH(1.2), 0, [68, 78, 92], 0.85);
                }
            }
        }
    }
    var CRUISE_LANE_W = 44, CRUISE_LANE_H = 44;
    // 巡航时没有路线：上层独立居中绘制更大更清晰的车道箭头，推荐车道绿色，其余纯白保证前挡清晰度。
    function drawCruiseLanes(s, state, x0, cy, cell) {
        var top = cy - CRUISE_LANE_H / 2;
        state.lanes.forEach(function(lane, i) {
            var x = x0 + i * cell;
            if (i && lane.leftBoundary === 'solid') s.rect(safeX(x - 0.8), safeY(top), safeW(1.6), safeH(CRUISE_LANE_H), 0, [170, 178, 188], 1);
            if (i && lane.leftBoundary === 'dashed') {
                for (var y = top; y < top + CRUISE_LANE_H; y += 6.5) {
                    s.rect(safeX(x - 0.8), safeY(y), safeW(1.6), safeH(Math.min(4, top + CRUISE_LANE_H - y)), 0, [92, 98, 108], 1);
                }
            }
            var ah = CRUISE_LANE_H - 6, aw = Math.min(cell - 8, ah * 44 / 62);
            laneArrows(s, lane, state, x + (cell - aw) / 2, cy - ah / 2, aw, ah, D_GREEN, WHITE, [0, 0, 0]);
        });
    }
    // 风格 1 巡航：与风格 1 导航像素级对齐（红绿灯、限速、车道、底部白线、当前路名同坐标，切模式零跳动）。
    function renderCruiseStyle1(s, state, fs) {
        var s1 = 1 + (fs - 1) * 0.5;
        // 1. 左上红绿灯（原限速牌位置 x=12, cy=50，与导航模式同坐标，最多 3 组从左向右排布）
        var lights = state.trafficLights && state.trafficLights.length ? state.trafficLights.slice(0, 3) :
            (state.trafficLight ? [state.trafficLight] : []);
        var colors = { red: [255, 76, 72], green: [64, 240, 152], yellow: [255, 198, 45] };
        var curLeft = 12, lightCy = 50;
        for (var li = 0; li < lights.length; li++) {
            var light = lights[li];
            var lc = colors[light.color] || colors.yellow;
            var compact = lights.length > 2;
            var iconD = compact ? 30 : 36;
            var gap = compact ? 5 : 6;
            var lt = light.seconds !== null ? String(light.seconds) : (light.text || '注意');
            var lsz = safeFont(light.seconds !== null ? (compact ? 25 : 32) : (compact ? 14 : 16));
            drawTrafficIcon(s, safeX(curLeft + iconD / 2), safeY(lightCy), iconD, light.direction, lc);
            var tx = safeX(curLeft + iconD + gap);
            s.text(lt, tx, centeredTextY(s, lt, lightCy, lsz), lsz, WHITE, 0, light.seconds !== null);
            curLeft += iconD + gap + s.measure(lt, lsz) / SAFE_SCALE_X;
            if (li < lights.length - 1) {
                s.rect(safeX(curLeft + 7), safeY(lightCy - 12), safeW(1.5), safeH(24), 0, [110, 118, 128], 0.85);
                curLeft += 16;
            }
        }
        // 2. 左下限速/电子眼（位于速度表横线上方，与导航同坐标 cx=34, cy=166, d=44，左对齐 x=12）
        var hasSpeed = hasLimitSign(state);
        if (hasSpeed) {
            drawLimitSigns(s, state, 34, 166, 44, function(cx, cy, d, label) { drawSpeedSignD(s, cx, cy, d, label); });
        }
        // 3. 中部全宽车道（随 HUD 字号档位同步缩放，底缘固定在地平线上方，切模式零跳动；多车道时自动避让左下限速牌）
        var lanes = state.lanes || [];
        if (lanes.length) {
            var n = lanes.length;
            var laneH = Math.round(44 * s1);
            var cell = Math.min(Math.round(46 * s1), 408 / n);
            var x0 = (453 - cell * n) / 2;
            if (hasSpeed && x0 < 78) {
                var laneAvail = 441 - 78;
                cell = Math.min(cell, laneAvail / n);
                x0 = 78 + (laneAvail - cell * n) / 2;
            }
            var top = 188 - laneH - 5;
            lanes.forEach(function(lane, i) {
                var cx = x0 + i * cell;
                if (i && lane.leftBoundary === 'solid') s.rect(safeX(cx - 0.8), safeY(top), safeW(1.6), safeH(laneH), 0, [170, 178, 188], 1);
                if (i && lane.leftBoundary === 'dashed') {
                    for (var dy = top; dy < top + laneH; dy += 6) {
                        s.rect(safeX(cx - 0.8), safeY(dy), safeW(1.6), safeH(Math.min(3.5, top + laneH - dy)), 0, [88, 95, 106], 1);
                    }
                }
                var ah = Math.round(40 * s1), aw = Math.min(cell - 8, ah * 44 / 62);
                laneArrows(s, lane, state, cx + (cell - aw) / 2, top + laneH / 2 - ah / 2, aw, ah, D_GREEN, WHITE, [0, 0, 0]);
            });
        }
        // 4. 单地平线底栏：纯白基准线与导航进度条、原车车速上方白线平齐，左下角留空给原车车速
        var barX = 144, barW = 441 - barX, barY = 202, barH = 3, rowMid = 220;
        s.rect(safeX(barX), safeY(barY), safeW(barW), safeH(barH), safeH(barH / 2), WHITE, 1);
        if (state.currentRoad) {
            var crSz = safeFont(Math.min(24, 20.5 * s1));
            var cr = s.fitText(state.currentRoad, crSz, safeW(barW));
            s.text(cr, safeX(barX), centeredTextY(s, cr, rowMid, crSz), crSz, WHITE);
        }
        return s.pixels;
    }
    function renderCruise(s, state, fs, style) {
        if (style === 1) return renderCruiseStyle1(s, state, fs);
        drawCruiseStatusRow(s, state, fs, style);
        return s.pixels;
    }
    function renderStyle1(s, state, validationLabel, fs, dfs) {
        function rect(x, y, w, h, r, color) { s.rect(x, y, w, h, r, color, 1); }
        function text(str, x, y, size, color, maxWidth, bold) { return s.text(str, x, y, size, color, maxWidth, bold); }
        var s1 = 1 + (fs - 1) * 0.5;
        if (validationLabel) text(validationLabel, safeX(0), safeY(-18), safeFont(12), [255, 196, 64], safeW(453));

        // 1. 左上红绿灯（原限速牌位置 x=12, cy=50），左下速度表横线上方限速/电子眼（cx=34, cy=166, d=44），与巡航同坐标
        var light = pickNavTrafficLight(state);
        var lightRight = 0;
        if (light) {
            var lightColors = { red: [255, 76, 72], green: [64, 240, 152], yellow: [255, 198, 45] };
            var lc = lightColors[light.color] || lightColors.yellow;
            var lt = light.seconds !== null ? String(light.seconds) : (light.text || '注意');
            var lsz = safeFont(light.seconds !== null ? 32 : 16);
            var lightX = 12, lightCy = 50, iconD = 36, gap = 6;
            drawTrafficIcon(s, safeX(lightX + iconD / 2), safeY(lightCy), iconD, light.direction, lc);
            var tx = safeX(lightX + iconD + gap);
            text(lt, tx, centeredTextY(s, lt, lightCy, lsz), lsz, WHITE, 0, light.seconds !== null);
            lightRight = lightX + iconD + gap + s.measure(lt, lsz) / SAFE_SCALE_X;
        }
        var hasSpeed = hasLimitSign(state);
        if (hasSpeed) {
            drawLimitSigns(s, state, 34, 166, 44, function(cx, cy, d, label) { drawSpeedSignD(s, cx, cy, d, label); });
        }

        // 2. 中轴焦点：转向大箭头 + 大号距离，随 HUD 字号档位同步缩放并避让左上红绿灯
        var leftBound = lightRight > 0 ? lightRight + 10 : 16;
        var rightBound = 437;
        var heroMaxW = Math.max(80, Math.min(286, 2 * Math.min(226.5 - leftBound, rightBound - 226.5)));
        var hasDir = !!state.direction;
        var arrowSz = Math.round(62 * s1);
        var arrowW = hasDir ? arrowSz : 0, arrowGap = hasDir ? 10 : 0;
        var dist = nav.distance(state.distanceM);
        var digitSize = safeFont(44 * s1), unitSize = safeFont(20 * s1);
        var unitGap = dist.unit ? safeW(5) : 0;
        var distTotalW = s.measure(dist.value, digitSize) + unitGap + (dist.unit ? s.measure(dist.unit, unitSize) : 0);
        var maxDistW = safeW(Math.max(40, heroMaxW - arrowW - arrowGap));
        var fit = distTotalW > 0 ? Math.min(1, maxDistW / distTotalW) : 1;
        digitSize *= fit; unitSize *= fit;
        var dw = s.measure(dist.value, digitSize), uw = dist.unit ? s.measure(dist.unit, unitSize) : 0;
        var totalW = arrowW + arrowGap + (dw + unitGap + uw) / SAFE_SCALE_X;
        var hx = 226.5 - totalW / 2;
        var arrowY = Math.max(4, Math.round(50 - arrowSz / 2));
        var distBottom = Math.min(82, Math.round(arrowY + arrowSz * 0.82));
        if (hasDir) mainArrow(s, state, safeX(hx), safeY(arrowY), safeW(arrowSz), safeH(arrowSz));
        var dx = safeX(hx + arrowW + arrowGap);
        if (dist.value) text(dist.value, dx, inkBottomY(s, dist.value, distBottom, digitSize), digitSize, WHITE);
        if (dist.unit) text(dist.unit, dx + dw + unitGap, inkBottomY(s, dist.unit, distBottom, unitSize), unitSize, [214, 218, 224]);

        // 3. 居中目标路名 / 出口标牌
        var maxRoadW = 420;
        var exitTitle = state.exitLabel;
        var road = state.nextRoad || state.instruction;
        if (exitTitle) {
            var esz = safeFont(22 * s1);
            var et = s.fitText(exitTitle, esz, safeW(maxRoadW - 22));
            var ew = s.measure(et, esz) / SAFE_SCALE_X;
            var bw = ew + 22, bh = Math.round(30 * s1);
            s.borderedRect(safeX(226.5 - bw / 2), safeY(106 - bh / 2), safeW(bw), safeH(bh), safeH(7), [255, 196, 45], 0.24, [255, 210, 64], safeH(1.8));
            text(et, safeX(226.5 - ew / 2), centeredTextY(s, et, 106, esz), esz, WHITE, 0, true);
        } else if (road) {
            var rsz = safeFont(27 * s1);
            var rt = s.fitText(road, rsz, safeW(maxRoadW));
            var rw = s.measure(rt, rsz) / SAFE_SCALE_X;
            text(rt, safeX(226.5 - rw / 2), centeredTextY(s, rt, 106, rsz), rsz, WHITE);
        }

        // 4. 全宽独立车道区（随 HUD 字号档位同步缩放，底缘固定在地平线上方；多车道时自动避让左下限速牌）
        if (state.lanes.length) {
            var n = state.lanes.length;
            var laneH = Math.round(44 * s1);
            var cell = Math.min(Math.round(46 * s1), 408 / n);
            var x0 = (453 - cell * n) / 2;
            if (hasSpeed && x0 < 78) {
                var laneAvail = 441 - 78;
                cell = Math.min(cell, laneAvail / n);
                x0 = 78 + (laneAvail - cell * n) / 2;
            }
            var top = 188 - laneH - 5;
            state.lanes.forEach(function(lane, i) {
                var cx = x0 + i * cell;
                if (i && lane.leftBoundary === 'solid') rect(safeX(cx - 0.8), safeY(top), safeW(1.6), safeH(laneH), 0, [170, 178, 188]);
                if (i && lane.leftBoundary === 'dashed') {
                    for (var dy = top; dy < top + laneH; dy += 6) {
                        rect(safeX(cx - 0.8), safeY(dy), safeW(1.6), safeH(Math.min(3.5, top + laneH - dy)), 0, [88, 95, 106]);
                    }
                }
                var ah = Math.round(40 * s1), aw = Math.min(cell - 8, ah * 44 / 62);
                laneArrows(s, lane, state, cx + (cell - aw) / 2, top + laneH / 2 - ah / 2, aw, ah, D_GREEN, D_GRAY, [0, 0, 0]);
                if (lane.recommended) {
                    var rw2 = Math.min(Math.round(30 * s1), cell - 10);
                    rect(safeX(cx + (cell - rw2) / 2), safeY(top + laneH + 2), safeW(rw2), safeH(3.5), safeH(1.75), D_GREEN);
                }
            });
        }

        // 5. 单地平线底栏：进度条与原车车速上方白线平齐，路名与 ETA 随 HUD 字号档位缩放（封顶 25 避免超出画布下缘）
        var barX = 144, barW = 441 - barX, barY = 202, barH = 3, rowMid = 220;
        rect(safeX(barX), safeY(barY), safeW(barW), safeH(barH), safeH(barH / 2), [102, 112, 124]);
        if (state.initialDistanceM > 0 && state.distanceM !== null) {
            var p = 1 - Math.min(1, state.distanceM / state.initialDistanceM);
            if (p > 0) {
                rect(safeX(barX), safeY(barY), safeW(barW * p), safeH(barH), safeH(barH / 2), WHITE);
                drawGlowDot(s, safeX(barX + barW * p), safeY(barY + barH / 2), safeW(7.5), safeH(7.5), WHITE);
            }
        }
        var botSz = safeFont(Math.min(24, 20.5 * s1));
        var etaLine = formatEtaCompact(state), etaW = 0;
        if (etaLine) {
            etaLine = s.fitText(etaLine, botSz, safeW(state.currentRoad ? 195 : barW));
            etaW = s.measure(etaLine, botSz) / SAFE_SCALE_X;
            text(etaLine, safeX(441 - etaW), centeredTextY(s, etaLine, rowMid, botSz), botSz, WHITE);
        }
        if (state.currentRoad) {
            var cr = s.fitText(state.currentRoad, botSz, safeW(Math.max(0, 441 - barX - (etaW ? etaW + 12 : 0))));
            text(cr, safeX(barX), centeredTextY(s, cr, rowMid, botSz), botSz, WHITE);
        }
        return s.pixels;
    }
    function directionLabel(dir) {
        var map = {
            left: '左转进入', right: '右转进入', straight: '直行进入',
            slight_left: '向左前方行驶', slight_right: '向右前方行驶',
            sharp_left: '向左后方转弯', sharp_right: '向右后方转弯',
            uturn: '前方掉头', roundabout: '进入环岛', arrive: '到达目的地',
            merge_left: '向左汇入', merge_right: '向右汇入'
        };
        return map[dir] || '';
    }
    // 当前动作和车道箭头分支能对上的方向。急转、稍向按普通左右转对照，其余动作（环岛、到达、
    // 合流）不和车道箭头比较。
    var LANE_MANEUVERS = { left: ['left'], right: ['right'], straight: ['straight'], uturn: ['uturn'],
        slight_left: ['slight_left', 'left'], slight_right: ['slight_right', 'right'],
        sharp_left: ['left'], sharp_right: ['right'] };
    function laneKeys(lane) {
        var combined = nav.laneIcon(lane.directions);
        return (combined ? [combined] : lane.directions).map(arrows.keyFor).filter(Boolean);
    }
    // spec.md 第 6 节：推荐车道只点亮要走的那一支；车道箭头里没有当前动作时整条车道按非推荐处理。
    // 车机给了可跟随方向时，从中优先挑当前动作；没给时用当前动作本身去匹配箭头。
    function laneLighting(lane, direction) {
        var keys = laneKeys(lane);
        var inArrow = function(name) { return keys.some(function(key) { return arrows.hasBranch(key, name); }); };
        // 公交车道必须能走当前转向。车机给了可跟随方向时，还必须匹配其中之一。
        if (lane.kind === 'bus') {
            var wantedBus = LANE_MANEUVERS[direction] || [];
            var followBus = lane.follow.map(arrows.branchFor);
            var litBus = lane.recommended && wantedBus.filter(function(name) {
                return inArrow(name) && (!followBus.length || followBus.indexOf(name) >= 0);
            })[0];
            return litBus ? { recommended: true, lit: litBus } : { recommended: false, lit: null };
        }
        if (!lane.recommended || !keys.length) return { recommended: lane.recommended, lit: null };
        var wanted = LANE_MANEUVERS[direction] || null;
        var follow = (lane.follow || []).map(arrows.branchFor).filter(inArrow);
        if (follow.length) {
            var matched = wanted && wanted.filter(function(name) { return follow.indexOf(name) >= 0; })[0];
            return { recommended: true, lit: matched || follow[0] };
        }
        if (!wanted) return { recommended: true, lit: null };
        var hit = wanted.filter(inArrow)[0];
        return hit ? { recommended: true, lit: hit } : { recommended: false, lit: null };
    }
    // 从多方向车道中选出单个满格图标，避免 3 方向或非标准组合被拆成多个极窄箭头并排缩成 1/N。
    function pickLaneKey(lane) {
        var dirs = lane.directions || [];
        var combined = nav.laneIcon(dirs);
        if (combined) return arrows.keyFor(combined);
        var lit = lane.recommended && lane.lit ? lane.lit : null;
        // 与车道亮灭判断用同一套归一：只把急转并入普通转弯，向左/右偏保持自己的箭头形状。
        var norm = arrows.branchFor;
        if (lit) {
            var litNorm = norm(lit);
            // 优先将推荐方向与直行（或另一方向）配成标准双方向组合图标，既满格又保留分支明暗对比。
            var others = dirs.filter(function(d) { return norm(d) !== litNorm; });
            others.sort(function(a, b) { return (a === 'straight' ? -1 : 0) - (b === 'straight' ? -1 : 0); });
            for (var i = 0; i < others.length; i++) {
                var pair = nav.laneIcon([litNorm, norm(others[i])]);
                var pairKey = pair && arrows.keyFor(pair);
                if (pairKey && arrows.hasBranch(pairKey, lit)) return pairKey;
            }
            var litKey = arrows.keyFor(lit);
            if (litKey) return litKey;
        }
        // 非推荐车道：优先找标准双方向组合（含直行优先），否则满格画首个方向。
        var sorted = dirs.slice().sort(function(a, b) { return (a === 'straight' ? -1 : 0) - (b === 'straight' ? -1 : 0); });
        for (var a = 0; a < sorted.length; a++) {
            for (var b = a + 1; b < sorted.length; b++) {
                var c = nav.laneIcon([norm(sorted[a]), norm(sorted[b])]);
                if (c) return arrows.keyFor(c);
            }
        }
        for (var k = 0; k < dirs.length; k++) {
            var fallback = arrows.keyFor(dirs[k]);
            if (fallback) return fallback;
        }
        return null;
    }
    // 车道箭头：推荐车道用 on 色，只点亮 lane.lit；非推荐车道整个画成 gray。
    // bg 是箭头所在底块的颜色，用来混合出暗色。box 是安全区坐标。
    function laneArrows(s, lane, state, x, y, w, h, on, gray, bg) {
        // spec.md 第 9 节：不推荐的公交车道画灰色车道图标。车机推荐的公交车道照常画亮的箭头，
        // 右下角叠一个公交角标。
        var icon = lane.kind && arrows.laneIcon(lane.kind);
        if (icon && !lane.recommended) {
            s.laneIcon(icon, safeX(x), safeY(y), safeW(w), safeH(h), gray);
            return;
        }
        var key = pickLaneKey(lane);
        // 在格子右下角给公交图标留位置，避免图标盖住右转箭尖。
        var badgeWidth = icon ? Math.min(w * 0.37, h * 0.34) : 0;
        var gap = icon ? Math.min(2, w * 0.08) : 0;
        if (key) {
            s.turnArrow(key, lane.recommended ? lane.lit : null, safeX(x), safeY(y), safeW(w - badgeWidth - gap), safeH(h),
                lane.recommended ? on : gray, { view: arrows.LANE_VIEW, bg: bg });
        }
        if (icon) {
            var badgeHeight = badgeWidth * 62 / 44;
            s.laneIcon(icon, safeX(x + w - badgeWidth), safeY(y + h - badgeHeight), safeW(badgeWidth), safeH(badgeHeight), on);
        }
    }
    // 实心车道色块每侧的缩进（安全区单位）。车道多、色块窄时按比例减小。
    function laneInset(width) { return Math.min(5, width * 0.12); }
    function drawLaneBoundary(s, x, y, type) {
        if (type === 'solid') s.rect(safeX(x), safeY(y), safeW(0.9), safeH(44), 0, LANE_LINE, 1);
        if (type === 'dashed') {
            for (var i = 0; i < 4; i++) s.rect(safeX(x), safeY(y + i * 12), safeW(0.9), safeH(7), 0, LANE_LINE, 1);
        }
    }
    function formatEtaCompact(state) {
        var parts = [];
        if (state.arrivalClock) parts.push(state.arrivalClock + ' 到达');
        else if (state.remainingTimeS !== null) parts.push(Math.ceil(state.remainingTimeS / 60) + ' 分钟');
        else if (state.arrivalUnix !== null) {
            var dt = new Date((state.arrivalUnix + 8 * 3600) * 1000);
            parts.push(('0' + dt.getUTCHours()).slice(-2) + ':' + ('0' + dt.getUTCMinutes()).slice(-2) + ' 到达');
        }
        if (state.remainingDistanceM !== null) {
            var d = nav.distance(state.remainingDistanceM);
            parts.push(d.value + ' ' + d.unit);
        }
        return parts.join(' · ');
    }
    // 限速牌和电子眼。C 是当前路段限速，K 是电子眼限速（state.speedCamera）。
    // - 没有电子眼：画一块 C。
    // - 有电子眼、C 未知或 C 等于 K：画一块 K，这块牌闪烁（cameraBlink 为假的那一帧不画）。
    // - C 和 K 不同：主牌 C 不闪，K 画成小牌叠在主牌右上角，小牌闪烁；主牌太小（风格 1 顶栏）时小牌并排在左边。
    // 电子眼距离（读得出时）不闪，写在牌下方；底栏的牌写在上方；风格 1 顶栏写在左边。
    // sign(cx, cy, d, text) 按当前风格画一块牌，坐标是安全区单位。返回这组图形最左边的 x。
    var CAMERA_DISTANCE_FONT = 14, CAMERA_BADGE_SCALE = 0.54, CAMERA_BADGE_HALO = 2;
    function drawLimitSigns(s, state, cx, cy, d, sign) {
        var C = state.speedLimitKmh, cam = state.speedCamera, K = cam ? cam.limitKmh : null;
        var leftmost = cx - d / 2;
        if (cam && cam.textOnly) {
            if (state.cameraBlink) sign(cx, cy, d, null);
            return leftmost;
        }
        if (K === null) {
            if (C !== null) sign(cx, cy, d, String(C));
            return leftmost;
        }
        var merged = C === null || C === K, side = false, sd = 0, sx = cx, sy = cy;
        if (merged) {
            if (state.cameraBlink) sign(cx, cy, d, String(K));
        } else {
            sign(cx, cy, d, String(C));
            if (d < 40) { side = true; sd = d * 0.8; sx = cx - d / 2 - sd / 2 - 4; sy = cy; leftmost = sx - sd / 2; }
            else { sd = d * CAMERA_BADGE_SCALE; sx = Math.min(cx + d * 0.5, 452 - sd / 2); sy = Math.max(cy - d * 0.52, sd / 2 + 1); }
            if (state.cameraBlink) {
                // 小牌外面先铺一圈深色，和主牌分开。
                var halo = [];
                for (var k = 0; k < 32; k++) halo.push([safeX(sx + (sd / 2 + CAMERA_BADGE_HALO) * Math.cos(k * Math.PI / 16)), safeY(sy + (sd / 2 + CAMERA_BADGE_HALO) * Math.sin(k * Math.PI / 16))]);
                if (!side) s.shape([halo], [12, 12, 14]);
                sign(sx, sy, sd, String(K));
            }
        }
        if (cam.distanceM === null || cam.distanceM === undefined) return leftmost;
        var dist = nav.distance(cam.distanceM), label = dist.value + ' ' + dist.unit;
        var size = safeFont(CAMERA_DISTANCE_FONT), w = s.measure(label, size) / SAFE_SCALE_X, x, y;
        if (d < 40) {
            x = (side ? sx - sd / 2 : cx - d / 2) - 5 - w;
            y = cy - CAMERA_DISTANCE_FONT * 0.62;
            leftmost = x;
        } else if (cy > 120) {
            x = merged ? cx - w / 2 : cx + d * 0.15 - w;
            y = cy - d / 2 - 4 - CAMERA_DISTANCE_FONT;
        } else {
            x = cx - w / 2;
            y = cy + d / 2 + 3;
        }
        s.text(label, safeX(x), safeY(y), size, [255, 196, 64]);
        return leftmost;
    }
    // 限速牌的左边界，用于给左边的文字留空。
    function limitSignsLeft(s, state, cx, d) {
        var probe = { text: function() { return 0; }, shape: function() {}, measure: s.measure.bind(s) };
        return drawLimitSigns(probe, state, cx, 0, d, function() {});
    }
    function hasLimitSign(state) { return state.speedLimitKmh !== null || !!state.speedCamera; }
    function whiteSign(s) {
        return function(cx, cy, d, text) {
            if (text === null) drawCameraBadge(s, cx, cy, d);
            else drawSpeedSignWhite(s, safeX(cx), safeY(cy), safeW(d), safeH(d), text);
        };
    }
    // 百度地图风格电子眼图标：红圈白底 + 黑色斜向枪机监控摄像头（带左上小白点、右侧镜头罩与左下支架）。
    function drawCameraBadge(s, cx, cy, d) {
        var red = [229, 40, 45], black = [17, 17, 17];
        var rx = safeW(d / 2), ry = safeH(d / 2), x0 = safeX(cx), y0 = safeY(cy), inner = 0.80;
        var rad = Math.min(rx, ry);
        for (var y = Math.floor(y0 - ry - 1); y < Math.ceil(y0 + ry + 1); y++) {
            for (var x = Math.floor(x0 - rx - 1); x < Math.ceil(x0 + rx + 1); x++) {
                var r = Math.hypot((x + 0.5 - x0) / rx, (y + 0.5 - y0) / ry);
                var outer = Math.max(0, Math.min(1, (1 - r) * rad + 0.5));
                if (!outer) continue;
                var inRing = Math.max(0, Math.min(1, (r - inner) * rad + 0.5));
                s.pixel(x, y, WHITE, outer * (1 - inRing));
                if (inRing > 0) s.pixel(x, y, red, outer * inRing);
            }
        }
        var ang = 28 * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
        var bcx = cx + 0.015 * d, bcy = cy - 0.025 * d;
        var sc = 1.22;
        function pt(lx, ly) {
            return [safeX(bcx + (lx * ca - ly * sa) * d * sc), safeY(bcy + (lx * sa + ly * ca) * d * sc)];
        }
        function roundRect(x1, y1, x2, y2, cr) {
            var pts = [], corners = [
                [x2 - cr, y1 + cr, -Math.PI / 2, 0],
                [x2 - cr, y2 - cr, 0, Math.PI / 2],
                [x1 + cr, y2 - cr, Math.PI / 2, Math.PI],
                [x1 + cr, y1 + cr, Math.PI, 3 * Math.PI / 2]
            ];
            for (var c = 0; c < 4; c++) {
                var cc = corners[c];
                for (var i = 0; i <= 4; i++) {
                    var a = cc[2] + (cc[3] - cc[2]) * i / 4;
                    pts.push(pt(cc[0] + cr * Math.cos(a), cc[1] + cr * Math.sin(a)));
                }
            }
            return pts;
        }
        // 主机身
        s.shape([roundRect(-0.215, -0.105, 0.145, 0.105, 0.038)], black);
        // 右侧阶梯镜头罩（与机身留窄白缝）
        s.shape([roundRect(0.172, -0.078, 0.235, 0.078, 0.018)], black);
        // 左下斜向安装支架
        s.shape([[
            pt(-0.085, 0.095),
            pt(0.01, 0.095),
            [safeX(cx - 0.10 * d), safeY(cy + 0.24 * d)],
            [safeX(cx - 0.25 * d), safeY(cy + 0.24 * d)],
            [safeX(cx - 0.25 * d), safeY(cy + 0.18 * d)],
            [safeX(cx - 0.135 * d), safeY(cy + 0.18 * d)]
        ]], black);
        // 左上角白色指示点
        var dot = [];
        for (var k = 0; k < 16; k++) {
            var ka = k * Math.PI / 8;
            dot.push(pt(-0.145 + 0.031 * Math.cos(ka), -0.038 + 0.031 * Math.sin(ka)));
        }
        s.shape([dot], WHITE);
    }
    function drawSpeedSignWhite(s, cx, cy, w, h, limitStr) {
        var rx = w / 2, ry = h / 2, inner = 0.77;
        var red = [225, 42, 46];
        for (var y = Math.floor(cy - ry); y < Math.ceil(cy + ry); y++) {
            for (var x = Math.floor(cx - rx); x < Math.ceil(cx + rx); x++) {
                var r = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
                if (r >= 1.06) continue;
                var outerCov = Math.max(0, Math.min(1, (1 - r) * 8));
                if (r <= inner) {
                    s.pixel(x, y, WHITE, outerCov);
                } else {
                    var mix = Math.max(0, Math.min(1, (r - inner) * 10));
                    var c = [
                        WHITE[0] + (red[0] - WHITE[0]) * mix,
                        WHITE[1] + (red[1] - WHITE[1]) * mix,
                        WHITE[2] + (red[2] - WHITE[2]) * mix
                    ];
                    s.pixel(x, y, c, outerCov);
                }
            }
        }
        // 字号按 44 的牌设计，小牌（风格 1 顶栏 36）按比例缩小，大牌不放大。
        var sz = (limitStr.length === 3 ? 17 : 21) * Math.min(1, w / safeW(44));
        var fsz = safeFont(sz);
        var bounds = Array.from(limitStr).reduce(function(b, ch) {
            var g = s.font && s.font.glyph(ch);
            return g ? [Math.min(b[0], g.y / 64), Math.max(b[1], g.y / 64 + g.h / (g.s || 64))] : b;
        }, [Infinity, -Infinity]);
        var mid = isFinite(bounds[0]) ? (bounds[0] + bounds[1]) / 2 : 0.5;
        s.text(limitStr, cx - s.measure(limitStr, fsz) / 2, cy - mid * fsz, fsz, [18, 20, 24]);
    }
    function drawGlowDot(s, cx, cy, w, h, color) {
        var rx = w / 2, ry = h / 2;
        var grx = rx * 1.6, gry = ry * 1.6;
        for (var y = Math.floor(cy - gry); y < Math.ceil(cy + gry); y++) {
            for (var x = Math.floor(cx - grx); x < Math.ceil(cx + grx); x++) {
                var r = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
                if (r <= 1.05) {
                    s.pixel(x, y, color, Math.max(0, Math.min(1, (1 - r) * 8)));
                } else if (r < 1.6) {
                    var glow = Math.pow(1 - (r - 1) / 0.6, 2) * 0.32;
                    s.pixel(x, y, color, glow);
                }
            }
        }
    }
    function renderStyle2(s, state, validationLabel, fs, dfs) {
        function rect(x, y, w, h, r, color, a) { s.rect(x, y, w, h, r, color, a === undefined ? 1 : a); }
        function text(str, x, y, size, color, maxWidth) { return s.text(str, x, y, size, color, maxWidth); }
        if (validationLabel) text(validationLabel, safeX(0), safeY(-18), safeFont(12), [255, 196, 64], safeW(453));

        var contentX = 116, distanceX = 8;

        // 1. 左侧悬浮大箭头 + 下方大号距离
        if (state.direction) {
            mainArrowFilled(s, state, safeX(16), safeY(10), safeW(89), safeH(88));
        }
        var dist = nav.distance(state.distanceM);
        var digitSize = safeFont(38 * dfs), unitSize = safeFont(18 * dfs);
        var dwTotal = s.measure(dist.value, digitSize) + safeW(4) + s.measure(dist.unit, unitSize);
        // 长距离文字缩到车道左侧，给车道留 10 个安全区像素。
        var fit = Math.min(1, safeW(contentX - distanceX - 10) / dwTotal);
        digitSize *= fit; unitSize *= fit;
        var dw = text(dist.value, safeX(distanceX), safeY(106) + safeFont(38) - digitSize, digitSize, WHITE);
        text(dist.unit, safeX(distanceX) + dw + safeW(4), safeY(106) + safeFont(36) - unitSize, unitSize, [184, 192, 200]);

        // 2. 顶部中间动作副标题 + 大号目标路名 + 右上角白底红圈限速
        var sub = state.exitLabel || directionLabel(state.direction);
        if (sub) text(sub, safeX(contentX), safeY(5), safeFont(17 * fs), [158, 166, 176], safeW(240));
        var road = state.nextRoad || state.instruction;
        if (road) text(road, safeX(contentX), safeY(28), safeFont(27 * fs), WHITE, safeW(242));
        drawStyleAlerts(s, state, 2);

        // 3. 中右部：实心亮绿推荐车道胶囊 + 右侧红绿灯药丸
        var light = state.trafficLight;
        var laneAreaW = light ? 214 : 302;
        if (state.lanes.length) {
            var n = state.lanes.length;
            var gap = 6;
            var pillW = Math.min(48, (laneAreaW - gap * (n - 1)) / n);
            var pillH = 44;
            state.lanes.forEach(function(lane, i) {
                var px = contentX + i * (pillW + gap);
                if (i) drawLaneBoundary(s, px - gap / 2, 78, lane.leftBoundary);
                var fill = lane.recommended ? [74, 232, 156] : [29, 33, 39];
                // 色块两侧各缩进几像素，不贴到虚实线上，绿块看起来不会太宽。
                var inset = laneInset(pillW);
                rect(safeX(px + inset), safeY(78), safeW(pillW - inset * 2), safeH(pillH), safeH(10), fill, 1);
                var ah = Math.min(30, pillH - 10);
                laneArrows(s, lane, state, px + inset + 3, 78 + (pillH - ah) / 2, pillW - inset * 2 - 6, ah,
                    [11, 18, 14], [138, 145, 154], fill);
            });
        }

        // 4. 底部全宽节点进度条 + 底部当前路名与整合 ETA
        if (state.initialDistanceM > 0 && state.distanceM !== null) {
            var p = 1 - Math.min(1, state.distanceM / state.initialDistanceM);
            rect(safeX(8), safeY(156), safeW(438), safeH(5), safeH(2.5), [46, 50, 56], 1);
            if (p > 0) rect(safeX(8), safeY(156), safeW(438 * p), safeH(5), safeH(2.5), WHITE, 1);
            var kx = 8 + 438 * p;
            rect(safeX(kx - 5.5), safeY(153), safeW(11), safeH(11), safeH(5.5), WHITE, 1);
        } else {
            rect(safeX(8), safeY(158), safeW(438), safeH(1), 0, [42, 46, 52], 1);
        }
        var etaLine = formatEtaCompact(state), esz = safeFont(18.5 * fs), etaW = 0;
        if (etaLine) {
            etaLine = s.fitText(etaLine, esz, safeW(235));
            etaW = s.measure(etaLine, esz) / SAFE_SCALE_X;
            text(etaLine, safeX(446 - etaW), centeredTextY(s, etaLine, 181, esz), esz, WHITE);
        }
        if (state.currentRoad) {
            var crSz = safeFont(20 * fs);
            var cr = s.fitText(state.currentRoad, crSz, safeW(446 - 8 - etaW - 14));
            text(cr, safeX(8), centeredTextY(s, cr, 181, crSz), crSz, WHITE);
        }
        return s.pixels;
    }
    // 方案 D（合并优化版）。设计稿 906×400 @2x 正好是 453×200 安全区，坐标按设计稿除以 2。
    var D_GREEN = [61, 220, 151], D_GRAY = [125, 131, 140], D_SUB = [154, 160, 168];
    // 按实际字形墨迹把一行字的底边放到 bottom（安全区坐标）。
    function inkBottomY(s, value, bottom, size) {
        var maxY = Array.from(value).reduce(function(b, ch) {
            var glyph = s.font.glyph(ch);
            return glyph ? Math.max(b, glyph.y / 64 + glyph.h / (glyph.s || 64)) : b;
        }, 0);
        return safeY(bottom) - maxY * size;
    }
    // 方案 D 的限速牌：硬边红圈，没有渐变。尺寸为安全区单位。
    function drawSpeedSignD(s, cx, cy, d, limitStr) {
        if (limitStr === null) return drawCameraBadge(s, cx, cy, d);
        var r = safeH(d / 2), ring = safeH(3), red = [229, 40, 45];
        var x0 = safeX(cx), y0 = safeY(cy);
        for (var y = Math.floor(y0 - r - 1); y < Math.ceil(y0 + r + 1); y++) {
            for (var x = Math.floor(x0 - r - 1); x < Math.ceil(x0 + r + 1); x++) {
                var dist = Math.hypot(x + 0.5 - x0, y + 0.5 - y0);
                var outer = Math.max(0, Math.min(1, r - dist + 0.5));
                if (!outer) continue;
                var inRing = Math.max(0, Math.min(1, dist - (r - ring) + 0.5));
                s.pixel(x, y, WHITE, outer * (1 - inRing));
                if (inRing) s.pixel(x, y, red, outer * inRing);
            }
        }
        var fsz = safeFont((limitStr.length === 3 ? 17 : 21) * Math.min(1, d / 44));
        s.text(limitStr, x0 - s.measure(limitStr, fsz) / 2, centeredTextY(s, limitStr, cy, fsz), fsz, [17, 17, 17], 0, true);
    }
    // 方案 D 的车道线：2 单位宽，虚线暗灰 4 实 2.5 空，实线浅灰，y 84–131。
    function drawLaneBoundaryD(s, x, type) {
        if (type === 'solid') s.rect(safeX(x - 1), safeY(84), safeW(2), safeH(47), 0, [179, 179, 179], 1);
        if (type === 'dashed') {
            for (var y = 84; y < 131; y += 6.5) s.rect(safeX(x - 1), safeY(y), safeW(2), safeH(Math.min(4, 131 - y)), 0, [77, 77, 77], 1);
        }
    }
    function renderStyle3(s, state, validationLabel, fs, dfs) {
        function rect(x, y, w, h, r, color, a) { s.rect(x, y, w, h, r, color, a === undefined ? 1 : a); }
        function text(str, x, y, size, color, maxWidth, bold) { return s.text(str, x, y, size, color, maxWidth, bold); }
        if (validationLabel) text(validationLabel, safeX(0), safeY(-18), safeFont(12), [255, 196, 64], safeW(453));

        var contentX = 124, laneX = contentX - 1, distanceX = 15;

        // 1. 左上：大号渐变主箭头（64×64 视图，实际图形约占 x 15–86、y 9–95）
        if (state.direction) mainArrow(s, state, safeX(-1), safeY(5), safeW(102), safeH(102));
        // 距离数字和单位底边对齐在 y 143，距车道区左边留 10 个安全区单位。
        var dist = nav.distance(state.distanceM);
        var digitSize = safeFont(40 * dfs), unitSize = safeFont(18 * dfs);
        var distW = s.measure(dist.value, digitSize) + safeW(6) + s.measure(dist.unit, unitSize);
        var fit = Math.min(1, safeW(laneX - distanceX - 10) / distW);
        digitSize *= fit; unitSize *= fit;
        var dw = text(dist.value, safeX(distanceX), inkBottomY(s, dist.value, 143, digitSize), digitSize, WHITE);
        if (dist.unit) text(dist.unit, safeX(distanceX) + dw + safeW(6), inkBottomY(s, dist.unit, 143, unitSize), unitSize, [214, 218, 224]);

        // 2. 右上：动作副标题 + 大号目标路名 + 红绿灯倒计时 + 限速牌
        var light = pickNavTrafficLight(state), hasSpeed = hasLimitSign(state);
        var titleRight = hasSpeed ? 390 : 440;
        if (light) {
            var lightColors = { red: [255, 82, 72], green: [61, 220, 151], yellow: [255, 198, 45] };
            var lc = lightColors[light.color] || lightColors.yellow;
            var lt = light.seconds !== null ? String(light.seconds) : light.text || '注意';
            var lsz = safeFont(light.seconds !== null ? 26 : 16);
            var textRight = hasSpeed ? 377 : 440;
            var tx = safeX(textRight) - s.measure(lt, lsz);
            drawTrafficIcon(s, tx - safeW(20), safeY(34), 28, light.direction, lc);
            text(lt, tx, centeredTextY(s, lt, 34, lsz), lsz, lc, 0, light.seconds !== null);
            titleRight = Math.min(titleRight, (tx - safeX(0)) / SAFE_SCALE_X - 42);
        }
        if (hasSpeed) drawLimitSigns(s, state, 418, 34, 44, function(cx, cy, d, text) { drawSpeedSignD(s, cx, cy, d, text); });
        var sub = state.exitLabel || directionLabel(state.direction);
        var subSize = safeFont(16 * fs);
        if (sub) {
            sub = s.fitText(sub, subSize, safeW(titleRight - contentX));
            text(sub, safeX(contentX), centeredTextY(s, sub, 20, subSize), subSize, D_SUB);
        }
        var road = state.nextRoad || state.instruction;
        var roadSize = safeFont(29 * fs);
        if (road) {
            road = s.fitText(road, roadSize, safeW(titleRight - contentX));
            text(road, safeX(contentX), centeredTextY(s, road, 52, roadSize), roadSize, WHITE);
        }

        // 3. 车道行：透明底，箭头 24×34，车道之间画虚实线，推荐车道下方画绿线
        if (state.lanes.length) {
            var n = state.lanes.length;
            var cellW = Math.min(41.5, 292 / n);
            state.lanes.forEach(function(lane, i) {
                var cx = laneX + i * cellW;
                if (i) drawLaneBoundaryD(s, cx, lane.leftBoundary);
                var aw = Math.min(24, cellW - 8), ah = aw * 62 / 44;
                laneArrows(s, lane, state, cx + (cellW - aw) / 2, 106 - ah / 2, aw, ah, D_GREEN, D_GRAY, [0, 0, 0]);
                if (lane.recommended) {
                    var bw = Math.min(30, cellW - 10);
                    rect(safeX(cx + (cellW - bw) / 2), safeY(128), safeW(bw), safeH(3), safeH(1.5), D_GREEN);
                }
            });
        }

        // 4. 底部：全宽进度条 + 当前路名 + 剩余时间和里程
        rect(safeX(14), safeY(157.5), safeW(425), safeH(5), safeH(2.5), [51, 53, 58]);
        if (state.initialDistanceM > 0 && state.distanceM !== null) {
            var p = 1 - Math.min(1, state.distanceM / state.initialDistanceM);
            if (p > 0) rect(safeX(14), safeY(157.5), safeW(425 * p), safeH(5), safeH(2.5), WHITE);
        }
        var etaLine = formatEtaCompact(state), esz = safeFont(18.5 * fs), etaW = 0;
        if (etaLine) {
            etaLine = s.fitText(etaLine, esz, safeW(235));
            etaW = s.measure(etaLine, esz) / SAFE_SCALE_X;
            text(etaLine, safeX(439 - etaW), centeredTextY(s, etaLine, 180, esz), esz, WHITE);
        }
        if (state.currentRoad) {
            var crSize = safeFont(20 * fs);
            var cr = s.fitText(state.currentRoad, crSize, safeW(439 - 14 - etaW - 16));
            text(cr, safeX(14), centeredTextY(s, cr, 180, crSize), crSize, WHITE);
        }
        return s.pixels;
    }
    // 风格编号只有 1、2、3。其他值（包括旧版本存下的编号）一律按风格 1。
    var STYLE_COUNT = 3;
    function normalizeStyle(style) {
        return Number.isInteger(style) && style >= 1 && style <= STYLE_COUNT ? style : 1;
    }
    function render(raw, font, validationLabel, fontPct, style) {
        var state = nav.snapshot(raw), s = new Surface(font);
        // 每帧先统一决定车道亮灭，各风格的底块、底线和箭头都按这个结果画。
        state.lanes = state.lanes.map(function(lane) {
            var l = laneLighting(lane, state.direction);
            return Object.assign({}, lane, { recommended: l.recommended, lit: l.lit });
        });
        style = normalizeStyle(style);
        var fs = typeof fontPct === 'number' && fontPct >= 80 && fontPct <= 150 ? fontPct / 100 : 1;
        if (style >= 2) fs = Math.min(fs, 1);
        var dfs = 1 + (fs - 1) * 0.5;
        if (state.state === 'inactive') return s.pixels;
        if (state.state === 'cruising') return renderCruise(s, state, fs, style);
        if (state.state === 'rerouting') {
            if (validationLabel) s.text(validationLabel, safeX(0), safeY(-18), safeFont(12), [255, 196, 64], safeW(453));
            s.text('正在重新规划路线', safeX(0), safeY(86), safeFont(20 * fs), WHITE, safeW(453));
            return s.pixels;
        }
        if (state.state === 'arrived') {
            if (validationLabel) s.text(validationLabel, safeX(0), safeY(-18), safeFont(12), [255, 196, 64], safeW(453));
            mainArrowFilled(s, { direction: 'arrive', roundaboutExit: null }, safeX(22), safeY(52), safeW(92), safeH(92));
            var sub = state.nextRoad || state.instruction;
            var titleSize = safeFont(28 * fs);
            if (sub) {
                s.text('已到达目的地', safeX(132), safeY(62), titleSize, WHITE, safeW(308));
                s.text(sub, safeX(132), safeY(108), safeFont(18 * fs), [170, 178, 188], safeW(308));
            } else {
                s.text('已到达目的地', safeX(132), centeredTextY(s, '已到达目的地', 98, titleSize), titleSize, WHITE, safeW(308));
            }
            return s.pixels;
        }
        if (style === 2) return renderStyle2(s, state, validationLabel, fs, dfs);
        if (style === 3) return renderStyle3(s, state, validationLabel, fs, dfs);
        return renderStyle1(s, state, validationLabel, fs, dfs);
    }
    function strings(state) {
        // 字体在浏览器中按需准备。数字和固定状态文案也包含在内。
        return [state.currentRoad || '', state.nextRoad || '', state.instruction || '', state.exitLabel || '',
            trip(nav.snapshot(state)).join(' '), '0123456789.—mk正在重新规划路线已到达目的地'];
    }
    // 单独画一个箭头，供验收测试和预览使用：size×size 的 64×64 视图放在左上角。
    function renderArrow(key, lit, size, on, bg) {
        var s = new Surface(null);
        s.turnArrow(key, lit, 0, 0, size, size, on, { bg: bg });
        return s.pixels;
    }
    return { render: render, normalizeStyle: normalizeStyle, styleCount: STYLE_COUNT, renderArrow: renderArrow, strings: strings, width: W, height: H };
}));
