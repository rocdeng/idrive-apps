'use strict';
var ClusterRender = require('./hud_cluster_render_client.js').ClusterRender;

var HUD_W = 800, HUD_H = 480;

// 比较两帧 800x480 RGBA，返回最小脏矩形打包像素；变化面 >= 75% 时回退整帧。
function diffDirtyRect(prev, next) {
    var total = HUD_W * HUD_H;
    if (!prev || !next || prev.length !== total * 4 || next.length !== total * 4) return { whole: true };
    var a = new Uint32Array(prev.buffer, prev.byteOffset, total);
    var b = new Uint32Array(next.buffer, next.byteOffset, total);
    var minX = HUD_W, minY = HUD_H, maxX = -1, maxY = -1;
    for (var y = 0; y < HUD_H; y++) {
        var row = y * HUD_W;
        var rowMin = -1, rowMax = -1;
        for (var x = 0; x < HUD_W; x++) {
            if (a[row + x] !== b[row + x]) {
                if (rowMin < 0) rowMin = x;
                rowMax = x;
            }
        }
        if (rowMin >= 0) {
            if (y < minY) minY = y;
            maxY = y;
            if (rowMin < minX) minX = rowMin;
            if (rowMax > maxX) maxX = rowMax;
        }
    }
    if (maxX < 0) return null;
    var dw = maxX - minX + 1, dh = maxY - minY + 1;
    if (dw * dh * 4 >= total * 3) return { whole: true };
    var out = Buffer.allocUnsafe(dw * dh * 4);
    var rowBytes = dw * 4;
    for (var dy = 0; dy < dh; dy++) {
        var srcOff = ((minY + dy) * HUD_W + minX) * 4;
        next.copy(out, dy * rowBytes, srcOff, srcOff + rowBytes);
    }
    return { x: minX, y: minY, w: dw, h: dh, pixels: out };
}

function computeLayout(layout) {
    var l = layout || {};
    var pct = typeof l.widthPct === 'number' && l.widthPct >= 20 && l.widthPct <= 100 ? l.widthPct : 0;
    var w = pct ? Math.round(800 * pct / 100) : 454;
    var h = Math.min(480, Math.round(w * 480 / 800));
    var x0 = Math.round((800 - w) / 2);
    var y0 = Math.round((480 - h) / 2);
    var ox = typeof l.offsetX === 'number' ? l.offsetX : 0;
    var oy = typeof l.offsetY === 'number' ? l.offsetY : 0;
    return {
        x: Math.max(0, Math.min(800 - w, x0 + ox)),
        y: Math.max(0, Math.min(480 - h, y0 + oy)),
        w: w,
        h: h
    };
}

