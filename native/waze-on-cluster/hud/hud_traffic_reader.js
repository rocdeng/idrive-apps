'use strict';

const fs = require('fs');
const { promisify } = require('util');
const { recognizeBaiduTrafficLights } = require('./hud_baidu_traffic_light.js');
const { recognizeBaiduSpeedLimit, recognizeBaiduWhiteSigns, recognizeBaiduCameraText } = require('./hud_baidu_speed_limit.js');
const { recognizeBaiduLanes, recognizeBaiduLanesStrip } = require('./hud_baidu_lanes.js');

const open = promisify(fs.open), fstat = promisify(fs.fstat);
const read = promisify(fs.read), close = promisify(fs.close);
const WIDTH = 1088, HEIGHT = 480, BYTES = WIDTH * HEIGHT * 1.5;
const LANE_STRIP_Y0 = 114, LANE_STRIP_H = 44, LANE_STRIP_BYTES = WIDTH * LANE_STRIP_H;
const POLL = 500, INTERVAL = 1000, FRESH = 2800;
// 投屏帧过期但写帧进程这段时间内还写过帧：投屏还在，只是没有新帧可读。这时只清掉从画面识别的内容，
// 返回 STALE（三项都为 null），让车机给的路名和车道照常显示。超过 ALIVE 没有新帧才当作投屏没了（null）。
const ALIVE = 60000;
const STALE = Object.freeze({ trafficLight: null, speedLimitKmh: null, speedCamera: null });

// 与 Linux 后端的 CLOCK_MONOTONIC 同源，车辆校时不会影响帧龄。
function monotonicMs() {
    const t = process.hrtime();
    return t[0] * 1000 + Math.floor(t[1] / 1000000);
}

// 用同一 fd 从当前位置读满；短帧不能把上一次留下的像素带进识别。
async function readFully(fd, buffer) {
    let offset = 0;
    while (offset < buffer.length) {
        const { bytesRead } = await read(fd, buffer, offset, buffer.length - offset, null);
        if (!bytesRead) throw Error('incomplete frame');
        offset += bytesRead;
    }
}

class HudTrafficReader {
    constructor(path = '/run/waze-on-cluster/hud-frame.yuv', clock = monotonicMs, log, lanePath = '/run/waze-on-cluster/hud-lanes.y') {
        this.path = path;
        this.lanePath = lanePath;
        this.clock = clock;
        this.log = log || { info: function() {}, warn: function() {} };
        this.header = Buffer.alloc(12);
        this.laneHeader = Buffer.alloc(12);
        this.laneFrame = null;
        this.lastDiagnostic = '';
        this.reset();
    }

    diagnostic(level, message) {
        if (message === this.lastDiagnostic) return;
        this.lastDiagnostic = message;
        (this.log[level] || this.log.warn).call(this.log, 'traffic frame: ' + message);
    }

    reset(firstAllowed = this.clock()) {
        this.frame = null;
        this.nextPoll = 0;
        this.nextParse = 0;
        this.stamp = 0;
        this.aliveStamp = 0;
        this.staleLogged = false;
        this.firstAllowed = firstAllowed;
        this.pendingLight = null;
        this.pendingLights = [];
        this.pendingLimit = null;
        this.pendingCamera = null;
        this.pendingLanesKey = '';
        this.shown = null;
        this.generation = (this.generation || 0) + 1;
        this.lastDiagnostic = '';
    }

