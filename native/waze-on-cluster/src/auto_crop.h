// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 rocdeng
/* Dynamic largest-card auto-crop detector for split-screen / full-screen
 * projection streams (e.g. CarLife 1920x720 -> 1088x480).
 *
 * Operates purely on a single downsampled luma (Y) plane so it costs <0.2 ms
 * per probe on CPU and has zero external dependencies. */
#ifndef WOC_AUTO_CROP_H
#define WOC_AUTO_CROP_H

#include <stdint.h>
#include <stdlib.h>

#include <algorithm>
#include <cmath>
#include <vector>

namespace woc {

struct CropRect {
    uint32_t x, y, w, h;
    CropRect(uint32_t x_ = 0, uint32_t y_ = 0, uint32_t w_ = 0, uint32_t h_ = 0)
        : x(x_), y(y_), w(w_), h(h_) {}

    bool valid() const { return w >= 16 && h >= 16; }
    bool near(const CropRect &o, uint32_t tol = 16) const
    {
        auto diff = [](uint32_t a, uint32_t b) { return a > b ? a - b : b - a; };
        return diff(x, o.x) <= tol && diff(y, o.y) <= tol &&
               diff(w, o.w) <= tol && diff(h, o.h) <= tol;
    }
    bool operator==(const CropRect &o) const { return x == o.x && y == o.y && w == o.w && h == o.h; }
    bool operator!=(const CropRect &o) const { return !(*this == o); }
};

/* Fit the largest even-aligned rectangle with aspect ratio out_w:out_h
 * centered inside [bx0, bx1) x [by0, by1), clamped to [0, src_w] x [0, src_h]. */
inline CropRect fit_aspect_rect(uint32_t bx0, uint32_t by0, uint32_t bx1, uint32_t by1,
                                uint32_t src_w, uint32_t src_h, uint32_t out_w, uint32_t out_h)
{
    CropRect r;
    if (bx1 <= bx0 || by1 <= by0 || !out_w || !out_h)
        return r;
    const uint32_t bw = bx1 - bx0;
    const uint32_t bh = by1 - by0;
    uint32_t rw, rh;
    if ((uint64_t)bw * out_h <= (uint64_t)bh * out_w) {
        rw = bw & ~1u;
        rh = (uint32_t)(((uint64_t)rw * out_h) / out_w) & ~1u;
    } else {
        rh = bh & ~1u;
        rw = (uint32_t)(((uint64_t)rh * out_w) / out_h) & ~1u;
    }
    if (rw < 16 || rh < 16)
        return r;
    if (rw > src_w) rw = src_w & ~1u;
    if (rh > src_h) rh = src_h & ~1u;
    uint32_t rx = (bx0 + (bw > rw ? (bw - rw) / 2 : 0)) & ~1u;
    uint32_t ry = (by0 + (bh > rh ? (bh - rh) / 2 : 0)) & ~1u;
    if (rx + rw > src_w) rx = (src_w - rw) & ~1u;
    if (ry + rh > src_h) ry = (src_h - rh) & ~1u;
    r.x = rx;
    r.y = ry;
    r.w = rw;
    r.h = rh;
    return r;
}

/* Detects CarLife's top-center floating navigation banner (shown over
 * full-screen non-map apps like QQ Music) on a 320x120-equivalent luma grid:
 *   - flat uniform banner top strip at dy=6, dx in [138..224]
 *   - crisp luminance step across top edge (dy=2 -> dy=6)
 *   - vertical seam between left turn-arrow box (dx=128) and body (dx=136)
 *   - crisp right edge (dx=226 -> dx=236)
 * Works identically for both light-mode and dark-mode banners. */
template <typename AtFn>
inline bool detect_floating_nav_banner_grid(AtFn at, uint32_t dw, uint32_t dh)
{
    if (dw < 250 || dh < 40)
        return false;
    uint32_t u_sum = 0, j_top_sum = 0;
    for (uint32_t x = 138; x < 224; ++x) {
        const int cur = at(x, 6);
        u_sum += (uint32_t)abs(at(x + 1, 6) - cur);
        j_top_sum += (uint32_t)abs(cur - at(x, 2));
    }
    uint32_t seam_sum = 0;
    for (uint32_t y = 6; y < 25; ++y)
        seam_sum += (uint32_t)abs(at(136, y) - at(128, y));
    uint32_t right_sum = 0;
    for (uint32_t y = 8; y < 25; ++y)
        right_sum += (uint32_t)abs(at(226, y) - at(236, y));
    const float u_top = (float)u_sum / 86.0f;
    const float j_top = (float)j_top_sum / 86.0f;
    const float j_seam = (float)seam_sum / 19.0f;
    const float j_right = (float)right_sum / 17.0f;
    return u_top < 0.30f && j_top >= 18.0f && j_seam >= 15.0f && j_right >= 18.0f;
}

/* The CarLife full-screen map's size on the cluster, in percent of its size
 * on the phone's screen: 80 % shows 1360x600 of the map, which reads well on
 * the cluster (seen on the car). */
static constexpr unsigned kCarlifeFullScreenPct = 80;

/* CarLife 非地图页时仪表保留最后一帧地图画面的最长时间。超过后改显示原车
 * 地图：误判成非地图页时，不会长时间停在过期的地图画面上。 */
static constexpr int64_t kCarlifeMapHoldMaxMs = 15000;

/* 从 since 开始保留的画面到 now 是否已到上限。 */
inline bool carlife_map_hold_expired(int64_t since, int64_t now)
{
    return now - since >= kCarlifeMapHoldMaxMs;
}

/* Full-screen map: not the whole screen, which would shrink the map to about
 * two thirds on the cluster and bring the phone's own turn card, speed dial,
 * buttons and overview map with it, but an out_w:out_h window out_w * 100 /
 * pct wide (pct 0: kCarlifeFullScreenPct): 1360x600 at 80 %, 1196x528 at
 * 91 %. It is centred on the car: Baidu Maps following
 * the car keeps it at about 63 % across and 73 % down the map area [bx0, bx1)
 * x [by0, by1) (the 2D and 3D views, navigating and cruising alike), and the
 * window is then held inside the map area. A map area smaller than the
 * window gets its whole fit. */
inline CropRect full_screen_window(uint32_t bx0, uint32_t by0, uint32_t bx1, uint32_t by1,
                                   uint32_t src_w, uint32_t src_h, uint32_t out_w, uint32_t out_h,
                                   unsigned pct = 0)
{
    if (!pct)
        pct = kCarlifeFullScreenPct;
    pct = std::max(50u, std::min(100u, pct));
    const uint32_t rw = (uint32_t)(((uint64_t)out_w * 100 + pct / 2) / pct) & ~1u;
    const uint32_t rh = (uint32_t)(((uint64_t)rw * out_h + out_w / 2) / out_w) & ~1u;
    if (bx1 <= bx0 || by1 <= by0 || rw > bx1 - bx0 || rh > by1 - by0)
        return fit_aspect_rect(bx0, by0, bx1, by1, src_w, src_h, out_w, out_h);
    const uint32_t cx = bx0 + (bx1 - bx0) * 63 / 100, cy = by0 + (by1 - by0) * 73 / 100;
    uint32_t rx = cx > bx0 + rw / 2 ? (cx - rw / 2) & ~1u : bx0;
    uint32_t ry = cy > by0 + rh / 2 ? (cy - rh / 2) & ~1u : by0;
    if (rx < bx0) rx = (bx0 + 1) & ~1u;
    if (ry < by0) ry = (by0 + 1) & ~1u;
    if (rx + rw > bx1) rx = (bx1 - rw) & ~1u;
    if (ry + rh > by1) ry = (by1 - rh) & ~1u;
    return CropRect(rx, ry, rw, rh);
}

/* Split-screen right map card (1:1 pixel crop when the card fits out_w x out_h
 * so the cluster map stays at 100 % scale without VPP upscaling):
 * - Cruise mode (center_car = false): search bar on the left pushes the car
 *   to ~72 % across the right card, so anchor the 1:1 window to the card's
 *   right edge.
 * - Navigation mode (center_car = true): no search bar, car sits dead-centre
 *   (~50 %) of the right card, so centre the 1:1 window horizontally (keeps
 *   car at ~50 % on cluster and trims top dial and bottom ETA bar). */
inline CropRect split_right_window(uint32_t bx0, uint32_t by0, uint32_t bx1, uint32_t by1,
                                   uint32_t src_w, uint32_t src_h, uint32_t out_w, uint32_t out_h,
                                   bool center_car = false)
{
    if (bx1 <= bx0 || by1 <= by0 || !out_w || !out_h)
        return CropRect();
    const uint32_t bw = bx1 - bx0;
    const uint32_t bh = by1 - by0;
    const bool fit_1to1 = (out_w <= bw && out_h <= bh);
    const uint32_t rw = fit_1to1 ? (out_w & ~1u) : ((bw * 4 / 5) & ~1u);
    const uint32_t rh = fit_1to1 ? (out_h & ~1u)
                                 : ((uint32_t)(((uint64_t)rw * out_h + out_w / 2) / out_w) & ~1u);
    if (rw < 16 || rh < 16 || rw > bw || rh > bh)
        return fit_aspect_rect(bx0, by0, bx1, by1, src_w, src_h, out_w, out_h);
    uint32_t rx = center_car ? ((bx0 + (bw - rw) / 2) & ~1u) : ((bx1 - rw) & ~1u);
    uint32_t ry = (by0 + (bh > rh ? (bh - rh) * 57 / 100 : 0)) & ~1u;
    if (rx < bx0) rx = (bx0 + 1) & ~1u;
    if (ry < by0) ry = (by0 + 1) & ~1u;
    if (rx + rw > src_w) rx = (src_w - rw) & ~1u;
    if (ry + rh > src_h) ry = (src_h - rh) & ~1u;
    return CropRect(rx, ry, rw, rh);
}

/* Uncropped 1088x480 full-frame luma band containing CarLife split-screen
 * Baidu Maps lane icons (y = 24.4%..32.5% = 117..156, padded to 114..158). */
static constexpr uint32_t kCarlifeLaneStripW = 1088;
static constexpr uint32_t kCarlifeLaneStripY0 = 114;
static constexpr uint32_t kCarlifeLaneStripH = 44;

/* Verifies that a CarLife 1920x720 candidate map card [card_x0, card_x1)
 * actually shows Baidu Maps (navigation or cruise) by detecting its circular
 * speed-dial ring in the top strip of the card on NV12 (Y + interleaved UV).
 *
 * Works identically across day mode (white interior), night mode (dark
 * interior), normal speed (blue/cyan ring), overspeed (red/orange ring),
 * and all 3 valid map layouts (full-screen, split-right, split-left).
 * Rejects Settings, Wallpaper Preview, Music, Phone, and App Launcher. */
inline bool detect_carlife_map_dial_nv12(const uint8_t *y_plane, const uint8_t *uv_plane,
                                         size_t pitch, uint32_t sample_w, uint32_t sample_h,
                                         uint32_t src_w, uint32_t src_h,
                                         uint32_t card_x0, uint32_t card_x1,
                                         uint32_t *out_cx = nullptr)
{
    if (!y_plane || !uv_plane || sample_w < 64 || sample_h < 32 || src_w != 1920 || src_h != 720)
        return true;
    static const float kCos32[32] = {
         1.000000f,  0.980785f,  0.923880f,  0.831470f,  0.707107f,  0.555570f,  0.382683f,  0.195090f,
         0.000000f, -0.195090f, -0.382683f, -0.555570f, -0.707107f, -0.831470f, -0.923880f, -0.980785f,
        -1.000000f, -0.980785f, -0.923880f, -0.831470f, -0.707107f, -0.555570f, -0.382683f, -0.195090f,
         0.000000f,  0.195090f,  0.382683f,  0.555570f,  0.707107f,  0.831470f,  0.923880f,  0.980785f
    };
    static const float kSin32[32] = {
         0.000000f,  0.195090f,  0.382683f,  0.555570f,  0.707107f,  0.831470f,  0.923880f,  0.980785f,
         1.000000f,  0.980785f,  0.923880f,  0.831470f,  0.707107f,  0.555570f,  0.382683f,  0.195090f,
         0.000000f, -0.195090f, -0.382683f, -0.555570f, -0.707107f, -0.831470f, -0.923880f, -0.980785f,
        -1.000000f, -0.980785f, -0.923880f, -0.831470f, -0.707107f, -0.555570f, -0.382683f, -0.195090f
    };
    auto sample_yuv = [&](float lx, float ly, int *Y, int *Cb, int *Cr) {
        int sx = (int)(lx * (float)sample_w / (float)src_w);
        int sy = (int)(ly * (float)sample_h / (float)src_h);
        if (sx < 0) sx = 0; else if ((uint32_t)sx >= sample_w) sx = (int)sample_w - 1;
        if (sy < 0) sy = 0; else if ((uint32_t)sy >= sample_h) sy = (int)sample_h - 1;
        *Y = y_plane[(size_t)sy * pitch + (size_t)sx];
        const size_t uv_off = (size_t)(sy >> 1) * pitch + (size_t)(sx & ~1);
        *Cb = uv_plane[uv_off];
        *Cr = uv_plane[uv_off + 1];
    };

    const uint32_t min_cx = std::max<uint32_t>(200u, card_x0 + 58u);
    const uint32_t max_cx = std::min<uint32_t>(1450u, card_x1 > 58u ? card_x1 - 58u : 0u);
    if (max_cx <= min_cx)
        return false;

    static const float kRadii[2] = {50.0f, 54.0f};
    int best_ring = 0, best_inner = 0;
    uint32_t best_cx = 0;
    for (uint32_t cy = 64; cy <= 116; cy += 4) {
        for (uint32_t cx = min_cx; cx <= max_cx; cx += 6) {
            for (int ri = 0; ri < 2; ++ri) {
                const float R = kRadii[ri];
                const float r_in = R * 0.70f;
                /* Fast 4-point cardinal pre-check on the uniform inner disc. */
                int cw = 0, cd = 0;
                for (int k = 0; k < 32; k += 8) {
                    int Y, Cb, Cr;
                    sample_yuv((float)cx + kCos32[k] * r_in, (float)cy + kSin32[k] * r_in, &Y, &Cb, &Cr);
                    if (abs(Cb - 128) < 20 && abs(Cr - 128) < 20) {
                        if (Y > 200) ++cw;
                        else if (Y < 42) ++cd;
                    }
                }
                if (cw < 3 && cd < 3)
                    continue;
                int ring_blue = 0, ring_red = 0, in_white = 0, in_dark = 0;
                for (int k = 0; k < 32; ++k) {
                    int Y, Cb, Cr;
                    sample_yuv((float)cx + kCos32[k] * R, (float)cy + kSin32[k] * R, &Y, &Cb, &Cr);
                    if (Cb >= 145 && Cr <= 132) ++ring_blue;
                    if (Cr >= 145 && Cb <= 132) ++ring_red;
                    sample_yuv((float)cx + kCos32[k] * r_in, (float)cy + kSin32[k] * r_in, &Y, &Cb, &Cr);
                    if (abs(Cb - 128) < 20 && abs(Cr - 128) < 20) {
                        if (Y > 200) ++in_white;
                        else if (Y < 42) ++in_dark;
                    }
                }
                const int ring = std::max(ring_blue, ring_red);
                const int inner = std::max(in_white, in_dark);
                if (ring >= 16 && inner >= 24 &&
                    (ring > best_ring || (ring == best_ring && inner > best_inner))) {
                    best_ring = ring;
                    best_inner = inner;
                    best_cx = cx;
                }
            }
        }
    }
    if (best_ring > 0) {
        if (out_cx) *out_cx = best_cx;
        return true;
    }
    return false;
}

/* Detects the largest rounded-rectangle map card in a luma (Y) plane sampled
 * from a full src_w x src_h picture, and returns the largest centered
 * out_w:out_h crop rect inside it.
 *
 * Returns true if a layout was confidently detected; fills *out, optional
 * *kind ("full-screen", "split-right", "split-left", "floating-nav", or
 * "non-map"), and optional *non_map (true when the frame is not a valid map
 * navigation/cruise screen, so cluster & HUD map projection can pause while
 * HUD sampling still receives the full-screen frame). */
inline bool detect_largest_card_crop(const uint8_t *y_plane, size_t pitch,
                                     uint32_t sample_w, uint32_t sample_h,
                                     uint32_t src_w, uint32_t src_h,
                                     uint32_t out_w, uint32_t out_h,
                                     CropRect *out, const char **kind = nullptr,
                                     bool *non_map = nullptr,
                                     const uint8_t *uv_plane = nullptr)
{
    if (non_map) *non_map = false;
    if (!y_plane || sample_w < 64 || sample_h < 32 || src_w < 64 || src_h < 32 || !out_w || !out_h || !out)
        return false;

    /* Subsample to ~320 columns x ~120 rows for resolution-independent thresholds. */
    const uint32_t dw = std::min<uint32_t>(320, sample_w);
    const uint32_t dh = std::min<uint32_t>(120, sample_h);
    auto at = [&](uint32_t dx, uint32_t dy) -> int {
        const uint32_t sx = (uint32_t)(((uint64_t)dx * sample_w + sample_w / 2) / dw);
        const uint32_t sy = (uint32_t)(((uint64_t)dy * sample_h + sample_h / 2) / dh);
        const uint32_t cx = sx < sample_w ? sx : sample_w - 1;
        const uint32_t cy = sy < sample_h ? sy : sample_h - 1;
        return y_plane[(size_t)cy * pitch + cx];
    };

    /* Left dock width: CarLife 1920x720 has a 148 px left dock (~7.7%). */
    const uint32_t dock_px = (src_w == 1920 && src_h == 720) ? 148u : 0u;
    const bool verify_map = (uv_plane != nullptr && src_w == 1920 && src_h == 720);
    auto mark_non_map = [&](const char *k) -> bool {
        CropRect r = fit_aspect_rect(dock_px, 0, src_w, src_h, src_w, src_h, out_w, out_h);
        if (!r.valid())
            return false;
        *out = r;
        if (kind) *kind = k;
        if (non_map) *non_map = true;
        return true;
    };

    /* Step 0: Floating navigation banner over a full-screen non-map app. */
    if (src_w == 1920 && src_h == 720 && detect_floating_nav_banner_grid(at, dw, dh))
        return mark_non_map("floating-nav");

    /* Step 1: Check top & bottom frame borders across x in [10%..97%] of dw.
     * Split-screen has a smooth uniform wallpaper border along both row 0 and
     * row dh-1; full-screen map extends all the way to y=0 and y=src_h-1. */
    const uint32_t bx0 = dw / 10;
    const uint32_t bx1 = dw - dw / 32;
    if (bx1 <= bx0 + 4)
        return false;
    uint32_t top_sum = 0, bot_sum = 0, n = 0;
    for (uint32_t x = bx0; x + 1 < bx1; ++x) {
        const int t0 = at(x, 0), t1 = at(x + 1, 0);
        const int b0 = at(x, dh - 1), b1 = at(x + 1, dh - 1);
        top_sum += (uint32_t)abs(t1 - t0);
        bot_sum += (uint32_t)abs(b1 - b0);
        ++n;
    }
    const float top_u = (float)top_sum / (float)n;
    const float bot_u = (float)bot_sum / (float)n;

    const bool split_frame = (top_u < 1.85f && bot_u < 1.25f);
    if (!split_frame) {
        if (verify_map && !detect_carlife_map_dial_nv12(y_plane, uv_plane, pitch, sample_w, sample_h,
                                                        src_w, src_h, dock_px, src_w))
            return mark_non_map("non-map");
        CropRect r = full_screen_window(dock_px, 0, src_w, src_h, src_w, src_h, out_w, out_h);
        if (!r.valid())
            return false;
        *out = r;
        if (kind) *kind = "full-screen";
        return true;
    }

    /* Step 2: Split-screen mode. A true inter-card gutter is unbroken wallpaper
     * from y=0 to y=dh-1, so every pixel along the column closely follows the
     * vertical linear gradient between at(x, 0) and at(x, dh-1) with low
     * vertical step noise. Any column crossing a card (even dark-mode ocean)
     * jumps away from the outer wallpaper border. */
    const uint32_t scan_x0 = (uint32_t)(((uint64_t)dock_px * dw) / src_w);
    const uint32_t margin_x_dw = std::max<uint32_t>(1, dw / 120);

    std::vector<uint8_t> is_gutter(dw, 0);
    for (uint32_t x = scan_x0; x < dw - margin_x_dw; ++x) {
        const int top_y = at(x, 0);
        const int bot_y = at(x, dh - 1);
        uint32_t vdiff = 0, dev_sum = 0;
        const uint32_t y0 = 3, y1 = dh - 3;
        for (uint32_t y = y0; y < y1; ++y) {
            const int cur = at(x, y);
            const int expected = top_y + (int)(((int64_t)(bot_y - top_y) * (int)y) / (int)(dh - 1));
            dev_sum += (uint32_t)abs(cur - expected);
            if (y + 1 < y1)
                vdiff += (uint32_t)abs(at(x, y + 1) - cur);
        }
        const uint32_t rows = y1 - y0;
        const float col_u = (float)vdiff / (float)(rows - 1);
        const float dev = (float)dev_sum / (float)rows;
        const int top_jump = abs(at(x, 3) - top_y);
        const int bot_jump = abs(at(x, dh - 4) - bot_y);
        if (col_u < 2.2f && dev < 50.0f && top_jump < 12 && bot_jump < 12)
            is_gutter[x] = 1;
    }

    /* Partition [scan_x0 .. dw - margin_x_dw) into non-gutter card intervals
     * and pick the widest interval (the largest rounded-rectangle card). */
    uint32_t best_x0 = 0, best_x1 = 0;
    uint32_t cur = scan_x0;
    while (cur < dw - margin_x_dw) {
        while (cur < dw - margin_x_dw && is_gutter[cur])
            ++cur;
        const uint32_t start = cur;
        while (cur < dw - margin_x_dw && !is_gutter[cur])
            ++cur;
        const uint32_t end = cur;
        if (end - start > best_x1 - best_x0) {
            best_x0 = start;
            best_x1 = end;
        }
    }

    /* Require the largest card to span at least 40% of the screen width. */
    if (best_x1 <= best_x0 || (best_x1 - best_x0) * 10 < dw * 4)
        return verify_map ? mark_non_map("non-map") : false;

    const uint32_t card_x0 = (uint32_t)(((uint64_t)best_x0 * src_w) / dw);
    const uint32_t card_x1 = (uint32_t)(((uint64_t)best_x1 * src_w) / dw);
    const uint32_t margin_y = (src_h * 18) / 1000; /* ~13 px on 720p */
    const uint32_t pad_x = 2;
    const uint32_t cx0 = std::min(src_w, card_x0 + pad_x);
    const uint32_t cx1 = card_x1 > pad_x ? card_x1 - pad_x : card_x1;
    uint32_t dial_cx = 0;
    if (verify_map && !detect_carlife_map_dial_nv12(y_plane, uv_plane, pitch, sample_w, sample_h,
                                                    src_w, src_h, cx0, cx1, &dial_cx))
        return mark_non_map("non-map");
    CropRect r = fit_aspect_rect(cx0, margin_y, cx1, src_h - margin_y, src_w, src_h, out_w, out_h);
    if (!r.valid())
        return false;

    /* A card as wide as the screen is the full-screen map: the same centred
     * window as above. A right-split card uses split_right_window: centred
     * horizontally when the speed dial is on the card's left (navigation, car
     * at 50 % of card), or anchored right when the dial is shifted right by
     * the search bar (cruise, car at ~72 % of card). */
    const bool wide = r.w * 10 >= src_w * 7;
    const bool right_split = !wide && (r.x + r.w / 2 > src_w / 2);
    if (wide) {
        const CropRect wr = full_screen_window(cx0, margin_y, cx1, src_h - margin_y, src_w, src_h, out_w, out_h);
        if (wr.valid())
            r = wr;
    } else if (right_split) {
        const bool center_car = (dial_cx > 0 && dial_cx < cx0 + (cx1 - cx0) / 3);
        const CropRect sr = split_right_window(cx0, margin_y, cx1, src_h - margin_y, src_w, src_h, out_w, out_h, center_car);
        if (sr.valid())
            r = sr;
    }
    *out = r;
    if (kind) {
        if (wide)
            *kind = "full-screen";
        else if (right_split)
            *kind = "split-right";
        else
            *kind = "split-left";
    }
    return true;
}

/* Debounces periodic auto-crop probes so transient UI popups or animations
 * never cause flicker. */
class AutoCropTracker {
public:
    static constexpr uint32_t kDefaultInterval = 45; /* ~1.5-2 s at 25-30 fps */
    static constexpr int64_t kMaxProbeMs = 1000;     /* keep lane strip aligned with 1 s HUD poll */
    static constexpr uint32_t kConfirmHits = 2;

