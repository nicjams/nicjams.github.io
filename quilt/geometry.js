// ============================================================
//  geometry.js — Pure Pentagram Quilt Geometry, Yardage & SVG
//  Zero-DOM module: exposed on window.QuiltGeo and module.exports
// ============================================================

(function (globalScope) {
    'use strict';

    // ─── Core Polygon & Intersection Math ────────────────────
    function getIntersection(p1, p2, p3, p4) {
        const x1 = p1.x, y1 = p1.y, x2 = p2.x, y2 = p2.y;
        const x3 = p3.x, y3 = p3.y, x4 = p4.x, y4 = p4.y;
        const den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
        if (Math.abs(den) < 1e-10) {
            return { x: (p2.x + p3.x) * 0.5, y: (p2.y + p3.y) * 0.5 };
        }
        const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den;
        const ix = x1 + t * (x2 - x1);
        const iy = y1 + t * (y2 - y1);
        if (!Number.isFinite(ix) || !Number.isFinite(iy) || Math.abs(ix) > 1e6 || Math.abs(iy) > 1e6) {
            return { x: (p2.x + p3.x) * 0.5, y: (p2.y + p3.y) * 0.5 };
        }
        return { x: ix, y: iy };
    }

    function polygonSignedArea(poly) {
        const n = poly.length;
        if (n < 3) return 0;
        let area2 = 0;
        for (let i = 0; i < n; i++) {
            const a = poly[i];
            const b = poly[(i + 1) % n];
            area2 += a.x * b.y - b.x * a.y;
        }
        return area2 * 0.5;
    }

    function ensureCCW(poly) {
        if (!poly || poly.length < 3) return [];
        const copy = poly.map(p => ({ x: p.x, y: p.y }));
        if (polygonSignedArea(copy) < 0) copy.reverse();
        return copy;
    }

    function dedupePolygon(poly, eps = 1e-4) {
        const clean = [];
        for (let i = 0; i < poly.length; i++) {
            const p = poly[i];
            if (clean.length === 0 || Math.hypot(p.x - clean[clean.length - 1].x, p.y - clean[clean.length - 1].y) > eps) {
                clean.push({ x: p.x, y: p.y });
            }
        }
        if (clean.length > 2 && Math.hypot(clean[0].x - clean[clean.length - 1].x, clean[0].y - clean[clean.length - 1].y) <= eps) {
            clean.pop();
        }
        return clean;
    }

    function isStrictlyConvex(poly) {
        const n = poly.length;
        if (n < 3) return false;
        const area = polygonSignedArea(poly);
        if (Math.abs(area) < 1e-6) return false;
        const s = area >= 0 ? 1 : -1;
        let totalTurn = 0;
        for (let i = 0; i < n; i++) {
            const p0 = poly[i];
            const p1 = poly[(i + 1) % n];
            const p2 = poly[(i + 2) % n];
            const e1x = p1.x - p0.x;
            const e1y = p1.y - p0.y;
            const e2x = p2.x - p1.x;
            const e2y = p2.y - p1.y;
            const len1 = Math.hypot(e1x, e1y);
            const len2 = Math.hypot(e2x, e2y);
            if (len1 < 1e-6 || len2 < 1e-6) return false;
            const cross = s * (e1x * e2y - e1y * e2x);
            if (cross <= 1e-5 * len1 * len2) return false;
            const dot = e1x * e2x + e1y * e2y;
            totalTurn += Math.atan2(cross, dot);
        }
        return Math.abs(totalTurn - 2 * Math.PI) < 1e-2;
    }

    function isLocallyKConvex(poly, k) {
        const n = poly.length;
        if (n <= 3 * k || k < 1) return false;
        const stepAng = (a, b) => {
            let d = b - a;
            while (d <= 0) d += Math.PI;
            return d;
        };
        let expectedDir = 0;
        for (let i = 0; i < n; i++) {
            const idx = [(i - k - 1 + 2 * n) % n, (i - k + 2 * n) % n, (i + k) % n, (i + k + 1) % n];
            const angs = new Array(4);
            for (let m = 0; m < 4; m++) {
                const j = idx[m];
                let a = Math.atan2(poly[j].y - poly[i].y, poly[j].x - poly[i].x);
                if (a < 0) a += Math.PI;
                if (a >= Math.PI) a -= Math.PI;
                angs[m] = a;
            }
            for (let a = 0; a < 4; a++) {
                for (let b = a + 1; b < 4; b++) {
                    const diff = Math.abs(angs[a] - angs[b]);
                    if (Math.min(diff, Math.PI - diff) < 1e-6) return false;
                }
            }
            const fwd = stepAng(angs[0], angs[1]) + stepAng(angs[1], angs[2]) +
                        stepAng(angs[2], angs[3]) + stepAng(angs[3], angs[0]);
            const bwd = stepAng(angs[0], angs[3]) + stepAng(angs[3], angs[2]) +
                        stepAng(angs[2], angs[1]) + stepAng(angs[1], angs[0]);
            const dir = Math.abs(fwd - Math.PI) < 1e-3 ? 1 : (Math.abs(bwd - Math.PI) < 1e-3 ? -1 : 0);
            if (dir === 0) return false;
            if (expectedDir === 0) expectedDir = dir;
            else if (dir !== expectedDir) return false;
        }
        return true;
    }

    function computeMapStep(polygon, skip = 2, mapType = 'pentagram', birdK = 2) {
        const n = polygon.length;
        if (n < 5) return polygon.map(p => ({ x: p.x, y: p.y }));

        let cx = 0;
        let cy = 0;
        for (let i = 0; i < n; i++) {
            cx += polygon[i].x;
            cy += polygon[i].y;
        }
        cx /= n;
        cy /= n;

        let maxR = 0;
        for (let i = 0; i < n; i++) {
            const r = Math.hypot(polygon[i].x - cx, polygon[i].y - cy);
            if (r > maxR) maxR = r;
        }
        if (maxR < 1e-12) maxR = 1;

        const unitPoly = new Array(n);
        for (let i = 0; i < n; i++) {
            unitPoly[i] = {
                x: (polygon[i].x - cx) / maxR,
                y: (polygon[i].y - cy) / maxR,
            };
        }

        const nextUnit = new Array(n);
        if (mapType === 'bird') {
            const k = Math.max(1, Math.min(birdK, Math.floor(n / 3)));
            for (let i = 0; i < n; i++) {
                const a1 = unitPoly[(i - k + n) % n];
                const a2 = unitPoly[(i + 1) % n];
                const b1 = unitPoly[i];
                const b2 = unitPoly[(i + k + 1) % n];
                nextUnit[i] = getIntersection(a1, a2, b1, b2);
            }
        } else {
            for (let i = 0; i < n; i++) {
                const a1 = unitPoly[i];
                const a2 = unitPoly[(i + skip) % n];
                const b1 = unitPoly[(i + 1) % n];
                const b2 = unitPoly[(i + 1 + skip) % n];
                nextUnit[i] = getIntersection(a1, a2, b1, b2);
            }
        }

        const out = new Array(n);
        for (let i = 0; i < n; i++) {
            out[i] = {
                x: nextUnit[i].x * maxR + cx,
                y: nextUnit[i].y * maxR + cy,
            };
        }
        return out;
    }

    // ─── Convex & k-Bird Drag Constraints ────────────────────
    function getVertexHalfPlanes(poly, idx) {
        const n = poly.length;
        if (n < 5) return null;
        const area = polygonSignedArea(poly);
        const s = area >= 0 ? 1 : -1;

        const im2 = (idx - 2 + n) % n;
        const im1 = (idx - 1 + n) % n;
        const ip1 = (idx + 1) % n;
        const ip2 = (idx + 2) % n;

        const makePlane = (pFrom, pTo, anchor) => {
            const dx = pTo.x - pFrom.x;
            const dy = pTo.y - pFrom.y;
            const len = Math.hypot(dx, dy) || 1;
            return {
                ax: anchor.x,
                ay: anchor.y,
                nx: (s * -dy) / len,
                ny: (s * dx) / len,
            };
        };

        return [
            makePlane(poly[im2], poly[im1], poly[im1]),
            makePlane(poly[ip1], poly[im1], poly[im1]),
            makePlane(poly[ip1], poly[ip2], poly[ip1]),
        ];
    }

    function clampVertexToConvexRegion(poly, idx, target, viewScale = 10) {
        const n = poly.length;
        if (n < 5) return { point: target, activeWalls: [false, false, false] };
        const planes = getVertexHalfPlanes(poly, idx);
        const im1 = (idx - 1 + n) % n;
        const ip1 = (idx + 1) % n;
        const chordLen = Math.hypot(poly[ip1].x - poly[im1].x, poly[ip1].y - poly[im1].y);
        const baseEps = Math.max(0.15 / Math.max(viewScale, 1), chordLen * 0.015);

        const curr = poly[idx];
        let minCurrSlack = Infinity;
        for (let k = 0; k < 3; k++) {
            const p = planes[k];
            const slack = p.nx * (curr.x - p.ax) + p.ny * (curr.y - p.ay);
            if (slack < minCurrSlack) minCurrSlack = slack;
        }
        if (minCurrSlack <= 0) return { point: curr, activeWalls: [false, false, false] };
        const eps = Math.min(baseEps, minCurrSlack * 0.6);

        const c = planes.map(p => p.nx * p.ax + p.ny * p.ay + eps);
        const isFeasible = pt => {
            for (let k = 0; k < 3; k++) {
                const p = planes[k];
                if (p.nx * pt.x + p.ny * pt.y < c[k] - 1e-6) return false;
            }
            return true;
        };

        const candidates = [target];
        for (let k = 0; k < 3; k++) {
            const p = planes[k];
            const dist = p.nx * target.x + p.ny * target.y - c[k];
            candidates.push({
                x: target.x - dist * p.nx,
                y: target.y - dist * p.ny,
            });
        }
        for (let a = 0; a < 3; a++) {
            for (let b = a + 1; b < 3; b++) {
                const pa = planes[a];
                const pb = planes[b];
                const det = pa.nx * pb.ny - pa.ny * pb.nx;
                if (Math.abs(det) > 1e-9) {
                    candidates.push({
                        x: (c[a] * pb.ny - pa.ny * c[b]) / det,
                        y: (pa.nx * c[b] - c[a] * pb.nx) / det,
                    });
                }
            }
        }

        let best = null;
        let bestD2 = Infinity;
        for (let i = 0; i < candidates.length; i++) {
            const cand = candidates[i];
            if (!isFeasible(cand)) continue;
            const d2 = (cand.x - target.x) ** 2 + (cand.y - target.y) ** 2;
            if (d2 < bestD2) {
                bestD2 = d2;
                best = cand;
            }
        }
        if (!best) return { point: curr, activeWalls: [false, false, false] };

        const testPoly = poly.slice();
        testPoly[idx] = best;
        if (!isStrictlyConvex(testPoly)) return { point: curr, activeWalls: [false, false, false] };

        const activeWalls = planes.map((p, k) => (p.nx * best.x + p.ny * best.y - c[k]) < 1e-2);
        return { point: best, activeWalls };
    }

    function clampVertexToKBird(poly, idx, target, k) {
        const curr = poly[idx];
        const testPoly = poly.slice();
        const isValid = pt => {
            testPoly[idx] = pt;
            if (!isLocallyKConvex(testPoly, k)) return false;
            const next = computeMapStep(testPoly, 2, 'bird', k);
            const n = testPoly.length;
            const area = polygonSignedArea(testPoly);
            const s = area >= 0 ? 1 : -1;
            for (let j = 0; j < n; j++) {
                const p0 = testPoly[j];
                const p1 = testPoly[(j + 1) % n];
                const q0 = next[j];
                const qm = next[(j - 1 + n) % n];
                if (s * ((p1.x - p0.x) * (q0.y - p0.y) - (p1.y - p0.y) * (q0.x - p0.x)) <= 1e-6) return false;
                if (s * ((q0.x - p0.x) * (qm.y - p0.y) - (q0.y - p0.y) * (qm.x - p0.x)) <= 1e-6) return false;
            }
            return true;
        };
        if (isValid(target)) return { point: target, activeWalls: [false, false, false] };
        let lo = 0;
        let hi = 1;
        let best = curr;
        for (let step = 0; step < 14; step++) {
            const mid = (lo + hi) * 0.5;
            const cand = {
                x: curr.x + (target.x - curr.x) * mid,
                y: curr.y + (target.y - curr.y) * mid,
            };
            if (isValid(cand)) {
                lo = mid;
                best = cand;
            } else {
                hi = mid;
            }
        }
        return { point: best, activeWalls: [false, false, false] };
    }

    function clipPolygonByHalfPlane(pts, plane) {
        if (pts.length === 0) return pts;
        const out = [];
        const signedDist = p => plane.nx * (p.x - plane.ax) + plane.ny * (p.y - plane.ay);
        for (let i = 0; i < pts.length; i++) {
            const curr = pts[i];
            const prev = pts[(i - 1 + pts.length) % pts.length];
            const dc = signedDist(curr);
            const dp = signedDist(prev);
            const currIn = dc >= 0;
            const prevIn = dp >= 0;
            if (currIn !== prevIn) {
                const t = dp / (dp - dc);
                out.push({
                    x: prev.x + t * (curr.x - prev.x),
                    y: prev.y + t * (curr.y - prev.y),
                });
            }
            if (currIn) out.push(curr);
        }
        return out;
    }

    // ─── Polygon Generators ──────────────────────────────────
    function normalizeUnitPoly(poly, targetR = 1) {
        const n = poly.length;
        let cx = 0, cy = 0;
        for (let i = 0; i < n; i++) {
            cx += poly[i].x;
            cy += poly[i].y;
        }
        cx /= n;
        cy /= n;
        let maxR = 0;
        for (let i = 0; i < n; i++) {
            const r = Math.hypot(poly[i].x - cx, poly[i].y - cy);
            if (r > maxR) maxR = r;
        }
        if (maxR < 1e-8) maxR = 1;
        const s = targetR / maxR;
        return poly.map(p => ({ x: (p.x - cx) * s, y: (p.y - cy) * s }));
    }

    function generateValtrConvexPolygon(n, radius) {
        const shuffle = arr => {
            for (let i = arr.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                const tmp = arr[i];
                arr[i] = arr[j];
                arr[j] = tmp;
            }
        };
        for (let attempt = 0; attempt < 16; attempt++) {
            const xs = Array.from({ length: n }, () => Math.random()).sort((a, b) => a - b);
            const ys = Array.from({ length: n }, () => Math.random()).sort((a, b) => a - b);
            const makeDiffs = vals => {
                const diffs = [];
                let top = vals[0], bot = vals[0];
                for (let i = 1; i < n - 1; i++) {
                    if (Math.random() < 0.5) {
                        diffs.push(vals[i] - top);
                        top = vals[i];
                    } else {
                        diffs.push(bot - vals[i]);
                        bot = vals[i];
                    }
                }
                diffs.push(vals[n - 1] - top, bot - vals[n - 1]);
                return diffs;
            };
            const xVec = makeDiffs(xs);
            const yVec = makeDiffs(ys);
            shuffle(yVec);
            const vecs = xVec.map((xv, i) => ({ x: xv, y: yVec[i], ang: Math.atan2(yVec[i], xv) }));
            vecs.sort((a, b) => a.ang - b.ang);
            let poly = [];
            let x = 0, y = 0;
            for (let i = 0; i < n; i++) {
                poly.push({ x, y });
                x += vecs[i].x;
                y += vecs[i].y;
            }
            if (polygonSignedArea(poly) < 0) poly.reverse();
            poly = normalizeUnitPoly(poly, radius);
            if (!isStrictlyConvex(poly)) continue;
            let minEdge = Infinity;
            for (let i = 0; i < n; i++) {
                minEdge = Math.min(minEdge, Math.hypot(poly[(i + 1) % n].x - poly[i].x, poly[(i + 1) % n].y - poly[i].y));
            }
            if (minEdge >= radius * 0.08) return poly;
        }
        return Array.from({ length: n }, (_, i) => {
            const a = (i * 2 * Math.PI) / n - Math.PI / 2;
            return { x: Math.cos(a) * radius, y: Math.sin(a) * radius };
        });
    }

    function makeSkewEllipsePoly(angles, rx, ry, shear = 0) {
        return angles.map(a => {
            const cx = Math.cos(a) * rx;
            const sy = Math.sin(a) * ry;
            return { x: cx + sy * shear, y: sy };
        });
    }

    function makeProjectiveWarp(poly, px, py) {
        const warped = poly.map(p => {
            const d = Math.max(0.15, 1 - px * p.x - py * p.y);
            return { x: p.x / d, y: p.y / d };
        });
        return normalizeUnitPoly(warped, 1);
    }

    function makeCertifiedBird(n, k, fn, px = 0, py = 0) {
        const build = s => {
            const raw = new Array(n);
            for (let j = 0; j < n; j++) {
                const a0 = (2 * Math.PI * j) / n - Math.PI / 2;
                const { dr, da = 0 } = fn(j, a0, n);
                const a = a0 + s * da;
                const r = 1 + s * dr;
                raw[j] = { x: Math.cos(a) * r, y: Math.sin(a) * r };
            }
            return px || py ? makeProjectiveWarp(raw, px, py) : raw;
        };
        let lo = 0;
        let hi = 1;
        for (let it = 0; it < 20; it++) {
            const mid = (lo + hi) * 0.5;
            let ok = true;
            for (let t = 1; t <= 12; t++) {
                if (!isLocallyKConvex(build((mid * t) / 12), k)) {
                    ok = false;
                    break;
                }
            }
            if (ok) lo = mid;
            else hi = mid;
        }
        return build(lo * 0.92);
    }

    // ─── Quilt Clipping, Seam Allowance & Metrics ────────────
    function clipPolyToRect(pts, xMin, yMin, xMax, yMax) {
        let poly = ensureCCW(dedupePolygon(pts, 1e-5));
        if (poly.length < 3) return [];

        const planes = [
            { ax: xMin, ay: 0, nx: 1, ny: 0 },
            { ax: xMax, ay: 0, nx: -1, ny: 0 },
            { ax: 0, ay: yMin, nx: 0, ny: 1 },
            { ax: 0, ay: yMax, nx: 0, ny: -1 },
        ];
        for (let k = 0; k < 4; k++) {
            poly = clipPolygonByHalfPlane(poly, planes[k]);
            if (poly.length < 3) return [];
        }
        poly = dedupePolygon(poly, 1e-4);
        if (poly.length < 3 || Math.abs(polygonSignedArea(poly)) < 1e-4) return [];
        return ensureCCW(poly);
    }

    function offsetConvexPolygon(pts, sa) {
        const clean = ensureCCW(dedupePolygon(pts, 1e-4));
        const n = clean.length;
        if (n < 3) return clean;
        if (!sa || sa <= 1e-6) return clean;

        // Build shifted edge lines (outward normal to the right of CCW edge A -> B)
        const lines = new Array(n);
        for (let i = 0; i < n; i++) {
            const a = clean[i];
            const b = clean[(i + 1) % n];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.hypot(dx, dy) || 1;
            const nx = dy / len;
            const ny = -dx / len;
            lines[i] = {
                nx,
                ny,
                c: nx * a.x + ny * a.y + sa,
            };
        }

        const out = [];
        const maxMiter = sa * 2.8;
        for (let i = 0; i < n; i++) {
            const prevL = lines[(i - 1 + n) % n];
            const nextL = lines[i];
            const orig = clean[i];
            const det = prevL.nx * nextL.ny - prevL.ny * nextL.nx;

            let v = null;
            if (Math.abs(det) > 1e-8) {
                v = {
                    x: (prevL.c * nextL.ny - prevL.ny * nextL.c) / det,
                    y: (prevL.nx * nextL.c - prevL.c * nextL.nx) / det,
                };
            } else {
                v = {
                    x: orig.x + nextL.nx * sa,
                    y: orig.y + nextL.ny * sa,
                };
            }

            const miterDist = Math.hypot(v.x - orig.x, v.y - orig.y);
            if (!Number.isFinite(miterDist) || miterDist > maxMiter) {
                // Blunt acute corners ("dog-ear trim") like a real rotary/FPP template
                const bx = prevL.nx + nextL.nx;
                const by = prevL.ny + nextL.ny;
                const blen = Math.hypot(bx, by) || 1;
                const ux = bx / blen;
                const uy = by / blen;
                const clipPlane = { nx: ux, ny: uy, c: ux * orig.x + uy * orig.y + maxMiter };

                const hit = (l) => {
                    const d = l.nx * clipPlane.ny - l.ny * clipPlane.nx;
                    if (Math.abs(d) < 1e-8) {
                        return { x: orig.x + ux * maxMiter, y: orig.y + uy * maxMiter };
                    }
                    return {
                        x: (l.c * clipPlane.ny - l.ny * clipPlane.c) / d,
                        y: (l.nx * clipPlane.c - l.c * clipPlane.nx) / d,
                    };
                };
                out.push(hit(prevL), hit(nextL));
            } else {
                out.push(v);
            }
        }

        const cleanOut = dedupePolygon(out, 1e-4);
        const inArea = Math.abs(polygonSignedArea(clean));
        const outArea = polygonSignedArea(cleanOut);
        if (cleanOut.length >= 3 && outArea > inArea) {
            return cleanOut;
        }

        // Fallback radial expansion from centroid if polygon was near-degenerate
        const m = polygonMetrics(clean);
        const avgR = Math.max(0.15, (m.bbox.w + m.bbox.h) * 0.25);
        const factor = 1 + sa / avgR;
        return clean.map(p => ({
            x: m.centroid.x + (p.x - m.centroid.x) * factor,
            y: m.centroid.y + (p.y - m.centroid.y) * factor,
        }));
    }

    function polygonMetrics(pts) {
        const n = pts.length;
        if (n < 3) {
            return {
                area: 0,
                centroid: { x: 0, y: 0 },
                minEdge: 0,
                maxEdge: 0,
                minAngleDeg: 0,
                edges: [],
                bbox: { minX: 0, minY: 0, maxX: 0, maxY: 0, w: 0, h: 0 },
            };
        }
        const area = Math.abs(polygonSignedArea(pts));
        let cx = 0, cy = 0;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        let minEdge = Infinity, maxEdge = 0;
        const edges = new Array(n);

        for (let i = 0; i < n; i++) {
            const p = pts[i];
            const q = pts[(i + 1) % n];
            cx += p.x;
            cy += p.y;
            if (p.x < minX) minX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.x > maxX) maxX = p.x;
            if (p.y > maxY) maxY = p.y;
            const d = Math.hypot(q.x - p.x, q.y - p.y);
            edges[i] = d;
            if (d < minEdge) minEdge = d;
            if (d > maxEdge) maxEdge = d;
        }
        cx /= n;
        cy /= n;

        let minAngleDeg = 180;
        for (let i = 0; i < n; i++) {
            const prev = pts[(i - 1 + n) % n];
            const curr = pts[i];
            const next = pts[(i + 1) % n];
            const v1x = prev.x - curr.x, v1y = prev.y - curr.y;
            const v2x = next.x - curr.x, v2y = next.y - curr.y;
            const l1 = Math.hypot(v1x, v1y);
            const l2 = Math.hypot(v2x, v2y);
            if (l1 > 1e-8 && l2 > 1e-8) {
                const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
                const deg = (Math.acos(cos) * 180) / Math.PI;
                if (deg < minAngleDeg) minAngleDeg = deg;
            }
        }

        return {
            area,
            centroid: { x: cx, y: cy },
            minEdge,
            maxEdge,
            minAngleDeg,
            edges,
            bbox: { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY },
        };
    }

    function pointInPoly(pt, pts) {
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            const xi = pts[i].x, yi = pts[i].y;
            const xj = pts[j].x, yj = pts[j].y;
            const intersect = ((yi > pt.y) !== (yj > pt.y)) &&
                (pt.x < ((xj - xi) * (pt.y - yi)) / ((yj - yi) || 1e-12) + xi);
            if (intersect) inside = !inside;
        }
        return inside;
    }

    // ─── Fabric Pattern Color Rule ───────────────────────────
    function getPatternFabricIdx(ringNum, j, m, patternMode, fabricCount, isCenter) {
        const fc = Math.max(1, fabricCount);
        if (isCenter) return 0;
        if (patternMode === 'rings') {
            return ((ringNum + m) % fc + fc) % fc;
        }
        if (patternMode === 'spiral') {
            return ((ringNum + j + m * 2) % fc + fc) % fc;
        }
        if (patternMode === 'checker') {
            if (fc === 1) return 0;
            return ((ringNum + j + m) % 2 === 0)
                ? ((ringNum % fc + fc) % fc)
                : (((ringNum + 1) % fc + fc) % fc);
        }
        if (patternMode === 'wedges') {
            return ((j + m) % fc + fc) % fc;
        }
        if (patternMode === 'pinwheel') {
            return ((j * 2 + m + ringNum) % fc + fc) % fc;
        }
        // Default: 'harmony' swirl
        return ((ringNum * 2 + Math.floor(j * 0.5) + m * 2) % fc + fc) % fc;
    }

    // ─── Quilt Piece Builder ─────────────────────────────────
    function buildQuiltPieces(opts) {
        const {
            basePolygon,
            mapType = 'pentagram',
            skip = 2,
            birdK = 2,
            requestedRings = 5,
            minPieceIn = 0.75,
            includeCenter = true,
            clipToQuilt = true,
            quiltW = 48,
            quiltH = 48,
            seamAllowanceIn = 0.25,
            patternMode = 'harmony',
            fabricCount = 6,
            customOverrides = {},
        } = opts;

        const n = basePolygon ? basePolygon.length : 0;
        if (n < 5) {
            return {
                pieces: [],
                rawPieces: [],
                seq: [],
                actualRings: 0,
                autoStoppedReason: null,
                metrics: {
                    pieceCount: 0,
                    clippedCount: 0,
                    smallestEdge: 0,
                    sharpestAngle: 0,
                    totalFinishedArea: 0,
                    symmetry: { symmetric: false, fold: n },
                },
            };
        }

        const xMin = -quiltW * 0.5;
        const xMax = quiltW * 0.5;
        const yMin = -quiltH * 0.5;
        const yMax = quiltH * 0.5;

        const seq = [basePolygon.map(p => ({ x: p.x, y: p.y }))];
        let cur = seq[0];
        let actualRings = 0;
        let autoStoppedReason = null;

        const rectAreaMax = quiltW * quiltH + 1e-4;
        const fitsInRect = pt => pt.x >= xMin && pt.x <= xMax && pt.y >= yMin && pt.y <= yMax;

        for (let r = 0; r < requestedRings; r++) {
            const nxt = computeMapStep(cur, skip, mapType, birdK);

            let ringHasSewableTile = false;
            let ringHasValidCoords = true;
            for (let j = 0; j < n; j++) {
                const pt = nxt[j];
                if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y) || Math.hypot(pt.x, pt.y) > quiltW * 12) {
                    ringHasValidCoords = false;
                    break;
                }
                const p0 = cur[j];
                const p1 = cur[(j + 1) % n];
                const qA = mapType === 'bird' ? nxt[j] : nxt[(j - 1 + n) % n];
                const qB = mapType === 'bird' ? nxt[(j - 1 + n) % n] : nxt[(j - 2 + n) % n];

                const tris = [[p0, p1, qA], [p0, qB, qA]];
                for (let t = 0; t < 2; t++) {
                    const clipped = clipToQuilt
                        ? clipPolyToRect(tris[t], xMin, yMin, xMax, yMax)
                        : ensureCCW(dedupePolygon(tris[t], 1e-4));
                    if (clipped.length < 3) continue;
                    const met = polygonMetrics(clipped);
                    if (met.area >= 0.04 && met.minEdge >= minPieceIn) {
                        ringHasSewableTile = true;
                        break;
                    }
                }
                if (ringHasSewableTile) break;
            }

            if (!ringHasValidCoords) {
                autoStoppedReason = `Stopped at ring ${r}: map diverged beyond frame bounds.`;
                break;
            }
            if (!ringHasSewableTile && r >= 1) {
                autoStoppedReason = `Stopped at ${r} rings: inner ring edges dropped below threshold.`;
                break;
            }

            seq.push(nxt);
            cur = nxt;
            actualRings++;
        }

        const pieces = [];
        const rawPieces = [];
        let clippedCount = 0;
        let smallestEdge = Infinity;
        let sharpestAngle = 180;
        let totalFinishedArea = 0;

        // Build pieces from innermost ring (Ring 1) outward (Ring actualRings)
        for (let stepIdx = actualRings - 1; stepIdx >= 0; stepIdx--) {
            const outer = seq[stepIdx];
            const inner = seq[stepIdx + 1];
            const ringNum = actualRings - stepIdx; // 1 = innermost around Center Medallion

            for (let j = 0; j < n; j++) {
                const p0 = outer[j];
                const p1 = outer[(j + 1) % n];
                const qA = mapType === 'bird' ? inner[j] : inner[(j - 1 + n) % n];
                const qB = mapType === 'bird' ? inner[(j - 1 + n) % n] : inner[(j - 2 + n) % n];

                const rawSides = [
                    { m: 0, suffix: 'a', pts: [p0, p1, qA] },
                    { m: 1, suffix: 'b', pts: [p0, qB, qA] },
                ];

                for (let sIdx = 0; sIdx < 2; sIdx++) {
                    const { m, suffix, pts } = rawSides[sIdx];
                    const id = `R${ringNum}-${j + 1}${suffix}`;
                    const override = customOverrides[id];
                    const fabricIdx = (override !== undefined && override !== null && override >= 0 && override < fabricCount)
                        ? override
                        : getPatternFabricIdx(ringNum, j, m, patternMode, fabricCount, false);

                    const rawClean = ensureCCW(dedupePolygon(pts, 1e-4));
                    if (rawClean.length >= 3 && Math.abs(polygonSignedArea(rawClean)) >= 1e-4) {
                        rawPieces.push({
                            id,
                            ringNum,
                            fabricIdx,
                            isCenter: false,
                            pts: rawClean,
                        });
                    }

                    const wasClipped = clipToQuilt && !pts.every(fitsInRect);
                    const finishedPts = clipToQuilt
                        ? clipPolyToRect(pts, xMin, yMin, xMax, yMax)
                        : rawClean;

                    if (finishedPts.length < 3) continue;
                    const metrics = polygonMetrics(finishedPts);
                    const minArea = wasClipped ? 0.02 : 1e-4;
                    if (metrics.area < minArea || metrics.area > rectAreaMax) continue;

                    const cutPts = offsetConvexPolygon(finishedPts, seamAllowanceIn);
                    const cutMetrics = polygonMetrics(cutPts);

                    if (wasClipped) clippedCount++;
                    if (metrics.minEdge < smallestEdge) smallestEdge = metrics.minEdge;
                    if (metrics.minAngleDeg < sharpestAngle) sharpestAngle = metrics.minAngleDeg;
                    totalFinishedArea += metrics.area;

                    pieces.push({
                        id,
                        ringNum,
                        wedgeIdx: j,
                        subIdx: m,
                        isCenter: false,
                        wasClipped,
                        fabricIdx,
                        finishedPts,
                        cutPts,
                        grainAngleRad: Math.atan2(p1.y - p0.y, p1.x - p0.x),
                        ...metrics,
                        cutArea: cutMetrics.area,
                        cutBbox: cutMetrics.bbox,
                    });
                }
            }
        }

        // Optional Center Medallion piece C0
        if (includeCenter && seq.length > actualRings) {
            const centerRaw = seq[actualRings];
            const id = 'C0';
            const override = customOverrides[id];
            const fabricIdx = (override !== undefined && override !== null && override >= 0 && override < fabricCount)
                ? override
                : 0;
            const centerClean = ensureCCW(dedupePolygon(centerRaw, 1e-4));
            if (centerClean.length >= 3 && Math.abs(polygonSignedArea(centerClean)) >= 1e-4) {
                rawPieces.unshift({
                    id,
                    ringNum: 0,
                    fabricIdx,
                    isCenter: true,
                    pts: centerClean,
                });
            }

            const wasClipped = clipToQuilt && !centerRaw.every(fitsInRect);
            const finishedPts = clipToQuilt
                ? clipPolyToRect(centerRaw, xMin, yMin, xMax, yMax)
                : centerClean;

            if (finishedPts.length >= 3) {
                const metrics = polygonMetrics(finishedPts);
                if (metrics.area >= 0.04) {
                    const cutPts = offsetConvexPolygon(finishedPts, seamAllowanceIn);
                    const cutMetrics = polygonMetrics(cutPts);

                    if (wasClipped) clippedCount++;
                    if (metrics.minEdge < smallestEdge) smallestEdge = metrics.minEdge;
                    if (metrics.minAngleDeg < sharpestAngle) sharpestAngle = metrics.minAngleDeg;
                    totalFinishedArea += metrics.area;

                    pieces.unshift({
                        id,
                        ringNum: 0,
                        wedgeIdx: 0,
                        subIdx: 0,
                        isCenter: true,
                        wasClipped,
                        fabricIdx,
                        finishedPts,
                        cutPts,
                        grainAngleRad: 0,
                        ...metrics,
                        cutArea: cutMetrics.area,
                        cutBbox: cutMetrics.bbox,
                    });
                }
            }
        }

        if (!Number.isFinite(smallestEdge)) smallestEdge = 0;
        if (pieces.length === 0) sharpestAngle = 0;

        const symmetry = detectRotationalSymmetry(basePolygon);

        return {
            pieces,
            rawPieces,
            seq,
            actualRings,
            autoStoppedReason,
            metrics: {
                pieceCount: pieces.length,
                clippedCount,
                smallestEdge,
                sharpestAngle,
                totalFinishedArea,
                symmetry,
            },
        };
    }

    function detectRotationalSymmetry(basePolygon) {
        const n = basePolygon ? basePolygon.length : 0;
        if (n < 5) return { symmetric: false, fold: n };
        let cx = 0, cy = 0;
        for (let i = 0; i < n; i++) {
            cx += basePolygon[i].x;
            cy += basePolygon[i].y;
        }
        cx /= n;
        cy /= n;
        if (Math.hypot(cx, cy) > 0.35) return { symmetric: false, fold: n };
        const radii = basePolygon.map(p => Math.hypot(p.x - cx, p.y - cy));
        const meanR = radii.reduce((a, b) => a + b, 0) / n || 1;
        for (let i = 0; i < n; i++) {
            if (Math.abs(radii[i] - meanR) / meanR > 0.015) return { symmetric: false, fold: n };
        }
        const expectedStep = (2 * Math.PI) / n;
        for (let i = 0; i < n; i++) {
            const a0 = Math.atan2(basePolygon[i].y - cy, basePolygon[i].x - cx);
            const a1 = Math.atan2(basePolygon[(i + 1) % n].y - cy, basePolygon[(i + 1) % n].x - cx);
            let da = a1 - a0;
            while (da < 0) da += 2 * Math.PI;
            while (da >= 2 * Math.PI) da -= 2 * Math.PI;
            if (Math.abs(da - expectedStep) > 0.03) return { symmetric: false, fold: n };
        }
        return { symmetric: true, fold: n };
    }

    // ─── Fabric Area & Length Calculator ─────────────────────
    function formatShopCut(yards) {
        const eighths = Math.max(1, Math.ceil(yards * 8));
        const whole = Math.floor(eighths / 8);
        const rem = eighths % 8;
        const fracMap = { 0: '', 1: '1/8', 2: '1/4', 3: '3/8', 4: '1/2', 5: '5/8', 6: '3/4', 7: '7/8' };
        if (whole === 0) return `${fracMap[rem]} yd`;
        if (rem === 0) return `${whole} yd`;
        return `${whole} ${fracMap[rem]} yd`;
    }

    function computeYardage(pieces, fabrics, quiltW, quiltH, borderWidthIn = 0) {
        const usableWidthIn = 40; // 42" fabric width minus edges
        const wasteFactor = 1.25; // 25% allowance for angled cuts

        const perFabric = fabrics.map((fab, idx) => ({
            fabricIdx: idx,
            id: fab.id,
            color: fab.color,
            pieceCount: 0,
            finishedAreaIn2: 0,
            cutAreaIn2: 0,
            linearInches: 0,
            yardsExact: 0,
            recommendedCut: '—',
        }));

        let totalLinearInches = 0;
        let totalFinishedAreaIn2 = 0;
        let totalCutAreaIn2 = 0;
        for (const piece of pieces) {
            const slot = perFabric[piece.fabricIdx];
            if (!slot) continue;
            slot.pieceCount++;
            slot.finishedAreaIn2 += piece.area;
            slot.cutAreaIn2 += piece.cutArea;
            totalFinishedAreaIn2 += piece.area;
            totalCutAreaIn2 += piece.cutArea;
        }

        for (const slot of perFabric) {
            if (slot.pieceCount > 0) {
                slot.linearInches = (slot.cutAreaIn2 * wasteFactor) / usableWidthIn;
                slot.yardsExact = slot.linearInches / 36;
                slot.recommendedCut = formatShopCut(slot.yardsExact);
                totalLinearInches += slot.linearInches;
            }
        }

        return {
            perFabric,
            totalPieceYards: totalLinearInches / 36,
            totalFinishedAreaIn2,
            totalCutAreaIn2,
            backRect: {
                wIn: Math.round((quiltW + 8) * 10) / 10,
                hIn: Math.round((quiltH + 8) * 10) / 10,
            },
            perimeterIn: 2 * (quiltW + quiltH),
            borderWidthIn,
        };
    }

    // ─── SVG Key Map Generator ───────────────────────────────
    function escapeXml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function ptsToSvgAttr(pts, ox = 0, oy = 0, mirrorX = false, mirrorCenterX = 0) {
        return pts.map(p => {
            const x = mirrorX ? (2 * mirrorCenterX - p.x) : p.x;
            return `${(x + ox).toFixed(4)},${(p.y + oy).toFixed(4)}`;
        }).join(' ');
    }

    function generateKeyMapSVG(pieces, fabrics, quiltW, quiltH) {
        const margin = 1.1;
        const topMargin = Math.max(1.8, quiltH * 0.045);
        const legendH = Math.max(1.4, Math.ceil(fabrics.length / 3) * 0.62 + 0.9);
        const svgW = quiltW + margin * 2;
        const svgH = quiltH + topMargin + margin + legendH;
        const fontBase = Math.max(0.45, Math.min(quiltW, quiltH) * 0.02);
        const dimLabel = (v) => `${v.toFixed(1)}"`;

        const parts = [];
        parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${svgW.toFixed(2)}in" height="${svgH.toFixed(2)}in" viewBox="0 0 ${svgW.toFixed(4)} ${svgH.toFixed(4)}">`);
        parts.push(`<rect x="0" y="0" width="${svgW.toFixed(4)}" height="${svgH.toFixed(4)}" fill="#ffffff"/>`);

        // Title + outer dimensions
        const titleSize = Math.max(0.7, fontBase * 1.35);
        parts.push(`<text x="${margin}" y="${(topMargin * 0.68).toFixed(4)}" font-family="Inter, sans-serif" font-size="${titleSize.toFixed(3)}" font-weight="700" fill="#111827">Pentagram Quilt — ${dimLabel(quiltW)} × ${dimLabel(quiltH)} (${pieces.length} pieces)</text>`);

        const ox = margin + quiltW * 0.5;
        const oy = topMargin + quiltH * 0.5;

        // Pieces clipped inside quilt top
        parts.push(`<g stroke="#1e293b" stroke-width="${Math.max(0.03, quiltW * 0.0012).toFixed(4)}" stroke-linejoin="round">`);
        for (const p of pieces) {
            const fab = fabrics[p.fabricIdx] || { color: '#cbd5e1' };
            parts.push(`<polygon points="${ptsToSvgAttr(p.finishedPts, ox, oy)}" fill="${escapeXml(fab.color)}" fill-opacity="0.82"/>`);
        }
        parts.push(`</g>`);

        // Piece ID labels
        for (const p of pieces) {
            if (p.minEdge < 0.75) continue;
            const fs = Math.max(0.28, Math.min(fontBase * 0.85, p.minEdge * 0.34));
            const lx = (p.centroid.x + ox).toFixed(4);
            const ly = (p.centroid.y + oy + fs * 0.35).toFixed(4);
            parts.push(`<text x="${lx}" y="${ly}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="${fs.toFixed(3)}" font-weight="600" fill="#0f172a" stroke="#ffffff" stroke-width="${(fs * 0.22).toFixed(4)}" paint-order="stroke">${escapeXml(p.id)}</text>`);
        }

        // Quilt boundary frame
        parts.push(`<rect x="${margin}" y="${topMargin}" width="${quiltW}" height="${quiltH}" fill="none" stroke="#0f172a" stroke-width="${Math.max(0.06, quiltW * 0.0025).toFixed(4)}"/>`);

        // Legend at bottom (numbered color swatches only)
        const ly0 = topMargin + quiltH + 0.55;
        const lFont = Math.max(0.42, fontBase * 0.9);
        const cols = 6;
        const colW = quiltW / cols;
        fabrics.forEach((fab, idx) => {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const x = margin + col * colW;
            const y = ly0 + row * (lFont * 1.45);
            const box = lFont * 0.85;
            parts.push(`<rect x="${x.toFixed(3)}" y="${y.toFixed(3)}" width="${box.toFixed(3)}" height="${box.toFixed(3)}" rx="${(box * 0.15).toFixed(3)}" fill="${escapeXml(fab.color)}" stroke="#334155" stroke-width="0.03"/>`);
            parts.push(`<text x="${(x + box * 1.35).toFixed(3)}" y="${(y + box * 0.82).toFixed(3)}" font-family="JetBrains Mono, monospace" font-size="${lFont.toFixed(3)}" fill="#1e293b">#${idx + 1}</text>`);
        });

        parts.push(`</svg>`);
        return parts.join('\n');
    }

    // ─── 2D Cutting Strip Packer, Congruence & Cutting SVG ──
    function rotatePts2D(pts, ang) {
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        return pts.map(p => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c }));
    }

    function bboxOfPts(pts) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const p of pts) {
            if (p.x < minX) minX = p.x;
            if (p.x > maxX) maxX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.y > maxY) maxY = p.y;
        }
        return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
    }

    function orientPieceMinHeight(cutPts, finishedPts, fabricWidth) {
        let bestFit = null;
        let bestFallback = null;
        const n = cutPts.length;
        for (let i = 0; i < n; i++) {
            const a = cutPts[i];
            const b = cutPts[(i + 1) % n];
            const ang = -Math.atan2(b.y - a.y, b.x - a.x);
            const rCut = rotatePts2D(cutPts, ang);
            const bb = bboxOfPts(rCut);
            const rFin = rotatePts2D(finishedPts, ang);
            const normCut = rCut.map(p => ({ x: p.x - bb.minX, y: p.y - bb.minY }));
            const normFin = rFin.map(p => ({ x: p.x - bb.minX, y: p.y - bb.minY }));
            const cand = { ang, cutPts: normCut, finPts: normFin, w: bb.w, h: bb.h };

            if (bb.w <= fabricWidth + 1e-6) {
                if (!bestFit || bb.h < bestFit.h - 1e-6 || (Math.abs(bb.h - bestFit.h) < 1e-6 && bb.w < bestFit.w)) {
                    bestFit = cand;
                }
            }
            if (!bestFallback || bb.w < bestFallback.w - 1e-6 || (Math.abs(bb.w - bestFallback.w) < 1e-6 && bb.h < bestFallback.h)) {
                bestFallback = cand;
            }
        }
        return bestFit || bestFallback || { ang: 0, cutPts, finPts: finishedPts, w: 0, h: 0 };
    }

    function xSpanAtY(pts, y) {
        let minX = Infinity, maxX = -Infinity;
        const n = pts.length;
        for (let i = 0; i < n; i++) {
            const a = pts[i];
            const b = pts[(i + 1) % n];
            if (Math.abs(a.y - y) < 1e-7) {
                if (a.x < minX) minX = a.x;
                if (a.x > maxX) maxX = a.x;
            }
            if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) {
                const t = (y - a.y) / (b.y - a.y);
                const x = a.x + t * (b.x - a.x);
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
            }
        }
        return minX <= maxX ? [minX, maxX] : null;
    }

    function minShiftRight(polyA, polyB, gap) {
        const bbA = bboxOfPts(polyA);
        const bbB = bboxOfPts(polyB);
        const yLo = Math.max(bbA.minY, bbB.minY);
        const yHi = Math.min(bbA.maxY, bbB.maxY);
        if (yHi <= yLo + 1e-6) return 0;

        const ys = [yLo, yHi];
        for (const p of polyA) if (p.y > yLo && p.y < yHi) ys.push(p.y);
        for (const p of polyB) if (p.y > yLo && p.y < yHi) ys.push(p.y);

        let reqX = 0;
        for (const y of ys) {
            const sA = xSpanAtY(polyA, y);
            const sB = xSpanAtY(polyB, y);
            if (sA && sB) {
                const need = sA[1] - sB[0] + gap;
                if (need > reqX) reqX = need;
            }
        }
        return reqX;
    }

    function packFabricCuttingLayout(fabricPieces, opts = {}) {
        const fabricWidth = opts.fabricWidth || 40;
        const gap = opts.gap ?? 0.15;

        if (!fabricPieces || fabricPieces.length === 0) {
            return {
                strips: [],
                totalHeight: 0,
                fabricWidth,
                totalCutArea: 0,
                totalFinishedArea: 0,
                efficiency: 0,
                pieceCount: 0,
            };
        }

        const items = fabricPieces.map(p => {
            const o = orientPieceMinHeight(p.cutPts, p.finishedPts, fabricWidth);
            return { piece: p, cutPts: o.cutPts, finPts: o.finPts, w: o.w, h: o.h };
        });
        items.sort((a, b) => b.h - a.h || b.w - a.w);

        let actualWidth = fabricWidth;
        for (const it of items) {
            if (it.w > actualWidth) actualWidth = it.w;
        }

        const strips = [];
        let curY = 0;

        for (const item of items) {
            let placed = false;
            for (const strip of strips) {
                if (item.h > strip.h + 1e-6) continue;
                const variants = [
                    { rot180: false, dy: 0 },
                    { rot180: false, dy: strip.h - item.h },
                    { rot180: true, dy: strip.h - item.h },
                    { rot180: true, dy: 0 },
                ];
                let bestCand = null;

                for (const v of variants) {
                    const localCut = item.cutPts.map(q => ({
                        x: v.rot180 ? (item.w - q.x) : q.x,
                        y: (v.rot180 ? (item.h - q.y) : q.y) + v.dy,
                    }));
                    let xPos = 0;
                    for (const prev of strip.items) {
                        const need = minShiftRight(prev.localCutPts, localCut, gap);
                        if (need > xPos) xPos = need;
                    }
                    const rightEdge = xPos + item.w;
                    if (rightEdge <= actualWidth + 1e-6) {
                        if (!bestCand || rightEdge < bestCand.rightEdge - 1e-6) {
                            bestCand = {
                                xPos,
                                rightEdge,
                                rot180: v.rot180,
                                dy: v.dy,
                                localCutPts: localCut.map(q => ({ x: q.x + xPos, y: q.y })),
                            };
                        }
                    }
                }

                if (bestCand) {
                    const localFinPts = item.finPts.map(q => ({
                        x: bestCand.xPos + (bestCand.rot180 ? (item.w - q.x) : q.x),
                        y: (bestCand.rot180 ? (item.h - q.y) : q.y) + bestCand.dy,
                    }));
                    strip.items.push({
                        piece: item.piece,
                        localCutPts: bestCand.localCutPts,
                        localFinPts,
                        x: bestCand.xPos,
                        w: item.w,
                        h: item.h,
                    });
                    if (bestCand.rightEdge > strip.usedW) strip.usedW = bestCand.rightEdge;
                    placed = true;
                    break;
                }
            }

            if (!placed) {
                const strip = {
                    stripNum: strips.length + 1,
                    y: curY,
                    h: item.h,
                    usedW: item.w,
                    items: [{
                        piece: item.piece,
                        localCutPts: item.cutPts,
                        localFinPts: item.finPts,
                        x: 0,
                        w: item.w,
                        h: item.h,
                    }],
                };
                strips.push(strip);
                curY += item.h + gap;
            }
        }

        const totalHeight = strips.length > 0 ? Math.max(0, curY - gap) : 0;
        let totalCutArea = 0;
        let totalFinishedArea = 0;

        for (const strip of strips) {
            for (const it of strip.items) {
                it.cutPts = it.localCutPts.map(q => ({ x: q.x, y: q.y + strip.y }));
                it.finPts = it.localFinPts.map(q => ({ x: q.x, y: q.y + strip.y }));
                it.centroid = polygonMetrics(it.finPts).centroid;
                delete it.localCutPts;
                delete it.localFinPts;
                totalCutArea += it.piece.cutArea;
                totalFinishedArea += it.piece.area;
            }
        }

        const efficiency = totalHeight > 0 ? (100 * totalCutArea) / (actualWidth * totalHeight) : 0;

        return {
            strips,
            totalHeight,
            fabricWidth: actualWidth,
            totalCutArea,
            totalFinishedArea,
            efficiency,
            pieceCount: fabricPieces.length,
        };
    }

    function polygonAnglesDeg(pts) {
        const n = pts.length;
        const out = [];
        for (let i = 0; i < n; i++) {
            const prev = pts[(i - 1 + n) % n];
            const curr = pts[i];
            const next = pts[(i + 1) % n];
            const v1x = prev.x - curr.x, v1y = prev.y - curr.y;
            const v2x = next.x - curr.x, v2y = next.y - curr.y;
            const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
            if (l1 > 1e-8 && l2 > 1e-8) {
                const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
                out.push((Math.acos(cos) * 180) / Math.PI);
            }
        }
        return out.sort((a, b) => a - b);
    }

    function groupCongruentPieces(fabricPieces) {
        const groups = [];
        const tol = 0.06;

        for (const p of fabricPieces) {
            const sortedEdges = p.edges.slice().sort((a, b) => a - b);
            let match = null;
            for (const g of groups) {
                if (g.edges.length !== sortedEdges.length) continue;
                let ok = true;
                for (let i = 0; i < sortedEdges.length; i++) {
                    if (Math.abs(g.edges[i] - sortedEdges[i]) > tol) {
                        ok = false;
                        break;
                    }
                }
                if (ok) {
                    match = g;
                    break;
                }
            }
            if (match) {
                match.count++;
                match.ids.push(p.id);
            } else {
                const o = orientPieceMinHeight(p.cutPts, p.finishedPts, 1e6);
                groups.push({
                    count: 1,
                    ids: [p.id],
                    edges: sortedEdges,
                    angles: polygonAnglesDeg(p.finishedPts),
                    area: p.area,
                    cutW: o.w,
                    cutH: o.h,
                });
            }
        }

        groups.sort((a, b) => b.area - a.area);
        return groups;
    }

    function generateFabricCuttingSVG(layout, fabric, fabricIdx, seamAllowanceIn = 0.25) {
        const marginLeft = 1.65;
        const marginRight = 2.6;
        const topHeader = 1.85;
        const marginBottom = 0.7;
        const sheetW = layout.fabricWidth;
        const sheetH = Math.max(2, layout.totalHeight);
        const svgW = marginLeft + sheetW + marginRight;
        const svgH = topHeader + sheetH + marginBottom;
        const color = (fabric && fabric.color) || '#64748b';
        const yds = sheetH / 36;
        const cutLenLabel = `${sheetH.toFixed(1)}" (${formatShopCut(yds)})`;

        const parts = [];
        parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW.toFixed(3)} ${svgH.toFixed(3)}">`);
        parts.push(`<rect x="0" y="0" width="${svgW.toFixed(3)}" height="${svgH.toFixed(3)}" fill="#ffffff"/>`);

        // Title & subtitle
        parts.push(`<rect x="${marginLeft.toFixed(3)}" y="0.34" width="0.72" height="0.72" rx="0.12" fill="${escapeXml(color)}" stroke="#334155" stroke-width="0.04"/>`);
        parts.push(`<text x="${(marginLeft + 0.95).toFixed(3)}" y="0.68" font-family="Inter, sans-serif" font-size="0.62" font-weight="700" fill="#0f172a">Fabric #${fabricIdx + 1} — ${layout.pieceCount} pieces · ${layout.strips.length} strips · ${cutLenLabel} × ${sheetW.toFixed(0)}"</text>`);
        parts.push(`<text x="${(marginLeft + 0.95).toFixed(3)}" y="1.08" font-family="Inter, sans-serif" font-size="0.40" fill="#475569">Dashed: cut line (+${seamAllowanceIn}" margin) · Solid: finished edge · Cut horizontal strips first</text>`);

        // Fabric sheet background
        parts.push(`<rect x="${marginLeft.toFixed(3)}" y="${topHeader.toFixed(3)}" width="${sheetW.toFixed(3)}" height="${sheetH.toFixed(3)}" fill="#f8fafc" stroke="#94a3b8" stroke-width="0.06"/>`);

        // Top inch ruler (every 5")
        for (let x = 0; x <= sheetW + 1e-6; x += 5) {
            const sx = marginLeft + x;
            parts.push(`<line x1="${sx.toFixed(3)}" y1="${(topHeader - 0.16).toFixed(3)}" x2="${sx.toFixed(3)}" y2="${topHeader.toFixed(3)}" stroke="#64748b" stroke-width="0.04"/>`);
            parts.push(`<text x="${sx.toFixed(3)}" y="${(topHeader - 0.24).toFixed(3)}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="0.36" fill="#475569">${Math.round(x)}"</text>`);
        }

        // Left inch ruler (every 6")
        for (let y = 0; y <= sheetH + 1e-6; y += 6) {
            const sy = topHeader + y;
            parts.push(`<line x1="${(marginLeft - 0.16).toFixed(3)}" y1="${sy.toFixed(3)}" x2="${marginLeft.toFixed(3)}" y2="${sy.toFixed(3)}" stroke="#64748b" stroke-width="0.04"/>`);
            parts.push(`<text x="${(marginLeft - 0.26).toFixed(3)}" y="${(sy + 0.12).toFixed(3)}" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="0.36" fill="#475569">${Math.round(y)}"</text>`);
        }

        // Strip guide lines & labels
        for (let i = 0; i < layout.strips.length; i++) {
            const strip = layout.strips[i];
            const syTop = topHeader + strip.y;
            const syMid = syTop + strip.h * 0.5;
            if (i > 0) {
                const cutY = syTop - 0.075;
                parts.push(`<line x1="${marginLeft.toFixed(3)}" y1="${cutY.toFixed(3)}" x2="${(marginLeft + sheetW).toFixed(3)}" y2="${cutY.toFixed(3)}" stroke="#94a3b8" stroke-width="0.04" stroke-dasharray="0.28 0.18"/>`);
            }
            parts.push(`<text x="${(marginLeft + sheetW + 0.22).toFixed(3)}" y="${(syMid + 0.14).toFixed(3)}" font-family="JetBrains Mono, monospace" font-size="0.40" font-weight="600" fill="#334155">S${strip.stripNum} · ${strip.h.toFixed(1)}"</text>`);
        }

        // Nested pieces
        for (const strip of layout.strips) {
            for (const it of strip.items) {
                parts.push(`<polygon points="${ptsToSvgAttr(it.cutPts, marginLeft, topHeader)}" fill="#ffffff" stroke="#475569" stroke-width="0.045" stroke-dasharray="0.16 0.10" stroke-linejoin="round"/>`);
                parts.push(`<polygon points="${ptsToSvgAttr(it.finPts, marginLeft, topHeader)}" fill="${escapeXml(color)}" fill-opacity="0.24" stroke="#0f172a" stroke-width="0.055" stroke-linejoin="round"/>`);
                if (it.piece.minEdge >= 1.0 && Math.min(it.w, it.h) >= 1.2) {
                    const fs = Math.max(0.28, Math.min(0.48, it.piece.minEdge * 0.22));
                    const lx = marginLeft + it.centroid.x;
                    const ly = topHeader + it.centroid.y + fs * 0.34;
                    parts.push(`<text x="${lx.toFixed(3)}" y="${ly.toFixed(3)}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="${fs.toFixed(3)}" font-weight="700" fill="#0f172a">${escapeXml(it.piece.id)}</text>`);
                }
            }
        }

        parts.push(`</svg>`);
        return parts.join('\n');
    }

    // ─── Assembly Planner (sewing order) ─────────────────────
    //
    // A ring sits between an outer polygon O and an inner polygon I, cut into
    // 2n triangles: a_j = (O[j], O[j+1], A[j]) on the outer edge and
    // b_j = (O[j], A[j-1], A[j]) on the inner edge, where A is I re-indexed.
    //
    // A machine seam is one straight line, so a ring can be pieced with plain
    // edge-to-edge seams only if a seam line runs straight through each corner
    // A[j]. That holds for the pentagram rule (and bird order 1): each inner
    // edge extends in a straight line out to an outer vertex, so the triangles
    // pair into units that go round the center like a pinwheel log cabin, with
    // one partial seam where the round closes. For bird order k >= 2 no two of
    // the six seams at a corner line up, so every corner has to be set in.
    function clipSegmentToRect(a, b, rect) {
        let t0 = 0;
        let t1 = 1;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const p = [-dx, dx, -dy, dy];
        const q = [a.x - rect.xMin, rect.xMax - a.x, a.y - rect.yMin, rect.yMax - a.y];
        for (let i = 0; i < 4; i++) {
            if (Math.abs(p[i]) < 1e-12) {
                if (q[i] < 0) return null;
            } else {
                const r = q[i] / p[i];
                if (p[i] < 0) {
                    if (r > t1) return null;
                    if (r > t0) t0 = r;
                } else {
                    if (r < t0) return null;
                    if (r < t1) t1 = r;
                }
            }
        }
        const out = {
            a: { x: a.x + t0 * dx, y: a.y + t0 * dy },
            b: { x: a.x + t1 * dx, y: a.y + t1 * dy },
            aIsVertex: t0 < 1e-9,
            bIsVertex: t1 > 1 - 1e-9,
        };
        if (Math.hypot(out.b.x - out.a.x, out.b.y - out.a.y) < 0.02) return null;
        return out;
    }

    function pointsCollinear(p, q, r) {
        const ax = q.x - p.x, ay = q.y - p.y;
        const bx = r.x - p.x, by = r.y - p.y;
        const la = Math.hypot(ax, ay);
        const lb = Math.hypot(bx, by);
        if (la < 1e-9 || lb < 1e-9) return true;
        return Math.abs(ax * by - ay * bx) <= 1e-6 * la * lb;
    }

    function planAssembly(build, opts = {}) {
        const {
            mapType = 'pentagram',
            quiltW = 48,
            quiltH = 48,
            clipToQuilt = true,
            borderWidthIn = 0,
            seamAllowanceIn = 0.25,
        } = opts;

        const seq = (build && build.seq) || [];
        const R = (build && build.actualRings) || 0;
        const n = seq.length > 0 ? seq[0].length : 0;
        const plan = { method: 'none', rings: [], steps: [], n, clockwise: true };
        if (n < 5 || R < 1 || !build.pieces || build.pieces.length === 0) return plan;

        const rect = clipToQuilt
            ? { xMin: -quiltW * 0.5, xMax: quiltW * 0.5, yMin: -quiltH * 0.5, yMax: quiltH * 0.5 }
            : { xMin: -1e9, xMax: 1e9, yMin: -1e9, yMax: 1e9 };
        const byId = new Map(build.pieces.map(p => [p.id, p]));
        const has = id => byId.has(id);
        const isBird = mapType === 'bird';
        const mod = i => ((i % n) + n) % n;
        const mid = (p, q) => ({ x: (p.x + q.x) * 0.5, y: (p.y + q.y) * 0.5 });
        const sa = `${seamAllowanceIn}"`;

        // On screen y points down, so positive signed area reads as clockwise.
        const idxClockwise = polygonSignedArea(seq[0]) > 0;

        const pushSeam = (list, p, q, style, dots) => {
            const c = clipSegmentToRect(p, q, rect);
            if (!c) return false;
            list.push({ a: c.a, b: c.b, style });
            if (dots) {
                if (c.aIsVertex) dots.push(c.a);
                if (c.bIsVertex) dots.push(c.b);
            }
            return true;
        };

        const centerPiece = byId.get('C0');
        plan.steps.push({
            kind: 'center',
            ringNum: 0,
            title: 'Start at the center',
            html: centerPiece
                ? `<p>Everything is built outward from the center piece <code>C0</code>, one ring at a time. Finish each ring completely and press it flat before starting the next.</p>`
                : `<p>Everything is built outward from the middle, one ring at a time. Finish each ring completely and press it flat before starting the next.</p>`,
            seams: [],
            dots: [],
            labels: centerPiece ? [{ x: centerPiece.centroid.x, y: centerPiece.centroid.y, text: 'C0', pieceId: 'C0' }] : [],
        });

        let pinwheelRings = 0;
        let setinRings = 0;

        for (let ringNum = 1; ringNum <= R; ringNum++) {
            const stepIdx = R - ringNum;
            const O = seq[stepIdx];
            const I = seq[stepIdx + 1];
            if (!O || !I) continue;
            const Ov = j => O[mod(j)];
            const A = j => I[mod(isBird ? j : j - 1)];
            const aId = j => `R${ringNum}-${mod(j) + 1}a`;
            const bId = j => `R${ringNum}-${mod(j) + 1}b`;

            let anyPiece = false;
            for (let j = 0; j < n && !anyPiece; j++) anyPiece = has(aId(j)) || has(bId(j));
            if (!anyPiece) continue;

            // Does a seam line run straight through every inner corner?
            let back = true;
            let fwd = true;
            for (let j = 0; j < n; j++) {
                if (back && !pointsCollinear(Ov(j + 1), A(j), A(j - 1))) back = false;
                if (fwd && !pointsCollinear(Ov(j), A(j), A(j + 1))) fwd = false;
                if (!back && !fwd) break;
            }

            const inner = ringNum === 1 ? 'the center' : `the finished rings 1–${ringNum - 1}`;
            const innerShort = ringNum === 1 ? 'the center' : 'the finished middle';

            if (back || fwd) {
                // ── Pinwheel rounds: straight seams, one partial seam per closed ring
                pinwheelRings++;
                const dir = back ? -1 : 1;
                const units = [];
                for (let j = 0; j < n; j++) {
                    const a = aId(j);
                    const b = back ? bId(j) : bId(j + 1);
                    const prevB = back ? bId(j + 1) : bId(j);
                    const outerEnd = back ? Ov(j + 1) : Ov(j);
                    const corner = A(j);
                    const far = back ? A(j - 1) : A(j + 1);
                    const pairSeam = [back ? Ov(j) : Ov(j + 1), A(j)];
                    const ids = [a, b].filter(has);
                    const present = ids.length > 0;
                    const dep = present && has(a) && has(prevB) && !!clipSegmentToRect(corner, outerEnd, rect);
                    const centerContact = present && has(b) && !!clipSegmentToRect(far, corner, rect);

                    let label;
                    if (ids.length === 2) {
                        label = back
                            ? `R${ringNum}-${mod(j) + 1}`
                            : `R${ringNum}-${mod(j) + 1}a+${mod(j + 1) + 1}b`;
                    } else {
                        label = ids[0] || '';
                    }

                    let cx = 0, cy = 0, wsum = 0;
                    for (const id of ids) {
                        const pc = byId.get(id);
                        const w = Math.max(pc.area, 1e-6);
                        cx += pc.centroid.x * w;
                        cy += pc.centroid.y * w;
                        wsum += w;
                    }

                    units.push({
                        j, ids, present, dep, centerContact, label,
                        isPair: ids.length === 2,
                        outerEnd, corner, far, pairSeam,
                        centroid: wsum > 0 ? { x: cx / wsum, y: cy / wsum } : null,
                    });
                }

                const presentUnits = units.filter(u => u.present);
                const closed = presentUnits.length === n && units.every(u => u.dep);

                let start = back ? n - 1 : 0;
                if (!closed) {
                    for (let k = 0; k < n; k++) {
                        const j = mod((back ? n - 1 : 0) + dir * k);
                        if (units[j].present && !units[j].dep) {
                            start = j;
                            break;
                        }
                    }
                }
                const ordered = [];
                for (let k = 0; k < n; k++) {
                    const u = units[mod(start + dir * k)];
                    if (u.present) ordered.push(u);
                }
                ordered.forEach((u, i) => { u.order = i + 1; });
                const floats = ordered.filter(u => !u.dep && !u.centerContact).length;

                const sewClockwise = (dir === 1) === idxClockwise;
                const turnWord = sewClockwise ? 'clockwise' : 'counter-clockwise';

                // Step: pair the triangles into units
                const pairSeams = [];
                const pairLabels = [];
                let pairCount = 0;
                for (const u of ordered) {
                    if (u.isPair && pushSeam(pairSeams, u.pairSeam[0], u.pairSeam[1], 'sew')) pairCount++;
                    for (const id of u.ids) {
                        const pc = byId.get(id);
                        pairLabels.push({ x: pc.centroid.x, y: pc.centroid.y, text: id.replace(/^R\d+-/, ''), pieceId: id });
                    }
                }
                if (pairCount > 0) {
                    const pairing = back
                        ? `each <code>a</code> triangle to the <code>b</code> triangle with the same number (<code>R${ringNum}-1a</code> + <code>R${ringNum}-1b</code>, and so on)`
                        : `each <code>a</code> triangle to the <code>b</code> triangle one number up (<code>R${ringNum}-1a</code> + <code>R${ringNum}-2b</code>, and so on)`;
                    plan.steps.push({
                        kind: 'pair',
                        ringNum,
                        title: `Ring ${ringNum}: pair the triangles`,
                        html: `<p>Sew ${pairing} along the highlighted edge. That makes <strong>${pairCount}</strong> two-piece units, each with one long straight side.</p>` +
                            `<p>These are ordinary edge-to-edge seams. Press them open, or toward the darker fabric.</p>`,
                        seams: pairSeams,
                        dots: [],
                        labels: pairLabels,
                        labelKind: 'piece',
                    });
                }

                // Step: sew the units round the center
                const roundSeams = [];
                const roundLabels = [];
                let closeSeam = null;
                ordered.forEach((u, i) => {
                    if (closed && i === 0) {
                        const stop = mid(u.far, u.corner);
                        pushSeam(roundSeams, u.far, stop, 'sew');
                        pushSeam(roundSeams, stop, u.outerEnd, 'open');
                        closeSeam = [stop, u.outerEnd];
                    } else {
                        pushSeam(roundSeams, u.far, u.outerEnd, 'sew');
                    }
                    if (u.centroid) roundLabels.push({ x: u.centroid.x, y: u.centroid.y, text: String(u.order) });
                });

                const orderList = ordered.map(u => `<span><b>${u.order}</b> ${u.label}</span>`).join('');
                const orderDetails = `<details class="cut-details asm-order"><summary>Unit order (${ordered.length})</summary><div class="asm-order-list">${orderList}</div></details>`;
                const floatNote = floats > 0
                    ? `<p>${floats === 1 ? 'One edge piece touches' : `${floats} edge pieces touch`} only the unit that follows ${floats === 1 ? 'it' : 'them'}, not ${innerShort}. Sew ${floats === 1 ? 'it' : 'each'} to that next unit first, then add the two together.</p>`
                    : '';

                let roundHtml;
                if (closed) {
                    roundHtml =
                        `<p>Add the units to ${inner} in the numbered order, working ${turnWord}. Each goes on along its long side.</p>` +
                        `<p><strong>Unit 1 starts with a partial seam.</strong> Sew only the solid part, from the far corner to about halfway along ${innerShort}'s edge, and leave the dashed part loose.</p>` +
                        `<p>Every unit after that is one straight seam, edge to edge: it runs across ${innerShort}'s next edge and on over the end of the unit before it. Pin where the unit's own seam meets the corner so the points match, and press each seam outward before adding the next.</p>`;
                } else {
                    roundHtml =
                        `<p>Add the units to ${inner} in the numbered order, working ${turnWord}. Each goes on along its long side with one straight seam, edge to edge, running across ${innerShort}'s edge and on over the end of the unit before it.</p>` +
                        `<p>This ring runs off the edge of the quilt, so it never closes up and needs no partial seam. Press each seam outward before adding the next.</p>`;
                }
                plan.steps.push({
                    kind: 'round',
                    ringNum,
                    title: `Ring ${ringNum}: sew the units around`,
                    html: roundHtml + floatNote + orderDetails,
                    seams: roundSeams,
                    dots: [],
                    labels: roundLabels,
                    labelKind: 'order',
                });

                if (closed && closeSeam) {
                    const closeSeams = [];
                    pushSeam(closeSeams, closeSeam[0], closeSeam[1], 'sew');
                    plan.steps.push({
                        kind: 'close',
                        ringNum,
                        title: `Ring ${ringNum}: finish the partial seam`,
                        html: `<p>Unit ${ordered.length} now lies across the loose end of unit 1. Go back to unit 1 and finish its seam, from where you stopped out to the raw edge.</p>` +
                            `<p>Ring ${ringNum} is complete. Press it flat and check that it lies smooth before moving outward.</p>`,
                        seams: closeSeams,
                        dots: [],
                        labels: [],
                        ringDone: true,
                    });
                }

                plan.rings.push({ ringNum, method: 'pinwheel', dir, closed, floats, units: ordered });
            } else {
                // ── Set-in rounds: band of triangles, then pivot round the corners
                setinRings++;
                const bandSeams = [];
                const bandDots = [];
                const bandLabels = [];
                let pieceCount = 0;
                let full = true;
                for (let j = 0; j < n; j++) {
                    for (const id of [aId(j), bId(j)]) {
                        if (has(id)) {
                            pieceCount++;
                            const pc = byId.get(id);
                            bandLabels.push({ x: pc.centroid.x, y: pc.centroid.y, text: id.replace(/^R\d+-/, ''), pieceId: id });
                        } else {
                            full = false;
                        }
                    }
                }
                const seamDefs = [];
                for (let j = 0; j < n; j++) {
                    if (has(aId(j)) && has(bId(j))) seamDefs.push([Ov(j), A(j)]);
                    if (has(aId(j)) && has(bId(j + 1))) seamDefs.push([Ov(j + 1), A(j)]);
                }
                const closedBand = full && seamDefs.length === 2 * n &&
                    seamDefs.every(s => !!clipSegmentToRect(s[0], s[1], rect));
                let bandSeamCount = 0;
                seamDefs.forEach((s, i) => {
                    const style = closedBand && i === 0 ? 'open' : 'sew';
                    if (pushSeam(bandSeams, s[0], s[1], style, bandDots) && style === 'sew') bandSeamCount++;
                });

                if (bandSeamCount > 0) {
                    plan.steps.push({
                        kind: 'band',
                        ringNum,
                        title: `Ring ${ringNum}: sew the band`,
                        html: `<p>Join ring ${ringNum}'s <strong>${pieceCount}</strong> triangles side by side in order (<code>1a</code>, <code>1b</code> … then <code>2a</code>), <strong>${bandSeamCount}</strong> short seams in all, to make a flat band.</p>` +
                            `<p><strong>Sew every seam dot to dot:</strong> start and stop exactly on the corner of the seam line (${sa} in from each raw edge), backstitch, and never sew into the seam allowance.</p>` +
                            (closedBand ? `<p>Leave the dashed seam open for now, so the band can be eased to fit.</p>` : ''),
                        seams: bandSeams,
                        dots: bandDots,
                        labels: bandLabels,
                        labelKind: 'piece',
                    });
                }

                const setSeams = [];
                const setDots = [];
                for (let j = 0; j < n; j++) {
                    if (has(bId(j))) pushSeam(setSeams, A(j - 1), A(j), 'sew', setDots);
                }
                if (setSeams.length > 0) {
                    plan.steps.push({
                        kind: 'set',
                        ringNum,
                        title: `Ring ${ringNum}: set the band onto the middle`,
                        html: `<p>Pin the band to ${inner}, right sides together, matching every corner dot.</p>` +
                            `<p>Sew one edge at a time with the band on top. At each corner stop with the needle down in the dot, lift the presser foot, pivot, swing the next edge into line, and carry on. The free seam allowances let the band open out round the corner.</p>` +
                            (closedBand ? `<p>When you get back to the start, close the band's last seam, dot to dot.</p>` : '') +
                            `<p>Press the ring flat before moving outward.</p>`,
                        seams: setSeams,
                        dots: setDots,
                        labels: [],
                        ringDone: true,
                    });
                }

                plan.rings.push({ ringNum, method: 'setin', closed: closedBand, units: [] });
            }
        }

        const clippedCount = build.metrics ? build.metrics.clippedCount : 0;
        const cutSize = `${(quiltW + 2 * seamAllowanceIn).toFixed(1)}" × ${(quiltH + 2 * seamAllowanceIn).toFixed(1)}"`;
        plan.steps.push({
            kind: 'finish',
            ringNum: R + 1,
            title: 'Square up the top',
            html: (clippedCount > 0
                ? `<p>The ${clippedCount} pieces along the boundary were cut to the quilt's edge, so the sides should already be straight.</p>`
                : '') +
                `<p>Press the whole top and trim it square to ${cutSize} (the finished ${quiltW}" × ${quiltH}" plus a ${sa} seam margin all round)` +
                (borderWidthIn > 0 ? `, then add the ${borderWidthIn.toFixed(1)}" border.</p>` : '.</p>'),
            seams: [],
            dots: [],
            labels: [],
            allDone: true,
        });

        plan.method = setinRings === 0 ? 'pinwheel' : (pinwheelRings === 0 ? 'setin' : 'mixed');
        plan.clockwise = idxClockwise;
        return plan;
    }

    // Quick check for the live UI: 'pinwheel' (straight seams) or 'setin'.
    function detectSewMethod(seq, mapType) {
        if (!seq || seq.length < 2) return 'none';
        const O = seq[0];
        const I = seq[1];
        const n = O.length;
        if (n < 5) return 'none';
        const mod = i => ((i % n) + n) % n;
        const A = j => I[mod(mapType === 'bird' ? j : j - 1)];
        let back = true;
        let fwd = true;
        for (let j = 0; j < n; j++) {
            if (back && !pointsCollinear(O[mod(j + 1)], A(j), A(j - 1))) back = false;
            if (fwd && !pointsCollinear(O[j], A(j), A(j + 1))) fwd = false;
        }
        return (back || fwd) ? 'pinwheel' : 'setin';
    }

    function generateAssemblyStepSVG(build, fabrics, plan, stepIdx, quiltW, quiltH) {
        const step = plan.steps[stepIdx];
        if (!step) return '';
        const cur = step.ringNum;
        const doneThrough = step.allDone ? Infinity : (step.ringDone ? cur : cur - 1);

        // Frame the ring being worked on so inner rings stay legible
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        const grow = pts => {
            for (const p of pts) {
                if (p.x < minX) minX = p.x;
                if (p.y < minY) minY = p.y;
                if (p.x > maxX) maxX = p.x;
                if (p.y > maxY) maxY = p.y;
            }
        };
        if (!step.allDone) {
            const focusRing = step.kind === 'center' ? 1 : cur;
            for (const p of build.pieces) {
                if (p.ringNum === focusRing || (step.kind === 'center' && p.isCenter)) grow(p.finishedPts);
            }
        }
        if (!Number.isFinite(minX)) {
            minX = -quiltW * 0.5;
            maxX = quiltW * 0.5;
            minY = -quiltH * 0.5;
            maxY = quiltH * 0.5;
        }
        const aspect = 4 / 3;
        const cxv = (minX + maxX) * 0.5;
        const cyv = (minY + maxY) * 0.5;
        let vw = (maxX - minX) * 1.16;
        let vh = (maxY - minY) * 1.16;
        const minSpan = Math.min(quiltW, quiltH) * 0.16;
        vw = Math.max(vw, minSpan);
        vh = Math.max(vh, minSpan);
        if (vw / vh < aspect) vw = vh * aspect;
        else vh = vw / aspect;
        const vx = cxv - vw * 0.5;
        const vy = cyv - vh * 0.5;
        const u = vw;
        const f = v => v.toFixed(3);

        const parts = [];
        parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(vx)} ${f(vy)} ${f(vw)} ${f(vh)}">`);
        parts.push(`<rect x="${f(vx)}" y="${f(vy)}" width="${f(vw)}" height="${f(vh)}" fill="#ffffff"/>`);

        const later = [];
        const done = [];
        const active = [];
        for (const p of build.pieces) {
            if (p.ringNum <= doneThrough) done.push(p);
            else if (p.ringNum === cur) active.push(p);
            else later.push(p);
        }
        const colorOf = p => escapeXml((fabrics[p.fabricIdx] && fabrics[p.fabricIdx].color) || '#cbd5e1');

        if (later.length > 0) {
            parts.push(`<g fill="#f8fafc" stroke="#d5dbe5" stroke-width="${f(u * 0.0011)}" stroke-linejoin="round">`);
            for (const p of later) parts.push(`<polygon points="${ptsToSvgAttr(p.finishedPts)}"/>`);
            parts.push(`</g>`);
        }
        if (done.length > 0) {
            const op = step.allDone ? 0.9 : 0.42;
            parts.push(`<g stroke="#475569" stroke-opacity="0.55" stroke-width="${f(u * 0.0012)}" stroke-linejoin="round">`);
            for (const p of done) parts.push(`<polygon points="${ptsToSvgAttr(p.finishedPts)}" fill="${colorOf(p)}" fill-opacity="${op}"/>`);
            parts.push(`</g>`);
        }
        if (active.length > 0) {
            parts.push(`<g stroke="#0f172a" stroke-width="${f(u * 0.0016)}" stroke-linejoin="round">`);
            for (const p of active) parts.push(`<polygon points="${ptsToSvgAttr(p.finishedPts)}" fill="${colorOf(p)}" fill-opacity="0.92"/>`);
            parts.push(`</g>`);
        }

        parts.push(`<rect x="${f(-quiltW * 0.5)}" y="${f(-quiltH * 0.5)}" width="${f(quiltW)}" height="${f(quiltH)}" fill="none" stroke="#0f172a" stroke-width="${f(u * (step.allDone ? 0.004 : 0.002))}"/>`);

        // Seams to sew now (solid) and to leave open (dashed)
        const sewW = u * 0.0062;
        for (const s of step.seams) {
            if (s.style === 'open') continue;
            parts.push(`<line x1="${f(s.a.x)}" y1="${f(s.a.y)}" x2="${f(s.b.x)}" y2="${f(s.b.y)}" stroke="#ffffff" stroke-width="${f(sewW * 1.9)}" stroke-linecap="round"/>`);
        }
        for (const s of step.seams) {
            if (s.style === 'open') {
                parts.push(`<line x1="${f(s.a.x)}" y1="${f(s.a.y)}" x2="${f(s.b.x)}" y2="${f(s.b.y)}" stroke="#ffffff" stroke-width="${f(sewW * 1.9)}" stroke-linecap="round"/>`);
                parts.push(`<line x1="${f(s.a.x)}" y1="${f(s.a.y)}" x2="${f(s.b.x)}" y2="${f(s.b.y)}" stroke="#ea580c" stroke-width="${f(sewW)}" stroke-linecap="round" stroke-dasharray="${f(sewW * 0.1)} ${f(sewW * 2.2)}"/>`);
            } else {
                parts.push(`<line x1="${f(s.a.x)}" y1="${f(s.a.y)}" x2="${f(s.b.x)}" y2="${f(s.b.y)}" stroke="#4f46e5" stroke-width="${f(sewW)}" stroke-linecap="round"/>`);
            }
        }

        // Corner dots (deduplicated)
        if (step.dots && step.dots.length > 0) {
            const seen = new Set();
            const r = u * 0.0058;
            for (const d of step.dots) {
                const k = `${d.x.toFixed(2)},${d.y.toFixed(2)}`;
                if (seen.has(k)) continue;
                seen.add(k);
                parts.push(`<circle cx="${f(d.x)}" cy="${f(d.y)}" r="${f(r)}" fill="#ffffff" stroke="#4f46e5" stroke-width="${f(r * 0.5)}"/>`);
            }
        }

        // Labels: sewing order numbers, or piece ids
        const inView = l => l.x > vx && l.x < vx + vw && l.y > vy && l.y < vy + vh;
        if (step.labelKind === 'order' && step.labels.length > 0) {
            let minGap = Infinity;
            for (let i = 0; i < step.labels.length; i++) {
                for (let k = i + 1; k < step.labels.length; k++) {
                    const d = Math.hypot(step.labels[i].x - step.labels[k].x, step.labels[i].y - step.labels[k].y);
                    if (d < minGap) minGap = d;
                }
            }
            const fs = Math.max(u * 0.009, Math.min(u * 0.024, Number.isFinite(minGap) ? minGap * 0.42 : u * 0.024));
            for (const l of step.labels) {
                if (!inView(l)) continue;
                const rr = fs * (l.text.length > 1 ? 0.98 : 0.86);
                parts.push(`<circle cx="${f(l.x)}" cy="${f(l.y)}" r="${f(rr)}" fill="#ffffff" stroke="#0f172a" stroke-width="${f(fs * 0.09)}"/>`);
                parts.push(`<text x="${f(l.x)}" y="${f(l.y + fs * 0.35)}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="${f(fs)}" font-weight="700" fill="#0f172a">${escapeXml(l.text)}</text>`);
            }
        } else if (step.labels && step.labels.length > 0) {
            const byId = new Map(build.pieces.map(p => [p.id, p]));
            for (const l of step.labels) {
                if (!inView(l)) continue;
                const pc = l.pieceId ? byId.get(l.pieceId) : null;
                const room = pc ? Math.sqrt(pc.area) * 0.36 : u * 0.02;
                const fs = Math.min(u * 0.019, room);
                if (fs < u * 0.0075) continue;
                parts.push(`<text x="${f(l.x)}" y="${f(l.y + fs * 0.35)}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="${f(fs)}" font-weight="700" fill="#0f172a" stroke="#ffffff" stroke-width="${f(fs * 0.26)}" paint-order="stroke" stroke-linejoin="round">${escapeXml(l.text)}</text>`);
            }
        }

        parts.push(`</svg>`);
        return parts.join('\n');
    }

    // ─── Full-size Stencil Printing (tiled over standard paper) ─
    //
    // Stencils are drawn at true size on one big sheet that is sliced into
    // page-sized tiles. Every page prints one tile inside a frame; the blank
    // margin outside the frame is the overlap for taping pages together.
    // Tiles that hold nothing are skipped.
    const PAPER_SIZES = {
        letter: { label: 'US Letter (8.5 × 11 in)', short: 'Letter', w: 8.5, h: 11, cssW: '8.5in', cssH: '11in' },
        a4: { label: 'A4 (210 × 297 mm)', short: 'A4', w: 210 / 25.4, h: 297 / 25.4, cssW: '210mm', cssH: '297mm' },
        legal: { label: 'US Legal (8.5 × 14 in)', short: 'Legal', w: 8.5, h: 14, cssW: '8.5in', cssH: '14in' },
        tabloid: { label: 'Tabloid (11 × 17 in)', short: 'Tabloid', w: 11, h: 17, cssW: '11in', cssH: '17in' },
        a3: { label: 'A3 (297 × 420 mm)', short: 'A3', w: 297 / 25.4, h: 420 / 25.4, cssW: '297mm', cssH: '420mm' },
    };
    const STENCIL_MARGIN_IN = 0.5;

    function tileRowCode(r) {
        let out = '';
        let v = r;
        do {
            out = String.fromCharCode(65 + (v % 26)) + out;
            v = Math.floor(v / 26) - 1;
        } while (v >= 0);
        return out;
    }

    // Pieces that are the same shape (rotations only, never mirror images)
    // share one stencil. Returns [{ rep, ids, count, byFabric: Map }].
    function stencilShapeGroups(pieces) {
        const edgeTol = 0.06;
        const angTol = 1.5;
        const signature = pts => {
            let q = dedupePolygon(pts, 1e-5);
            let area2 = 0;
            for (let i = 0; i < q.length; i++) {
                const u = q[i];
                const v = q[(i + 1) % q.length];
                area2 += u.x * v.y - v.x * u.y;
            }
            if (area2 < 0) q = q.slice().reverse();
            const n = q.length;
            const out = [];
            for (let i = 0; i < n; i++) {
                const prev = q[(i - 1 + n) % n];
                const cur = q[i];
                const next = q[(i + 1) % n];
                const ax = prev.x - cur.x, ay = prev.y - cur.y;
                const bx = next.x - cur.x, by = next.y - cur.y;
                const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
                const cos = la > 1e-9 && lb > 1e-9 ? Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb))) : 1;
                out.push({ len: lb, ang: (Math.acos(cos) * 180) / Math.PI });
            }
            return out;
        };
        const same = (s1, s2) => {
            const n = s1.length;
            if (n !== s2.length) return false;
            for (let r = 0; r < n; r++) {
                let ok = true;
                for (let i = 0; i < n && ok; i++) {
                    const u = s1[i];
                    const v = s2[(i + r) % n];
                    ok = Math.abs(u.len - v.len) <= edgeTol && Math.abs(u.ang - v.ang) <= angTol;
                }
                if (ok) return true;
            }
            return false;
        };
        const groups = [];
        for (const p of pieces) {
            const sig = signature(p.finishedPts);
            let g = null;
            for (const cand of groups) {
                if (same(cand.sig, sig)) { g = cand; break; }
            }
            if (!g) {
                g = { rep: p, sig, ids: [], count: 0, byFabric: new Map() };
                groups.push(g);
            }
            g.ids.push(p.id);
            g.count++;
            g.byFabric.set(p.fabricIdx, (g.byFabric.get(p.fabricIdx) || 0) + 1);
        }
        return groups;
    }

    // One stencil per distinct shape, laid out page by page: a stencil that
    // fits on a page never straddles two, and bigger ones start at a page corner.
    function stencilSheetFromShapes(pieces, fabrics, tileW, tileH) {
        const gap = 0.2;
        const pad = 0.1; // keeps page-sized stencils clear of the frame
        const innerW = tileW - 2 * pad;
        const innerH = tileH - 2 * pad;
        const groups = stencilShapeGroups(pieces);
        const groupOf = new Map(groups.map(g => [g.rep.id, g]));
        const small = [];
        const big = [];
        for (const g of groups) {
            const o = orientPieceMinHeight(g.rep.cutPts, g.rep.finishedPts, innerW);
            (o.w <= innerW + 1e-6 && o.h <= innerH + 1e-6 ? small : big).push(g.rep);
        }

        const shifted = (it, dx, dy) => {
            const g = groupOf.get(it.piece.id);
            const fabricIdx = it.piece.fabricIdx;
            const oneFabric = g.byFabric.size === 1;
            return {
                piece: it.piece,
                finPts: it.finPts.map(q => ({ x: q.x + dx, y: q.y + dy })),
                cutPts: it.cutPts.map(q => ({ x: q.x + dx, y: q.y + dy })),
                centroid: { x: it.centroid.x + dx, y: it.centroid.y + dy },
                color: oneFabric ? ((fabrics[fabricIdx] && fabrics[fabricIdx].color) || '#94a3b8') : '#94a3b8',
                fabricIdx,
                group: g,
            };
        };

        // Bigger-than-a-page stencils: try a few sheet widths, keep the one using fewest pages
        let bigItems = [];
        let bigRows = 0;
        let bigCols = 0;
        if (big.length > 0) {
            let best = null;
            for (let c = 1; c <= 6; c++) {
                const layout = packFabricCuttingLayout(big, { fabricWidth: tileW * c, gap });
                // Either let strips run on down the sheet, or start a strip on a
                // fresh row of pages when it would otherwise cross onto one.
                for (const snap of [false, true]) {
                    const items = [];
                    let y = 0;
                    for (const strip of layout.strips) {
                        const room = tileH - (y % tileH);
                        if (snap && y % tileH > 1e-6 && strip.h > room + 1e-6) y = Math.ceil(y / tileH - 1e-9) * tileH;
                        for (const it of strip.items) items.push(shifted(it, 0, y - strip.y));
                        y += strip.h + gap;
                    }
                    const t = tileStencilSheet({ items }, tileW, tileH);
                    if (!best || t.pageCount < best.pages) best = { pages: t.pageCount, items, rows: t.rows, cols: t.cols };
                }
            }
            bigItems = best.items;
            bigRows = best.rows;
            bigCols = best.cols;
        }

        // Page-sized stencils: fill whole pages, then set the pages out in a grid
        const smallItems = [];
        if (small.length > 0) {
            const layout = packFabricCuttingLayout(small, { fabricWidth: innerW, gap });
            const pages = [];
            let cur = null;
            for (const strip of layout.strips) {
                if (!cur || cur.h + strip.h > innerH + 1e-6) {
                    cur = { h: 0, strips: [] };
                    pages.push(cur);
                }
                cur.strips.push({ strip, y: cur.h });
                cur.h += strip.h + gap;
            }
            const cols = Math.max(bigCols, Math.min(4, Math.ceil(Math.sqrt(pages.length))));
            pages.forEach((pg, k) => {
                const dx = (k % cols) * tileW + pad;
                const y0 = (bigRows + Math.floor(k / cols)) * tileH + pad;
                for (const { strip, y } of pg.strips) {
                    for (const it of strip.items) smallItems.push(shifted(it, dx, y0 + y - strip.y));
                }
            });
        }

        return {
            id: 'stencils', name: 'Stencils', items: bigItems.concat(smallItems),
            shapeCount: groups.length, pieceCount: pieces.length,
        };
    }

    // The whole quilt top as one drawing, pieces in place, no seam margin.
    function stencilSheetFromQuilt(pieces, fabrics, quiltW, quiltH) {
        const ox = quiltW * 0.5;
        const oy = quiltH * 0.5;
        const items = pieces.map(p => ({
            piece: p,
            finPts: p.finishedPts.map(q => ({ x: q.x + ox, y: q.y + oy })),
            cutPts: null,
            centroid: { x: p.centroid.x + ox, y: p.centroid.y + oy },
            color: (fabrics[p.fabricIdx] && fabrics[p.fabricIdx].color) || '#94a3b8',
            fabricIdx: p.fabricIdx,
            group: null,
        }));
        return {
            id: 'quilt', name: 'Quilt top', items, shapeCount: pieces.length, pieceCount: pieces.length,
            extra: `<rect x="0" y="0" width="${quiltW}" height="${quiltH}" fill="none" stroke="#000" stroke-width="0.03"/>`,
        };
    }

    // Slice a sheet into page tiles. A tile is `used` when a stencil lies on it,
    // and `joins` says across which of its edges a stencil continues.
    function tileStencilSheet(sheet, tileW, tileH) {
        const items = sheet.items;
        let usedW = 0;
        let usedH = 0;
        const polys = items.map(it => it.cutPts || it.finPts);
        const boxes = polys.map(pts => {
            const bb = bboxOfPts(pts);
            if (bb.maxX > usedW) usedW = bb.maxX;
            if (bb.maxY > usedH) usedH = bb.maxY;
            return bb;
        });
        const cols = Math.max(1, Math.ceil((usedW - 1e-6) / tileW));
        const rows = Math.max(1, Math.ceil((usedH - 1e-6) / tileH));
        const hits = (x0, y0, x1, y1) => {
            for (let i = 0; i < polys.length; i++) {
                const bb = boxes[i];
                if (bb.maxX <= x0 || bb.minX >= x1 || bb.maxY <= y0 || bb.minY >= y1) continue;
                if (clipPolyToRect(polys[i], x0, y0, x1, y1).length >= 3) return true;
            }
            return false;
        };
        // Does a stencil carry on across the line x = at (or y = at) within [lo, hi]?
        const e = 0.01;
        const crosses = (vertical, at, lo, hi) => {
            for (let i = 0; i < polys.length; i++) {
                const bb = boxes[i];
                if (vertical) {
                    if (bb.minX > at - e || bb.maxX < at + e || bb.maxY <= lo || bb.minY >= hi) continue;
                    if (clipPolyToRect(polys[i], at - e, lo, at + e, hi).length >= 3) return true;
                } else {
                    if (bb.minY > at - e || bb.maxY < at + e || bb.maxX <= lo || bb.minX >= hi) continue;
                    if (clipPolyToRect(polys[i], lo, at - e, hi, at + e).length >= 3) return true;
                }
            }
            return false;
        };
        const grid = [];
        for (let r = 0; r < rows; r++) {
            const row = [];
            for (let c = 0; c < cols; c++) {
                const x0 = c * tileW;
                const y0 = r * tileH;
                row.push({
                    r, c, x0, y0, code: `${tileRowCode(r)}${c + 1}`,
                    used: hits(x0, y0, x0 + tileW, y0 + tileH),
                    joins: { top: false, left: false, right: false, bottom: false },
                });
            }
            grid.push(row);
        }
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const t = grid[r][c];
                if (!t.used) continue;
                const right = c + 1 < cols ? grid[r][c + 1] : null;
                const below = r + 1 < rows ? grid[r + 1][c] : null;
                if (right && right.used && crosses(true, t.x0 + tileW, t.y0, t.y0 + tileH)) {
                    t.joins.right = true;
                    right.joins.left = true;
                }
                if (below && below.used && crosses(false, t.y0 + tileH, t.x0, t.x0 + tileW)) {
                    t.joins.bottom = true;
                    below.joins.top = true;
                }
            }
        }
        const tiles = grid.flat();
        return { cols, rows, grid, tiles, pageCount: tiles.filter(t => t.used).length };
    }

    // Tiling for one paper size, in whichever orientation needs fewer pages.
    // makeSheet(tileW, tileH) → sheet.
    function planStencilTiles(makeSheet, paperKey) {
        const key = PAPER_SIZES[paperKey] ? paperKey : 'letter';
        const paper = PAPER_SIZES[key];
        const build = landscape => {
            const pw = landscape ? paper.h : paper.w;
            const ph = landscape ? paper.w : paper.h;
            const tileW = pw - 2 * STENCIL_MARGIN_IN;
            const tileH = ph - 2 * STENCIL_MARGIN_IN;
            const sheet = makeSheet(tileW, tileH);
            const tiling = tileStencilSheet(sheet, tileW, tileH);
            return {
                paper, paperKey: key, landscape, pw, ph, tileW, tileH,
                cssW: landscape ? paper.cssH : paper.cssW,
                cssH: landscape ? paper.cssW : paper.cssH,
                sheet: { ...sheet, ...tiling },
                stencilPages: sheet.items.length > 0 ? tiling.pageCount : 0,
                tapedPages: tiling.tiles.filter(t => t.used && (t.joins.top || t.joins.left || t.joins.right || t.joins.bottom)).length,
            };
        };
        const portrait = build(false);
        const landscape = build(true);
        return landscape.stencilPages < portrait.stencilPages ? landscape : portrait;
    }

    function stencilSheetMarkup(sheet) {
        const f = v => v.toFixed(3);
        const mono = 'ui-monospace, Menlo, Consolas, monospace';
        const parts = [];
        for (const it of sheet.items) {
            const fs = Math.max(0.09, Math.min(0.24, Math.sqrt(Math.max(it.piece.area, 0.01)) * 0.11));
            if (it.cutPts) {
                parts.push(`<polygon points="${ptsToSvgAttr(it.cutPts)}" fill="none" stroke="#000" stroke-width="0.014" stroke-dasharray="0.09 0.06" stroke-linejoin="round"/>`);
            }
            parts.push(`<polygon points="${ptsToSvgAttr(it.finPts)}" fill="${escapeXml(it.color || '#94a3b8')}" fill-opacity="0.12" stroke="#000" stroke-width="0.012" stroke-linejoin="round"/>`);
            if (it.cutPts) {
                for (const q of it.finPts) parts.push(`<circle cx="${f(q.x)}" cy="${f(q.y)}" r="0.028" fill="#000"/>`);
            }
            const g = it.group;
            let idLine = it.piece.id;
            let subLines = [`fabric ${it.fabricIdx + 1}`];
            if (g && g.count > 1) {
                idLine = g.ids.length <= 2 ? g.ids.join(' ') : `${g.ids[0]} +${g.ids.length - 1}`;
                const fabs = Array.from(g.byFabric.entries()).sort((u, v) => u[0] - v[0]);
                subLines = fabs.length === 1
                    ? [`cut ${g.count} · fabric ${fabs[0][0] + 1}`]
                    : [`cut ${g.count}`, ...fabs.map(([fi, k]) => `${k} × fabric ${fi + 1}`)];
            }
            const cx = it.centroid.x;
            const sub = fs * 0.58;
            const cy = it.centroid.y - (subLines.length - 1) * sub * 0.6;
            parts.push(`<text x="${f(cx)}" y="${f(cy + fs * 0.1)}" text-anchor="middle" font-family="${mono}" font-size="${f(fs)}" font-weight="700" fill="#000">${escapeXml(idLine)}</text>`);
            subLines.forEach((line, k) => {
                parts.push(`<text x="${f(cx)}" y="${f(cy + fs * 0.82 + k * sub * 1.2)}" text-anchor="middle" font-family="${mono}" font-size="${f(sub)}" fill="#000">${escapeXml(line)}</text>`);
            });
        }
        if (sheet.extra) parts.push(sheet.extra);
        return parts.join('\n');
    }

    // mode 'pieces': one cut-out stencil per distinct shape, seam margin included.
    // mode 'quilt': the whole top as one full-size drawing, finished sizes only.
    function buildStencilPrintDocument(opts) {
        const {
            pieces = [],
            fabrics = [],
            quiltW = 0,
            quiltH = 0,
            mode = 'pieces',
            paperKey = 'letter',
            seamAllowanceIn = 0.25,
            title = 'Pentagram Quilt',
            subtitle = '',
        } = opts;
        const isQuilt = mode === 'quilt';
        const quiltSheet = isQuilt ? stencilSheetFromQuilt(pieces, fabrics, quiltW, quiltH) : null;
        const plan = planStencilTiles(
            isQuilt ? () => quiltSheet : (tw, th) => stencilSheetFromShapes(pieces, fabrics, tw, th),
            paperKey);
        const sh = plan.sheet;
        const f = v => v.toFixed(3);
        const M = STENCIL_MARGIN_IN;
        const { tileW, tileH, cssW, cssH } = plan;
        const paperName = `${plan.paper.short} ${plan.landscape ? 'landscape' : 'portrait'}`;
        const sa = `${seamAllowanceIn}"`;
        const heading = isQuilt ? 'full-size pattern' : 'cutting stencils';
        const used = sh.tiles.filter(t => t.used);
        const loosePages = plan.stencilPages - plan.tapedPages;

        // Small map of the sheet: which page goes where
        const mapSvg = (() => {
            const W = sh.cols * tileW;
            const H = sh.rows * tileH;
            const fs = Math.min(tileW, tileH) * 0.26;
            const m = [];
            m.push(`<svg class="map" viewBox="${f(-0.1)} ${f(-0.1)} ${f(W + 0.2)} ${f(H + 0.2)}" xmlns="http://www.w3.org/2000/svg">`);
            for (const t of sh.tiles) {
                m.push(`<rect x="${f(t.x0)}" y="${f(t.y0)}" width="${f(tileW)}" height="${f(tileH)}" fill="${t.used ? '#ffffff' : '#e5e7eb'}" stroke="#9ca3af" stroke-width="${f(fs * 0.04)}"/>`);
            }
            m.push(`<g fill="none" stroke="#9ca3af" stroke-width="${f(fs * 0.035)}">`);
            for (const it of sh.items) m.push(`<polygon points="${ptsToSvgAttr(it.cutPts || it.finPts)}"/>`);
            m.push(`</g>`);
            // Heavy line on every edge that gets taped
            m.push(`<g stroke="#111827" stroke-width="${f(fs * 0.13)}" stroke-linecap="round">`);
            for (const t of used) {
                if (t.joins.right) m.push(`<line x1="${f(t.x0 + tileW)}" y1="${f(t.y0 + tileH * 0.2)}" x2="${f(t.x0 + tileW)}" y2="${f(t.y0 + tileH * 0.8)}"/>`);
                if (t.joins.bottom) m.push(`<line x1="${f(t.x0 + tileW * 0.2)}" y1="${f(t.y0 + tileH)}" x2="${f(t.x0 + tileW * 0.8)}" y2="${f(t.y0 + tileH)}"/>`);
            }
            m.push(`</g>`);
            for (const t of used) {
                m.push(`<text x="${f(t.x0 + tileW * 0.5)}" y="${f(t.y0 + tileH * 0.5 + fs * 0.35)}" text-anchor="middle" font-family="ui-monospace, Menlo, Consolas, monospace" font-size="${f(fs)}" font-weight="700" fill="#111827" stroke="#ffffff" stroke-width="${f(fs * 0.22)}" paint-order="stroke">${t.code}</text>`);
            }
            m.push(`</svg>`);
            return m.join('');
        })();

        const steps = isQuilt
            ? [
                `Print all ${plan.stencilPages} pattern pages on ${escapeXml(paperName)} paper, one-sided. Each page is named by row letter and column number, for example <b>B3</b>.`,
                `To join two pages, trim the margin off one of them along the grey frame, lay it over the other's margin so the frames and the half-diamonds meet, and tape along the join. The page map shows where each page goes.`,
                `The joined sheet is the quilt top at full size. Cut it apart along the lines to get one stencil per piece. <b>These are finished sizes with no seam margin: add ${sa} on every side when you cut the fabric.</b>`,
                `The pattern is drawn as seen from the <b>front</b> of the quilt. Lay stencils face up on the right side of the fabric; flipping one over gives a mirror-image piece.`,
            ]
            : [
                `Print all ${plan.stencilPages} stencil pages on ${escapeXml(paperName)} paper, one-sided. Each page is named by row letter and column number, for example <b>B3</b>.`,
                plan.tapedPages > 0
                    ? `Stencils that fit on a page are printed whole${loosePages > 0 ? ` (${loosePages} page${loosePages === 1 ? '' : 's'} need no taping)` : ''}. A bigger stencil runs across several pages: a grey half-diamond on the frame marks each edge where it carries on, and the line under the frame names the page it carries on to. On the page map, a heavy line marks every join.`
                    : `Every stencil fits on one page, so nothing needs taping.`,
                ...(plan.tapedPages > 0 ? [`To join two pages, trim the margin off one of them along the grey frame, lay it over the other's margin so the frames and the half-diamonds meet, and tape along the join.`] : []),
                `Cut each stencil out along the <b>dashed line</b>, which includes the ${sa} seam margin. The <b>solid line is the seam</b>, and the dots at its corners are the matching points for sewing.`,
                `Each stencil names its piece, its fabric, and how many to cut when several pieces share the shape. Stencils are drawn as seen from the <b>front</b> of the quilt: lay them face up on the right side of the fabric and don't flip them.`,
            ];

        // The map goes under the instructions if its page labels stay readable
        // there, otherwise on a page of its own.
        const topBlock = (plan.pw < 10 ? 5.6 : 4.6) + (isQuilt ? 0 : 0.5);
        const coverMapH = Math.max(1.2, plan.ph - topBlock - 1.0);
        const cellAt = h => Math.min(h / (sh.rows * tileH), (plan.pw - 1.3) / (sh.cols * tileW)) * tileH;
        const mapOwnPage = cellAt(coverMapH) < 0.34;
        const mapH = mapOwnPage ? plan.ph - 2.1 : coverMapH;
        const stat = isQuilt
            ? `${sh.pieceCount} pieces · ${plan.stencilPages} pages`
            : `${sh.shapeCount} stencil${sh.shapeCount === 1 ? '' : 's'} for ${sh.pieceCount} pieces · ${plan.stencilPages} pages, ${plan.tapedPages} of them taped`;
        const mapFigure = `<figure class="mapcard" style="--map-h: ${mapH.toFixed(2)}in">${mapSvg}<figcaption>${stat}</figcaption></figure>`;
        const cover = `<section class="pp cover">
<h1>${escapeXml(title)}: ${heading}</h1>
<p class="sub">${escapeXml(subtitle)}</p>
<div class="check">
<svg width="1in" height="1in" viewBox="0 0 1 1" xmlns="http://www.w3.org/2000/svg"><rect x="0.01" y="0.01" width="0.98" height="0.98" fill="none" stroke="#000" stroke-width="0.02"/></svg>
<div><b>Check the scale first.</b> Print this page at 100% (“Actual size”, not “Fit to page”), then measure the square. It must be exactly 1 inch (2.54 cm) on each side. If it isn't, everything else will be the wrong size.</div>
</div>
<ol>${steps.map(t => `<li>${t}</li>`).join('')}</ol>
${mapOwnPage ? `<p class="sub">${stat}. The page map is on the next sheet.</p>` : mapFigure}
</section>${mapOwnPage ? `\n<section class="pp cover"><h1>Page map</h1>${mapFigure}</section>` : ''}`;
        const frontPages = mapOwnPage ? 2 : 1;

        const d = Math.min(tileW, tileH) * 0.035;
        const diamond = (x, y) => `<polygon points="${f(x - d)},${f(y)} ${f(x)},${f(y - d)} ${f(x + d)},${f(y)} ${f(x)},${f(y + d)}" fill="#6b7280"/>`;
        const stencilPages = used.map((t, k) => {
            const marks = [];
            const next = [];
            if (t.joins.top) { marks.push(diamond(t.x0 + tileW * 0.5, t.y0)); next.push(`${sh.grid[t.r - 1][t.c].code} above`); }
            if (t.joins.left) { marks.push(diamond(t.x0, t.y0 + tileH * 0.5)); next.push(`${sh.grid[t.r][t.c - 1].code} to the left`); }
            if (t.joins.right) { marks.push(diamond(t.x0 + tileW, t.y0 + tileH * 0.5)); next.push(`${sh.grid[t.r][t.c + 1].code} to the right`); }
            if (t.joins.bottom) { marks.push(diamond(t.x0 + tileW * 0.5, t.y0 + tileH)); next.push(`${sh.grid[t.r + 1][t.c].code} below`); }
            const joinText = next.length > 0 ? `tape to ${next.join(', ')}` : 'no taping needed';
            return `<section class="pp">
<svg class="tile" viewBox="${f(t.x0)} ${f(t.y0)} ${f(tileW)} ${f(tileH)}" xmlns="http://www.w3.org/2000/svg"><use href="#sheet"/>${marks.join('')}<rect x="${f(t.x0)}" y="${f(t.y0)}" width="${f(tileW)}" height="${f(tileH)}" fill="none" stroke="#6b7280" stroke-width="0.024"/></svg>
<div class="lab"><b>${t.code}</b> · page ${k + 1} of ${used.length} · ${joinText}</div>
</section>`;
        });

        const pageCount = frontPages + stencilPages.length;
        const docTitle = `${title} ${isQuilt ? 'pattern' : 'stencils'} (${paperName}, ${pageCount} pages)`;
        const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeXml(docTitle)}</title>