// 沿用 Waze on Cluster 的 HUD target，身份、场景与弹窗让位由现有 renderer 管理。
function HudOutput(socket, keepShown, onState, log, layout) {
    this.client = new ClusterRender('robertn_waze_cluster_simple', socket);
    this.layer = null; this.frame = null; this.sentFrame = null; this.visible = false;
    this.keepShown = keepShown === true;
    this.layout = computeLayout(layout);
    this.onState = onState || function() {};
    this.log = log || {
        info: function(m) { console.log(m); },
        warn: function(m) { console.error(m); }
    };
    this.layerState = null;
    this.lastSocketErr = null;
    this.lastReason = 'connecting to cluster-render';
    var self = this;
    this.client.on('socket_error', function(err) {
        var detail = err ? (err.code || err.message || String(err)) : 'socket error';
        self.layerState = null;
        self.lastReason = 'render.sock: ' + detail;
        if (detail !== self.lastSocketErr) {
            self.lastSocketErr = detail;
            self.log.warn('cluster-render socket error (' + self.client.path + '): ' + detail);
        }
        self.report();
    });
    this.client.on('ready', function() {
        self.layerState = null;
        self.sentFrame = null;
        self.lastSocketErr = null;
        self.lastReason = 'waiting for hud layer';
        self.log.info('cluster-render ready: backend=' + self.client.backend + ' targets=' + self.client.targets);
        var targets = String(self.client.targets || '').split(',');
        if (self.client.backend !== 'id7' || targets.indexOf('hud:800x480') < 0) {
            self.lastReason = 'unsupported backend/targets: ' + self.client.backend + ' / ' + self.client.targets;
            self.log.warn('HUD 简洁模式只支持 iDrive 7 的 800×480 HUD；已关闭输出 (' + self.lastReason + ')');
            self.close(); return;
        }
        // 先通过 hello 核对尺寸，再创建图层，避免把 ID7 布局发给 ID8。
        if (!self.layer) {
            var r = self.layout;
            self.layer = self.client.image({ target: 'hud', klass: 'content', z: 1,
                x: r.x, y: r.y, w: r.w, h: r.h, iw: 800, ih: 480, fps: 2, sampling: 'bilinear',
                visible: false, exclusive: false, contend: true, yield: !self.keepShown });
            self.log.info('created hud image layer ref=' + self.layer + ' rect=' + r.x + ',' + r.y + ' ' + r.w + 'x' + r.h + ' yield=' + (!self.keepShown));
        }
        self.flush();
    });
    this.client.on('layer', function(ref, state, reason) {
        if (ref !== self.layer || self.client.closed) return;
        self.layerState = state;
        self.lastReason = state === 'shown' ? '' : ('layer ' + state + (reason ? ': ' + reason : ''));
        self.log.info('HUD 图层：' + state + (reason ? ' / ' + reason : ''));
        self.report();
    });
    this.client.on('disconnected', function() {
        self.layerState = null;
        self.sentFrame = null;
        self.lastReason = 'cluster-render disconnected';
        self.log.warn('cluster-render disconnected');
        self.report();
    });
    this.client.on('refused', function(op, ref, reason) {
        self.layerState = null;
        self.lastReason = 'refused ' + op + ': ' + reason;
        self.log.warn('HUD 拒绝：' + op + ' ref=' + ref + ' / ' + reason);
        self.report();
    });
    this.log.info('connecting to cluster-render: ' + this.client.path);
    this.client.connect();
}
HudOutput.prototype.update = function(pixels, visible, immutable) {
    if (!visible) {
        if (!this.visible) return;
        this.visible = false;
        this.frame = null;
        this.sentFrame = null;
        this.layerState = null;
        // set() 缓存可见性，断连期间隐藏也能在重连时生效。
        if (this.layer) this.client.set(this.layer, { visible: false });
    } else {
        // 绘制端交付独立的只读 Buffer 时可以直接留给重连重放。其他调用者仍可改写原数组。
        this.frame = immutable ? pixels : Buffer.from(pixels);
        this.visible = true;
        this.flush();
    }
    this.report();
};
HudOutput.prototype.report = function() {
    var showing = this.visible && this.client.ready && !this.client.closed && this.layerState === 'shown';
    this.onState(showing ? 'showing' : 'unavailable', showing ? '' : this.lastReason);
};
HudOutput.prototype.setKeepShown = function(keepShown) {
    this.keepShown = keepShown;
    if (this.layer) this.client.set(this.layer, { yield: !keepShown });
};
HudOutput.prototype.setLayout = function(layout) {
    var r = computeLayout(layout);
    if (r.x === this.layout.x && r.y === this.layout.y && r.w === this.layout.w && r.h === this.layout.h) return;
    this.layout = r;
    if (this.layer) {
        this.log.info('updating hud image layer rect=' + r.x + ',' + r.y + ' ' + r.w + 'x' + r.h);
        this.client.set(this.layer, { x: r.x, y: r.y, w: r.w, h: r.h });
    }
};
HudOutput.prototype.flush = function() {
    if (!this.layer || !this.client.ready) return;
    if (this.frame && this.visible) {
        if (!this.sentFrame) {
            this.client.pixels(this.layer, null, this.frame);
        } else if (this.sentFrame !== this.frame) {
            var diff = diffDirtyRect(this.sentFrame, this.frame);
            if (diff) {
                if (diff.whole) this.client.pixels(this.layer, null, this.frame);
                else this.client.pixels(this.layer, [{ x: diff.x, y: diff.y, w: diff.w, h: diff.h }], diff.pixels);
            }
        }
        this.sentFrame = this.frame;
    }
    this.client.set(this.layer, { visible: this.visible });
};
HudOutput.prototype.close = function() {
    this.visible = false;
    this.sentFrame = null;
    this.client.close();
    this.report();
};
HudOutput.computeLayout = computeLayout;
HudOutput.diffDirtyRect = diffDirtyRect;
module.exports = HudOutput;
