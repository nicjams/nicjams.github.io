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
    };

    if (typeof window !== 'undefined') window.QuiltGeo = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    globalScope.QuiltGeo = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