<style>
@page { size: ${cssW} ${cssH}; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #e5e7eb; color: #111827; font: 11pt/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
.bar { position: sticky; top: 0; z-index: 5; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; padding: 10px 18px; background: #111827; color: #f9fafb; font-size: 14px; }
.bar b { font-weight: 600; }
.bar span { color: #cbd5e1; }
.bar button { margin-left: auto; padding: 7px 18px; border: 0; border-radius: 999px; background: #818cf8; color: #111827; font: 600 14px system-ui, sans-serif; cursor: pointer; }
.defs { position: absolute; width: 0; height: 0; overflow: hidden; }
.pp { position: relative; width: ${cssW}; height: ${cssH}; margin: 18px auto; background: #fff; box-shadow: 0 2px 12px rgba(0, 0, 0, 0.22); overflow: hidden; }
.tile { position: absolute; left: ${M}in; top: ${M}in; width: calc(${cssW} - ${2 * M}in); height: calc(${cssH} - ${2 * M}in); display: block; }
.lab { position: absolute; left: ${M}in; right: ${M}in; top: calc(${cssH} - ${M}in + 0.05in); font: 7.5pt/1.2 ui-monospace, Menlo, Consolas, monospace; color: #374151; white-space: nowrap; overflow: hidden; }
.cover { padding: 0.6in 0.65in; }
.cover h1 { margin: 0 0 2pt; font-size: 18pt; }
.cover .sub { margin: 0 0 12pt; color: #4b5563; font-size: 10pt; }
.cover ol { margin: 10pt 0 12pt; padding-left: 16pt; font-size: 10pt; }
.cover li { margin-bottom: 4pt; }
.check { display: flex; align-items: center; gap: 14pt; padding: 9pt 11pt; border: 1pt solid #9ca3af; border-radius: 6pt; font-size: 10pt; }
.check svg { flex: none; display: block; }
.mapcard { margin: 0; }
.map { display: block; width: 100%; height: var(--map-h, 2in); }
.mapcard figcaption { margin-top: 4pt; font-size: 8.5pt; color: #374151; line-height: 1.3; text-align: center; }
@media print {
    html, body { background: #fff; }
    .bar { display: none; }
    .pp { margin: 0; box-shadow: none; height: calc(${cssH} - 0.02in); break-after: page; page-break-after: always; break-inside: avoid; }
    .pp:last-child { break-after: auto; page-break-after: auto; }
    * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
</style>
</head>
<body>
<div class="bar"><b>${escapeXml(title)}: ${heading}</b><span>${pageCount} pages · ${escapeXml(paperName)} · set scale to 100% and print one-sided</span><button type="button" onclick="window.print()">Print</button></div>
<svg class="defs" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs>
<g id="sheet">
${stencilSheetMarkup(sh)}
</g>
</defs></svg>
${cover}
${stencilPages.join('\n')}
</body>
</html>
`;
        return {
            html, pageCount, stencilPages: plan.stencilPages, tapedPages: plan.tapedPages,
            shapeCount: sh.shapeCount, pieceCount: sh.pieceCount, plan, paperName, docTitle,
        };
    }

    // Page counts only, for the live readout beside the print button
    function summarizeStencilPrint(opts) {
        const { pieces = [], fabrics = [], quiltW = 0, quiltH = 0, mode = 'pieces', paperKey = 'letter' } = opts;
        const quiltSheet = mode === 'quilt' ? stencilSheetFromQuilt(pieces, fabrics, quiltW, quiltH) : null;
        const plan = planStencilTiles(
            quiltSheet ? () => quiltSheet : (tw, th) => stencilSheetFromShapes(pieces, fabrics, tw, th),
            paperKey);
        return {
            stencilPages: plan.stencilPages,
            tapedPages: plan.tapedPages,
            shapeCount: plan.sheet.shapeCount,
            pieceCount: plan.sheet.pieceCount,
            paperName: `${plan.paper.short} ${plan.landscape ? 'landscape' : 'portrait'}`,
        };
    }

    const api = {
        getIntersection,
        polygonSignedArea,
        ensureCCW,
        dedupePolygon,
        isStrictlyConvex,
        isLocallyKConvex,
        computeMapStep,
        getVertexHalfPlanes,
        clampVertexToConvexRegion,
        clampVertexToKBird,
        clipPolygonByHalfPlane,
        normalizeUnitPoly,
        generateValtrConvexPolygon,
        makeSkewEllipsePoly,
        makeProjectiveWarp,
        makeCertifiedBird,
        clipPolyToRect,
        offsetConvexPolygon,
        polygonMetrics,
        pointInPoly,
        getPatternFabricIdx,
        buildQuiltPieces,
        detectRotationalSymmetry,
        formatShopCut,
        computeYardage,
        generateKeyMapSVG,
        packFabricCuttingLayout,
        groupCongruentPieces,
        generateFabricCuttingSVG,
        clipSegmentToRect,
        planAssembly,
        detectSewMethod,
        generateAssemblyStepSVG,
        PAPER_SIZES,
        stencilShapeGroups,
        buildStencilPrintDocument,
        summarizeStencilPrint,
    };

    if (typeof window !== 'undefined') window.QuiltGeo = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    globalScope.QuiltGeo = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