    // 读取后端 auto-crop 顺手裁出的未裁剪全屏车道条带（1088x44 亮度图）；不存在或过期时返回 null，由调用方回退。
    async readLaneStrip() {
        if (!this.lanePath) return null;
        let lfd;
        try {
            lfd = await open(this.lanePath, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
            const st = await fstat(lfd);
            if (!st.isFile() || st.size !== LANE_STRIP_BYTES + this.laneHeader.length) return null;
            await readFully(lfd, this.laneHeader);
            if (this.laneHeader.toString('ascii', 0, 4) !== 'WOCL') return null;
            const lstamp = this.laneHeader.readUInt32LE(4) + this.laneHeader.readUInt32LE(8) * 0x100000000;
            const now = this.clock();
            if (!lstamp || lstamp > now || lstamp <= this.firstAllowed || now - lstamp >= FRESH) return null;
            if (!this.laneFrame) this.laneFrame = Buffer.allocUnsafe(LANE_STRIP_BYTES);
            await readFully(lfd, this.laneFrame);
            return this.laneFrame;
        } catch (_) {
            return null;
        } finally {
            if (lfd !== undefined) await close(lfd).catch(() => {});
        }
    }

    // 限速牌两种都读：整帧找红圈白底黑字的牌，画面中下部找红圈深色底白字的牌，导航和巡航一样。
    // 白底的牌优先。白底牌旁边带电子眼文字的是电子眼，不算当前限速。
    result(now) {
        if (this.shown) return this.shown;
        return this.aliveStamp && now - this.aliveStamp < ALIVE ? STALE : null;
    }

    // 帧过期：清掉识别结果，每段过期只记一次日志（含帧龄），之后按 result() 返回。
    stale(stamp) {
        this.pendingLight = this.pendingLimit = this.pendingCamera = this.shown = null;
        this.pendingLights = [];
        this.pendingLanesKey = '';
        if (!this.staleLogged) {
            this.staleLogged = true;
            this.log.warn('traffic frame: frame age ' + (this.clock() - stamp) + ' ms, no newer frame since stamp ' + stamp);
        }
        return this.result(this.clock());
    }

    async read() {
        const now = this.clock();
        if (now - this.stamp >= FRESH) { this.pendingLight = this.pendingLimit = this.pendingCamera = this.shown = null; this.pendingLights = []; this.pendingLanesKey = ''; }
        if (now < this.nextPoll || now < this.nextParse || this.reading) return this.result(now);
        this.nextPoll = now + POLL;
        const generation = this.generation;
        this.reading = true;
        let fd;
        try {
            fd = await open(this.path, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
            const stat = await fstat(fd);
            const headerOnly = stat.size === this.header.length;
            if (!stat.isFile() || (!headerOnly && stat.size !== BYTES + this.header.length)) throw Error('frame size');
            await readFully(fd, this.header);
            if (generation !== this.generation) return null;
            const magic = this.header.toString('ascii', 0, 4);
            // WOC1：CarPlay 等的画面；WOCL：CarLife 的画面（后端按 1920x720 流判断），车道识别只用它。
            if (headerOnly ? magic !== 'WOC0' : magic !== 'WOC1' && magic !== 'WOCL') throw Error('frame header');
            const carlife = magic === 'WOCL';
            const stamp = this.header.readUInt32LE(4) + this.header.readUInt32LE(8) * 0x100000000;
            if (!stamp || stamp > this.clock()) throw Error('frame age');
            if (headerOnly) {
                // 断开信号立即清空上一会话的识别结果与宽限，重连后从新帧重新确认。
                if (stamp > this.firstAllowed) this.reset(stamp);
                this.nextPoll = now + POLL;
                return null;
            }
            if (stamp <= this.firstAllowed) throw Error('frame age');
            this.aliveStamp = Math.max(this.aliveStamp, stamp);
            if (this.clock() - stamp >= FRESH) return this.stale(stamp);
            if (stamp === this.stamp) return this.result(now);
            if (!this.frame) this.frame = Buffer.allocUnsafe(BYTES);
            const bytes = this.frame;
            await readFully(fd, bytes);
            if (generation !== this.generation) return null;
            if (this.clock() - stamp >= FRESH) return this.stale(stamp);
            if (this.staleLogged) {
                this.staleLogged = false;
                this.log.info('traffic frame: fresh again at stamp ' + stamp);
            }
            this.nextParse = now + INTERVAL;
            const observedList = recognizeBaiduTrafficLights(bytes, WIDTH, HEIGHT, 0, true);
            const observed = observedList.length ? observedList[0] : null;
            const formatLight = (l) => (l.direction ? l.direction + ' ' : '') + l.color + ' ' + (l.seconds === null ? (l.text || 'caution') : (l.seconds + 's'));
            this.diagnostic('info', observedList.length ? ('recognized ' + observedList.map(formatLight).join(', ') + ' at stamp ' + stamp) : 'recognizer found no traffic-light card');
            const signs = recognizeBaiduWhiteSigns(bytes, WIDTH, HEIGHT, 0);
            const limit = signs.signKmh !== null ? signs.signKmh : recognizeBaiduSpeedLimit(bytes, WIDTH, HEIGHT, 0);
            const camera = signs.cameraKmh !== null ? signs.cameraKmh :
                limit === null && recognizeBaiduCameraText(bytes, WIDTH, HEIGHT, 0) ? 'text' : null;
            let lanes = [];
            if (carlife) {
                const strip = await this.readLaneStrip();
                if (strip) lanes = recognizeBaiduLanesStrip(strip, WIDTH, HEIGHT, LANE_STRIP_Y0, LANE_STRIP_H);
                if (!lanes.length) lanes = recognizeBaiduLanes(bytes, WIDTH, HEIGHT, 0);
            }
            const lanesKey = lanes.length ? JSON.stringify(lanes) : '';
            const prevList = this.pendingLights || [];
            // 过期或有歧义即留白，不从旧值自行递减；无倒计时“注意”需连续两帧确认。
            // 多灯场景逐盏按方向（或同长度同槽位）配对确认，单灯变色不连坐清空其他方向灯。
            const freshPair = stamp > this.stamp && stamp - this.stamp < FRESH;
            const maxDrop = freshPair ? Math.ceil((stamp - this.stamp) / 1000) : 0;
            const confirmed = [];
            if (freshPair && observedList.length && prevList.length) {
                for (let i = 0; i < observedList.length; i++) {
                    const cur = observedList[i];
                    let prev = null;
                    if (cur.direction) {
                        prev = prevList.find(p => p.direction === cur.direction) || null;
                    }
                    if (!prev && observedList.length === prevList.length) prev = prevList[i];
                    if (!prev || cur.color !== prev.color) continue;
                    const stepOk = (cur.seconds === null && prev.seconds === null) ||
                        (cur.seconds !== null && prev.seconds !== null && cur.seconds <= prev.seconds &&
                            prev.seconds - cur.seconds <= maxDrop);
                    if (stepOk) confirmed.push(cur);
                }
            }
            const shown = {
                trafficLight: confirmed.length ? confirmed[0] : null,
                speedLimitKmh: freshPair && limit === this.pendingLimit ? limit : null,
                // 电子眼要连续两帧读到同一种提示才显示；距离用最新读数。
                speedCamera: freshPair && camera !== null && camera === this.pendingCamera ?
                    (camera === 'text' ? { textOnly: true } : { limitKmh: camera, distanceM: signs.cameraDistanceM }) : null
            };
            if (confirmed.length > 1) shown.trafficLights = confirmed;
            if (freshPair && lanesKey && lanesKey === this.pendingLanesKey) shown.lanes = lanes;
            this.shown = shown;
            if (camera !== this.pendingCamera) {
                const label = camera === 'text' ? 'text only' : camera + ' km/h';
                this.log.info('traffic frame: ' + (camera === null ? 'speed camera card gone' : 'speed camera card ' + label + ' at stamp ' + stamp));
            }
            if (lanesKey !== this.pendingLanesKey) {
                const desc = lanes.map(l => l.directions.join('+') + (l.recommended ? '*' : '')).join(' | ');
                this.log.info('traffic frame: ' + (lanes.length ? ('recognized ' + lanes.length + ' carlife lanes (' + desc + ') at stamp ' + stamp) : 'carlife lanes gone'));
            }
            this.pendingLight = observed;
            this.pendingLights = observedList;
            this.pendingLimit = limit;
            this.pendingCamera = camera;
            this.pendingLanesKey = lanesKey;
            this.stamp = stamp;
            return this.shown;
        } catch (err) {
            if (generation === this.generation) {
                this.aliveStamp = 0;
                this.staleLogged = false;
                this.pendingLight = this.pendingLimit = this.pendingCamera = this.shown = null;
                this.pendingLights = [];
                this.pendingLanesKey = '';
                this.diagnostic('warn', err && err.message ? err.message : String(err));
            }
            return null;
        } finally {
            if (fd !== undefined) await close(fd).catch(() => {});
            this.reading = false;
        }
    }
}

module.exports = { HudTrafficReader };