    void reset(const CropRect &fallback, uint32_t interval = kDefaultInterval)
    {
        active_ = fallback;
        candidate_ = CropRect();
        candidate_hits_ = 0;
        non_map_ = false;
        non_map_candidate_ = false;
        non_map_hits_ = 0;
        frames_ = 0;
        last_probe_ms_ = 0;
        probed_once_ = false;
        interval_ = interval ? interval : kDefaultInterval;
    }

    const CropRect &active() const { return active_; }
    bool non_map() const { return non_map_; }

    /* Call once per decoded picture (when auto_crop is enabled). Returns true
     * when this frame should be probed (at most every interval_ frames, or
     * kMaxProbeMs ms when now_ms is supplied). */
    bool should_probe(int64_t now_ms = 0)
    {
        if (!probed_once_)
            return true;
        if (now_ms > 0 && last_probe_ms_ > 0 && now_ms - last_probe_ms_ >= kMaxProbeMs)
            return true;
        return ++frames_ >= interval_;
    }

    /* Record the result of a probe. Returns true iff active() changed. */
    bool observe(bool detected, const CropRect &rect, bool non_map = false, int64_t now_ms = 0)
    {
        frames_ = 0;
        if (now_ms > 0)
            last_probe_ms_ = now_ms;
        const bool first = !probed_once_;
        probed_once_ = true;
        if (!detected || !rect.valid()) {
            candidate_hits_ = 0;
            non_map_hits_ = 0;
            return false;
        }
        if (first) {
            non_map_ = non_map;
            non_map_hits_ = 0;
            const bool changed = (rect != active_);
            active_ = rect;
            candidate_hits_ = 0;
            return changed;
        }
        /* A non-map screen holds the last map picture at once (a probe comes
         * only every interval, and holding a map picture is harmless); the
         * map comes back after kConfirmHits map probes in a row. */
        if (non_map == non_map_) {
            non_map_hits_ = 0;
        } else if (non_map) {
            non_map_ = true;
            non_map_hits_ = 0;
        } else if (non_map_hits_ > 0 && non_map == non_map_candidate_) {
            if (++non_map_hits_ >= kConfirmHits) {
                non_map_ = non_map;
                non_map_hits_ = 0;
            }
        } else {
            non_map_candidate_ = non_map;
            non_map_hits_ = 1;
        }
        if (rect.near(active_, 16)) {
            candidate_hits_ = 0;
            return false;
        }
        if (candidate_hits_ > 0 && rect.near(candidate_, 16)) {
            if (++candidate_hits_ >= kConfirmHits) {
                active_ = rect;
                candidate_hits_ = 0;
                return true;
            }
        } else {
            candidate_ = rect;
            candidate_hits_ = 1;
        }
        return false;
    }

private:
    CropRect active_;
    CropRect candidate_;
    uint32_t candidate_hits_ = 0;
    bool non_map_ = false;
    bool non_map_candidate_ = false;
    uint32_t non_map_hits_ = 0;
    uint32_t frames_ = 0;
    int64_t last_probe_ms_ = 0;
    uint32_t interval_ = kDefaultInterval;
    bool probed_once_ = false;
};

}  // namespace woc

#endif
