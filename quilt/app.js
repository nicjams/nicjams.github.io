// ============================================================
//  app.js — Pentagram Quilt Studio
//  Interactive quilt top designer, fabric uploader & guide UI
// ============================================================

(() => {
    'use strict';

    const Geo = window.QuiltGeo;
    if (!Geo) {
        console.error('[Quilt] QuiltGeo missing');
        return;
    }

    // ─── Canvas ──────────────────────────────────────────────
    const canvas = document.getElementById('canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    let W = 0;
    let H = 0;
    let dpr = 1;

    const $ = id => document.getElementById(id);

    // ─── DOM Refs ────────────────────────────────────────────
    const pieceInspector = $('piece-inspector');
    const piSwatch = $('pi-swatch');
    const piId = $('pi-id');
    const piDims = $('pi-dims');

    const ringDecBtn = $('ring-dec-btn');
    const ringPillLabel = $('ring-pill-label');
    const ringIncBtn = $('ring-inc-btn');
    const labelsPill = $('labels-pill');
    const guidePill = $('guide-pill');

    // Shape tab
    const mapTypeSelect = $('map-type-select');
    const nSlider = $('n-slider');
    const nVal = $('n-val');
    const skipRow = $('skip-row');
    const skipLabel = $('skip-label');
    const skipHint = $('skip-hint');
    const skipSlider = $('skip-slider');
    const skipVal = $('skip-val');
    const ringsSlider = $('rings-slider');
    const ringsVal = $('rings-val');
    const minPieceSlider = $('min-piece-slider');
    const minPieceVal = $('min-piece-val');
    const shapeSelect = $('shape-select');
    const reseedBtn = $('reseed-btn');
    const starRadGroup = $('star-radius-group');
    const starRadSlider = $('star-radius-slider');
    const starRadVal = $('star-radius-val');

    // Fabrics tab
    const fabricDropzone = $('fabric-dropzone');
    const fabricUploadInput = $('fabric-upload-input');
    const addSolidBtn = $('add-solid-btn');
    const paintModeBtn = $('paint-mode-btn');
    const fabricCountEl = $('fabric-count');
    const clearOverridesBtn = $('clear-overrides-btn');
    const fabricListEl = $('fabric-list');
    const paletteGrid = $('palette-grid');
    const patternModeSelect = $('pattern-mode-select');
    const texScaleSlider = $('tex-scale-slider');
    const texScaleVal = $('tex-scale-val');
    const grainAlignToggle = $('grain-align-toggle');

    // Quilt tab
    const quiltSizeSelect = $('quilt-size-select');
    const quiltWInput = $('quilt-w-input');
    const quiltHInput = $('quilt-h-input');
    const seamAllowanceSelect = $('seam-allowance-select');
    const bindingSlider = $('binding-slider');
    const bindingVal = $('binding-val');
    const labelsToggle = $('labels-toggle');
    const yardageQuickCard = $('yardage-quick-card');
    const openGuideBtn = $('open-guide-btn');
    const saveDesignBtn = $('save-design-btn');
    const loadDesignBtn = $('load-design-btn');
    const loadDesignInput = $('load-design-input');
    const downloadSvgBtn = $('download-svg-btn');
    const exportPngBtn = $('export-png-btn');

    // Modals
    const galleryBtn = $('gallery-btn');
    const guideHdrBtn = $('guide-hdr-btn');
    const saveHdrBtn = $('save-hdr-btn');
    const guideModal = $('guide-modal');
    const guideSubtitle = $('guide-subtitle');
    const guidePaneCutting = $('guide-pane-cutting');
    const guidePaneAssembly = $('guide-pane-assembly');
    const guidePaneTotals = $('guide-pane-totals');
    const welcomeModal = $('welcome-modal');
    const giftCopyBtn = $('gift-copy-btn');
    const welcomeAsk = $('welcome-ask');
    const welcomeGift = $('welcome-gift');
    const welcomeForm = $('welcome-form');
    const welcomeNameInput = $('welcome-name-input');
    const welcomeSkipBtn = $('welcome-skip-btn');
    const welcomeDoneBtn = $('welcome-done-btn');

    // ─── Palettes (color swatches only) ──────────────────────
    const FABRIC_PACKS = {
        blueHarmony: ['#0e2454', '#1b50a8', '#3b82d6', '#7eb8f0', '#dbeafe', '#103470'],
        japaneseIndigo: ['#182b49', '#375a7f', '#e5dcc8', '#c4512d', '#6b91b8', '#f5efe2'],
        solarisBatiks: ['#8f1623', '#cf3428', '#eb6c1c', '#f5b027', '#fce38a', '#421629'],
        emeraldBotanical: ['#0d3b26', '#1b7a43', '#6dbf47', '#f2f0e4', '#a3c9a8', '#27593d'],
        amethystLinen: ['#3f274c', '#8c5b7c', '#d47c88', '#eadcc7', '#65598a', '#3b737b'],
        archivalCottons: ['#1f4e96', '#b83b28', '#1b7365', '#b87b1e', '#efe8d8', '#2a303c'],
        hiroshigePrints: ['#89c2c9', '#e27d3b', '#345e87', '#f2a74b', '#f6ebd4', '#d9534f'],
        nordicFlannel: ['#262d3d', '#56759c', '#9bc4d4', '#eceff4', '#b8545d', '#dfb86c'],
        tiepoloWarm: ['#a83424', '#de7841', '#286491', '#f2d9aa', '#788448', '#e8a84d'],
    };

    const UPLOAD_STORAGE_KEY = 'pentagramQuilt.uploads.v1';
    const WELCOME_SEEN_KEY = 'pentagramQuilt.welcomeSeen.v1';

    function hasSeenWelcome() {
        try {
            return localStorage.getItem(WELCOME_SEEN_KEY) === '1';
        } catch {
            return false;
        }
    }

    function markWelcomeSeen() {
        try {
            localStorage.setItem(WELCOME_SEEN_KEY, '1');
        } catch {
            // ignore storage errors
        }
    }

    // ─── State ───────────────────────────────────────────────
    const cfg = {
        mapType: 'bird',
        n: 16,
        skip: 2,
        birdK: 5,
        requestedRings: 5,
        minPieceIn: 0.75,
        shape: 'irregular',
        starRadius: 0.45,
        keepConvex: true,
        includeCenter: true,
        clipToQuilt: true,
        patternMode: 'harmony',
        texScale: 1.0,
        grainAlign: true,
        quiltW: 48,
        quiltH: 48,
        seamAllowanceIn: 0.25,
        bindingWidthIn: 0.5,
        showSeams: true,
        showLabels: false,
        showRuler: true,
        showWeave: true,
        toolMode: 'edit', // 'edit' | 'paint'
        packKey: 'blueHarmony',
    };

    let basePolygon = []; // in quilt-space inches
    let fabrics = []; // { id, type: 'solid'|'image', color, dataUrl, tileCanvas, pattern }
    let activeBrushIdx = 0;
    let customOverrides = {}; // pieceId -> fabricIdx

    let buildResult = null;
    let yardageResult = null;

    // View & interaction state (screen <-> quilt inches)
    const view = {
        x: 0,
        y: 0,
        scale: 12, // pixels per inch
        matRotation: 0,
    };
    let hoveredNodeIdx = -1;
    let dragNodeIdx = -1;
    let hoveredPiece = null;
    let isDraggingVertex = false;
    let isPanning = false;
    let isRotatingPattern = false;
    let rightMouseUsed = false;
    let lastPointer = { x: 0, y: 0 };
    let pinchLastDist = 0;
    let pinchLastMid = null;
    let clampedActiveWalls = [false, false, false];
    let dirty = true;
    let rafId = null;

    // Guide modal state
    let activeGuideTab = 'cutting';
    let cachedFabricCutSVGs = {};
    let assemblyPlan = null;
    let assemblyStepIdx = 0;
    let assemblyStepSVG = '';
    let currentPresetId = null;
    let galleryBuilt = false;
    let activeGalleryCat = 'all';

    // ─── Woven Cloth Texture Synthesis ───────────────────────
    function parseHex(hex) {
        const clean = hex.replace('#', '');
        const v = clean.length === 3
            ? clean.split('').map(c => c + c).join('')
            : clean.padEnd(6, '0');
        return [
            parseInt(v.slice(0, 2), 16) || 0,
            parseInt(v.slice(2, 4), 16) || 0,
            parseInt(v.slice(4, 6), 16) || 0,
        ];
    }

    function makeWovenTile(hex) {
        const size = 64;
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const t = c.getContext('2d');
        const [r, g, b] = parseHex(hex);

        t.fillStyle = hex;
        t.fillRect(0, 0, size, size);

        // Subtle linen/cotton warp-weft crosshatch
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        const lightThread = lum < 128 ? 'rgba(255,255,255,0.065)' : 'rgba(255,255,255,0.22)';
        const darkThread = lum < 128 ? 'rgba(0,0,0,0.16)' : 'rgba(0,0,0,0.055)';

        for (let y = 0; y < size; y += 4) {
            t.fillStyle = (y % 8 === 0) ? lightThread : darkThread;
            t.fillRect(0, y, size, 1);
        }
        for (let x = 0; x < size; x += 4) {
            t.fillStyle = (x % 8 === 0) ? lightThread : darkThread;
            t.fillRect(x, 0, 1, size);
        }

        // Faint slub flecks for organic cotton warmth
        for (let i = 0; i < 48; i++) {
            const sx = (i * 29) % size;
            const sy = (i * 47 + 13) % size;
            t.fillStyle = i % 2 === 0 ? lightThread : darkThread;
            t.fillRect(sx, sy, (i % 3) + 1, 1);
        }
        return c;
    }

    function refreshFabricPattern(fab) {
        if (!fab) return;
        if (fab.type === 'image' && fab.tileCanvas) {
            fab.pattern = ctx.createPattern(fab.tileCanvas, 'repeat');
        } else {
            fab.tileCanvas = makeWovenTile(fab.color);
            fab.pattern = ctx.createPattern(fab.tileCanvas, 'repeat');
        }
    }

    function loadPackFabrics(packKey, preserveUploads = true) {
        const colors = FABRIC_PACKS[packKey] || FABRIC_PACKS.blueHarmony;
        cfg.packKey = packKey;

        const uploaded = preserveUploads ? fabrics.filter(f => f.type === 'image') : [];
        const packItems = colors.map((color, idx) => {
            const fab = {
                id: `pack-${packKey}-${idx}-${Date.now()}`,
                type: 'solid',
                color,
                dataUrl: null,
                tileCanvas: null,
                pattern: null,
            };
            refreshFabricPattern(fab);
            return fab;
        });

        fabrics = uploaded.concat(packItems);
        if (activeBrushIdx >= fabrics.length) activeBrushIdx = 0;
        syncPaletteGridUI();
        renderFabricListUI();
    }

    function restoreSavedUploads() {
        try {
            const raw = localStorage.getItem(UPLOAD_STORAGE_KEY);
            if (!raw) return;
            const items = JSON.parse(raw);
            if (!Array.isArray(items)) return;
            items.forEach(item => {
                if (!item || !item.dataUrl) return;
                const img = new Image();
                img.onload = () => {
                    const tile = document.createElement('canvas');
                    tile.width = 256;
                    tile.height = 256;
                    const t = tile.getContext('2d');
                    const side = Math.min(img.width, img.height);
                    const sx = (img.width - side) * 0.5;
                    const sy = (img.height - side) * 0.5;
                    t.drawImage(img, sx, sy, side, side, 0, 0, 256, 256);
                    const fab = {
                        id: item.id || `upload-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
                        type: 'image',
                        color: item.color || '#64748b',
                        dataUrl: item.dataUrl,
                        tileCanvas: tile,
                        pattern: null,
                    };
                    refreshFabricPattern(fab);
                    fabrics.unshift(fab);
                    activeBrushIdx = 0;
                    renderFabricListUI();
                    rebuildQuilt();
                };
                img.src = item.dataUrl;
            });
        } catch (_) {
            /* storage unavailable */
        }
    }

    function persistUploadedFabrics() {
        try {
            const uploads = fabrics
                .filter(f => f.type === 'image' && f.dataUrl)
                .slice(0, 12)
                .map(f => ({ id: f.id, color: f.color, dataUrl: f.dataUrl }));
            localStorage.setItem(UPLOAD_STORAGE_KEY, JSON.stringify(uploads));
        } catch (_) {
            /* quota full */
        }
    }

    function handleFabricFiles(fileList) {
        const files = Array.from(fileList || []).filter(f => f.type.startsWith('image/'));
        if (files.length === 0) return;

        files.forEach((file, offset) => {
            const reader = new FileReader();
            reader.onload = ev => {
                const img = new Image();
                img.onload = () => {
                    const size = 256;
                    const tile = document.createElement('canvas');
                    tile.width = size;
                    tile.height = size;
                    const t = tile.getContext('2d');
                    const side = Math.min(img.width, img.height);
                    const sx = (img.width - side) * 0.5;
                    const sy = (img.height - side) * 0.5;
                    t.drawImage(img, sx, sy, side, side, 0, 0, size, size);

                    // Compute representative average swatch color for yardage & SVG preview
                    const pix = t.getImageData(0, 0, size, size).data;
                    let rSum = 0, gSum = 0, bSum = 0, count = 0;
                    for (let p = 0; p < pix.length; p += 16) {
                        rSum += pix[p];
                        gSum += pix[p + 1];
                        bSum += pix[p + 2];
                        count++;
                    }
                    const toHex = v => Math.max(0, Math.min(255, Math.round(v / Math.max(1, count)))).toString(16).padStart(2, '0');
                    const avgHex = `#${toHex(rSum)}${toHex(gSum)}${toHex(bSum)}`;
                    const dataUrl = tile.toDataURL('image/jpeg', 0.85);

                    const fab = {
                        id: `upload-${Date.now()}-${offset}-${Math.random().toString(16).slice(2, 6)}`,
                        type: 'image',
                        color: avgHex,
                        dataUrl,
                        tileCanvas: tile,
                        pattern: null,
                    };
                    refreshFabricPattern(fab);
                    fabrics.unshift(fab);
                    activeBrushIdx = 0;
                    persistUploadedFabrics();
                    renderFabricListUI();
                    rebuildQuilt();
                };
                img.src = ev.target.result;
            };
            reader.readAsDataURL(file);
        });
    }

    // ─── Units & Coordinate Helpers ──────────────────────────
    function fmtDim(inches, decimals = 1) {
        return `${inches.toFixed(decimals)}"`;
    }

    function fmtQuiltBox() {
        return `${cfg.quiltW}" × ${cfg.quiltH}"`;
    }

    function getPanelOccupiedRight() {
        const panel = $('control-panel');
        if (!panel || panel.classList.contains('collapsed')) return 20;
        const rect = panel.getBoundingClientRect();
        return W - rect.left > 80 ? W - rect.left + 20 : 20;
    }

    function fitQuiltToView() {
        const rightPad = W > 860 ? getPanelOccupiedRight() : 28;
        const leftPad = 28;
        const topPad = 76;
        const bottomPad = 105;
        const availW = Math.max(180, W - rightPad - leftPad);
        const availH = Math.max(180, H - topPad - bottomPad);
        const outerPadW = Math.max(12, cfg.quiltW * 0.28);
        const outerPadH = Math.max(12, cfg.quiltH * 0.28);
        const s = Math.min(availW / (cfg.quiltW + cfg.bindingWidthIn * 2 + outerPadW), availH / (cfg.quiltH + cfg.bindingWidthIn * 2 + outerPadH));
        view.scale = Math.max(2.5, Math.min(40, s));
        const shiftX = (leftPad - rightPad) * 0.5;
        view.x = W * 0.5 + shiftX;
        view.y = H * 0.5 - 10;
        markDirty();
    }

    function screenToQuilt(sx, sy) {
        return {
            x: (sx - view.x) / view.scale,
            y: (sy - view.y) / view.scale,
        };
    }

    function quiltToScreen(qx, qy) {
        return {
            x: qx * view.scale + view.x,
            y: qy * view.scale + view.y,
        };
    }

    function markDirty() {
        dirty = true;
        if (!rafId) {
            rafId = requestAnimationFrame(renderFrame);
        }
    }

    // ─── Base Polygon Initialization & Rebuild ───────────────
    function scaleUnitPolyToQuilt(unitPts, cropMult) {
        const halfDiag = Math.hypot(cfg.quiltW * 0.5, cfg.quiltH * 0.5);
        let span;
        if (cropMult) {
            span = halfDiag * cropMult;
        } else {
            let minR = Infinity;
            for (const p of unitPts) {
                const r = Math.hypot(p.x, p.y);
                if (r < minR) minR = r;
            }
            span = (halfDiag / Math.max(0.45, Math.min(1.0, minR))) * 1.12;
        }
        return unitPts.map(p => ({ x: p.x * span, y: p.y * span }));
    }

    function initBasePolygonFromShape() {
        const n = cfg.n;
        const R = Math.hypot(cfg.quiltW * 0.5, cfg.quiltH * 0.5) * 1.18;
        let pts = [];

        if (cfg.shape === 'regular') {
            for (let i = 0; i < n; i++) {
                const a = (2 * Math.PI * i) / n - Math.PI / 2;
                pts.push({ x: Math.cos(a) * R, y: Math.sin(a) * R });
            }
        } else if (cfg.shape === 'random-convex') {
            pts = Geo.generateValtrConvexPolygon(n, R);
        } else if (cfg.shape === 'star') {
            for (let i = 0; i < n; i++) {
                const a = (2 * Math.PI * i) / n - Math.PI / 2;
                const r = i % 2 === 0 ? R : R * cfg.starRadius;
                pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
            }
        } else if (cfg.keepConvex) {
            // Irregular asymmetric k-bird when Bird Map selected, else Valtr convex
            if (cfg.mapType === 'bird' && n > 3 * cfg.birdK) {
                const k = cfg.birdK;
                const p1 = (Math.random() - 0.5) * 3;
                const p2 = (Math.random() - 0.5) * 3;
                const unit = Geo.makeCertifiedBird(n, k, (j, a) => ({
                    dr: 0.34 * Math.sin(3 * a + p1) + 0.24 * Math.cos(5 * a + p2),
                    da: 0.03 * Math.sin(2 * a),
                }), (Math.random() - 0.5) * 0.36, (Math.random() - 0.5) * 0.36);
                pts = scaleUnitPolyToQuilt(unit);
            } else {
                pts = Geo.generateValtrConvexPolygon(n, R);
            }
        } else {
            for (let i = 0; i < n; i++) {
                const a = (2 * Math.PI * i) / n - Math.PI / 2;
                const r = R * (0.45 + 0.55 * Math.random());
                pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
            }
        }

        basePolygon = pts;
        customOverrides = {};
        rebuildQuilt();
    }

    function rotateBasePolygon(deltaRad) {
        const cos = Math.cos(deltaRad);
        const sin = Math.sin(deltaRad);
        basePolygon = basePolygon.map(p => ({
            x: p.x * cos - p.y * sin,
            y: p.x * sin + p.y * cos,
        }));
        rebuildQuilt();
    }

    function rebuildQuilt() {
        buildResult = Geo.buildQuiltPieces({
            basePolygon,
            mapType: cfg.mapType,
            skip: cfg.skip,
            birdK: cfg.birdK,
            requestedRings: cfg.requestedRings,
            minPieceIn: cfg.minPieceIn,
            includeCenter: cfg.includeCenter,
            clipToQuilt: cfg.clipToQuilt,
            quiltW: cfg.quiltW,
            quiltH: cfg.quiltH,
            seamAllowanceIn: cfg.seamAllowanceIn,
            patternMode: cfg.patternMode,
            fabricCount: Math.max(1, fabrics.length),
            customOverrides,
        });

        yardageResult = Geo.computeYardage(
            buildResult.pieces,
            fabrics,
            cfg.quiltW,
            cfg.quiltH,
            cfg.bindingWidthIn
        );

        syncHudAndSummary();
        if (guideModal && !guideModal.hidden) {
            renderGuideContents();
        }
        markDirty();
    }

    function fmtArea(sqIn) {
        return `${sqIn.toFixed(1)} in²`;
    }

    function fmtFabricLength(yards) {
        return `~${yards.toFixed(2)} yd`;
    }

    function syncHudAndSummary() {
        if (!buildResult || !yardageResult) return;
        const m = buildResult.metrics;
        ringPillLabel.textContent = `${buildResult.actualRings} Rings`;

        clearOverridesBtn.hidden = Object.keys(customOverrides).length === 0;

        const sewHint = $('sew-hint');
        if (sewHint) {
            const sewMethod = Geo.detectSewMethod(buildResult.seq, cfg.mapType);
            sewHint.hidden = sewMethod === 'none';
            sewHint.innerHTML = sewMethod === 'pinwheel'
                ? 'Sews with <b>straight seams</b> only.'
                : 'Needs <b>set-in corners</b>. Bird order 1 and the Pentagram rule sew with straight seams.';
        }

        const usedFabs = yardageResult.perFabric.filter(f => f.pieceCount > 0);
        const totalLengthStr = fmtFabricLength(yardageResult.totalPieceYards);
        const autoNote = buildResult.autoStoppedReason
            ? `<span class="auto-stop-note">${buildResult.autoStoppedReason}</span>`
            : '';

        yardageQuickCard.innerHTML =
            `<strong>${m.pieceCount}</strong> pieces · <strong>${usedFabs.length}</strong> fabrics · est. <strong>${totalLengthStr}</strong> total (42" wide, +25% extra)<br>` +
            `Min edge <strong>${fmtDim(m.smallestEdge, 2)}</strong> · Min angle <strong>${Math.round(m.sharpestAngle)}°</strong>` +
            autoNote;
    }

    // ─── Canvas Rendering ────────────────────────────────────
    function drawPieceFill(p, fab) {
        const pts = p.finishedPts;
        if (pts.length < 3) return;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath();

        if (!cfg.showWeave && fab.type !== 'image') {
            ctx.fillStyle = fab.color;
            ctx.fill();
            return;
        }

        if (!fab.pattern) refreshFabricPattern(fab);
        if (fab.pattern && fab.tileCanvas && typeof fab.pattern.setTransform === 'function') {
            const tileW = fab.tileCanvas.width || 64;
            // 1 repeat = 3.5 inches for woven solids or 6 inches for uploaded print swatches
            const realRepeatIn = (fab.type === 'image' ? 6.0 : 3.2) * cfg.texScale;
            const inPerPx = realRepeatIn / tileW;
            const m = new DOMMatrix()
                .translate(p.centroid.x, p.centroid.y)
                .rotate(cfg.grainAlign ? (p.grainAngleRad * 180) / Math.PI : 0)
                .scale(inPerPx);
            fab.pattern.setTransform(m);
            ctx.fillStyle = fab.pattern;
        } else {
            ctx.fillStyle = fab.color;
        }
        ctx.fill();
    }

    function drawRulerOverlay(qw, qh, bind) {
        const isLight = document.documentElement.classList.contains('light');
        const tickCol = isLight ? 'rgba(30,41,59,0.55)' : 'rgba(203,213,225,0.55)';
        const step = 6;
        const left = -qw * 0.5 - bind;
        const top = -qh * 0.5 - bind;

        ctx.save();
        ctx.fillStyle = tickCol;
        ctx.strokeStyle = tickCol;
        ctx.lineWidth = 1 / view.scale;
        ctx.font = `${10 / view.scale}px "JetBrains Mono", monospace`;

        // Top horizontal ruler
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.beginPath();
        for (let x = 0; x <= qw + 1e-6; x += step) {
            const qx = -qw * 0.5 + x;
            ctx.moveTo(qx, top);
            ctx.lineTo(qx, top - 6 / view.scale);
            ctx.fillText(`${Math.round(x)}"`, qx, top - 8 / view.scale);
        }
        // Left vertical ruler
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        for (let y = 0; y <= qh + 1e-6; y += step) {
            const qy = -qh * 0.5 + y;
            ctx.moveTo(left, qy);
            ctx.lineTo(left - 6 / view.scale, qy);
            ctx.fillText(`${Math.round(y)}"`, left - 8 / view.scale, qy);
        }
        ctx.stroke();
        ctx.restore();
    }

    function renderFrame() {
        rafId = null;
        if (!dirty) return;
        dirty = false;

        const isLight = document.documentElement.classList.contains('light');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = isLight ? '#e8e4da' : '#090d16';
        ctx.fillRect(0, 0, W, H);

        // Subtle studio cutting-mat grid in world inch coords
        ctx.save();
        ctx.translate(view.x, view.y);
        ctx.scale(view.scale, view.scale);

        const qw = cfg.quiltW;
        const qh = cfg.quiltH;
        const halfW = qw * 0.5;
        const halfH = qh * 0.5;
        const bind = cfg.bindingWidthIn;

        // Cutting mat lines
        const minWX = (-view.x) / view.scale;
        const maxWX = (W - view.x) / view.scale;
        const minWY = (-view.y) / view.scale;
        const maxWY = (H - view.y) / view.scale;
        const gridStep = 2;
        ctx.strokeStyle = isLight ? 'rgba(60,55,45,0.065)' : 'rgba(148,163,184,0.06)';
        ctx.lineWidth = 1 / view.scale;
        ctx.beginPath();
        for (let gx = Math.floor(minWX / gridStep) * gridStep; gx <= maxWX; gx += gridStep) {
            ctx.moveTo(gx, minWY);
            ctx.lineTo(gx, maxWY);
        }
        for (let gy = Math.floor(minWY / gridStep) * gridStep; gy <= maxWY; gy += gridStep) {
            ctx.moveTo(minWX, gy);
            ctx.lineTo(maxWX, gy);
        }
        ctx.stroke();

        // Subtle exterior map outside the quilt frame
        if (buildResult && buildResult.rawPieces && buildResult.rawPieces.length > 0) {
            ctx.save();
            ctx.globalAlpha = isLight ? 0.24 : 0.22;
            for (const p of buildResult.rawPieces) {
                const pts = p.pts;
                if (pts.length < 3) continue;
                const fab = fabrics[p.fabricIdx] || fabrics[0];
                if (!fab) continue;
                ctx.beginPath();
                ctx.moveTo(pts[0].x, pts[0].y);
                for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                ctx.closePath();
                ctx.fillStyle = fab.color;
                ctx.fill();
            }
            if (cfg.showSeams) {
                ctx.globalAlpha = 1;
                ctx.beginPath();
                for (const p of buildResult.rawPieces) {
                    const pts = p.pts;
                    if (pts.length < 3) continue;
                    ctx.moveTo(pts[0].x, pts[0].y);
                    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                    ctx.closePath();
                }
                ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.18)' : 'rgba(203, 213, 225, 0.16)';
                ctx.lineWidth = 0.85 / view.scale;
                ctx.lineJoin = 'round';
                ctx.stroke();
            }
            ctx.restore();
        }

        // Drop shadow under quilt sandwich
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = 24 * dpr;
        ctx.shadowOffsetY = 8 * dpr;
        ctx.fillStyle = isLight ? '#faf7f0' : '#111827';
        ctx.fillRect(-halfW - bind, -halfH - bind, qw + bind * 2, qh + bind * 2);
        ctx.restore();

        // Optional binding border using active fabric 0
        if (bind > 0 && fabrics.length > 0) {
            ctx.save();
            ctx.fillStyle = fabrics[0].color;
            ctx.fillRect(-halfW - bind, -halfH - bind, qw + bind * 2, qh + bind * 2);
            ctx.restore();
        }

        // Clip quilt top interior
        ctx.save();
        ctx.beginPath();
        ctx.rect(-halfW, -halfH, qw, qh);
        ctx.clip();

        // Cotton background backing inside frame if unclipped pieces don't cover corners
        ctx.fillStyle = isLight ? '#f4efe6' : '#0f172a';
        ctx.fillRect(-halfW, -halfH, qw, qh);

        // Render unclipped outer spill faintly when Clip to Quilt is OFF
        if (buildResult) {
            for (const p of buildResult.pieces) {
                const fab = fabrics[p.fabricIdx] || fabrics[0];
                if (fab) drawPieceFill(p, fab);
            }

            // Seam lines
            if (cfg.showSeams) {
                ctx.beginPath();
                for (const p of buildResult.pieces) {
                    const pts = p.finishedPts;
                    if (pts.length < 3) continue;
                    ctx.moveTo(pts[0].x, pts[0].y);
                    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                    ctx.closePath();
                }
                ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.48)' : 'rgba(4,7,14,0.68)';
                ctx.lineWidth = Math.max(0.75, 1.1) / view.scale;
                ctx.lineJoin = 'round';
                ctx.stroke();
            }

            // Piece Labels
            if (cfg.showLabels) {
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                for (const p of buildResult.pieces) {
                    const screenEdge = p.minEdge * view.scale;
                    if (screenEdge < 18) continue;
                    const fontPx = Math.max(8, Math.min(13, screenEdge * 0.24));
                    ctx.font = `600 ${fontPx / view.scale}px "JetBrains Mono", monospace`;
                    ctx.lineWidth = 3 / view.scale;
                    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
                    ctx.strokeText(p.id, p.centroid.x, p.centroid.y);
                    ctx.fillStyle = '#0f172a';
                    ctx.fillText(p.id, p.centroid.x, p.centroid.y);
                }
            }

            // Hovered piece highlight
            if (hoveredPiece) {
                const pts = hoveredPiece.finishedPts;
                ctx.beginPath();
                ctx.moveTo(pts[0].x, pts[0].y);
                for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
                ctx.closePath();
                ctx.strokeStyle = isLight ? '#4f46e5' : '#ffffff';
                ctx.lineWidth = 2.2 / view.scale;
                ctx.stroke();
            }
        }
        ctx.restore();

        // Crisp finished quilt border seam
        ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.65)' : 'rgba(226,232,240,0.55)';
        ctx.lineWidth = 1.4 / view.scale;
        ctx.strokeRect(-halfW, -halfH, qw, qh);

        if (cfg.showRuler) {
            drawRulerOverlay(qw, qh, bind);
        }

        // Editable outer polygon vertices (Edit Shape mode only)
        if (cfg.toolMode === 'edit' && basePolygon.length >= 5) {
            // Subtle dashed base polygon guide extending beyond quilt crop
            ctx.beginPath();
            ctx.moveTo(basePolygon[0].x, basePolygon[0].y);
            for (let i = 1; i < basePolygon.length; i++) ctx.lineTo(basePolygon[i].x, basePolygon[i].y);
            ctx.closePath();
            ctx.strokeStyle = isLight ? 'rgba(79,70,229,0.4)' : 'rgba(129,140,248,0.42)';
            ctx.lineWidth = 1.1 / view.scale;
            ctx.setLineDash([5 / view.scale, 5 / view.scale]);
            ctx.stroke();
            ctx.setLineDash([]);

            const vr = 5 / view.scale;
            for (let i = 0; i < basePolygon.length; i++) {
                const pt = basePolygon[i];
                const isHot = i === hoveredNodeIdx || i === dragNodeIdx;
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, isHot ? vr * 1.45 : vr, 0, Math.PI * 2);
                ctx.fillStyle = isHot ? '#ffffff' : (isLight ? '#4f46e5' : '#818cf8');
                ctx.fill();
                ctx.lineWidth = 1.5 / view.scale;
                ctx.strokeStyle = isHot ? '#4f46e5' : '#ffffff';
                ctx.stroke();
            }
        }

        ctx.restore();
    }

    // ─── Interaction: Drag Vertices, Paint Tiles, Pan/Zoom ───
    function getPointerPos(e, touchIdx = 0) {
        const rect = canvas.getBoundingClientRect();
        if (e.touches && e.touches.length > touchIdx) {
            return { x: e.touches[touchIdx].clientX - rect.left, y: e.touches[touchIdx].clientY - rect.top };
        }
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    function findHitVertex(sx, sy) {
        if (cfg.toolMode !== 'edit') return -1;
        const q = screenToQuilt(sx, sy);
        const thresh = 18 / view.scale;
        let best = -1, bestD = thresh;
        for (let i = 0; i < basePolygon.length; i++) {
            const d = Math.hypot(basePolygon[i].x - q.x, basePolygon[i].y - q.y);
            if (d < bestD) {
                bestD = d;
                best = i;
            }
        }
        return best;
    }

    function findHitPiece(sx, sy) {
        if (!buildResult) return null;
        const q = screenToQuilt(sx, sy);
        for (let i = buildResult.pieces.length - 1; i >= 0; i--) {
            const p = buildResult.pieces[i];
            if (q.x < p.bbox.minX || q.x > p.bbox.maxX || q.y < p.bbox.minY || q.y > p.bbox.maxY) continue;
            if (Geo.pointInPoly(q, p.finishedPts)) return p;
        }
        return null;
    }

    function updatePieceInspector(piece) {
        if (!piece) {
            pieceInspector.hidden = true;
            return;
        }
        const fab = fabrics[piece.fabricIdx] || fabrics[0];
        if (fab && fab.type === 'image' && fab.dataUrl) {
            piSwatch.style.background = `center / cover url(${fab.dataUrl})`;
        } else {
            piSwatch.style.background = fab ? fab.color : '#64748b';
        }
        piId.textContent = piece.isCenter ? 'Center C0' : piece.id;
        const edgesStr = piece.edges.slice(0, 3).map(e => fmtDim(e, 1)).join(' · ');
        piDims.textContent = `Edges: ${edgesStr} · Min ∠ ${Math.round(piece.minAngleDeg)}°`;
        pieceInspector.hidden = false;
    }

    function constrainDraggedVertex(idx, target) {
        if (!cfg.keepConvex) return target;
        if (cfg.mapType === 'bird' && cfg.birdK >= 2 && !Geo.isStrictlyConvex(basePolygon) && Geo.isLocallyKConvex(basePolygon, cfg.birdK)) {
            const res = Geo.clampVertexToKBird(basePolygon, idx, target, cfg.birdK);
            clampedActiveWalls = res.activeWalls;
            return res.point;
        }
        const res = Geo.clampVertexToConvexRegion(basePolygon, idx, target, view.scale);
        clampedActiveWalls = res.activeWalls;
        return res.point;
    }

    function paintPieceAt(sx, sy, paintWholeRing = false) {
        const hit = findHitPiece(sx, sy);
        if (!hit) return false;
        if (paintWholeRing && !hit.isCenter) {
            for (const p of buildResult.pieces) {
                if (p.ringNum === hit.ringNum) customOverrides[p.id] = activeBrushIdx;
            }
        } else {
            customOverrides[hit.id] = activeBrushIdx;
        }
        rebuildQuilt();
        hoveredPiece = findHitPiece(sx, sy);
        updatePieceInspector(hoveredPiece);
        return true;
    }

    canvas.addEventListener('contextmenu', e => {
        if (rightMouseUsed) e.preventDefault();
    });

    canvas.addEventListener('mousedown', e => {
        const pt = getPointerPos(e);
        lastPointer = pt;
        rightMouseUsed = false;

        if (e.button === 2 || e.altKey || (cfg.toolMode === 'edit' && e.shiftKey)) {
            if (e.button === 2) rightMouseUsed = true;
            isRotatingPattern = true;
            canvas.style.cursor = 'grabbing';
            return;
        }
        if (e.button !== 0) return;

        if (cfg.toolMode === 'paint') {
            if (paintPieceAt(pt.x, pt.y, e.shiftKey)) return;
        } else {
            const vHit = findHitVertex(pt.x, pt.y);
            if (vHit !== -1) {
                isDraggingVertex = true;
                dragNodeIdx = vHit;
                hoveredNodeIdx = vHit;
                canvas.style.cursor = 'grabbing';
                return;
            }
        }

        isPanning = true;
        canvas.style.cursor = 'move';
    });

    window.addEventListener('mousemove', e => {
        const pt = getPointerPos(e);
        const dx = pt.x - lastPointer.x;
        const dy = pt.y - lastPointer.y;

        if (isRotatingPattern) {
            rotateBasePolygon(dx * 0.008);
            lastPointer = pt;
            return;
        }
        if (isPanning) {
            view.x += dx;
            view.y += dy;
            lastPointer = pt;
            markDirty();
            return;
        }
        if (isDraggingVertex && dragNodeIdx !== -1) {
            const qTarget = screenToQuilt(pt.x, pt.y);
            basePolygon[dragNodeIdx] = constrainDraggedVertex(dragNodeIdx, qTarget);
            rebuildQuilt();
            lastPointer = pt;
            return;
        }

        if (e.target === canvas) {
            const vHit = findHitVertex(pt.x, pt.y);
            if (vHit !== hoveredNodeIdx) {
                hoveredNodeIdx = vHit;
                markDirty();
            }
            const pHit = findHitPiece(pt.x, pt.y);
            if ((pHit && pHit.id) !== (hoveredPiece && hoveredPiece.id)) {
                hoveredPiece = pHit;
                updatePieceInspector(hoveredPiece);
                markDirty();
            }
            if (vHit !== -1) canvas.style.cursor = 'grab';
            else if (cfg.toolMode === 'paint' && pHit) canvas.style.cursor = 'pointer';
            else canvas.style.cursor = 'crosshair';
        } else {
            if (hoveredNodeIdx !== -1 || hoveredPiece) {
                hoveredNodeIdx = -1;
                hoveredPiece = null;
                updatePieceInspector(null);
                markDirty();
            }
        }
        lastPointer = pt;
    });

    window.addEventListener('mouseup', () => {
        isDraggingVertex = false;
        dragNodeIdx = -1;
        isPanning = false;
        isRotatingPattern = false;
        clampedActiveWalls = [false, false, false];
        canvas.style.cursor = 'crosshair';
    });

    canvas.addEventListener('dblclick', fitQuiltToView);

    canvas.addEventListener('wheel', e => {
        e.preventDefault();
        const pt = getPointerPos(e);
        const before = screenToQuilt(pt.x, pt.y);
        const factor = Math.pow(1.0018, -e.deltaY);
        view.scale = Math.max(1.8, Math.min(80, view.scale * factor));
        const after = quiltToScreen(before.x, before.y);
        view.x += pt.x - after.x;
        view.y += pt.y - after.y;
        markDirty();
    }, { passive: false });

    canvas.addEventListener('touchstart', e => {
        if (e.touches.length === 2) {
            isDraggingVertex = false;
            isPanning = false;
            const p0 = getPointerPos(e, 0);
            const p1 = getPointerPos(e, 1);
            pinchLastDist = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
            pinchLastMid = { x: (p0.x + p1.x) * 0.5, y: (p0.y + p1.y) * 0.5 };
            return;
        }
        if (e.touches.length === 1) {
            const pt = getPointerPos(e, 0);
            lastPointer = pt;
            if (cfg.toolMode === 'paint' && paintPieceAt(pt.x, pt.y, false)) return;
            const vHit = findHitVertex(pt.x, pt.y);
            if (vHit !== -1) {
                isDraggingVertex = true;
                dragNodeIdx = vHit;
                return;
            }
            isPanning = true;
        }
    }, { passive: true });

    canvas.addEventListener('touchmove', e => {
        if (e.touches.length === 2 && pinchLastMid) {
            e.preventDefault();
            const p0 = getPointerPos(e, 0);
            const p1 = getPointerPos(e, 1);
            const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
            const mid = { x: (p0.x + p1.x) * 0.5, y: (p0.y + p1.y) * 0.5 };
            const before = screenToQuilt(pinchLastMid.x, pinchLastMid.y);
            view.scale = Math.max(1.8, Math.min(80, view.scale * (dist / pinchLastDist)));
            const after = quiltToScreen(before.x, before.y);
            view.x += mid.x - after.x;
            view.y += mid.y - after.y;
            pinchLastDist = dist;
            pinchLastMid = mid;
            markDirty();
            return;
        }
        if (e.touches.length === 1) {
            const pt = getPointerPos(e, 0);
            if (isDraggingVertex && dragNodeIdx !== -1) {
                e.preventDefault();
                basePolygon[dragNodeIdx] = constrainDraggedVertex(dragNodeIdx, screenToQuilt(pt.x, pt.y));
                rebuildQuilt();
            } else if (isPanning) {
                e.preventDefault();
                view.x += pt.x - lastPointer.x;
                view.y += pt.y - lastPointer.y;
                markDirty();
            }
            lastPointer = pt;
        }
    }, { passive: false });

    canvas.addEventListener('touchend', () => {
        pinchLastMid = null;
        isDraggingVertex = false;
        isPanning = false;
        dragNodeIdx = -1;
    });

    // Global drag & drop fabric photo upload or saved design file
    ['dragenter', 'dragover'].forEach(evName => {
        document.addEventListener(evName, e => {
            if (e.dataTransfer && e.dataTransfer.types.includes('Files')) {
                e.preventDefault();
                document.body.classList.add('dragover-stage');
            }
        });
    });
    ['dragleave', 'drop'].forEach(evName => {
        document.addEventListener(evName, e => {
            if (evName === 'drop') {
                e.preventDefault();
                if (e.dataTransfer && e.dataTransfer.files.length > 0) {
                    const allFiles = Array.from(e.dataTransfer.files);
                    const designFile = allFiles.find(isDesignFile);
                    if (designFile) handleDesignFile(designFile);
                    const imageFiles = allFiles.filter(f => f.type.startsWith('image/'));
                    if (imageFiles.length > 0) handleFabricFiles(imageFiles);
                }
            }
            document.body.classList.remove('dragover-stage');
        });
    });

    fabricDropzone.addEventListener('click', () => fabricUploadInput.click());
    fabricDropzone.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fabricUploadInput.click();
        }
    });
    fabricUploadInput.addEventListener('change', () => {
        if (fabricUploadInput.files && fabricUploadInput.files.length > 0) {
            handleFabricFiles(fabricUploadInput.files);
            fabricUploadInput.value = '';
        }
    });

    // ─── Swatch Grid & Palettes UI ───────────────────────────
    function renderFabricListUI() {
        fabricCountEl.textContent = fabrics.length;
        fabricListEl.innerHTML = '';

        fabrics.forEach((fab, idx) => {
            const isBrush = idx === activeBrushIdx;
            const tile = document.createElement('button');
            tile.type = 'button';
            tile.className = 'fab-tile' + (isBrush ? ' brush' : '');
            tile.setAttribute('role', 'listitem');
            tile.setAttribute('aria-pressed', String(isBrush));
            tile.setAttribute('aria-label', `Swatch ${idx + 1}`);
            tile.title = fab.type === 'image'
                ? 'Select swatch'
                : (isBrush ? 'Click to change color' : 'Select color');

            if (fab.type === 'image' && fab.dataUrl) {
                const img = document.createElement('img');
                img.className = 'fab-swatch-img';
                img.src = fab.dataUrl;
                img.alt = '';
                tile.appendChild(img);
            } else {
                tile.style.background = fab.color;
                const cp = document.createElement('input');
                cp.type = 'color';
                cp.className = 'fab-color-input';
                cp.tabIndex = -1;
                cp.value = fab.color;
                cp.setAttribute('aria-label', `Edit swatch ${idx + 1}`);
                cp.addEventListener('click', e => e.stopPropagation());
                cp.addEventListener('input', () => {
                    fab.color = cp.value;
                    fab.tileCanvas = null;
                    fab.pattern = null;
                    tile.style.background = cp.value;
                    refreshFabricPattern(fab);
                    rebuildQuilt();
                });
                tile.appendChild(cp);

                tile.addEventListener('click', () => {
                    if (activeBrushIdx === idx) {
                        cp.click();
                    } else {
                        activeBrushIdx = idx;
                        renderFabricListUI();
                    }
                });
            }

            if (fab.type === 'image') {
                tile.addEventListener('click', () => {
                    activeBrushIdx = idx;
                    renderFabricListUI();
                });
            }

            if (fabrics.length > 2) {
                const delBtn = document.createElement('span');
                delBtn.className = 'fab-del-btn';
                delBtn.setAttribute('role', 'button');
                delBtn.title = 'Remove swatch';
                delBtn.setAttribute('aria-label', `Remove swatch ${idx + 1}`);
                delBtn.innerHTML = '&times;';
                delBtn.addEventListener('click', e => {
                    e.stopPropagation();
                    if (fabrics.length <= 2) return;
                    fabrics.splice(idx, 1);
                    if (fab.type === 'image') persistUploadedFabrics();
                    if (activeBrushIdx >= fabrics.length) activeBrushIdx = fabrics.length - 1;
                    customOverrides = {};
                    renderFabricListUI();
                    rebuildQuilt();
                });
                tile.appendChild(delBtn);
            }

            fabricListEl.appendChild(tile);
        });
    }

    function buildPaletteGridUI() {
        paletteGrid.innerHTML = '';
        const keys = Object.keys(FABRIC_PACKS);
        keys.forEach((key, idx) => {
            const colors = FABRIC_PACKS[key];
            const card = document.createElement('button');
            card.type = 'button';
            card.className = 'pal' + (key === cfg.packKey ? ' active' : '');
            card.dataset.key = key;
            card.setAttribute('aria-label', `Palette ${idx + 1}`);
            card.setAttribute('aria-pressed', String(key === cfg.packKey));

            const sw = document.createElement('span');
            sw.className = 'sw';
            colors.forEach(color => {
                const stop = document.createElement('span');
                stop.className = 'sw-stop';
                stop.style.background = color;
                sw.appendChild(stop);
            });

            card.appendChild(sw);
            card.addEventListener('click', () => {
                loadPackFabrics(key, true);
                rebuildQuilt();
            });
            paletteGrid.appendChild(card);
        });
    }

    function syncPaletteGridUI() {
        paletteGrid.querySelectorAll('.pal').forEach(card => {
            const active = card.dataset.key === cfg.packKey;
            card.classList.toggle('active', active);
            card.setAttribute('aria-pressed', String(active));
        });
    }

    // ─── Controls Sync & Listeners ───────────────────────────
    function syncToggle(btn, active) {
        if (!btn) return;
        btn.classList.toggle('active', !!active);
        btn.setAttribute('aria-pressed', String(!!active));
    }

    function wireToggle(btn, getter, onToggle) {
        if (!btn) return;
        syncToggle(btn, getter());
        btn.addEventListener('click', () => {
            const next = !getter();
            syncToggle(btn, next);
            onToggle(next);
        });
    }

    function syncSkipControls() {
        skipRow.hidden = false;
        if (cfg.mapType === 'bird') {
            const maxK = Math.max(1, Math.floor(cfg.n / 3));
            skipLabel.textContent = 'Bird Order k';
            skipSlider.min = 1;
            skipSlider.max = maxK;
            skipSlider.disabled = maxK <= 1;
            cfg.birdK = Math.max(1, Math.min(cfg.birdK, maxK));
            skipSlider.value = cfg.birdK;
            skipVal.textContent = cfg.birdK;
            skipHint.innerHTML = 'Bird map <b>&Delta;<sub>k</sub></b> intersects (k+1)-diagonals (n &gt; 3k).';
        } else {
            const maxS = Math.max(2, Math.floor((cfg.n - 1) / 2));
            skipLabel.textContent = 'Diagonal Skip';
            skipSlider.min = 2;
            skipSlider.max = maxS;
            skipSlider.disabled = maxS <= 2;
            cfg.skip = Math.max(2, Math.min(cfg.skip, maxS));
            skipSlider.value = cfg.skip;
            skipVal.textContent = cfg.skip;
            skipHint.innerHTML = 'Connects vertex <b>i</b> to vertex <b>i + skip</b>.';
        }
    }

    function syncContextualUI() {
        const isStar = cfg.shape === 'star';
        const isRand = cfg.shape === 'random-convex' || cfg.shape === 'irregular';
        starRadGroup.hidden = !isStar;
        reseedBtn.hidden = !isRand;
    }

    function setToolMode(mode) {
        cfg.toolMode = mode;
        syncToggle(paintModeBtn, mode === 'paint');
        markDirty();
    }

    function syncAllUI() {
        mapTypeSelect.value = cfg.mapType;
        nSlider.value = cfg.n;
        nVal.textContent = cfg.n;
        syncSkipControls();
        ringsSlider.value = cfg.requestedRings;
        ringsVal.textContent = cfg.requestedRings;
        minPieceSlider.value = Math.round(cfg.minPieceIn * 100);
        minPieceVal.textContent = fmtDim(cfg.minPieceIn, 2);
        shapeSelect.value = cfg.shape;
        starRadSlider.value = Math.round(cfg.starRadius * 100);
        starRadVal.textContent = cfg.starRadius.toFixed(2);

        patternModeSelect.value = cfg.patternMode;
        texScaleSlider.value = Math.round(cfg.texScale * 100);
        texScaleVal.textContent = `${cfg.texScale.toFixed(1)}×`;

        quiltWInput.value = cfg.quiltW;
        quiltHInput.value = cfg.quiltH;
        const sizeKey = `${cfg.quiltW}x${cfg.quiltH}`;
        quiltSizeSelect.value = ['24x24', '36x36', '48x48', '50x60', '68x88', '88x92'].includes(sizeKey)
            ? sizeKey
            : 'custom';
        seamAllowanceSelect.value = String(cfg.seamAllowanceIn);
        bindingSlider.value = Math.round(cfg.bindingWidthIn * 10);
        bindingVal.textContent = fmtDim(cfg.bindingWidthIn, 1);

        syncToggle(grainAlignToggle, cfg.grainAlign);
        syncToggle(labelsToggle, cfg.showLabels);
        labelsPill.classList.toggle('on', cfg.showLabels);
        setToolMode(cfg.toolMode);
        syncContextualUI();
    }

    mapTypeSelect.addEventListener('change', () => {
        cfg.mapType = mapTypeSelect.value;
        syncSkipControls();
        rebuildQuilt();
    });
    nSlider.addEventListener('input', () => {
        cfg.n = parseInt(nSlider.value, 10);
        nVal.textContent = cfg.n;
        syncSkipControls();
        initBasePolygonFromShape();
    });
    skipSlider.addEventListener('input', () => {
        const v = parseInt(skipSlider.value, 10);
        if (cfg.mapType === 'bird') cfg.birdK = v;
        else cfg.skip = v;
        skipVal.textContent = v;
        rebuildQuilt();
    });
    ringsSlider.addEventListener('input', () => {
        cfg.requestedRings = parseInt(ringsSlider.value, 10);
        ringsVal.textContent = cfg.requestedRings;
        rebuildQuilt();
    });
    minPieceSlider.addEventListener('input', () => {
        cfg.minPieceIn = parseFloat(minPieceSlider.value) / 100;
        minPieceVal.textContent = fmtDim(cfg.minPieceIn, 2);
        rebuildQuilt();
    });
    shapeSelect.addEventListener('change', () => {
        cfg.shape = shapeSelect.value;
        syncContextualUI();
        initBasePolygonFromShape();
    });
    reseedBtn.addEventListener('click', initBasePolygonFromShape);
    starRadSlider.addEventListener('input', () => {
        cfg.starRadius = parseFloat(starRadSlider.value) / 100;
        starRadVal.textContent = cfg.starRadius.toFixed(2);
        initBasePolygonFromShape();
    });

    wireToggle(grainAlignToggle, () => cfg.grainAlign, v => { cfg.grainAlign = v; markDirty(); });
    wireToggle(labelsToggle, () => cfg.showLabels, v => {
        cfg.showLabels = v;
        labelsPill.classList.toggle('on', v);
        markDirty();
    });

    paintModeBtn.addEventListener('click', () => setToolMode(cfg.toolMode === 'paint' ? 'edit' : 'paint'));

    ringDecBtn.addEventListener('click', () => {
        if (cfg.requestedRings > 1) {
            cfg.requestedRings--;
            ringsSlider.value = cfg.requestedRings;
            ringsVal.textContent = cfg.requestedRings;
            rebuildQuilt();
        }
    });
    ringIncBtn.addEventListener('click', () => {
        if (cfg.requestedRings < 16) {
            cfg.requestedRings++;
            ringsSlider.value = cfg.requestedRings;
            ringsVal.textContent = cfg.requestedRings;
            rebuildQuilt();
        }
    });
    labelsPill.addEventListener('click', () => {
        cfg.showLabels = !cfg.showLabels;
        labelsPill.classList.toggle('on', cfg.showLabels);
        syncToggle(labelsToggle, cfg.showLabels);
        markDirty();
    });

    addSolidBtn.addEventListener('click', () => {
        const swatches = ['#2e5b88', '#d97742', '#4a7c59', '#b84a62', '#e5c158', '#5b4b8a'];
        const color = swatches[fabrics.length % swatches.length];
        const fab = {
            id: `solid-${Date.now()}`,
            type: 'solid',
            color,
            dataUrl: null,
            tileCanvas: null,
            pattern: null,
        };
        refreshFabricPattern(fab);
        fabrics.push(fab);
        activeBrushIdx = fabrics.length - 1;
        renderFabricListUI();
        rebuildQuilt();
    });

    clearOverridesBtn.addEventListener('click', () => {
        customOverrides = {};
        rebuildQuilt();
    });

    patternModeSelect.addEventListener('change', () => {
        cfg.patternMode = patternModeSelect.value;
        rebuildQuilt();
    });
    texScaleSlider.addEventListener('input', () => {
        cfg.texScale = parseFloat(texScaleSlider.value) / 100;
        texScaleVal.textContent = `${cfg.texScale.toFixed(1)}×`;
        markDirty();
    });

    quiltSizeSelect.addEventListener('change', () => {
        if (quiltSizeSelect.value === 'custom') return;
        const [w, h] = quiltSizeSelect.value.split('x').map(Number);
        const scaleRatio = Math.max(w, h) / Math.max(cfg.quiltW, cfg.quiltH);
        basePolygon = basePolygon.map(p => ({ x: p.x * scaleRatio, y: p.y * scaleRatio }));
        cfg.quiltW = w;
        cfg.quiltH = h;
        syncAllUI();
        fitQuiltToView();
        rebuildQuilt();
    });

    function onDimInputChange() {
        const rawW = parseFloat(quiltWInput.value) || 48;
        const rawH = parseFloat(quiltHInput.value) || 48;
        cfg.quiltW = Math.max(12, Math.min(120, rawW));
        cfg.quiltH = Math.max(12, Math.min(120, rawH));
        quiltWInput.value = cfg.quiltW;
        quiltHInput.value = cfg.quiltH;
        quiltSizeSelect.value = 'custom';
        fitQuiltToView();
        rebuildQuilt();
    }
    quiltWInput.addEventListener('change', onDimInputChange);
    quiltHInput.addEventListener('change', onDimInputChange);

    seamAllowanceSelect.addEventListener('change', () => {
        cfg.seamAllowanceIn = parseFloat(seamAllowanceSelect.value) || 0.25;
        rebuildQuilt();
    });
    bindingSlider.addEventListener('input', () => {
        cfg.bindingWidthIn = parseFloat(bindingSlider.value) / 10;
        bindingVal.textContent = fmtDim(cfg.bindingWidthIn, 1);
        rebuildQuilt();
    });

    // ─── Guide Modal: Yardage, Sewing Instructions & Printable Templates ─
    function downloadTextFile(filename, content, mime) {
        const blob = new Blob([content], { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    // ─── Printable full-size stencils ───────────────────────────
    const PRINT_PREFS_KEY = 'quilt.printPrefs.v1';
    let printPaper = /^en-(US|CA)\b/i.test(navigator.language || '') ? 'letter' : 'a4';
    let printMode = 'pieces';
    try {
        const saved = JSON.parse(localStorage.getItem(PRINT_PREFS_KEY) || 'null');
        if (saved && Geo.PAPER_SIZES[saved.paper]) printPaper = saved.paper;
        if (saved && (saved.mode === 'pieces' || saved.mode === 'quilt')) printMode = saved.mode;
    } catch (_err) { /* private mode: keep the defaults */ }

    function stencilPrintOptions() {
        const ruleText = cfg.mapType === 'bird' ? `Bird Map Δ${cfg.birdK}` : `Pentagram skip ${cfg.skip}`;
        return {
            pieces: buildResult.pieces,
            fabrics,
            quiltW: cfg.quiltW,
            quiltH: cfg.quiltH,
            mode: printMode,
            paperKey: printPaper,
            seamAllowanceIn: cfg.seamAllowanceIn,
            title: 'Pentagram Quilt',
            subtitle: `${fmtQuiltBox()} · ${cfg.n}-gon (${ruleText}) · ${buildResult.pieces.length} pieces · ${fmtDim(cfg.seamAllowanceIn, 2)} seam margin`,
        };
    }

    function renderPrintSummary() {
        const el = document.getElementById('print-summary');
        if (!el || !buildResult) return;
        const sum = Geo.summarizeStencilPrint(stencilPrintOptions());
        const pages = n => `${n} page${n === 1 ? '' : 's'}`;
        if (sum.stencilPages === 0) {
            el.textContent = 'No pieces in frame.';
        } else if (printMode === 'quilt') {
            el.innerHTML = `<b>${pages(sum.stencilPages)}</b> of ${sum.paperName} paper, all taped into one sheet the size of the quilt. Cut it apart along the seam lines and add ${fmtDim(cfg.seamAllowanceIn, 2)} all round when you cut the fabric.`;
        } else {
            const shared = sum.shapeCount < sum.pieceCount
                ? `${sum.shapeCount} stencils cover all ${sum.pieceCount} pieces, because pieces of the same shape share one`
                : (sum.pieceCount === 1 ? 'one stencil for the single piece' : `one stencil for each of the ${sum.pieceCount} pieces`);
            const taped = sum.tapedPages === 0
                ? 'Every stencil fits on a single page, so nothing needs taping.'
                : `${pages(sum.tapedPages)} carry stencils bigger than a sheet and get taped together.`;
            el.innerHTML = `<b>${pages(sum.stencilPages)}</b> of ${sum.paperName} paper: ${shared}. ${taped}`;
        }
    }

    function openStencilPrintPages() {
        if (!buildResult) return;
        const doc = Geo.buildStencilPrintDocument(stencilPrintOptions());
        if (doc.stencilPages === 0) return;
        const blob = new Blob([doc.html], { type: 'text/html' });
        const url = URL.createObjectURL(blob);
        const win = window.open(url, '_blank');
        if (!win) {
            // Pop-up blocked: hand over the same pages as a file instead
            const paper = doc.paperName.toLowerCase().replace(/\s+/g, '-');
            downloadTextFile(`pentagram-quilt-${printMode === 'quilt' ? 'pattern' : 'stencils'}-${paper}.html`, doc.html, 'text/html');
        }
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    }

    function renderGuideContents() {
        if (!buildResult || !yardageResult) return;
        const m = buildResult.metrics;
        const ruleText = cfg.mapType === 'bird'
            ? `Bird Map Δ${cfg.birdK}`
            : `Pentagram skip ${cfg.skip}`;
        guideSubtitle.textContent = `${fmtQuiltBox()} · ${cfg.n}-gon (${ruleText}) · ${m.pieceCount} pieces · ${buildResult.actualRings} rings · ${fmtDim(cfg.seamAllowanceIn, 2)} seam margin`;

        cachedFabricCutSVGs = {};
        const fabricPlans = fabrics.map((fab, idx) => {
            const pcs = buildResult.pieces.filter(p => p.fabricIdx === idx);
            const layout = Geo.packFabricCuttingLayout(pcs, { fabricWidth: 40, gap: 0.15 });
            const groups = Geo.groupCongruentPieces(pcs);
            const svg = pcs.length > 0 ? Geo.generateFabricCuttingSVG(layout, fab, idx, cfg.seamAllowanceIn) : '';
            if (svg) cachedFabricCutSVGs[idx] = svg;
            return { idx, fab, pcs, layout, groups, svg };
        });

        const swatchTag = (fab) => (fab && fab.type === 'image' && fab.dataUrl)
            ? `<span class="yt-swatch"><img src="${fab.dataUrl}" alt=""></span>`
            : `<span class="yt-swatch" style="background:${fab ? fab.color : '#64748b'}"></span>`;

        // 1. Cutting Guide Pane
        const cutCards = fabricPlans
            .filter(plan => plan.pcs.length > 0)
            .map(plan => {
                const { idx, fab, pcs, layout, groups, svg } = plan;
                const cutLenIn = layout.totalHeight;
                const cutShop = Geo.formatShopCut(cutLenIn / 36);
                const groupRows = groups.map(g => {
                    const edgeStr = g.edges.map(e => fmtDim(e, 2)).join(' × ');
                    const angStr = g.angles.map(a => `${Math.round(a)}°`).join(' / ');
                    const idPreview = g.ids.length <= 4
                        ? g.ids.join(', ')
                        : `${g.ids.slice(0, 3).join(', ')} … (+${g.ids.length - 3})`;
                    return `
                        <tr>
                            <td><strong>${g.count}×</strong></td>
                            <td><code>${idPreview}</code></td>
                            <td>${edgeStr}</td>
                            <td>${angStr}</td>
                            <td>${fmtDim(g.cutW, 1)} × ${fmtDim(g.cutH, 1)}</td>
                        </tr>
                    `;
                }).join('');

                return `
                    <div class="cut-fabric-card">
                        <div class="cut-fabric-head">
                            <div class="yt-fab-cell">${swatchTag(fab)}<span>#${idx + 1}</span></div>
                            <div class="cut-fabric-meta">
                                <span><strong>${pcs.length}</strong> pcs</span>
                                <span><strong>${layout.strips.length}</strong> strips</span>
                                <span><strong>${cutLenIn.toFixed(1)}" × ${layout.fabricWidth.toFixed(0)}"</strong> (${cutShop})</span>
                            </div>
                            <button type="button" class="btn btn-add-alt cut-export-btn" data-export-fabric-svg="${idx}">Export SVG</button>
                        </div>
                        <div class="cut-svg-frame">${svg}</div>
                        <details class="cut-details">
                            <summary>Piece dimensions (${groups.length} distinct ${groups.length === 1 ? 'shape' : 'shapes'})</summary>
                            <table class="yardage-table">
                                <thead>
                                    <tr>
                                        <th>Qty</th>
                                        <th>IDs</th>
                                        <th>Finished Edges</th>
                                        <th>Angles</th>
                                        <th>Cut Box (+margin)</th>
                                    </tr>
                                </thead>
                                <tbody>${groupRows}</tbody>
                            </table>
                        </details>
                    </div>
                `;
            }).join('');

        const paperOptions = Object.entries(Geo.PAPER_SIZES).map(([key, ps]) =>
            `<option value="${key}"${key === printPaper ? ' selected' : ''}>${ps.label}</option>`).join('');

        guidePaneCutting.innerHTML = `
            <div class="print-card">
                <div class="print-head">
                    <strong>Print full-size stencils</strong>
                    <span>Tiled over ordinary paper; tape the sheets together where a piece is bigger than one.</span>
                </div>
                <div class="print-row">
                    <label class="print-field">
                        <span class="control-label">Paper</span>
                        <select id="print-paper" class="select-input">${paperOptions}</select>
                    </label>
                    <label class="print-field print-field-wide">
                        <span class="control-label">What to print</span>
                        <select id="print-mode" class="select-input">
                            <option value="pieces"${printMode === 'pieces' ? ' selected' : ''}>One stencil per shape, seam margin included</option>
                            <option value="quilt"${printMode === 'quilt' ? ' selected' : ''}>Whole quilt top at full size, no seam margin</option>
                        </select>
                    </label>
                    <button type="button" class="btn btn-primary print-btn" data-print-stencils>Open print pages</button>
                </div>
                <p id="print-summary" class="label-hint"></p>
            </div>
            <div class="spec-note">Pieces are grouped by fabric and nested onto <strong>40"</strong>-wide horizontal strips with a <strong>${fmtDim(cfg.seamAllowanceIn, 2)}</strong> seam margin. Slice each horizontal strip across the fabric first, then cut the triangles along it.</div>
            <div class="cut-cards-list">${cutCards || '<p class="label-hint">No pieces in frame.</p>'}</div>
        `;

        renderPrintSummary();

        // 2. Assembly Pane
        assemblyPlan = Geo.planAssembly(buildResult, {
            mapType: cfg.mapType,
            quiltW: cfg.quiltW,
            quiltH: cfg.quiltH,
            clipToQuilt: cfg.clipToQuilt,
            borderWidthIn: yardageResult.borderWidthIn,
            seamAllowanceIn: cfg.seamAllowanceIn,
        });
        const stepCount = assemblyPlan.steps.length;
        assemblyStepIdx = Math.max(0, Math.min(assemblyStepIdx, stepCount - 1));

        let verdict;
        if (assemblyPlan.method === 'pinwheel') {
            verdict = `<strong>Straight seams only.</strong> Every seam in this design lies on a line that runs straight through its ring, so each ring goes on like a round of a pinwheel log cabin: pair the triangles into units, then sew the units round the middle one after another. A ring that closes on itself needs one partial seam. Nothing has to be set in, and every seam is sewn right sides together, so all of them end up hidden.`;
        } else if (assemblyPlan.method === 'setin') {
            verdict = `<strong>Set-in corners.</strong> With bird order ${cfg.birdK}, six seams meet at every corner and no two of them line up, so this design can't be pieced with straight edge-to-edge seams alone. Sew each ring as a flat band, then set the band onto the middle, pivoting at every corner. The seams are still complete and hidden; they just have to start and stop exactly on the corner dots (the corners of the solid outline in the Cutting Guide). English paper piecing by hand works for this too. For straight seams throughout, switch Map Rule to Pentagram or set Bird Order k to 1.`;
        } else if (assemblyPlan.method === 'mixed') {
            verdict = `<strong>Mixed.</strong> Some rings of this design go on with straight seams and others need set-in corners. Each step below says which.`;
        } else {
            verdict = `No rings to assemble yet.`;
        }

        const ringMap = new Map();
        for (const p of buildResult.pieces) {
            if (!ringMap.has(p.ringNum)) ringMap.set(p.ringNum, []);
            ringMap.get(p.ringNum).push(p);
        }
        const sortedRings = Array.from(ringMap.keys()).sort((a, b) => a - b);
        const ringRows = sortedRings.map(rNum => {
            const list = ringMap.get(rNum);
            const minE = Math.min(...list.map(p => p.minEdge));
            const maxE = Math.max(...list.map(p => p.maxEdge));
            const minA = Math.min(...list.map(p => p.minAngleDeg));
            const area = list.reduce((acc, p) => acc + p.area, 0);
            const label = rNum === 0 ? 'Center' : `Ring ${rNum}`;
            const ids = list.length === 1 ? list[0].id : `${list[0].id} … ${list[list.length - 1].id}`;
            return `
                <tr>
                    <td><strong>${label}</strong></td>
                    <td>${list.length}</td>
                    <td><code>${ids}</code></td>
                    <td>${fmtDim(minE, 2)} – ${fmtDim(maxE, 1)}</td>
                    <td>${Math.round(minA)}°</td>
                    <td>${fmtArea(area)}</td>
                </tr>
            `;
        }).join('');

        const symNote = m.symmetry.symmetric
            ? ` This pattern has ${m.symmetry.fold}-fold symmetry, so the ${m.symmetry.fold} units of each ring are identical and can be chain-pieced as a set.`
            : '';

        guidePaneAssembly.innerHTML = `
            <div class="spec-note">${verdict}${symNote}</div>
            <div class="asm-viewer"${stepCount === 0 ? ' hidden' : ''}>
                <div class="asm-bar">
                    <button type="button" class="btn btn-add-alt asm-nav" data-asm-nav="-1">Back</button>
                    <div class="asm-pos">
                        <span id="asm-count" class="asm-count"></span>
                        <input type="range" id="asm-slider" class="range" min="0" max="${Math.max(0, stepCount - 1)}" step="1" value="${assemblyStepIdx}" aria-label="Assembly step">
                    </div>
                    <button type="button" class="btn btn-primary asm-nav" data-asm-nav="1">Next</button>
                </div>
                <div class="asm-stage">
                    <div id="asm-frame" class="cut-svg-frame asm-frame"></div>
                    <div class="instr-step asm-text">
                        <h4 id="asm-title"></h4>
                        <div id="asm-body"></div>
                        <div id="asm-legend" class="asm-legend"></div>
                        <button type="button" class="btn btn-add-alt cut-export-btn" data-asm-export>Export SVG</button>
                    </div>
                </div>
            </div>
            <details class="cut-details asm-rings">
                <summary>Ring measurements</summary>
                <table class="yardage-table">
                    <thead>
                        <tr>
                            <th>Ring</th>
                            <th>Pieces</th>
                            <th>IDs</th>
                            <th>Edge Range</th>
                            <th>Min Angle</th>
                            <th>Area</th>
                        </tr>
                    </thead>
                    <tbody>${ringRows}</tbody>
                </table>
            </details>
        `;
        renderAssemblyStep();

        // 3. Totals Pane
        let totalPackedHeight = 0;
        const totalRows = fabricPlans.map(plan => {
            const { idx, fab, pcs, layout } = plan;
            const cutArea = pcs.reduce((s, p) => s + p.cutArea, 0);
            const packedIn = layout.totalHeight;
            totalPackedHeight += packedIn;
            const buyCut = pcs.length > 0 ? Geo.formatShopCut(packedIn / 36) : '—';
            return `
                <tr>
                    <td><div class="yt-fab-cell">${swatchTag(fab)}<span>#${idx + 1}</span></div></td>
                    <td>${pcs.length}</td>
                    <td>${layout.strips.length}</td>
                    <td>${fmtArea(cutArea)}</td>
                    <td>${pcs.length > 0 ? `${packedIn.toFixed(1)}"` : '—'}</td>
                    <td><strong>${buyCut}</strong></td>
                </tr>
            `;
        }).join('');

        const borderText = yardageResult.borderWidthIn > 0
            ? ` · border ${fmtDim(yardageResult.borderWidthIn, 1)}`
            : '';

        guidePaneTotals.innerHTML = `
            <table class="yardage-table">
                <thead>
                    <tr>
                        <th>Fabric</th>
                        <th>Pieces</th>
                        <th>Strips</th>
                        <th>Cut Area</th>
                        <th>Packed Length (40" wide)</th>
                        <th>Suggested Buy</th>
                    </tr>
                </thead>
                <tbody>${totalRows}</tbody>
            </table>
            <div class="spec-summary-grid">
                <div class="supply-card">
                    <h4>Finished Size</h4>
                    <p><strong>${fmtQuiltBox()}</strong> · perimeter ${fmtDim(yardageResult.perimeterIn, 0)}${borderText}</p>
                </div>
                <div class="supply-card">
                    <h4>Total Fabric (Packed Strips)</h4>
                    <p>${fmtArea(yardageResult.totalFinishedAreaIn2)} finished · ${fmtArea(yardageResult.totalCutAreaIn2)} with margin (<strong>${(totalPackedHeight / 36).toFixed(2)} yd</strong> total across ${fabricPlans.filter(p => p.pcs.length > 0).length} fabrics)</p>
                </div>
                <div class="supply-card">
                    <h4>Back Layer (+4" per side)</h4>
                    <p><strong>${fmtDim(yardageResult.backRect.wIn, 0)} × ${fmtDim(yardageResult.backRect.hIn, 0)}</strong></p>
                </div>
            </div>
        `;
    }

    function renderAssemblyStep() {
        if (!assemblyPlan || !buildResult) return;
        const steps = assemblyPlan.steps;
        if (steps.length === 0) return;
        assemblyStepIdx = Math.max(0, Math.min(assemblyStepIdx, steps.length - 1));
        const step = steps[assemblyStepIdx];
        const frame = $('asm-frame');
        if (!frame) return;

        assemblyStepSVG = Geo.generateAssemblyStepSVG(buildResult, fabrics, assemblyPlan, assemblyStepIdx, cfg.quiltW, cfg.quiltH);
        frame.innerHTML = assemblyStepSVG;
        $('asm-title').textContent = step.title;
        $('asm-body').innerHTML = step.html;
        $('asm-count').textContent = `Step ${assemblyStepIdx + 1} of ${steps.length}`;
        $('asm-slider').value = assemblyStepIdx;

        const keys = [];
        if (step.seams.some(sm => sm.style !== 'open')) keys.push('<span class="asm-key"><i class="k-sew"></i>Sew now</span>');
        if (step.seams.some(sm => sm.style === 'open')) keys.push('<span class="asm-key"><i class="k-open"></i>Leave open</span>');
        if (step.dots && step.dots.length > 0) keys.push('<span class="asm-key"><i class="k-dot"></i>Corner dot</span>');
        if (step.labelKind === 'order') keys.push('<span class="asm-key"><i class="k-num">1</i>Sewing order</span>');
        $('asm-legend').innerHTML = keys.join('');

        guidePaneAssembly.querySelectorAll('[data-asm-nav]').forEach(btn => {
            const d = parseInt(btn.dataset.asmNav, 10);
            btn.disabled = d < 0 ? assemblyStepIdx === 0 : assemblyStepIdx === steps.length - 1;
        });
    }

    function stepAssembly(delta) {
        if (!assemblyPlan) return;
        const next = Math.max(0, Math.min(assemblyPlan.steps.length - 1, assemblyStepIdx + delta));
        if (next === assemblyStepIdx) return;
        assemblyStepIdx = next;
        renderAssemblyStep();
    }

    guidePaneAssembly.addEventListener('click', e => {
        const nav = e.target.closest('[data-asm-nav]');
        if (nav) {
            stepAssembly(parseInt(nav.dataset.asmNav, 10));
            return;
        }
        if (e.target.closest('[data-asm-export]') && assemblyStepSVG) {
            downloadTextFile(`pentagram-quilt-assembly-step-${assemblyStepIdx + 1}.svg`, assemblyStepSVG, 'image/svg+xml');
        }
    });
    guidePaneAssembly.addEventListener('input', e => {
        if (e.target && e.target.id === 'asm-slider') {
            assemblyStepIdx = parseInt(e.target.value, 10) || 0;
            renderAssemblyStep();
        }
    });

    function openGuideModal(tabName) {
        if (tabName) activeGuideTab = tabName;
        renderGuideContents();
        document.querySelectorAll('[data-guide-tab]').forEach(btn => {
            const on = btn.dataset.guideTab === activeGuideTab;
            btn.classList.toggle('active', on);
            btn.setAttribute('aria-selected', String(on));
        });
        guidePaneCutting.hidden = activeGuideTab !== 'cutting';
        guidePaneAssembly.hidden = activeGuideTab !== 'assembly';
        guidePaneTotals.hidden = activeGuideTab !== 'totals';
        if (window.PoincareUI) window.PoincareUI.openModal('guide-modal');
    }

    guidePaneCutting.addEventListener('change', e => {
        if (e.target.id === 'print-paper' && Geo.PAPER_SIZES[e.target.value]) printPaper = e.target.value;
        else if (e.target.id === 'print-mode') printMode = e.target.value === 'quilt' ? 'quilt' : 'pieces';
        else return;
        try {
            localStorage.setItem(PRINT_PREFS_KEY, JSON.stringify({ paper: printPaper, mode: printMode }));
        } catch (_err) { /* not saved; the choice still applies now */ }
        renderPrintSummary();
    });

    guidePaneCutting.addEventListener('click', e => {
        if (e.target.closest('[data-print-stencils]')) {
            openStencilPrintPages();
            return;
        }
        const btn = e.target.closest('[data-export-fabric-svg]');
        if (!btn) return;
        const idx = parseInt(btn.dataset.exportFabricSvg, 10);
        const svg = cachedFabricCutSVGs[idx];
        if (svg) {
            downloadTextFile(`pentagram-quilt-fabric-${idx + 1}-cutting.svg`, svg, 'image/svg+xml');
        }
    });

    document.querySelectorAll('[data-guide-tab]').forEach(btn => {
        btn.addEventListener('click', () => openGuideModal(btn.dataset.guideTab));
    });

    downloadSvgBtn.addEventListener('click', () => {
        if (!buildResult) return;
        const svg = Geo.generateKeyMapSVG(buildResult.pieces, fabrics, cfg.quiltW, cfg.quiltH);
        downloadTextFile(`pentagram-quilt-${cfg.quiltW}x${cfg.quiltH}-keymap.svg`, svg, 'image/svg+xml');
    });

    exportPngBtn.addEventListener('click', () => {
        dirty = true;
        renderFrame();
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = `pentagram-quilt-${cfg.quiltW}x${cfg.quiltH}.png`;
        a.click();
    });

    // ─── Save & Load Design File ─────────────────────────────
    const DESIGN_SITE_URL = 'https://nicjams.github.io/quilt/';
    const DESIGN_HASH_KEY = '#design=';
    // Longest link the saved file will try to open; past this it asks to be dropped onto the page instead.
    const DESIGN_LINK_MAX = 900000;

    function buildDesignPayload() {
        return {
            version: 1,
            app: 'pentagram-quilt',
            cfg: {
                mapType: cfg.mapType,
                n: cfg.n,
                skip: cfg.skip,
                birdK: cfg.birdK,
                requestedRings: cfg.requestedRings,
                minPieceIn: cfg.minPieceIn,
                shape: cfg.shape,
                starRadius: cfg.starRadius,
                patternMode: cfg.patternMode,
                texScale: cfg.texScale,
                grainAlign: cfg.grainAlign,
                quiltW: cfg.quiltW,
                quiltH: cfg.quiltH,
                seamAllowanceIn: cfg.seamAllowanceIn,
                bindingWidthIn: cfg.bindingWidthIn,
                showLabels: cfg.showLabels,
                packKey: cfg.packKey,
            },
            basePolygon: basePolygon.map(p => ({ x: +p.x.toFixed(5), y: +p.y.toFixed(5) })),
            fabrics: fabrics.map(f => (f.type === 'image' && f.dataUrl)
                ? { id: f.id, type: 'image', color: f.color, dataUrl: f.dataUrl }
                : { id: f.id, type: 'solid', color: f.color }),
            customOverrides: { ...customOverrides },
        };
    }

    // Design <-> URL-safe text (base64url of ASCII-only JSON)
    function encodeDesign(obj) {
        const json = JSON.stringify(obj).replace(/[\u0080-￿]/g,
            ch => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'));
        return btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    function decodeDesign(text) {
        const clean = String(text || '').trim();
        if (!/^[A-Za-z0-9_-]+$/.test(clean)) throw new Error('Unrecognized design data.');
        const b64 = clean.replace(/-/g, '+').replace(/_/g, '/');
        return JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)));
    }

    // The saved file is a tiny web page: opening it sends the browser to the
    // designer with the whole design carried in the link's #fragment, which
    // stays in the browser and is never sent to a server.
    function buildDesignLinkFile(encoded) {
        const title = `Pentagram Quilt design (${cfg.quiltW}" × ${cfg.quiltH}")`
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f4f1ea; color: #1f2430; font: 15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
main { max-width: 30rem; padding: 2rem; text-align: center; }
h1 { margin: 0 0 0.5rem; font-size: 1.25rem; }
a { color: #4f46e5; }
</style>
</head>
<body>
<main>
<h1>${title}</h1>
<p id="msg">Opening your design…</p>
<p><a id="open" href="${DESIGN_SITE_URL}">Open Pentagram Quilt</a></p>
<noscript><p>Open Pentagram Quilt, then drag this file onto the page.</p></noscript>
</main>
<script>
var SITE = "${DESIGN_SITE_URL}";
var DESIGN = "${encoded}";
var url = SITE + "${DESIGN_HASH_KEY}" + DESIGN;
if (url.length <= ${DESIGN_LINK_MAX}) {
    document.getElementById("open").href = url;
    location.replace(url);
} else {
    document.getElementById("msg").textContent = "This design holds too many fabric photos to open from a link. Open Pentagram Quilt, then drag this file onto the page.";
}
</script>
</body>
</html>
`;
    }

    function saveDesign() {
        const html = buildDesignLinkFile(encodeDesign(buildDesignPayload()));
        downloadTextFile(`pentagram-quilt-${cfg.quiltW}x${cfg.quiltH}.html`, html, 'text/html');
    }

    function loadDesignFromObject(data) {
        if (!data || typeof data !== 'object' || !Array.isArray(data.basePolygon) || data.basePolygon.length < 5 || !data.cfg) {
            throw new Error('Invalid quilt design file.');
        }
        const poly = data.basePolygon.map(p => ({ x: Number(p.x), y: Number(p.y) }));
        if (poly.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) {
            throw new Error('Invalid polygon coordinates in design file.');
        }

        const c = data.cfg;
        cfg.mapType = c.mapType === 'pentagram' ? 'pentagram' : 'bird';
        cfg.n = poly.length;
        cfg.skip = Math.max(2, Math.min(Math.floor((cfg.n - 1) / 2), Number(c.skip) || 2));
        cfg.birdK = Math.max(1, Math.min(Math.floor(cfg.n / 3), Number(c.birdK) || 2));
        cfg.requestedRings = Math.max(1, Math.min(16, Number(c.requestedRings) || 5));
        cfg.minPieceIn = Math.max(0.25, Math.min(3, Number(c.minPieceIn) || 0.75));
        cfg.shape = ['regular', 'random-convex', 'star', 'irregular'].includes(c.shape) ? c.shape : 'irregular';
        cfg.starRadius = Math.max(0.15, Math.min(0.85, Number(c.starRadius) || 0.45));
        cfg.patternMode = ['harmony', 'rings', 'spiral', 'checker', 'wedges', 'pinwheel'].includes(c.patternMode) ? c.patternMode : 'harmony';
        cfg.texScale = Math.max(0.3, Math.min(2.5, Number(c.texScale) || 1.0));
        cfg.grainAlign = c.grainAlign !== false;
        cfg.quiltW = Math.max(12, Math.min(120, Number(c.quiltW) || 48));
        cfg.quiltH = Math.max(12, Math.min(120, Number(c.quiltH) || 48));
        cfg.seamAllowanceIn = [0.25, 0.375, 0.5].includes(Number(c.seamAllowanceIn)) ? Number(c.seamAllowanceIn) : 0.25;
        cfg.bindingWidthIn = Math.max(0, Math.min(2.5, Number(c.bindingWidthIn ?? 0.5)));
        cfg.showLabels = Boolean(c.showLabels);
        cfg.packKey = FABRIC_PACKS[c.packKey] ? c.packKey : 'blueHarmony';

        cfg.keepConvex = true;
        cfg.includeCenter = true;
        cfg.clipToQuilt = true;
        cfg.showSeams = true;
        cfg.showRuler = true;
        cfg.showWeave = true;

        basePolygon = poly;

        const savedFabs = Array.isArray(data.fabrics) && data.fabrics.length >= 2
            ? data.fabrics
            : (FABRIC_PACKS[cfg.packKey] || FABRIC_PACKS.blueHarmony).map((color, idx) => ({
                id: `pack-${cfg.packKey}-${idx}-${Date.now()}`,
                type: 'solid',
                color,
            }));

        // Designs can arrive from a link, so nothing in them is trusted: colors
        // and images end up inside markup and must match a strict shape.
        const safeColor = v => (typeof v === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v)) ? v : '#64748b';
        const safeImage = v => (typeof v === 'string' && /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/.test(v)) ? v : null;
        const safeId = v => (typeof v === 'string' ? v.replace(/[^\w.-]/g, '').slice(0, 80) : '');

        fabrics = savedFabs.map((item, idx) => {
            const src = item && typeof item === 'object' ? item : {};
            const color = safeColor(src.color);
            const dataUrl = src.type === 'image' ? safeImage(src.dataUrl) : null;
            const fab = {
                id: safeId(src.id) || `fab-${Date.now()}-${idx}`,
                type: dataUrl ? 'image' : 'solid',
                color,
                dataUrl,
                tileCanvas: null,
                pattern: null,
            };
            if (fab.type === 'image' && fab.dataUrl) {
                fab.tileCanvas = makeWovenTile(color);
                fab.pattern = ctx.createPattern(fab.tileCanvas, 'repeat');
                const img = new Image();
                img.onload = () => {
                    const tile = document.createElement('canvas');
                    tile.width = 256;
                    tile.height = 256;
                    const t = tile.getContext('2d');
                    const side = Math.min(img.width, img.height);
                    t.drawImage(img, (img.width - side) * 0.5, (img.height - side) * 0.5, side, side, 0, 0, 256, 256);
                    fab.tileCanvas = tile;
                    refreshFabricPattern(fab);
                    renderFabricListUI();
                    rebuildQuilt();
                };
                img.src = fab.dataUrl;
            } else {
                refreshFabricPattern(fab);
            }
            return fab;
        });

        const nextOverrides = {};
        if (data.customOverrides && typeof data.customOverrides === 'object') {
            for (const [k, v] of Object.entries(data.customOverrides)) {
                const idx = Number(v);
                if (Number.isInteger(idx) && idx >= 0 && idx < fabrics.length) {
                    nextOverrides[k] = idx;
                }
            }
        }
        customOverrides = nextOverrides;
        currentPresetId = null;
        activeBrushIdx = 0;

        syncAllUI();
        syncPaletteGridUI();
        renderFabricListUI();
        fitQuiltToView();
        rebuildQuilt();
    }

    function parseDesignText(text) {
        const raw = String(text || '').trim();
        if (raw.startsWith('{')) return JSON.parse(raw); // older .json saves
        const m = raw.match(/\bDESIGN\s*=\s*"([A-Za-z0-9_-]+)"/);
        if (!m) throw new Error('No quilt design found in this file.');
        return decodeDesign(m[1]);
    }

    function isDesignFile(file) {
        if (!file) return false;
        const name = (file.name || '').toLowerCase();
        return file.type === 'application/json' || file.type === 'text/html' ||
            name.endsWith('.json') || name.endsWith('.html') || name.endsWith('.htm');
    }

    function handleDesignFile(file) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = ev => {
            try {
                loadDesignFromObject(parseDesignText(ev.target.result));
            } catch (err) {
                alert('Could not load design file: ' + (err && err.message ? err.message : 'invalid file'));
            }
        };
        reader.readAsText(file);
    }

    // A design carried in the page link: …/quilt/#design=<data>
    function readDesignFromHash() {
        const hash = window.location.hash || '';
        if (!hash.startsWith(DESIGN_HASH_KEY)) return null;
        let design = null;
        try {
            design = decodeDesign(hash.slice(DESIGN_HASH_KEY.length));
        } catch (err) {
            alert('Could not read the design in this link: ' + (err && err.message ? err.message : 'invalid data'));
        }
        // Drop the data from the address bar either way; the design is in memory now.
        try {
            history.replaceState(null, '', window.location.pathname + window.location.search);
        } catch (_) {
            /* history unavailable */
        }
        return design;
    }

    function loadDesignFromLink(design) {
        if (!design) return false;
        try {
            loadDesignFromObject(design);
            return true;
        } catch (err) {
            alert('Could not load the design in this link: ' + (err && err.message ? err.message : 'invalid design'));
            return false;
        }
    }

    window.addEventListener('hashchange', () => loadDesignFromLink(readDesignFromHash()));

    saveDesignBtn.addEventListener('click', saveDesign);
    saveHdrBtn.addEventListener('click', saveDesign);
    loadDesignBtn.addEventListener('click', () => loadDesignInput.click());
    loadDesignInput.addEventListener('change', () => {
        if (loadDesignInput.files && loadDesignInput.files[0]) {
            handleDesignFile(loadDesignInput.files[0]);
            loadDesignInput.value = '';
        }
    });

    openGuideBtn.addEventListener('click', () => openGuideModal('cutting'));
    guidePill.addEventListener('click', () => openGuideModal('cutting'));
    guideHdrBtn.addEventListener('click', () => openGuideModal('cutting'));

    // ─── Presets ─────────────────────────────────────────────
    const GALLERY_CATEGORIES = [
        { id: 'all', label: 'All' },
        { id: 'zoo', label: 'Bird Maps' },
        { id: 'classic', label: 'Symmetric' },
        { id: 'modern', label: 'Asymmetric' },
    ];

    const GALLERY_PRESETS = [
        {
            id: 'quilt-blue-harmony',
            title: 'Blue Harmony',
            cat: 'zoo',
            badge: '48"×48" · Δ₈',
            tags: ['25-gon', 'Bird Map'],
            desc: '25-gon 8-bird map in a 48" square.',
            config: {
                mapType: 'bird', n: 25, birdK: 8, requestedRings: 11, minPieceIn: 0.45,
                quiltW: 48, quiltH: 48, seamAllowanceIn: 0.25, bindingWidthIn: 0.5,
                packKey: 'blueHarmony', patternMode: 'harmony',
                unitPoly: Geo.makeCertifiedBird(25, 8, (j, a) => ({
                    dr: 0.18 * Math.sin(3 * a + 0.4) + 0.12 * Math.cos(4 * a - 0.5) + 0.07 * Math.sin(2 * a + 1.0),
                    da: 0.025 * Math.sin(3 * a),
                }), 0.09, -0.06),
            },
        },
        {
            id: 'quilt-emerald-throw',
            title: 'Emerald Spiral',
            cat: 'zoo',
            badge: '50"×60" · Δ₅',
            tags: ['16-gon', 'Bird Map'],
            desc: 'Off-center 16-gon 5-bird map in a 50" × 60" rectangular frame.',
            config: {
                mapType: 'bird', n: 16, birdK: 5, requestedRings: 6, minPieceIn: 0.75,
                quiltW: 50, quiltH: 60, seamAllowanceIn: 0.25, bindingWidthIn: 0.5,
                packKey: 'emeraldBotanical', patternMode: 'spiral',
                unitPoly: Geo.makeCertifiedBird(16, 5, (j, a) => ({
                    dr: 0.38 * Math.cos(2 * a - 0.6) + 0.28 * Math.sin(4 * a + 0.8) + 0.18 * (j % 2 === 0 ? 1 : -1),
                    da: 0.05 * Math.sin(2 * a),
                }), -0.22, 0.20),
            },
        },
        {
            id: 'quilt-solaris-starburst',
            title: 'Solaris',
            cat: 'zoo',
            badge: '48"×48" · Δ₅',
            tags: ['16-gon', 'Bird Map'],
            desc: 'Asymmetric 16-gon 5-bird in a 48" square.',
            config: {
                mapType: 'bird', n: 16, birdK: 5, requestedRings: 6, minPieceIn: 0.75,
                quiltW: 48, quiltH: 48, seamAllowanceIn: 0.25, bindingWidthIn: 0.5,
                packKey: 'solarisBatiks', patternMode: 'harmony',
                unitPoly: Geo.makeCertifiedBird(16, 5, (j, a) => ({
                    dr: 0.42 * Math.sin(3 * a + 0.5) + 0.28 * Math.cos(5 * a - 0.3) + 0.16 * Math.sin(2 * a),
                    da: 0.04 * Math.cos(3 * a),
                }), 0.24, -0.18),
            },
        },
        {
            id: 'quilt-amethyst-medallion',
            title: 'Amethyst 24-gon',
            cat: 'zoo',
            badge: '48"×48" · Δ₇',
            tags: ['24-gon', 'Rings'],
            desc: '24-gon 7-bird map colored in concentric rings.',
            config: {
                mapType: 'bird', n: 24, birdK: 7, requestedRings: 6, minPieceIn: 0.55,
                cropMult: 1.65,
                quiltW: 48, quiltH: 48, seamAllowanceIn: 0.25, bindingWidthIn: 0.5,
                packKey: 'amethystLinen', patternMode: 'rings',
                unitPoly: Geo.makeCertifiedBird(24, 7, (j, a) => ({
                    dr: 0.34 * Math.sin(3 * a + 0.2) + 0.26 * Math.cos(5 * a - 0.4) + 0.18 * Math.sin(7 * a + 0.1),
                    da: 0.03 * Math.sin(3 * a),
                }), 0.14, 0.16),
            },
        },
        {
            id: 'quilt-flapping-4bird',
            title: '4-Bird 13-gon',
            cat: 'zoo',
            badge: '48"×48" · Δ₄',
            tags: ['13-gon', 'Checker'],
            desc: 'Non-convex 13-gon 4-bird with alternating high-contrast wedges.',
            config: {
                mapType: 'bird', n: 13, birdK: 4, requestedRings: 5, minPieceIn: 0.85,
                quiltW: 48, quiltH: 48, seamAllowanceIn: 0.25, bindingWidthIn: 0.5,
                packKey: 'nordicFlannel', patternMode: 'checker',
                unitPoly: Array.from({ length: 13 }, (_, j) => {
                    const dr = [0.46, -0.34, 0.28, -0.30, 0.44, -0.24, 0.18, -0.36, 0.48, -0.28, 0.34, -0.32, 0.12][j];
                    const a = (2 * Math.PI * j) / 13 - Math.PI / 2;
                    return { x: Math.cos(a) * (1 + dr), y: Math.sin(a) * (1 + dr) };
                }),
            },
        },
        {
            id: 'quilt-golden-pentagram',
            title: 'Regular Pentagon',
            cat: 'classic',
            badge: '48"×48" · Δ₁',
            tags: ['5-Fold Symmetric', 'Pentagram'],
            desc: 'Regular 5-gon pentagram map with 5-fold rotational symmetry and large pieces.',
            config: {
                mapType: 'pentagram', n: 5, skip: 2, requestedRings: 6, minPieceIn: 1.0,
                quiltW: 48, quiltH: 48, seamAllowanceIn: 0.25, bindingWidthIn: 0.5,
                packKey: 'japaneseIndigo', patternMode: 'rings', shape: 'regular',
            },
        },
        {
            id: 'quilt-dodecagon-star',
            title: '12-gon Star',
            cat: 'classic',
            badge: '60"×60" · skip 5',
            tags: ['12-Fold Symmetric', 'Large'],
            desc: 'Regular 12-gon with skip-5 diagonals.',
            config: {
                mapType: 'pentagram', n: 12, skip: 5, requestedRings: 5, minPieceIn: 0.9,
                quiltW: 60, quiltH: 60, seamAllowanceIn: 0.25, bindingWidthIn: 0.5,
                packKey: 'japaneseIndigo', patternMode: 'pinwheel', shape: 'regular',
            },
        },
        {
            id: 'quilt-2bird-cushion',
            title: '2-Bird Heptagon',
            cat: 'modern',
            badge: '24"×24" · Δ₂',
            tags: ['7-gon', 'Small Frame'],
            desc: 'Non-convex 7-gon 2-bird in a 24" × 24" frame with wide radial wedges.',
            config: {
                mapType: 'bird', n: 7, birdK: 2, requestedRings: 4, minPieceIn: 0.9,
                quiltW: 24, quiltH: 24, seamAllowanceIn: 0.25, bindingWidthIn: 0.5,
                packKey: 'archivalCottons', patternMode: 'wedges',
                unitPoly: Array.from({ length: 7 }, (_, j) => {
                    const dr = [0.22, -0.26, 0.20, 0.26, -0.20, 0.28, 0.14][j];
                    const da = [0.0, 0.05, -0.02, 0.03, -0.02, -0.03, 0.02][j];
                    const a = (2 * Math.PI * j) / 7 - Math.PI / 2 + da;
                    return { x: Math.cos(a) * (1 + dr), y: Math.sin(a) * (1 + dr) };
                }),
            },
        },
        {
            id: 'quilt-heptagon-throw',
            title: 'Asymmetric Heptagon',
            cat: 'modern',
            badge: '50"×60" · Δ₁',
            tags: ['7-gon', 'Asymmetric'],
            desc: 'Skewed 7-gon pentagram map framed across a 50" × 60" rectangle.',
            config: {
                mapType: 'pentagram', n: 7, skip: 2, requestedRings: 6, minPieceIn: 0.9,
                quiltW: 50, quiltH: 60, seamAllowanceIn: 0.25, bindingWidthIn: 0.5,
                packKey: 'tiepoloWarm', patternMode: 'harmony',
                unitPoly: Geo.makeSkewEllipsePoly([-1.65, -0.78, -0.04, 0.72, 1.56, 2.48, 3.55], 1.15, 0.92, 0.18),
            },
        },
    ];

    function renderPresetThumb(canvasEl, preset) {
        const w = 240, h = 150;
        const tDpr = Math.min(window.devicePixelRatio || 1, 2);
        canvasEl.width = Math.round(w * tDpr);
        canvasEl.height = Math.round(h * tDpr);
        const tCtx = canvasEl.getContext('2d');
        tCtx.setTransform(tDpr, 0, 0, tDpr, 0, 0);

        const c = preset.config;
        const colors = FABRIC_PACKS[c.packKey || 'blueHarmony'];
        tCtx.fillStyle = '#0c1220';
        tCtx.fillRect(0, 0, w, h);

        const rawPts = c.unitPoly || Array.from({ length: c.n }, (_, i) => {
            const a = (2 * Math.PI * i) / c.n - Math.PI / 2;
            return { x: Math.cos(a), y: Math.sin(a) };
        });
        const halfDiag = Math.hypot(c.quiltW * 0.5, c.quiltH * 0.5);
        let span;
        if (c.cropMult) {
            span = halfDiag * c.cropMult;
        } else {
            let minR = Infinity;
            for (const p of rawPts) {
                const r = Math.hypot(p.x, p.y);
                if (r < minR) minR = r;
            }
            span = (halfDiag / Math.max(0.45, Math.min(1.0, minR))) * 1.12;
        }
        const basePts = rawPts.map(p => ({ x: p.x * span, y: p.y * span }));

        const res = Geo.buildQuiltPieces({
            basePolygon: basePts,
            mapType: c.mapType,
            skip: c.skip || 2,
            birdK: c.birdK || 2,
            requestedRings: c.requestedRings,
            minPieceIn: c.minPieceIn,
            includeCenter: true,
            clipToQuilt: true,
            quiltW: c.quiltW,
            quiltH: c.quiltH,
            seamAllowanceIn: 0.25,
            patternMode: c.patternMode,
            fabricCount: colors.length,
        });

        const s = Math.min((w - 30) / c.quiltW, (h - 26) / c.quiltH);
        tCtx.save();
        tCtx.translate(w * 0.5, h * 0.5);
        tCtx.scale(s, s);

        if (res.rawPieces && res.rawPieces.length > 0) {
            tCtx.save();
            tCtx.globalAlpha = 0.22;
            for (const p of res.rawPieces) {
                const pts = p.pts;
                if (pts.length < 3) continue;
                tCtx.beginPath();
                tCtx.moveTo(pts[0].x, pts[0].y);
                for (let i = 1; i < pts.length; i++) tCtx.lineTo(pts[i].x, pts[i].y);
                tCtx.closePath();
                tCtx.fillStyle = colors[p.fabricIdx % colors.length];
                tCtx.fill();
            }
            tCtx.restore();
        }

        tCtx.fillStyle = '#141d31';
        tCtx.fillRect(-c.quiltW * 0.5, -c.quiltH * 0.5, c.quiltW, c.quiltH);

        for (const p of res.pieces) {
            const pts = p.finishedPts;
            if (pts.length < 3) continue;
            tCtx.beginPath();
            tCtx.moveTo(pts[0].x, pts[0].y);
            for (let i = 1; i < pts.length; i++) tCtx.lineTo(pts[i].x, pts[i].y);
            tCtx.closePath();
            tCtx.fillStyle = colors[p.fabricIdx % colors.length];
            tCtx.fill();
            tCtx.strokeStyle = 'rgba(5,8,16,0.5)';
            tCtx.lineWidth = 0.75 / s;
            tCtx.stroke();
        }
        tCtx.strokeStyle = 'rgba(226,232,240,0.45)';
        tCtx.lineWidth = 0.75 / s;
        tCtx.strokeRect(-c.quiltW * 0.5, -c.quiltH * 0.5, c.quiltW, c.quiltH);
        tCtx.restore();
    }

    function loadPreset(preset, { closeModal = true } = {}) {
        const c = preset.config;
        cfg.mapType = c.mapType || 'pentagram';
        cfg.n = c.n || 8;
        cfg.skip = c.skip || 2;
        cfg.birdK = c.birdK || 2;
        cfg.requestedRings = c.requestedRings || 5;
        cfg.minPieceIn = c.minPieceIn || 0.75;
        cfg.quiltW = c.quiltW || 48;
        cfg.quiltH = c.quiltH || 48;
        cfg.seamAllowanceIn = c.seamAllowanceIn || 0.25;
        cfg.bindingWidthIn = c.bindingWidthIn ?? 0.5;
        cfg.patternMode = c.patternMode || 'harmony';
        cfg.shape = c.shape || 'irregular';
        cfg.keepConvex = true;
        cfg.includeCenter = true;
        cfg.clipToQuilt = true;
        customOverrides = {};

        loadPackFabrics(c.packKey || 'blueHarmony', true);
        if (c.unitPoly) {
            basePolygon = scaleUnitPolyToQuilt(c.unitPoly, c.cropMult);
        } else {
            initBasePolygonFromShape();
        }

        currentPresetId = preset.id;
        syncAllUI();
        fitQuiltToView();
        rebuildQuilt();

        if (galleryBuilt) {
            document.querySelectorAll('#gallery-grid .gallery-card').forEach(card => {
                card.classList.toggle('current', card.dataset.id === currentPresetId);
            });
        }
        if (closeModal && window.PoincareUI) {
            window.PoincareUI.closeModal('gallery-modal');
        }
    }

    function buildGallery() {
        if (galleryBuilt) return;
        const catsEl = $('gallery-cats');
        const gridEl = $('gallery-grid');
        galleryBuilt = true;

        catsEl.innerHTML = '';
        GALLERY_CATEGORIES.forEach(cat => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'gallery-cat-btn' + (cat.id === activeGalleryCat ? ' active' : '');
            btn.dataset.cat = cat.id;
            btn.textContent = cat.label;
            btn.addEventListener('click', () => {
                activeGalleryCat = cat.id;
                catsEl.querySelectorAll('.gallery-cat-btn').forEach(b => b.classList.toggle('active', b.dataset.cat === cat.id));
                gridEl.querySelectorAll('.gallery-card').forEach(card => {
                    card.hidden = cat.id !== 'all' && card.dataset.cat !== cat.id;
                });
            });
            catsEl.appendChild(btn);
        });

        gridEl.innerHTML = '';
        GALLERY_PRESETS.forEach(preset => {
            const card = document.createElement('button');
            card.type = 'button';
            card.className = 'example-card gallery-card' + (preset.id === currentPresetId ? ' current' : '');
            card.dataset.id = preset.id;
            card.dataset.cat = preset.cat;

            const thumb = document.createElement('div');
            thumb.className = 'gallery-thumb';
            const cv = document.createElement('canvas');
            const badge = document.createElement('span');
            badge.className = 'gallery-badge';
            badge.textContent = preset.badge;
            thumb.append(cv, badge);

            const name = document.createElement('span');
            name.className = 'example-name';
            name.textContent = preset.title;

            const desc = document.createElement('span');
            desc.className = 'example-desc';
            desc.textContent = preset.desc;

            const tags = document.createElement('span');
            tags.className = 'gallery-tags';
            preset.tags.forEach(t => {
                const tag = document.createElement('span');
                tag.className = 'gallery-tag';
                tag.textContent = t;
                tags.appendChild(tag);
            });

            card.append(thumb, name, desc, tags);
            card.addEventListener('click', () => loadPreset(preset));
            gridEl.appendChild(card);
            renderPresetThumb(cv, preset);
        });
    }

    function openGallery() {
        buildGallery();
        if (window.PoincareUI) window.PoincareUI.openModal('gallery-modal');
    }

    galleryBtn.addEventListener('click', openGallery);
    document.querySelectorAll('[data-open-gallery]').forEach(b => b.addEventListener('click', openGallery));

    // ─── Keyboard Shortcuts & Boot ───────────────────────────
    window.addEventListener('keydown', e => {
        const tag = e.target ? e.target.tagName : '';
        if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
        if (e.metaKey || e.ctrlKey || e.altKey) return;

        if (guideModal && !guideModal.hidden && activeGuideTab === 'assembly' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
            e.preventDefault();
            stepAssembly(e.key === 'ArrowRight' ? 1 : -1);
            return;
        }

        if (e.key === 'g' || e.key === 'G') openGallery();
        else if (e.key === 'p' || e.key === 'P') openGuideModal('cutting');
        else if (e.key === 'l' || e.key === 'L') labelsPill.click();
        else if (e.key === '0') fitQuiltToView();
        else if (e.key === '+' || e.key === '=') ringIncBtn.click();
        else if (e.key === '-') ringDecBtn.click();
        else if (e.key === 'h' || e.key === 'H') {
            const p = $('control-panel');
            if (p && window.PoincareUI) window.PoincareUI.setCollapsed(!p.classList.contains('collapsed'));
        }
    });

    document.addEventListener('themechange', () => markDirty());

    function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        W = window.innerWidth;
        H = window.innerHeight;
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        fitQuiltToView();
        markDirty();
    }

    window.addEventListener('resize', resize);

    function closeWelcomeModal() {
        markWelcomeSeen();
        if (window.PoincareUI) window.PoincareUI.closeModal('welcome-modal');
        else if (welcomeModal) welcomeModal.hidden = true;
    }

    if (welcomeModal) {
        const backdrop = welcomeModal.querySelector('.example-modal-backdrop');
        if (backdrop) backdrop.addEventListener('click', markWelcomeSeen);
        welcomeModal.querySelectorAll('.example-modal-close').forEach(btn => {
            btn.addEventListener('click', markWelcomeSeen);
        });
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape' && !welcomeModal.hidden) markWelcomeSeen();
        });
    }

    if (welcomeForm) {
        welcomeForm.addEventListener('submit', e => {
            e.preventDefault();
            markWelcomeSeen();
            const name = (welcomeNameInput.value || '').trim();
            if (/^alyssa(\b|$)/i.test(name)) {
                welcomeAsk.hidden = true;
                welcomeGift.hidden = false;
            } else {
                closeWelcomeModal();
            }
        });
    }
    if (welcomeSkipBtn) welcomeSkipBtn.addEventListener('click', closeWelcomeModal);
    if (welcomeDoneBtn) welcomeDoneBtn.addEventListener('click', closeWelcomeModal);
    if (giftCopyBtn) {
        giftCopyBtn.addEventListener('click', () => {
            const code = 'HARTS_GCXF5983';
            const flashCopied = () => {
                giftCopyBtn.textContent = 'Copied';
                setTimeout(() => { giftCopyBtn.textContent = 'Copy'; }, 1500);
            };
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(code).then(flashCopied, flashCopied);
            } else {
                flashCopied();
            }
        });
    }

    buildPaletteGridUI();
    // A design opened from a link brings its own fabrics; the fabric photos
    // remembered on this device load asynchronously and would shift its colors.
    const linkedDesign = readDesignFromHash();
    if (!linkedDesign) restoreSavedUploads();
    loadPreset(GALLERY_PRESETS[2], { closeModal: false });
    resize();
    loadDesignFromLink(linkedDesign);

    if (welcomeModal && !hasSeenWelcome()) {
        welcomeAsk.hidden = false;
        welcomeGift.hidden = true;
        welcomeModal.hidden = false;
        setTimeout(() => welcomeNameInput && welcomeNameInput.focus(), 0);
    }
})();
