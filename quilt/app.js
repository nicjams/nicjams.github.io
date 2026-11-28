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
    const hudSize = $('hud-size');
    const hudMeta = $('hud-meta');
    const sewBadge = $('sewability-badge');
    const sewText = $('sewability-text');
    const toolEditBtn = $('tool-edit-btn');
    const toolPaintBtn = $('tool-paint-btn');
    const resetViewBtn = $('reset-view-btn');

    const pieceInspector = $('piece-inspector');
    const piSwatch = $('pi-swatch');
    const piId = $('pi-id');
    const piFabric = $('pi-fabric');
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
    const convexToggle = $('convex-toggle');
    const centerToggle = $('center-toggle');
    const clipToggle = $('clip-toggle');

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
    const unitInBtn = $('unit-in-btn');
    const unitCmBtn = $('unit-cm-btn');
    const seamAllowanceSelect = $('seam-allowance-select');
    const bindingSlider = $('binding-slider');
    const bindingVal = $('binding-val');
    const seamsToggle = $('seams-toggle');
    const labelsToggle = $('labels-toggle');
    const rulerToggle = $('ruler-toggle');
    const weaveToggle = $('weave-toggle');
    const yardageQuickCard = $('yardage-quick-card');
    const openGuideBtn = $('open-guide-btn');
    const downloadSvgBtn = $('download-svg-btn');
    const exportPngBtn = $('export-png-btn');

    // Modals & Print
    const galleryBtn = $('gallery-btn');
    const guideHdrBtn = $('guide-hdr-btn');
    const guideModal = $('guide-modal');
    const guideSubtitle = $('guide-subtitle');
    const guidePrintBtn = $('guide-print-btn');
    const guidePaneYardage = $('guide-pane-yardage');
    const guidePaneInstructions = $('guide-pane-instructions');
    const guidePaneTemplates = $('guide-pane-templates');
    const tplModeSelect = $('tpl-mode-select');
    const tplPaperSelect = $('tpl-paper-select');
    const tplMirrorBtn = $('tpl-mirror-btn');
    const tplDownloadBtn = $('tpl-download-btn');
    const tplPreviewPages = $('tpl-preview-pages');
    const printSheet = $('print-sheet');

    // ─── Starter Fabric Packs ────────────────────────────────
    const FABRIC_PACKS = {
        blueHarmony: {
            name: 'Blue Harmony',
            fabrics: [
                { name: 'Midnight Indigo', color: '#0e2454' },
                { name: 'Cobalt Cotton', color: '#1b50a8' },
                { name: 'Delft Cerulean', color: '#3b82d6' },
                { name: 'Sky Chambray', color: '#7eb8f0' },
                { name: 'Ice Mist', color: '#dbeafe' },
                { name: 'Prussian Ink', color: '#103470' },
            ],
        },
        japaneseIndigo: {
            name: 'Indigo & Flax',
            fabrics: [
                { name: 'Aizome Deep', color: '#182b49' },
                { name: 'Steel Indigo', color: '#375a7f' },
                { name: 'Natural Flax', color: '#e5dcc8' },
                { name: 'Persimmon Clay', color: '#c4512d' },
                { name: 'Washed Denim', color: '#6b91b8' },
                { name: 'Unbleached Cream', color: '#f5efe2' },
            ],
        },
        solarisBatiks: {
            name: 'Solaris Batiks',
            fabrics: [
                { name: 'Garnet Silk', color: '#8f1623' },
                { name: 'Vermilion Batik', color: '#cf3428' },
                { name: 'Tangerine Spice', color: '#eb6c1c' },
                { name: 'Marigold Gold', color: '#f5b027' },
                { name: 'Saffron Cream', color: '#fce38a' },
                { name: 'Deep Aubergine', color: '#421629' },
            ],
        },
        emeraldBotanical: {
            name: 'Emerald Fern',
            fabrics: [
                { name: 'Pine Shadow', color: '#0d3b26' },
                { name: 'Kelly Meadow', color: '#1b7a43' },
                { name: 'Chartreuse Leaf', color: '#6dbf47' },
                { name: 'Linen Parchment', color: '#f2f0e4' },
                { name: 'Sage Mist', color: '#a3c9a8' },
                { name: 'Forest Moss', color: '#27593d' },
            ],
        },
        amethystLinen: {
            name: 'Amethyst Linen',
            fabrics: [
                { name: 'Plum Dusk', color: '#3f274c' },
                { name: 'Mauve Heather', color: '#8c5b7c' },
                { name: 'Rose Clay', color: '#d47c88' },
                { name: 'Oatmeal Weave', color: '#eadcc7' },
                { name: 'Slate Violet', color: '#65598a' },
                { name: 'Teal Accent', color: '#3b737b' },
            ],
        },
        archivalCottons: {
            name: 'Museum Print',
            fabrics: [
                { name: 'Prussian Blue', color: '#1f4e96' },
                { name: 'Rust Madder', color: '#b83b28' },
                { name: 'Verdigris Teal', color: '#1b7365' },
                { name: 'Ochre Gold', color: '#b87b1e' },
                { name: 'Bone Muslin', color: '#efe8d8' },
                { name: 'Charcoal Ink', color: '#2a303c' },
            ],
        },
        hiroshigePrints: {
            name: 'Hiroshige',
            fabrics: [
                { name: 'Seafoam Print', color: '#89c2c9' },
                { name: 'Burnt Persimmon', color: '#e27d3b' },
                { name: 'Harbor Blue', color: '#345e87' },
                { name: 'Apricot Glow', color: '#f2a74b' },
                { name: 'Ivory Cotton', color: '#f6ebd4' },
                { name: 'Coral Dye', color: '#d9534f' },
            ],
        },
        nordicFlannel: {
            name: 'Nordic Flannel',
            fabrics: [
                { name: 'Midnight Wool', color: '#262d3d' },
                { name: 'Storm Blue', color: '#56759c' },
                { name: 'Frost Chambray', color: '#9bc4d4' },
                { name: 'Birch Cream', color: '#eceff4' },
                { name: 'Lingonberry', color: '#b8545d' },
                { name: 'Amber Ochre', color: '#dfb86c' },
            ],
        },
        tiepoloWarm: {
            name: 'Tiepolo Warm',
            fabrics: [
                { name: 'Venetian Red', color: '#a83424' },
                { name: 'Terracotta Silk', color: '#de7841' },
                { name: 'Mediterranean', color: '#286491' },
                { name: 'Almond Muslin', color: '#f2d9aa' },
                { name: 'Olive Damask', color: '#788448' },
                { name: 'Saffron Honey', color: '#e8a84d' },
            ],
        },
    };

    const UPLOAD_STORAGE_KEY = 'pentagramQuilt.uploads.v1';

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
        unit: 'in',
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
    let fabrics = []; // { id, name, type: 'solid'|'image', color, dataUrl, tileCanvas, pattern }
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
    let activeGuideTab = 'yardage';
    let tplMode = 'strips';
    let tplPaper = 'letter';
    let tplMirror = true;
    let cachedTemplatesSVGs = [];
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
        const pack = FABRIC_PACKS[packKey] || FABRIC_PACKS.blueHarmony;
        cfg.packKey = packKey;

        const uploaded = preserveUploads ? fabrics.filter(f => f.type === 'image') : [];
        const packItems = pack.fabrics.map((item, idx) => {
            const fab = {
                id: `pack-${packKey}-${idx}-${Date.now()}`,
                name: item.name,
                type: 'solid',
                color: item.color,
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
                        name: item.name || 'Uploaded Fabric',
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
                .map(f => ({ id: f.id, name: f.name, color: f.color, dataUrl: f.dataUrl }));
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
                    const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 26) || `Fabric ${fabrics.length + 1}`;

                    const fab = {
                        id: `upload-${Date.now()}-${offset}-${Math.random().toString(16).slice(2, 6)}`,
                        name: cleanName,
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
        if (cfg.unit === 'cm') return `${(inches * 2.54).toFixed(decimals)} cm`;
        return `${inches.toFixed(decimals)}"`;
    }

    function fmtQuiltBox() {
        if (cfg.unit === 'cm') {
            return `${Math.round(cfg.quiltW * 2.54)} × ${Math.round(cfg.quiltH * 2.54)} cm`;
        }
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
        const leftPad = W > 860 ? 290 : 28;
        const topPad = 76;
        const bottomPad = 105;
        const availW = Math.max(180, W - rightPad - leftPad);
        const availH = Math.max(180, H - topPad - bottomPad);
        const s = Math.min(availW / (cfg.quiltW + cfg.bindingWidthIn * 2 + 4), availH / (cfg.quiltH + cfg.bindingWidthIn * 2 + 4));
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
            cfg.bindingWidthIn > 0 ? +(cfg.bindingWidthIn * 4 + 0.5).toFixed(2) : 0
        );

        syncHudAndSummary();
        if (guideModal && !guideModal.hidden) {
            renderGuideContents();
        }
        markDirty();
    }

    function syncHudAndSummary() {
        if (!buildResult || !yardageResult) return;
        const m = buildResult.metrics;
        hudSize.textContent = fmtQuiltBox();
        const ruleStr = cfg.mapType === 'bird'
            ? `Δ${cfg.birdK}`
            : (cfg.mapType === 'skew0214' ? '(0214)' : `skip ${cfg.skip}`);
        hudMeta.textContent = `${cfg.n}-gon · ${ruleStr} · ${m.pieceCount} pcs · ${buildResult.actualRings} rings`;
        ringPillLabel.textContent = `${buildResult.actualRings} Rings`;

        sewBadge.classList.remove('warn', 'hard');
        if (m.difficulty.startsWith('Intermediate')) sewBadge.classList.add('warn');
        else if (m.difficulty.startsWith('Challenging')) sewBadge.classList.add('hard');
        sewText.textContent = `${m.difficulty} · min ${fmtDim(m.smallestEdge, 2)}`;

        clearOverridesBtn.hidden = Object.keys(customOverrides).length === 0;

        const usedFabs = yardageResult.perFabric.filter(f => f.pieceCount > 0);
        const totalTopYds = yardageResult.totalPieceYards.toFixed(2);
        const autoNote = buildResult.autoStoppedReason
            ? `<br><span style="color:#fbbf24">${buildResult.autoStoppedReason}</span>`
            : '';

        yardageQuickCard.innerHTML =
            `<strong>${m.pieceCount}</strong> pieces across <strong>${usedFabs.length}</strong> fabrics · ` +
            `Top est. <strong>~${totalTopYds} yds</strong> (42" WOF, +25% waste)<br>` +
            `Backing: <strong>${yardageResult.backing.recommendedCut}</strong> · ` +
            `Batting: <strong>${yardageResult.batting.wIn}" × ${yardageResult.batting.hIn}"</strong>` +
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
        const step = cfg.unit === 'cm' ? (10 / 2.54) : 6;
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
            const label = cfg.unit === 'cm' ? `${Math.round(x * 2.54)}` : `${Math.round(x)}"`;
            ctx.fillText(label, qx, top - 8 / view.scale);
        }
        // Left vertical ruler
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        for (let y = 0; y <= qh + 1e-6; y += step) {
            const qy = -qh * 0.5 + y;
            ctx.moveTo(left, qy);
            ctx.lineTo(left - 6 / view.scale, qy);
            const label = cfg.unit === 'cm' ? `${Math.round(y * 2.54)}` : `${Math.round(y)}"`;
            ctx.fillText(label, left - 8 / view.scale, qy);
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
        const gridStep = cfg.unit === 'cm' ? (5 / 2.54) : 2;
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
                ctx.strokeStyle = '#fbbf24';
                ctx.lineWidth = 2.5 / view.scale;
                ctx.stroke();
            }
        }
        ctx.restore();

        // Crisp finished quilt border seam
        ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.55)' : 'rgba(226,232,240,0.4)';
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
                ctx.fillStyle = isHot ? '#fbbf24' : (isLight ? '#4f46e5' : '#818cf8');
                ctx.fill();
                ctx.lineWidth = 1.5 / view.scale;
                ctx.strokeStyle = '#ffffff';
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
        piSwatch.style.background = fab ? fab.color : '#64748b';
        piId.textContent = piece.isCenter ? 'Center C0' : piece.id;
        piFabric.textContent = fab ? fab.name : 'Fabric';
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

    // Global drag & drop fabric photo upload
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
                    handleFabricFiles(e.dataTransfer.files);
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

    // ─── Fabric List & Starter Packs UI ──────────────────────
    function renderFabricListUI() {
        fabricCountEl.textContent = fabrics.length;
        fabricListEl.innerHTML = '';

        fabrics.forEach((fab, idx) => {
            const row = document.createElement('div');
            row.className = 'fab-row' + (idx === activeBrushIdx ? ' brush' : '');
            row.setAttribute('role', 'listitem');
            row.addEventListener('click', e => {
                if (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON') return;
                activeBrushIdx = idx;
                renderFabricListUI();
            });

            const swWrap = document.createElement('div');
            swWrap.className = 'fab-swatch-wrap';
            if (fab.type === 'image' && fab.dataUrl) {
                const img = document.createElement('img');
                img.className = 'fab-swatch-img';
                img.src = fab.dataUrl;
                img.alt = fab.name;
                swWrap.appendChild(img);
            } else {
                const cp = document.createElement('input');
                cp.type = 'color';
                cp.className = 'fab-color-input';
                cp.value = fab.color;
                cp.setAttribute('aria-label', `Color for ${fab.name}`);
                cp.addEventListener('input', () => {
                    fab.color = cp.value;
                    fab.tileCanvas = null;
                    fab.pattern = null;
                    refreshFabricPattern(fab);
                    rebuildQuilt();
                });
                swWrap.appendChild(cp);
            }

            const nameInput = document.createElement('input');
            nameInput.type = 'text';
            nameInput.className = 'fab-name-input';
            nameInput.value = fab.name;
            nameInput.setAttribute('aria-label', 'Fabric name');
            nameInput.addEventListener('change', () => {
                fab.name = nameInput.value.trim() || `Fabric ${idx + 1}`;
                syncHudAndSummary();
            });

            const badge = document.createElement('span');
            badge.className = 'fab-badge';
            badge.textContent = idx === activeBrushIdx ? 'Brush' : `#${idx + 1}`;

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'fab-del-btn';
            delBtn.title = 'Remove fabric';
            delBtn.setAttribute('aria-label', `Remove ${fab.name}`);
            delBtn.innerHTML = '&times;';
            delBtn.disabled = fabrics.length <= 2;
            delBtn.addEventListener('click', () => {
                if (fabrics.length <= 2) return;
                fabrics.splice(idx, 1);
                if (fab.type === 'image') persistUploadedFabrics();
                if (activeBrushIdx >= fabrics.length) activeBrushIdx = fabrics.length - 1;
                customOverrides = {};
                renderFabricListUI();
                rebuildQuilt();
            });

            row.append(swWrap, nameInput, badge, delBtn);
            fabricListEl.appendChild(row);
        });
    }

    function buildPaletteGridUI() {
        paletteGrid.innerHTML = '';
        for (const key of Object.keys(FABRIC_PACKS)) {
            const pack = FABRIC_PACKS[key];
            const card = document.createElement('button');
            card.type = 'button';
            card.className = 'pal' + (key === cfg.packKey ? ' active' : '');
            card.dataset.key = key;

            const sw = document.createElement('span');
            sw.className = 'sw';
            pack.fabrics.forEach(f => {
                const stop = document.createElement('span');
                stop.className = 'sw-stop';
                stop.style.background = f.color;
                sw.appendChild(stop);
            });

            const name = document.createElement('span');
            name.className = 'pal-name';
            name.textContent = pack.name;

            card.append(sw, name);
            card.addEventListener('click', () => {
                loadPackFabrics(key, true);
                rebuildQuilt();
            });
            paletteGrid.appendChild(card);
        }
    }

    function syncPaletteGridUI() {
        paletteGrid.querySelectorAll('.pal').forEach(card => {
            card.classList.toggle('active', card.dataset.key === cfg.packKey);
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
        if (cfg.mapType === 'skew0214') {
            skipRow.hidden = true;
            return;
        }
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
        syncToggle(toolEditBtn, mode === 'edit');
        syncToggle(toolPaintBtn, mode === 'paint');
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

        quiltWInput.value = cfg.unit === 'cm' ? Math.round(cfg.quiltW * 2.54) : cfg.quiltW;
        quiltHInput.value = cfg.unit === 'cm' ? Math.round(cfg.quiltH * 2.54) : cfg.quiltH;
        const sizeKey = `${cfg.quiltW}x${cfg.quiltH}`;
        quiltSizeSelect.value = ['24x24', '36x36', '48x48', '50x60', '68x88', '88x92'].includes(sizeKey)
            ? sizeKey
            : 'custom';
        syncToggle(unitInBtn, cfg.unit === 'in');
        syncToggle(unitCmBtn, cfg.unit === 'cm');
        seamAllowanceSelect.value = String(cfg.seamAllowanceIn);
        bindingSlider.value = Math.round(cfg.bindingWidthIn * 10);
        bindingVal.textContent = fmtDim(cfg.bindingWidthIn, 1);

        syncToggle(convexToggle, cfg.keepConvex);
        syncToggle(centerToggle, cfg.includeCenter);
        syncToggle(clipToggle, cfg.clipToQuilt);
        syncToggle(grainAlignToggle, cfg.grainAlign);
        syncToggle(seamsToggle, cfg.showSeams);
        syncToggle(labelsToggle, cfg.showLabels);
        labelsPill.classList.toggle('on', cfg.showLabels);
        syncToggle(rulerToggle, cfg.showRuler);
        syncToggle(weaveToggle, cfg.showWeave);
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

    wireToggle(convexToggle, () => cfg.keepConvex, v => { cfg.keepConvex = v; });
    wireToggle(centerToggle, () => cfg.includeCenter, v => { cfg.includeCenter = v; rebuildQuilt(); });
    wireToggle(clipToggle, () => cfg.clipToQuilt, v => { cfg.clipToQuilt = v; rebuildQuilt(); });
    wireToggle(grainAlignToggle, () => cfg.grainAlign, v => { cfg.grainAlign = v; markDirty(); });
    wireToggle(seamsToggle, () => cfg.showSeams, v => { cfg.showSeams = v; markDirty(); });
    wireToggle(labelsToggle, () => cfg.showLabels, v => {
        cfg.showLabels = v;
        labelsPill.classList.toggle('on', v);
        markDirty();
    });
    wireToggle(rulerToggle, () => cfg.showRuler, v => { cfg.showRuler = v; markDirty(); });
    wireToggle(weaveToggle, () => cfg.showWeave, v => { cfg.showWeave = v; markDirty(); });

    toolEditBtn.addEventListener('click', () => setToolMode('edit'));
    toolPaintBtn.addEventListener('click', () => setToolMode('paint'));
    paintModeBtn.addEventListener('click', () => setToolMode(cfg.toolMode === 'paint' ? 'edit' : 'paint'));
    resetViewBtn.addEventListener('click', fitQuiltToView);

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
            name: `Solid Cotton ${fabrics.length + 1}`,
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
        cfg.quiltW = Math.max(12, Math.min(120, cfg.unit === 'cm' ? +(rawW / 2.54).toFixed(1) : rawW));
        cfg.quiltH = Math.max(12, Math.min(120, cfg.unit === 'cm' ? +(rawH / 2.54).toFixed(1) : rawH));
        quiltSizeSelect.value = 'custom';
        fitQuiltToView();
        rebuildQuilt();
    }
    quiltWInput.addEventListener('change', onDimInputChange);
    quiltHInput.addEventListener('change', onDimInputChange);

    unitInBtn.addEventListener('click', () => { cfg.unit = 'in'; syncAllUI(); syncHudAndSummary(); markDirty(); });
    unitCmBtn.addEventListener('click', () => { cfg.unit = 'cm'; syncAllUI(); syncHudAndSummary(); markDirty(); });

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

    function renderGuideContents() {
        if (!buildResult || !yardageResult) return;
        const m = buildResult.metrics;
        const ruleText = cfg.mapType === 'bird'
            ? `Bird Map Δ${cfg.birdK}`
            : (cfg.mapType === 'skew0214' ? '(0214) Skew Map' : `Pentagram skip ${cfg.skip}`);
        guideSubtitle.textContent = `${fmtQuiltBox()} · ${cfg.n}-gon (${ruleText}) · ${m.pieceCount} pieces · ${buildResult.actualRings} rings · ${cfg.seamAllowanceIn}" seam allowance`;

        // 1. Yardage Pane
        const usedRows = yardageResult.perFabric.map(slot => `
            <tr>
                <td><div class="yt-fab-cell"><span class="yt-dot" style="background:${slot.color}"></span><span>${slot.name}</span></div></td>
                <td>${slot.pieceCount}</td>
                <td>${slot.finishedAreaIn2.toFixed(1)} in²</td>
                <td>${slot.cutAreaIn2.toFixed(1)} in²</td>
                <td><strong>${slot.recommendedCut}</strong></td>
            </tr>
        `).join('');

        guidePaneYardage.innerHTML = `
            <table class="yardage-table">
                <thead>
                    <tr>
                        <th>Fabric</th>
                        <th>Pieces</th>
                        <th>Finished Area</th>
                        <th>Cut Area (+SA)</th>
                        <th>Buy / Cut (42" WOF)</th>
                    </tr>
                </thead>
                <tbody>${usedRows}</tbody>
            </table>
            <div class="supplies-grid">
                <div class="supply-card">
                    <h4>Batting</h4>
                    <p>${yardageResult.batting.label}</p>
                </div>
                <div class="supply-card">
                    <h4>Backing Fabric</h4>
                    <p><strong>${yardageResult.backing.recommendedCut}</strong> — ${yardageResult.backing.note}</p>
                </div>
                <div class="supply-card">
                    <h4>Binding (${yardageResult.binding.stripWidthIn}" double-fold)</h4>
                    <p><strong>${yardageResult.binding.recommendedCut}</strong> (${yardageResult.binding.stripCount} WOF strips)</p>
                </div>
            </div>
        `;

        // 2. Sewing Instructions Pane
        const symNote = m.symmetry.symmetric
            ? `<li><strong>${m.symmetry.fold}-Fold Rotational Symmetry Detected:</strong> Every wedge around the circle uses identical templates! You can batch-cut and stack-piece <strong>${m.symmetry.fold} copies</strong> of each ring wedge before joining the circle.</li>`
            : `<li><strong>Asymmetric / Sculpted Geometry:</strong> Because vertices are customized, piece IDs are uniquely indexed (<code>R1-1a</code> … <code>R${buildResult.actualRings}-${cfg.n}b</code>). Follow the piece numbers in clockwise wedge order.</li>`;

        const clipNote = m.clippedCount > 0
            ? `<li><strong>Border Trimming:</strong> ${m.clippedCount} outer pieces are clipped flush at the ${fmtQuiltBox()} frame. Leave an extra 1/2" rough margin on border FPP pieces and square the quilt top up with a long acrylic ruler before binding.</li>`
            : '';

        const ringSteps = [];
        for (let r = 1; r <= buildResult.actualRings; r++) {
            const rCount = buildResult.pieces.filter(p => p.ringNum === r).length;
            ringSteps.push(`<li><strong>Ring ${r} (${rCount} pieces):</strong> Foundation-piece wedges <code>R${r}-1</code> through <code>R${r}-${cfg.n}</code> in sequential order (<code>a</code> then <code>b</code>). Press seams ${r % 2 === 1 ? 'clockwise' : 'counter-clockwise'} so neighboring rings nest cleanly.</li>`);
        }

        guidePaneInstructions.innerHTML = `
            <div class="instr-list">
                <div class="instr-step">
                    <h4>Step 1 — Print &amp; Verify 1:1 Scale Templates</h4>
                    <ul>
                        <li>Switch to <strong>Printable Templates</strong> and print at <strong>100% / Actual Size</strong> (never "Fit to Page").</li>
                        <li>Measure the <strong>1" × 1" Scale Check Square</strong> on Page 1 with a quilting ruler before cutting fabric.</li>
                        <li>Keep <strong>Mirror for FPP</strong> checked if Foundation Paper Piecing on tracing/vellum or newsprint paper.</li>
                    </ul>
                </div>
                <div class="instr-step">
                    <h4>Step 2 — Prep &amp; Label Your Fabrics</h4>
                    <ul>
                        <li>Cut rough oversized strips or triangles at least <strong>${(cfg.seamAllowanceIn * 2).toFixed(2)}" larger</strong> on all sides than each printed FPP section, keeping fabrics sorted to match your fabric key.</li>
                        ${symNote}
                    </ul>
                </div>
                <div class="instr-step">
                    <h4>Step 3 — Center-Outward Ring Assembly (C0 → Ring ${buildResult.actualRings})</h4>
                    <ul>
                        <li><strong>Start with Center Medallion (C0):</strong> ${cfg.includeCenter ? 'Baste or attach C0 as your central anchor, or assemble Ring 1 strips first and inset C0 cleanly.' : 'Join Ring 1 wedges cleanly around the central collapse point.'}</li>
                        ${ringSteps.join('')}
                    </ul>
                </div>
                <div class="instr-step">
                    <h4>Step 4 — Press, Square Up, Quilt &amp; Bind</h4>
                    <ul>
                        <li>Remove paper foundations carefully from the back, using a short stitch length (1.5 mm) so seams stay locked.</li>
                        ${clipNote}
                        <li>Sandwich with your <strong>${yardageResult.batting.wIn}" × ${yardageResult.batting.hIn}"</strong> batting and backing, quilt as desired, and finish with <strong>${yardageResult.binding.stripCount} strips</strong> (${yardageResult.binding.stripWidthIn}" wide) for double-fold binding.</li>
                    </ul>
                </div>
            </div>
        `;

        // 3. Printable Templates Pane
        if (tplMode === 'keymap') {
            cachedTemplatesSVGs = [Geo.generateKeyMapSVG(buildResult.pieces, fabrics, cfg.quiltW, cfg.quiltH, cfg.unit)];
        } else {
            cachedTemplatesSVGs = Geo.generateTiledTemplatesSVG(buildResult.pieces, fabrics, {
                paperSize: tplPaper,
                seamAllowanceIn: cfg.seamAllowanceIn,
                mirrorForFPP: tplMirror,
                unit: cfg.unit,
                mode: tplMode,
            });
        }

        tplPreviewPages.innerHTML = '';
        const previewLimit = 12;
        cachedTemplatesSVGs.slice(0, previewLimit).forEach((svgMarkup) => {
            const frame = document.createElement('div');
            frame.className = 'tpl-page-frame';
            frame.innerHTML = svgMarkup;
            tplPreviewPages.appendChild(frame);
        });
        if (cachedTemplatesSVGs.length > previewLimit) {
            const note = document.createElement('p');
            note.className = 'label-hint';
            note.textContent = `Showing first ${previewLimit} of ${cachedTemplatesSVGs.length} pages in preview — all ${cachedTemplatesSVGs.length} pages are included when you click Print 1:1 Pattern.`;
            tplPreviewPages.appendChild(note);
        }
    }

    function openGuideModal(tabName) {
        if (tabName) activeGuideTab = tabName;
        renderGuideContents();
        document.querySelectorAll('[data-guide-tab]').forEach(btn => {
            const on = btn.dataset.guideTab === activeGuideTab;
            btn.classList.toggle('active', on);
            btn.setAttribute('aria-selected', String(on));
        });
        guidePaneYardage.hidden = activeGuideTab !== 'yardage';
        guidePaneInstructions.hidden = activeGuideTab !== 'instructions';
        guidePaneTemplates.hidden = activeGuideTab !== 'templates';
        if (window.PoincareUI) window.PoincareUI.openModal('guide-modal');
    }

    document.querySelectorAll('[data-guide-tab]').forEach(btn => {
        btn.addEventListener('click', () => openGuideModal(btn.dataset.guideTab));
    });

    tplModeSelect.addEventListener('change', () => {
        tplMode = tplModeSelect.value;
        renderGuideContents();
    });
    tplPaperSelect.addEventListener('change', () => {
        tplPaper = tplPaperSelect.value;
        renderGuideContents();
    });
    tplMirrorBtn.addEventListener('click', () => {
        tplMirror = !tplMirror;
        syncToggle(tplMirrorBtn, tplMirror);
        renderGuideContents();
    });

    tplDownloadBtn.addEventListener('click', () => {
        renderGuideContents();
        if (cachedTemplatesSVGs.length > 0) {
            downloadTextFile(`pentagram-quilt-${tplMode}-page1.svg`, cachedTemplatesSVGs[0], 'image/svg+xml');
        }
    });

    downloadSvgBtn.addEventListener('click', () => {
        if (!buildResult) return;
        const svg = Geo.generateKeyMapSVG(buildResult.pieces, fabrics, cfg.quiltW, cfg.quiltH, cfg.unit);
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

    guidePrintBtn.addEventListener('click', () => {
        renderGuideContents();
        const guideHtml = `
            <div class="print-page print-page-guide">
                <h1>Pentagram Quilt Pattern Guide (${fmtQuiltBox()})</h1>
                <p>${guideSubtitle.textContent}</p>
                <h2>Yardage &amp; Supplies</h2>
                ${guidePaneYardage.innerHTML}
                <h2 style="margin-top:16px">Assembly Instructions</h2>
                ${guidePaneInstructions.innerHTML}
            </div>
        `;
        const tplPages = cachedTemplatesSVGs.map(svg => `<div class="print-page">${svg}</div>`).join('');
        printSheet.innerHTML = guideHtml + tplPages;
        window.print();
    });

    openGuideBtn.addEventListener('click', () => openGuideModal('yardage'));
    guidePill.addEventListener('click', () => openGuideModal('yardage'));
    guideHdrBtn.addEventListener('click', () => openGuideModal('templates'));

    // ─── Quilt Gallery Presets ───────────────────────────────
    const GALLERY_CATEGORIES = [
        { id: 'all', label: 'All' },
        { id: 'zoo', label: 'Pentagram Zoo Quilts' },
        { id: 'classic', label: 'Classic Medallions' },
        { id: 'modern', label: 'Modern Throws' },
    ];

    const GALLERY_PRESETS = [
        {
            id: 'quilt-blue-harmony',
            title: 'Blue Harmony Art Quilt',
            cat: 'zoo',
            badge: '48"×48" · Δ₁₇',
            tags: ['55-gon', 'Bird Map', 'Art Quilt'],
            desc: 'Schwartz\'s "Blue Harmony" 55-gon bird map tailored as an heirloom 48" foundation-pieced statement quilt.',
            config: {
                mapType: 'bird', n: 55, birdK: 17, requestedRings: 10, minPieceIn: 0.35,
                cropMult: 1.55,
                quiltW: 48, quiltH: 48, seamAllowanceIn: 0.25, bindingWidthIn: 0.5,
                packKey: 'blueHarmony', patternMode: 'harmony',
                unitPoly: Geo.makeCertifiedBird(55, 17, (j, a) => ({
                    dr: 0.34 * Math.sin(3 * a + 0.4) + 0.24 * Math.cos(4 * a - 0.5) + 0.16 * Math.sin(2 * a + 1.0),
                    da: 0.03 * Math.sin(3 * a),
                }), 0.34, -0.22),
            },
        },
        {
            id: 'quilt-emerald-throw',
            title: 'Emerald Spiral Throw',
            cat: 'zoo',
            badge: '50"×60" · Δ₅',
            tags: ['16-gon', 'Throw Quilt', 'Botanical'],
            desc: 'Sweeping off-center 16-gon 5-bird throw quilt in rich pine, meadow green, chartreuse, and linen.',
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
            title: 'Solaris Starburst Lap Quilt',
            cat: 'zoo',
            badge: '48"×48" · Δ₅',
            tags: ['16-gon', 'Batiks', 'Warm Spiral'],
            desc: 'Fiery crimson, tangerine, and saffron batiks spiraling around an asymmetric 16-gon 5-bird.',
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
            title: 'Amethyst 24-gon Medallion',
            cat: 'zoo',
            badge: '48"×48" · Δ₇',
            tags: ['24-gon', 'Linen', 'Rings'],
            desc: 'Plum, rose clay, and oatmeal linen rings woven into a 24-sided bird map medallion.',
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
            title: 'Flapping 4-Bird Modern',
            cat: 'zoo',
            badge: '48"×48" · Δ₄',
            tags: ['13-gon', 'Nordic', 'Bold'],
            desc: 'Dramatic spiky 13-gon 4-bird block with wide sewable wedges in Nordic flannel contrast.',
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
            title: 'Golden Pentagram Medallion',
            cat: 'classic',
            badge: '48"×48" · Δ₁',
            tags: ['5-Fold Symmetric', 'Beginner-Friendly'],
            desc: 'Classical 5-gon Schwartz map: 5-fold rotational symmetry means only 1 wedge template repeats around the circle!',
            config: {
                mapType: 'pentagram', n: 5, skip: 2, requestedRings: 6, minPieceIn: 1.0,
                quiltW: 48, quiltH: 48, seamAllowanceIn: 0.25, bindingWidthIn: 0.5,
                packKey: 'japaneseIndigo', patternMode: 'rings', shape: 'regular',
            },
        },
        {
            id: 'quilt-dodecagon-star',
            title: 'Dodecagon Mariner\'s Star',
            cat: 'classic',
            badge: '60"×60" · skip 5',
            tags: ['12-Fold Symmetric', 'King/Large'],
            desc: '12-gon deep-skip star center surrounded by nested compass points in indigo and persimmon.',
            config: {
                mapType: 'pentagram', n: 12, skip: 5, requestedRings: 5, minPieceIn: 0.9,
                quiltW: 60, quiltH: 60, seamAllowanceIn: 0.25, bindingWidthIn: 0.5,
                packKey: 'japaneseIndigo', patternMode: 'pinwheel', shape: 'regular',
            },
        },
        {
            id: 'quilt-2bird-cushion',
            title: '2-Bird Heptagon Cushion',
            cat: 'classic',
            badge: '24"×24" · Δ₂',
            tags: ['Mini Quilt', 'Large Pieces'],
            desc: 'Quick weekend pillow-top project with generous bold facets from a non-convex 7-gon 2-bird.',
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
            id: 'quilt-skew-0214-wall',
            title: 'Skew Octagon (0214) Hanging',
            cat: 'modern',
            badge: '36"×36" · (0214)',
            tags: ['Skew Map', 'Modern', '8-gon'],
            desc: 'Bove–Schwartz skew diagonals collapse into an elongated diamond core framed in Hiroshige solids.',
            config: {
                mapType: 'skew0214', n: 8, requestedRings: 5, minPieceIn: 0.85,
                quiltW: 36, quiltH: 36, seamAllowanceIn: 0.25, bindingWidthIn: 0.5,
                packKey: 'hiroshigePrints', patternMode: 'checker',
                unitPoly: [
                    { x: -0.78, y: -0.52 }, { x: -0.05, y: -1.02 }, { x: 0.68, y: -0.66 }, { x: 0.98, y: -0.04 },
                    { x: 0.66, y: 0.70 }, { x: -0.04, y: 1.02 }, { x: -0.55, y: 0.86 }, { x: -1.02, y: -0.12 },
                ],
            },
        },
        {
            id: 'quilt-heptagon-throw',
            title: 'Venetian Heptagon Throw',
            cat: 'modern',
            badge: '50"×60" · Δ₁',
            tags: ['Asymmetric', 'Tiepolo Warm'],
            desc: 'Sweeping asymmetric 7-gon cropped asymmetrically across a rectangular modern couch throw.',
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
        const pack = FABRIC_PACKS[c.packKey || 'blueHarmony'];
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
            fabricCount: pack.fabrics.length,
        });

        const s = Math.min((w - 22) / c.quiltW, (h - 20) / c.quiltH);
        tCtx.save();
        tCtx.translate(w * 0.5, h * 0.5);
        tCtx.scale(s, s);
        tCtx.fillStyle = '#141d31';
        tCtx.fillRect(-c.quiltW * 0.5, -c.quiltH * 0.5, c.quiltW, c.quiltH);

        for (const p of res.pieces) {
            const pts = p.finishedPts;
            if (pts.length < 3) continue;
            tCtx.beginPath();
            tCtx.moveTo(pts[0].x, pts[0].y);
            for (let i = 1; i < pts.length; i++) tCtx.lineTo(pts[i].x, pts[i].y);
            tCtx.closePath();
            tCtx.fillStyle = pack.fabrics[p.fabricIdx % pack.fabrics.length].color;
            tCtx.fill();
            tCtx.strokeStyle = 'rgba(5,8,16,0.5)';
            tCtx.lineWidth = 0.75 / s;
            tCtx.stroke();
        }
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

        if (e.key === 'g' || e.key === 'G') openGallery();
        else if (e.key === 'p' || e.key === 'P') openGuideModal('yardage');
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

    buildPaletteGridUI();
    restoreSavedUploads();
    loadPreset(GALLERY_PRESETS[2], { closeModal: false });
    resize();
})();
