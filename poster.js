/* Poster Designer - Phase 3: the editor.  No Firebase, no network: projects live in this browser's IndexedDB.
   Sections: A) helpers + storage + drawing  B) editor engine  C) screens (projects list, workspace, panels)  D) mount.
   All sizes are stored in MILLIMETRES so a poster keeps its real physical size for printing and PDF (later phases). */
(function () {
    'use strict';
    if (window.PosterDesigner && window.PosterDesigner.phase >= 3) return;
    const VERSION = '0.3.0-phase3';
    const PT = 25.4 / 72;                      // 1 pt in mm
    const PX = 25.4 / 96;                      // 1 css px at 100% zoom, in mm
    const RULER = 22;                          // ruler strip thickness (css px)
    const SIZES = { A0: [841, 1189], A1: [594, 841], A2: [420, 594], A3: [297, 420], A4: [210, 297], A5: [148, 210] };
    const FONTS = ['Arial', 'Helvetica', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Georgia', 'Times New Roman', 'Courier New', 'Impact', 'Comic Sans MS', 'Segoe UI', 'sans-serif', 'serif'];
    const MAX_WORK = 4096;                     // longest side of the working copy of a photo (the original file is kept as it is)
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const num = (v, d) => { const n = parseFloat(v); return isFinite(n) ? n : (d || 0); };
    const uid = (p) => (p || 'o') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const rad = (d) => d * Math.PI / 180;
    const round1 = (v) => Math.round(v * 10) / 10;

    // ---------------------------------------------------------------- A1) storage (IndexedDB)
    function Store(name) {
        let dbp = null;
        function db() {
            if (dbp) return dbp;
            dbp = new Promise((res, rej) => {
                if (!('indexedDB' in window)) { rej(new Error('IndexedDB not available')); return; }
                const r = indexedDB.open(name, 1);
                r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('projects')) d.createObjectStore('projects', { keyPath: 'id' }); if (!d.objectStoreNames.contains('images')) d.createObjectStore('images', { keyPath: 'id' }); };
                r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('IndexedDB blocked'));
            });
            dbp.catch(() => { dbp = null; });
            return dbp;
        }
        const tx = (store, mode, fn) => db().then((d) => new Promise((res, rej) => { const t = d.transaction(store, mode); let out; const rq = fn(t.objectStore(store)); if (rq) rq.onsuccess = () => { out = rq.result; }; t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }));
        return { name, put: (s, v) => tx(s, 'readwrite', (x) => x.put(v)), get: (s, k) => tx(s, 'readonly', (x) => x.get(k)), all: (s) => tx(s, 'readonly', (x) => x.getAll()), del: (s, k) => tx(s, 'readwrite', (x) => x.delete(k)) };
    }

    // ---------------------------------------------------------------- A2) images
    async function toBitmap(blob) {                                    // -> { bmp, w, h } working copy (longest side <= MAX_WORK)
        let src = null, w = 0, h = 0;
        try { src = await createImageBitmap(blob); w = src.width; h = src.height; }
        catch (e) {
            src = await new Promise((res, rej) => { const u = URL.createObjectURL(blob); const im = new Image(); im.onload = () => { res(im); setTimeout(() => URL.revokeObjectURL(u), 3000); }; im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('This image could not be read')); }; im.src = u; });
            w = src.naturalWidth; h = src.naturalHeight;
        }
        const origW = w, origH = h;
        if (Math.max(w, h) > MAX_WORK) {
            const k = MAX_WORK / Math.max(w, h), cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
            const c = document.createElement('canvas'); c.width = cw; c.height = ch; c.getContext('2d').drawImage(src, 0, 0, cw, ch);
            if (src.close) src.close(); src = c; w = cw; h = ch;
        }
        return { bmp: src, w, h, origW, origH };
    }
    const filterCache = new Map();                                      // fallback pixel filter (browsers without ctx.filter)
    function adjusted(rec, b, c, key) {
        const k = key + '|' + b + '|' + c; if (filterCache.has(k)) return filterCache.get(k);
        const cv = document.createElement('canvas'); const sc = Math.min(1, 1600 / Math.max(rec.w, rec.h)); cv.width = Math.max(1, Math.round(rec.w * sc)); cv.height = Math.max(1, Math.round(rec.h * sc));
        const x = cv.getContext('2d'); x.drawImage(rec.bmp, 0, 0, cv.width, cv.height);
        const d = x.getImageData(0, 0, cv.width, cv.height), p = d.data, br = 1 + b / 100, ct = 1 + c / 100;
        for (let i = 0; i < p.length; i += 4) for (let j = 0; j < 3; j++) { let v = p[i + j] * br; v = (v - 127.5) * ct + 127.5; p[i + j] = v < 0 ? 0 : v > 255 ? 255 : v; }
        x.putImageData(d, 0, 0); if (filterCache.size > 24) filterCache.delete(filterCache.keys().next().value); filterCache.set(k, cv); return cv;
    }
    const hasCtxFilter = () => !window.__pdNoFilter && ('filter' in CanvasRenderingContext2D.prototype);

    // ---------------------------------------------------------------- A3) text layout
    const mctx = document.createElement('canvas').getContext('2d');
    const K = 20;                                                       // measure at 20x for precise widths
    const fontStr = (o, k) => (o.italic ? 'italic ' : '') + (o.bold ? 'bold ' : '') + (o.fontSize * (k || 1)) + 'px ' + (/\s/.test(o.fontFamily) && !/["']/.test(o.fontFamily) ? '"' + o.fontFamily + '"' : o.fontFamily);
    function layoutText(o) {
        mctx.font = fontStr(o, K);
        const mw = (t) => mctx.measureText(t).width / K;
        const pad = o.pad == null ? 1 : o.pad, lh = o.fontSize * (o.lineHeight || 1.2);
        const paras = String(o.text == null ? '' : o.text).split('\n'), lines = [];
        const maxW = o.autoW ? Infinity : Math.max(2, o.w - 2 * pad);
        paras.forEach((para) => {
            if (para === '') { lines.push({ t: '', w: 0 }); return; }
            const words = para.split(/(\s+)/); let cur = '';
            words.forEach((wd) => {
                const tryT = cur + wd;
                if (mw(tryT.replace(/\s+$/, '')) <= maxW || cur === '') {
                    if (mw(wd) > maxW && cur === '') {                 // one very long word: break by characters
                        let part = ''; for (const ch of wd) { if (mw(part + ch) > maxW && part) { lines.push({ t: part, w: mw(part) }); part = ch; } else part += ch; } cur = part;
                    } else cur = tryT;
                } else { lines.push({ t: cur.replace(/\s+$/, ''), w: mw(cur.replace(/\s+$/, '')) }); cur = wd.replace(/^\s+/, ''); }
            });
            lines.push({ t: cur.replace(/\s+$/, ''), w: mw(cur.replace(/\s+$/, '')) });
        });
        const widest = lines.reduce((m, l) => Math.max(m, l.w), 0);
        return { lines, lh, pad, widest, h: lines.length * lh + 2 * pad };
    }
    function fitText(o) {                                               // keeps the box in step with its text
        const L = layoutText(o);
        if (o.autoW) o.w = Math.max(4, L.widest + 2 * L.pad);
        o.h = L.h; return L;
    }

    // ---------------------------------------------------------------- A4) drawing one object (local mm coordinates, origin = centre)
    function pathRound(ctx, w, h, r) {
        r = clamp(r || 0, 0, Math.min(w, h) / 2); const x = -w / 2, y = -h / 2;
        ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r); ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
        ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r); ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
    }
    function drawLocal(ctx, o, pxPerMm, bitmaps) {
        ctx.globalAlpha = clamp(o.opacity == null ? 1 : o.opacity, 0, 1);
        if (o.type === 'text') {
            const L = layoutText(o), w = o.w, h = o.h;
            if (o.bg) { ctx.fillStyle = o.bgColor || '#ffffff'; ctx.fillRect(-w / 2, -h / 2, w, h); }
            ctx.font = fontStr(o); ctx.textBaseline = 'top'; ctx.lineJoin = 'round';
            if (o.shadow) { ctx.shadowColor = o.shadowColor || '#000000'; ctx.shadowBlur = (o.shadowBlur || 0) * pxPerMm; ctx.shadowOffsetX = (o.shadowX || 0) * pxPerMm; ctx.shadowOffsetY = (o.shadowY || 0) * pxPerMm; }
            const ax = o.align === 'center' ? 0 : o.align === 'right' ? w / 2 - L.pad : -w / 2 + L.pad;
            ctx.textAlign = o.align === 'center' ? 'center' : o.align === 'right' ? 'right' : 'left';
            L.lines.forEach((ln, i) => {
                const y = -h / 2 + L.pad + i * L.lh + (L.lh - o.fontSize) / 2;
                if (o.stroke && o.strokeW > 0) { ctx.lineWidth = o.strokeW * 2; ctx.strokeStyle = o.strokeColor || '#000000'; ctx.strokeText(ln.t, ax, y); }
                ctx.fillStyle = o.color || '#000000'; ctx.fillText(ln.t, ax, y);
                if (o.underline && ln.t) {
                    const x0 = o.align === 'center' ? ax - ln.w / 2 : o.align === 'right' ? ax - ln.w : ax;
                    ctx.save(); ctx.shadowColor = 'transparent'; ctx.fillStyle = o.color || '#000000'; ctx.fillRect(x0, y + o.fontSize * 1.03, ln.w, Math.max(0.2, o.fontSize / 16)); ctx.restore();
                }
            });
        } else if (o.type === 'image') {
            const rec = bitmaps[o.imgId];
            if (!rec) { ctx.fillStyle = '#e5e7eb'; ctx.fillRect(-o.w / 2, -o.h / 2, o.w, o.h); ctx.strokeStyle = '#9ca3af'; ctx.lineWidth = Math.max(0.3, 2 / pxPerMm); ctx.strokeRect(-o.w / 2, -o.h / 2, o.w, o.h); ctx.beginPath(); ctx.moveTo(-o.w / 2, -o.h / 2); ctx.lineTo(o.w / 2, o.h / 2); ctx.moveTo(o.w / 2, -o.h / 2); ctx.lineTo(-o.w / 2, o.h / 2); ctx.stroke(); return; }
            const cl = o.cropL || 0, ct = o.cropT || 0, cr = o.cropR || 0, cb = o.cropB || 0;
            let src = rec.bmp; const sx = rec.w * cl, sy = rec.h * ct, sw = Math.max(1, rec.w * (1 - cl - cr)), sh = Math.max(1, rec.h * (1 - ct - cb));
            const b = o.brightness || 0, c = o.contrast || 0;
            if ((b || c) && hasCtxFilter()) ctx.filter = 'brightness(' + (1 + b / 100) + ') contrast(' + (1 + c / 100) + ')';
            else if (b || c) src = adjusted(rec, b, c, o.imgId);
            const k = src === rec.bmp ? 1 : src.width / rec.w;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(src, sx * k, sy * k, sw * k, sh * k, -o.w / 2, -o.h / 2, o.w, o.h);
            ctx.filter = 'none';
        } else {
            const w = o.w, h = o.h;
            if (o.type === 'line') {
                ctx.strokeStyle = o.stroke || '#000000'; ctx.lineWidth = Math.max(0.1, o.strokeW || 1); ctx.lineCap = 'round';
                ctx.setLineDash(o.dash ? [(o.strokeW || 1) * 3, (o.strokeW || 1) * 2.2] : []); ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); ctx.stroke(); ctx.setLineDash([]); return;
            }
            if (o.type === 'rect') pathRound(ctx, w, h, o.radius || 0);
            else if (o.type === 'ellipse') { ctx.beginPath(); ctx.ellipse(0, 0, Math.max(0.01, w / 2), Math.max(0.01, h / 2), 0, 0, Math.PI * 2); }
            else if (o.type === 'triangle') { ctx.beginPath(); ctx.moveTo(0, -h / 2); ctx.lineTo(w / 2, h / 2); ctx.lineTo(-w / 2, h / 2); ctx.closePath(); }
            if (o.fillOn !== false) { ctx.fillStyle = o.fill || '#2563eb'; ctx.fill(); }
            if (o.strokeOn && (o.strokeW || 0) > 0) { ctx.strokeStyle = o.stroke || '#000000'; ctx.lineWidth = o.strokeW; ctx.lineJoin = 'round'; ctx.setLineDash(o.dash ? [o.strokeW * 3, o.strokeW * 2.2] : []); ctx.stroke(); ctx.setLineDash([]); }
        }
    }
    // paints the whole page into ctx at "pxPerMm" with the page's top-left at (ox,oy) (also used by later phases for export)
    function paintPage(ctx, doc, bitmaps, pxPerMm, ox, oy) {
        ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, doc.w * pxPerMm, doc.h * pxPerMm); ctx.clip();
        ctx.fillStyle = doc.bg || '#ffffff'; ctx.fillRect(ox, oy, doc.w * pxPerMm, doc.h * pxPerMm);
        doc.objects.forEach((o) => {
            if (o.visible === false) return;
            ctx.save(); ctx.translate(ox + o.cx * pxPerMm, oy + o.cy * pxPerMm); ctx.rotate(rad(o.rot || 0)); ctx.scale(pxPerMm, pxPerMm);
            try { drawLocal(ctx, o, pxPerMm, bitmaps); } catch (e) { console.warn('poster: object not drawn', e); }
            ctx.restore();
        });
        ctx.restore();
    }

    // ---------------------------------------------------------------- B) the editor engine (one canvas, objects, selection, zoom, history)
    function createEditor(canvas, cb) {
        const ctx = canvas.getContext('2d');
        const E = { doc: { id: '', name: '', w: 210, h: 297, bg: '#ffffff', objects: [] }, bitmaps: {}, view: { s: 1, ox: RULER + 24, oy: RULER + 24 }, sel: null, tool: 'select', gridOn: false, gridMm: 10, snap: false, rulers: true, cw: 600, ch: 400, userZoomed: false };
        let dpr = 1, raf = 0, hist = [], hi = -1, drag = null;
        const ptrs = new Map();
        const notify = (k) => { try { if (cb && cb.change) cb.change(k); } catch (e) { console.warn(e); } };
        const get = (id) => E.doc.objects.find((o) => o.id === id) || null;
        E.get = get; E.selected = () => (E.sel ? get(E.sel) : null);

        // ---- coordinates
        E.toPage = (px, py) => ({ x: (px - E.view.ox) / E.view.s, y: (py - E.view.oy) / E.view.s });
        E.toScreen = (mx, my) => ({ x: E.view.ox + mx * E.view.s, y: E.view.oy + my * E.view.s });
        const local2screen = (o, lx, ly) => { const c = Math.cos(rad(o.rot || 0)), s = Math.sin(rad(o.rot || 0)); return { x: E.view.ox + (o.cx + lx * c - ly * s) * E.view.s, y: E.view.oy + (o.cy + lx * s + ly * c) * E.view.s }; };
        const screen2local = (o, px, py) => { const m = E.toPage(px, py), dx = m.x - o.cx, dy = m.y - o.cy, c = Math.cos(rad(o.rot || 0)), s = Math.sin(rad(o.rot || 0)); return { x: dx * c + dy * s, y: -dx * s + dy * c }; };
        const aabb = (o) => { const c = Math.abs(Math.cos(rad(o.rot || 0))), s = Math.abs(Math.sin(rad(o.rot || 0))); const hw = (o.w * c + o.h * s) / 2, hh = (o.w * s + o.h * c) / 2; return { l: o.cx - hw, r: o.cx + hw, t: o.cy - hh, b: o.cy + hh, hw, hh }; };
        E.aabb = aabb;
        E.percent = () => Math.round(E.view.s / (96 / 25.4) * 100);

        // ---- sizing / drawing
        E.resize = () => {
            const r = canvas.getBoundingClientRect(); dpr = window.devicePixelRatio || 1;
            E.cw = Math.max(100, r.width); E.ch = Math.max(100, r.height);
            canvas.width = Math.round(E.cw * dpr); canvas.height = Math.round(E.ch * dpr);
            if (!E.userZoomed) E.fit(true); else E.draw();
        };
        E.fit = (silent) => {
            const pad = 28, aw = E.cw - RULER - 2 * pad, ah = E.ch - RULER - 2 * pad;
            E.view.s = clamp(Math.min(aw / E.doc.w, ah / E.doc.h), 0.02, 40);
            E.view.ox = RULER + (E.cw - RULER - E.doc.w * E.view.s) / 2; E.view.oy = RULER + (E.ch - RULER - E.doc.h * E.view.s) / 2;
            if (!silent) E.userZoomed = false; E.draw(); notify('view');
        };
        E.zoomTo = (s, ax, ay) => {
            s = clamp(s, 0.05, 40); if (ax == null) { ax = RULER + (E.cw - RULER) / 2; ay = RULER + (E.ch - RULER) / 2; }
            const m = E.toPage(ax, ay); E.view.s = s; E.view.ox = ax - m.x * s; E.view.oy = ay - m.y * s; E.userZoomed = true; E.draw(); notify('view');
        };
        E.zoomBy = (f, ax, ay) => E.zoomTo(E.view.s * f, ax, ay);
        E.setActualSize = () => E.zoomTo(96 / 25.4);
        E.draw = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; paint(); }); };
        E.drawNow = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } paint(); };
        function stepFor(minPx) { const L = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000]; for (const v of L) if (v * E.view.s >= minPx) return v; return 5000; }
        function paint() {
            const { s, ox, oy } = E.view, W = E.doc.w, H = E.doc.h;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, E.cw, E.ch); ctx.fillStyle = '#dfe5f0'; ctx.fillRect(0, 0, E.cw, E.ch);
            ctx.save(); ctx.shadowColor = 'rgba(15,26,58,.28)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 3; ctx.fillStyle = '#ffffff'; ctx.fillRect(ox, oy, W * s, H * s); ctx.restore();
            paintPage(ctx, E.doc, E.bitmaps, s, ox, oy);
            if (E.gridOn) {                                             // grid, inside the page
                let g = E.gridMm; while (g * s < 5) g *= 5;
                ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, W * s, H * s); ctx.clip(); ctx.lineWidth = 1;
                for (let i = 0, x = 0; x <= W + 0.001; i++, x = i * g) { ctx.strokeStyle = (i % 5 === 0) ? 'rgba(37,99,235,.30)' : 'rgba(37,99,235,.14)'; ctx.beginPath(); const px = Math.round(ox + x * s) + 0.5; ctx.moveTo(px, oy); ctx.lineTo(px, oy + H * s); ctx.stroke(); }
                for (let j = 0, y = 0; y <= H + 0.001; j++, y = j * g) { ctx.strokeStyle = (j % 5 === 0) ? 'rgba(37,99,235,.30)' : 'rgba(37,99,235,.14)'; ctx.beginPath(); const py = Math.round(oy + y * s) + 0.5; ctx.moveTo(ox, py); ctx.lineTo(ox + W * s, py); ctx.stroke(); }
                ctx.restore();
            }
            const o = E.selected(); if (o) overlay(o);
            if (E.rulers) rulers();
        }
        function handles(o) {                                           // [{id,dx,dy}]
            if (o.type === 'line') return [{ id: 'l', dx: -1, dy: 0 }, { id: 'r', dx: 1, dy: 0 }];
            if (o.type === 'text') return [{ id: 'l', dx: -1, dy: 0 }, { id: 'r', dx: 1, dy: 0 }, { id: 'tl', dx: -1, dy: -1 }, { id: 'tr', dx: 1, dy: -1 }, { id: 'bl', dx: -1, dy: 1 }, { id: 'br', dx: 1, dy: 1 }];
            return [{ id: 'tl', dx: -1, dy: -1 }, { id: 't', dx: 0, dy: -1 }, { id: 'tr', dx: 1, dy: -1 }, { id: 'r', dx: 1, dy: 0 }, { id: 'br', dx: 1, dy: 1 }, { id: 'b', dx: 0, dy: 1 }, { id: 'bl', dx: -1, dy: 1 }, { id: 'l', dx: -1, dy: 0 }];
        }
        function handlePos(o, h) { return local2screen(o, h.dx * o.w / 2, h.dy * o.h / 2); }
        const rotPos = (o) => local2screen(o, 0, -o.h / 2 - 28 / E.view.s);
        function overlay(o) {
            const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map((q) => local2screen(o, q[0] * o.w / 2, q[1] * o.h / 2));
            ctx.save(); ctx.lineWidth = 1.5; ctx.strokeStyle = o.locked ? '#94a3b8' : '#2563eb'; ctx.beginPath(); ctx.moveTo(c[0].x, c[0].y); for (let i = 1; i < 4; i++) ctx.lineTo(c[i].x, c[i].y); ctx.closePath(); ctx.stroke();
            if (!o.locked) {
                const top = local2screen(o, 0, -o.h / 2), rp = rotPos(o);
                ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(rp.x, rp.y); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(rp.x, rp.y, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                handles(o).forEach((h) => { const p = handlePos(o, h); ctx.fillStyle = '#fff'; ctx.fillRect(p.x - 5, p.y - 5, 10, 10); ctx.strokeRect(p.x - 5, p.y - 5, 10, 10); });
            }
            ctx.restore();
        }
        function rulers() {
            const { s, ox, oy } = E.view, W = E.cw, H = E.ch;
            ctx.save(); ctx.fillStyle = '#f1f4fa'; ctx.fillRect(0, 0, W, RULER); ctx.fillRect(0, 0, RULER, H); ctx.strokeStyle = '#c4cde0'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(0, RULER - 0.5); ctx.lineTo(W, RULER - 0.5); ctx.moveTo(RULER - 0.5, 0); ctx.lineTo(RULER - 0.5, H); ctx.stroke();
            const minor = stepFor(7), major = (() => { const L = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000]; for (const v of L) if (v >= minor && v * s >= 56) return v; return 5000; })();
            ctx.fillStyle = '#475569'; ctx.strokeStyle = '#64748b'; ctx.font = '10px system-ui,sans-serif'; ctx.textBaseline = 'top';
            const fmt = (mm) => { const cm = mm / 10; return (Math.abs(cm - Math.round(cm)) < 1e-6 ? String(Math.round(cm)) : cm.toFixed(1)); };
            const x0 = Math.floor((RULER - ox) / s / minor) * minor, x1 = (W - ox) / s;
            ctx.save(); ctx.beginPath(); ctx.rect(RULER, 0, W - RULER, RULER); ctx.clip();
            for (let m = x0; m <= x1; m += minor) { const px = Math.round(ox + m * s) + 0.5, isM = Math.abs(m / major - Math.round(m / major)) < 1e-6; ctx.beginPath(); ctx.moveTo(px, RULER); ctx.lineTo(px, RULER - (isM ? 12 : 5)); ctx.stroke(); if (isM) ctx.fillText(fmt(m), px + 2, 2); }
            ctx.restore();
            const y0 = Math.floor((RULER - oy) / s / minor) * minor, y1 = (H - oy) / s;
            ctx.save(); ctx.beginPath(); ctx.rect(0, RULER, RULER, H - RULER); ctx.clip();
            for (let m = y0; m <= y1; m += minor) { const py = Math.round(oy + m * s) + 0.5, isM = Math.abs(m / major - Math.round(m / major)) < 1e-6; ctx.beginPath(); ctx.moveTo(RULER, py); ctx.lineTo(RULER - (isM ? 12 : 5), py); ctx.stroke(); if (isM) { ctx.save(); ctx.translate(2, py + 2); ctx.rotate(-Math.PI / 2); ctx.textBaseline = 'top'; ctx.textAlign = 'right'; ctx.fillText(fmt(m), 0, 0); ctx.restore(); } }
            ctx.restore();
            ctx.fillStyle = '#e2e8f4'; ctx.fillRect(0, 0, RULER, RULER); ctx.fillStyle = '#475569'; ctx.font = 'bold 9px system-ui,sans-serif'; ctx.textBaseline = 'middle'; ctx.fillText('cm', 3, RULER / 2);
            ctx.restore();
        }

        // ---- picking
        function hitTest(px, py) {
            for (let i = E.doc.objects.length - 1; i >= 0; i--) {
                const o = E.doc.objects[i]; if (o.visible === false) continue;
                const l = screen2local(o, px, py), tol = (o.type === 'line' ? Math.max((o.strokeW || 1) / 2, 7 / E.view.s) : 2 / E.view.s);
                if (Math.abs(l.x) <= o.w / 2 + tol && Math.abs(l.y) <= o.h / 2 + tol) return o;
            }
            return null;
        }
        function handleAt(o, px, py) {
            const rp = rotPos(o); if (Math.hypot(px - rp.x, py - rp.y) <= 10) return { kind: 'rot' };
            for (const h of handles(o)) { const p = handlePos(o, h); if (Math.abs(px - p.x) <= 9 && Math.abs(py - p.y) <= 9) return { kind: 'resize', h }; }
            return null;
        }
        const cursorFor = (px, py) => {
            if (E.tool === 'hand') return 'grab'; if (px < RULER || py < RULER) return 'default';
            const o = E.selected(); if (o && !o.locked) { const h = handleAt(o, px, py); if (h) return h.kind === 'rot' ? 'crosshair' : 'nwse-resize'; }
            return hitTest(px, py) ? 'move' : 'default';
        };

        // ---- selection + history
        E.select = (id) => { if (E.sel === id) return; E.sel = id; E.draw(); notify('select'); };
        const snapshot = () => JSON.stringify({ w: E.doc.w, h: E.doc.h, bg: E.doc.bg, objects: E.doc.objects });
        E.commit = () => { const s = snapshot(); if (s === hist[hi]) return false; hist.length = hi + 1; hist.push(s); if (hist.length > 80) hist.shift(); hi = hist.length - 1; notify('history'); notify('dirty'); return true; };
        function applySnap(str) {
            const d = JSON.parse(str); E.doc.w = d.w; E.doc.h = d.h; E.doc.bg = d.bg; E.doc.objects = d.objects;
            E.doc.objects.forEach((o) => { if (o.type === 'text') fitText(o); });
            if (E.sel && !get(E.sel)) E.sel = null; E.draw(); notify('doc'); notify('select'); notify('history'); notify('dirty');
        }
        E.undo = () => { if (hi > 0) { hi--; applySnap(hist[hi]); } };
        E.redo = () => { if (hi < hist.length - 1) { hi++; applySnap(hist[hi]); } };
        E.canUndo = () => hi > 0; E.canRedo = () => hi < hist.length - 1;
        E.load = (doc, bitmaps) => { E.doc = doc; E.bitmaps = bitmaps || {}; E.sel = null; hist = []; hi = -1; E.doc.objects.forEach((o) => { if (o.type === 'text') fitText(o); }); E.commit(); E.userZoomed = false; E.fit(true); notify('doc'); notify('select'); };

        // ---- changing things
        E.mutate = (id, fn, doCommit) => { const o = get(id); if (!o) return; fn(o); if (o.type === 'text') fitText(o); E.draw(); notify('props'); if (doCommit) E.commit(); };
        E.add = (o) => { E.doc.objects.push(o); if (o.type === 'text') fitText(o); E.sel = o.id; E.draw(); E.commit(); notify('doc'); notify('select'); return o; };
        E.remove = (id) => { const i = E.doc.objects.findIndex((o) => o.id === id); if (i < 0) return; E.doc.objects.splice(i, 1); if (E.sel === id) E.sel = null; E.draw(); E.commit(); notify('doc'); notify('select'); };
        E.duplicate = (id) => {
            const o = get(id); if (!o) return null; const c = JSON.parse(JSON.stringify(o)); c.id = uid(); c.name = (o.name || o.type) + ' copy'; const off = Math.max(3, E.doc.w * 0.02); c.cx += off; c.cy += off; c.locked = false;
            E.doc.objects.splice(E.doc.objects.indexOf(o) + 1, 0, c); E.sel = c.id; E.draw(); E.commit(); notify('doc'); notify('select'); return c;
        };
        E.reorder = (id, how) => {
            const a = E.doc.objects, i = a.findIndex((o) => o.id === id); if (i < 0) return; const [o] = a.splice(i, 1);
            const j = how === 'front' ? a.length : how === 'back' ? 0 : how === 'forward' ? Math.min(a.length, i + 1) : Math.max(0, i - 1);
            a.splice(j, 0, o); E.draw(); E.commit(); notify('doc');
        };
        E.align = (id, how) => {
            const o = get(id); if (!o) return; const b = aabb(o), W = E.doc.w, H = E.doc.h;
            if (how === 'left') o.cx = b.hw; else if (how === 'center') o.cx = W / 2; else if (how === 'right') o.cx = W - b.hw;
            else if (how === 'top') o.cy = b.hh; else if (how === 'middle') o.cy = H / 2; else if (how === 'bottom') o.cy = H - b.hh;
            E.draw(); notify('props'); E.commit();
        };
        E.setBackground = (c) => { E.doc.bg = c; E.draw(); notify('props'); };
        // crop that keeps the visible part of the picture where it is (and the picture undistorted)
        E.setCrop = (id, side, pct) => {
            const o = get(id), rec = o && E.bitmaps[o.imgId]; if (!o || o.type !== 'image' || !rec) return;
            const cur = { L: o.cropL || 0, T: o.cropT || 0, R: o.cropR || 0, B: o.cropB || 0 }, nxt = Object.assign({}, cur);
            nxt[side] = clamp(pct / 100, 0, 0.9); if (nxt.L + nxt.R > 0.95) nxt[side] = Math.max(0, 0.95 - (side === 'L' ? nxt.R : side === 'R' ? nxt.L : 0)); if (nxt.T + nxt.B > 0.95) nxt[side] = Math.max(0, 0.95 - (side === 'T' ? nxt.B : side === 'B' ? nxt.T : 0));
            const k = o.w / (rec.w * (1 - cur.L - cur.R)), fw = k * rec.w, fh = k * rec.h;
            const off = (c) => ({ x: (c.L - c.R) / 2 * fw, y: (c.T - c.B) / 2 * fh }), co = off(cur), no = off(nxt);
            const cs = Math.cos(rad(o.rot || 0)), sn = Math.sin(rad(o.rot || 0));
            const fcx = o.cx - (co.x * cs - co.y * sn), fcy = o.cy - (co.x * sn + co.y * cs);
            o.cropL = nxt.L; o.cropT = nxt.T; o.cropR = nxt.R; o.cropB = nxt.B; o.w = fw * (1 - nxt.L - nxt.R); o.h = fh * (1 - nxt.T - nxt.B);
            o.cx = fcx + (no.x * cs - no.y * sn); o.cy = fcy + (no.x * sn + no.y * cs); E.draw(); notify('props');
        };

        // ---- pointer interaction
        const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
        canvas.style.touchAction = 'none';
        function startPinch() {
            const a = [...ptrs.values()]; if (a.length < 2) return;
            drag = { kind: 'pinch', d0: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, s0: E.view.s, c0: { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 }, m0: null };
            drag.m0 = E.toPage(drag.c0.x, drag.c0.y);
        }
        canvas.addEventListener('pointerdown', (e) => {
            const p = pos(e); ptrs.set(e.pointerId, p);
            try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
            if (ptrs.size === 2) { startPinch(); return; }
            if (p.x < RULER || p.y < RULER) { drag = null; return; }
            if (E.tool === 'hand') { drag = { kind: 'pan', p0: p, v0: { ox: E.view.ox, oy: E.view.oy }, moved: false }; return; }
            const sel = E.selected();
            if (sel && !sel.locked && sel.visible !== false) {
                const h = handleAt(sel, p.x, p.y);
                if (h && h.kind === 'rot') { drag = { kind: 'rot', id: sel.id, moved: false }; return; }
                if (h) { drag = { kind: 'resize', id: sel.id, h: h.h, g0: JSON.parse(JSON.stringify(sel)), moved: false }; return; }
            }
            const hit = hitTest(p.x, p.y);
            if (hit) { E.select(hit.id); drag = hit.locked ? { kind: 'none' } : { kind: 'move', id: hit.id, p0: p, c0: { cx: hit.cx, cy: hit.cy }, moved: false }; }
            else { E.select(null); drag = { kind: 'pan', p0: p, v0: { ox: E.view.ox, oy: E.view.oy }, moved: false }; }
        });
        canvas.addEventListener('pointermove', (e) => {
            const p = pos(e); if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, p);
            if (!drag) { canvas.style.cursor = cursorFor(p.x, p.y); return; }
            if (drag.kind === 'pinch') {
                const a = [...ptrs.values()]; if (a.length < 2) return; const d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, c = { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 };
                const s = clamp(drag.s0 * d / drag.d0, 0.05, 40); E.view.s = s; E.view.ox = c.x - drag.m0.x * s; E.view.oy = c.y - drag.m0.y * s; E.userZoomed = true; E.draw(); notify('view'); return;
            }
            if (drag.kind === 'pan') { const dx = p.x - drag.p0.x, dy = p.y - drag.p0.y; if (!drag.moved && Math.hypot(dx, dy) < 3) return; drag.moved = true; E.view.ox = drag.v0.ox + dx; E.view.oy = drag.v0.oy + dy; E.userZoomed = true; E.draw(); canvas.style.cursor = 'grabbing'; return; }
            const o = get(drag.id); if (!o) return;
            if (drag.kind === 'move') {
                const dx = p.x - drag.p0.x, dy = p.y - drag.p0.y; if (!drag.moved && Math.hypot(dx, dy) < 3) return; drag.moved = true;
                let cx = drag.c0.cx + dx / E.view.s, cy = drag.c0.cy + dy / E.view.s;
                if (E.snap) { const g = E.gridMm; cx = Math.round(cx / g) * g; cy = Math.round(cy / g) * g; if (Math.abs(cx - E.doc.w / 2) < 1) cx = E.doc.w / 2; if (Math.abs(cy - E.doc.h / 2) < 1) cy = E.doc.h / 2; }
                o.cx = cx; o.cy = cy; E.draw(); notify('props'); return;
            }
            if (drag.kind === 'rot') {
                const c = E.toScreen(o.cx, o.cy); let a = Math.atan2(p.y - c.y, p.x - c.x) * 180 / Math.PI + 90; if (e.shiftKey) a = Math.round(a / 15) * 15;
                a = ((a % 360) + 360) % 360; o.rot = Math.round(a * 10) / 10; drag.moved = true; E.draw(); notify('props'); return;
            }
            if (drag.kind === 'resize') { drag.moved = true; doResize(o, drag, p, e); E.draw(); notify('props'); }
        });
        function doResize(o, d, p, e) {
            const g = d.g0, h = d.h, MIN = 1;
            const l = (() => { const m = E.toPage(p.x, p.y), dx = m.x - g.cx, dy = m.y - g.cy, c = Math.cos(rad(g.rot || 0)), s = Math.sin(rad(g.rot || 0)); return { x: dx * c + dy * s, y: -dx * s + dy * c }; })();
            let left = -g.w / 2, right = g.w / 2, top = -g.h / 2, bottom = g.h / 2;
            if (h.dx > 0) right = Math.max(left + MIN, l.x); else if (h.dx < 0) left = Math.min(right - MIN, l.x);
            if (g.type !== 'line') { if (h.dy > 0) bottom = Math.max(top + MIN, l.y); else if (h.dy < 0) top = Math.min(bottom - MIN, l.y); }
            let nw = right - left, nh = bottom - top;
            const corner = h.dx !== 0 && h.dy !== 0;
            if (g.type === 'text') {
                if (corner) { const k = clamp(nw / g.w, 0.1, 20); o.fontSize = Math.max(1, g.fontSize * k); o.w = g.w * k; o.autoW = g.autoW; if (!g.autoW) o.w = g.w * k; left = h.dx > 0 ? -g.w / 2 : g.w / 2 - g.w * k; right = left + g.w * k; nw = right - left; }
                else { o.autoW = false; o.w = nw; }
                fitText(o); nh = o.h; top = -g.h / 2; bottom = top + nh; if (corner && h.dy < 0) { bottom = g.h / 2; top = bottom - nh; }
            } else if (corner && (g.type === 'image' || e.shiftKey)) {
                const k = Math.max(nw / g.w, nh / g.h); nw = g.w * k; nh = g.h * k;
                if (h.dx > 0) right = left + nw; else left = right - nw; if (h.dy > 0) bottom = top + nh; else top = bottom - nh; o.w = nw; o.h = nh;
            } else { o.w = nw; if (g.type !== 'line') o.h = nh; }
            const lcx = (left + right) / 2, lcy = (top + bottom) / 2, c = Math.cos(rad(g.rot || 0)), s = Math.sin(rad(g.rot || 0));
            o.cx = g.cx + lcx * c - lcy * s; o.cy = g.cy + lcx * s + lcy * c;
        }
        const finish = (e) => {
            ptrs.delete(e.pointerId); try { canvas.releasePointerCapture(e.pointerId); } catch (er) { /* ignore */ }
            if (drag && drag.kind === 'pinch') { if (ptrs.size < 2) drag = null; return; }
            if (!drag) return; const was = drag; drag = null;
            if (was.moved && (was.kind === 'move' || was.kind === 'resize' || was.kind === 'rot')) E.commit();
            if (was.kind === 'pan') canvas.style.cursor = E.tool === 'hand' ? 'grab' : 'default';
        };
        canvas.addEventListener('pointerup', finish); canvas.addEventListener('pointercancel', finish);
        canvas.addEventListener('dblclick', (e) => { const p = pos(e), hit = hitTest(p.x, p.y); if (hit) { E.select(hit.id); notify('edit'); } });
        canvas.addEventListener('wheel', (e) => {
            e.preventDefault(); const p = pos(e);
            if (e.ctrlKey || e.metaKey) E.zoomBy(Math.exp(-e.deltaY * 0.0018), p.x, p.y);
            else { E.view.ox -= e.shiftKey ? e.deltaY : e.deltaX; E.view.oy -= e.shiftKey ? 0 : e.deltaY; E.userZoomed = true; E.draw(); }
        }, { passive: false });

        // ---- helpers for the UI / tests
        E.samplePixel = (mx, my) => { E.drawNow(); const s = E.toScreen(mx, my), d = ctx.getImageData(Math.round(s.x * dpr), Math.round(s.y * dpr), 1, 1).data; return [d[0], d[1], d[2], d[3]]; };
        E.clientPoint = (mx, my) => { const r = canvas.getBoundingClientRect(), s = E.toScreen(mx, my); return { x: r.left + s.x, y: r.top + s.y }; };
        E.handleClient = (id, hid) => { const o = get(id); if (!o) return null; const r = canvas.getBoundingClientRect(); if (hid === 'rot') { const p = rotPos(o); return { x: r.left + p.x, y: r.top + p.y }; } const h = handles(o).find((q) => q.id === hid); if (!h) return null; const p = handlePos(o, h); return { x: r.left + p.x, y: r.top + p.y }; };
        E.renderTo = (c2, pxPerMm) => paintPage(c2, E.doc, E.bitmaps, pxPerMm, 0, 0);
        E.history = () => ({ idx: hi, len: hist.length });
        return E;
    }

    // factories for new objects (sizes follow the poster size so they look right on A5 and on A0)
    function baseObj(type, doc, extra) { return Object.assign({ id: uid(), type, name: type, cx: doc.w / 2, cy: doc.h / 2, w: 50, h: 30, rot: 0, opacity: 1, visible: true, locked: false }, extra); }
    function makeText(doc) { return baseObj('text', doc, { name: 'Text', text: 'Your text', fontFamily: 'Arial', fontSize: Math.max(4, doc.w / 14), bold: false, italic: false, underline: false, align: 'center', color: '#111827', bg: false, bgColor: '#ffff99', stroke: false, strokeColor: '#ffffff', strokeW: Math.max(0.2, doc.w / 400), shadow: false, shadowColor: '#000000', shadowBlur: 2, shadowX: 1, shadowY: 1, lineHeight: 1.2, autoW: true, pad: 1 }); }
    function makeShape(type, doc) {
        const m = Math.min(doc.w, doc.h), sw = Math.max(0.4, doc.w / 250);
        if (type === 'line') return baseObj('line', doc, { name: 'Line', w: m * 0.5, h: 0, stroke: '#111827', strokeW: sw * 1.5, dash: false });
        const w = type === 'rect' ? m * 0.45 : m * 0.4, h = type === 'rect' ? m * 0.3 : m * 0.4;
        return baseObj(type, doc, { name: type === 'rect' ? 'Rectangle' : type === 'ellipse' ? 'Ellipse' : 'Triangle', w, h, fillOn: true, fill: '#2563eb', strokeOn: false, stroke: '#0f1a3a', strokeW: sw, radius: 0, dash: false });
    }

    // ---------------------------------------------------------------- C) screens: projects list, workspace, panels
    const NUMERIC = { strokeW: 1, radius: 1, shadowBlur: 1, shadowX: 1, shadowY: 1, brightness: 1, contrast: 1, lineHeight: 1 };
    const TOOLS = [['select', '🖱️', 'Select / move (V)'], ['hand', '✋', 'Hand: drag the page (H)'], ['text', '🔤', 'Add text'], ['image', '🖼️', 'Add images'], ['rect', '⬛', 'Rectangle'], ['ellipse', '⚪', 'Ellipse'], ['triangle', '🔺', 'Triangle'], ['line', '➖', 'Line']];
    const fmtDate = (t) => { try { return new Date(t).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
    const sizeLabel = (d) => { for (const k in SIZES) { const s = SIZES[k]; if ((Math.round(d.w) === s[0] && Math.round(d.h) === s[1])) return k + ' portrait'; if ((Math.round(d.w) === s[1] && Math.round(d.h) === s[0])) return k + ' landscape'; } return ''; };

    function createApp(host, opts) {
        const demo = !!opts.demo, store = Store(demo ? 'poster_designer_demo' : 'poster_designer');
        const app = { demo, store, editor: null, project: null, view: 'home' };
        const root = document.createElement('div'); root.className = 'pd-app'; root.setAttribute('data-pd', 'app'); host.querySelector('.pd-wrap').appendChild(root);
        let ed = null, saveTimer = 0, statusTimer = 0, panelTab = 'props', storageOk = true, bitmapsLoaded = {};
        const q = (s) => root.querySelector(s), qa = (s) => [...root.querySelectorAll(s)];
        const say = (m, ms) => { const el = q('[data-pd=status]'); if (!el) return; el.textContent = m; clearTimeout(statusTimer); if (ms) statusTimer = setTimeout(() => { if (el) el.textContent = ''; }, ms); };

        // ------------------------------------------------ projects list
        async function showHome() {
            const fromEditor = app.view === 'editor'; app.view = 'home'; clearTimeout(saveTimer);
            if (fromEditor && app.project && ed) await saveNow(true);          // leaving a project keeps its latest changes; showing the list again later must never re-save (it would bring a deleted project back)
            app.project = null;
            root.innerHTML = '<div class="pd-home"><div class="pd-homehead"><div><h3>' + (demo ? 'Demo projects' : 'Your projects') + '</h3><small>' + (demo ? 'Practice area: these projects stay only in this demo.' : 'Saved in this browser on this device. Nothing is sent to the internet.') + '</small></div><button type="button" class="pd-btn pr" data-act="new">➕ New project</button></div><div class="pd-plist" data-pd="plist">Loading…</div></div>';
            let list = []; try { list = await store.all('projects'); storageOk = true; } catch (e) { storageOk = false; }
            const box = q('[data-pd=plist]'); if (!box) return;
            if (!storageOk) { box.innerHTML = '<div class="pd-err">Saving is not available in this browser (private mode?). You can still design, but projects cannot be kept.</div>'; return; }
            list.sort((a, b) => b.updated - a.updated);
            box.innerHTML = list.length ? list.map((p) => '<div class="pd-proj" data-id="' + esc(p.id) + '"><button type="button" class="pd-thumb" data-act="open" data-id="' + esc(p.id) + '" aria-label="Open ' + esc(p.name) + '">' + (p.thumb ? '<img alt="" src="' + p.thumb + '">' : '🎨') + '</button><div class="pd-pinfo"><b>' + esc(p.name) + '</b><small>' + esc(sizeLabel(p) || 'Custom') + ' · ' + round1(p.w) + '×' + round1(p.h) + ' mm</small><small>' + fmtDate(p.updated) + '</small><div class="pd-prow"><button type="button" class="pd-btn" data-act="open" data-id="' + esc(p.id) + '">Open</button><button type="button" class="pd-btn" data-act="dup" data-id="' + esc(p.id) + '">Duplicate</button><button type="button" class="pd-btn dg" data-act="delp" data-id="' + esc(p.id) + '">Delete</button></div></div></div>').join('')
                : '<div class="pd-empty">No projects yet.<br>Tap <b>New project</b> to start designing a poster.</div>';
        }
        function newDialog() {
            const o = document.createElement('div'); o.className = 'pd-modal'; o.setAttribute('data-pd', 'newdlg');
            o.innerHTML = '<div class="pd-mbox" role="dialog" aria-modal="true"><h3>New project</h3><label class="pd-f"><span>Name</span><input type="text" data-n="name" maxlength="60" value="Untitled poster"></label><label class="pd-f"><span>Size</span><select data-n="size">' + Object.keys(SIZES).map((k) => '<option value="' + k + '"' + (k === 'A4' ? ' selected' : '') + '>' + k + ' (' + SIZES[k][0] + '×' + SIZES[k][1] + ' mm)</option>').join('') + '</select></label><label class="pd-f"><span>Direction</span><select data-n="orient"><option value="p">Portrait</option><option value="l">Landscape</option></select></label><label class="pd-f"><span>Background</span><input type="color" data-n="bg" value="#ffffff"></label><div class="pd-prow"><button type="button" class="pd-btn" data-n="cancel">Cancel</button><button type="button" class="pd-btn pr" data-n="create">Create</button></div></div>';
            root.appendChild(o);
            o.querySelector('[data-n=cancel]').onclick = () => o.remove();
            o.querySelector('[data-n=create]').onclick = () => {
                const name = o.querySelector('[data-n=name]').value.trim() || 'Untitled poster', sz = SIZES[o.querySelector('[data-n=size]').value], land = o.querySelector('[data-n=orient]').value === 'l';
                const doc = { id: uid('p'), name, w: land ? sz[1] : sz[0], h: land ? sz[0] : sz[1], bg: o.querySelector('[data-n=bg]').value, objects: [] };
                o.remove(); openEditor(doc, {}, true);
            };
            setTimeout(() => { const i = o.querySelector('[data-n=name]'); if (i) { i.focus(); i.select(); } }, 50);
        }

        // ------------------------------------------------ editor screen
        function buildEditor() {
            root.innerHTML = '<div class="pd-ed" data-pd="editor">' +
                '<div class="pd-bar"><button type="button" class="pd-btn" data-act="home">← Projects</button><input type="text" class="pd-name" data-pd="name" maxlength="60" aria-label="Project name"><button type="button" class="pd-btn pr" data-act="save">💾 Save</button><span class="pd-status" data-pd="status"></span><span class="pd-sep"></span>' +
                '<button type="button" class="pd-btn" data-act="undo" title="Undo (Ctrl+Z)">↶</button><button type="button" class="pd-btn" data-act="redo" title="Redo (Ctrl+Y)">↷</button><span class="pd-sep"></span>' +
                '<button type="button" class="pd-btn" data-act="zout" title="Zoom out">−</button><span class="pd-zoom" data-pd="zoom">100%</span><button type="button" class="pd-btn" data-act="zin" title="Zoom in">+</button><button type="button" class="pd-btn" data-act="fit" title="Fit page">Fit</button><button type="button" class="pd-btn" data-act="actual" title="Actual size (100%)">100%</button><span class="pd-sep"></span>' +
                '<button type="button" class="pd-btn tg" data-act="grid" aria-pressed="false">Grid</button><button type="button" class="pd-btn tg" data-act="snap" aria-pressed="false">Snap</button><button type="button" class="pd-btn tg on" data-act="ruler" aria-pressed="true">Ruler</button></div>' +
                '<div class="pd-body"><div class="pd-tl" data-pd="tools">' + TOOLS.map((t) => '<button type="button" class="pd-tool' + (t[0] === 'select' ? ' on' : '') + '" data-tool="' + t[0] + '" title="' + t[2] + '" aria-label="' + t[2] + '">' + t[1] + '</button>').join('') + '</div>' +
                '<div class="pd-stagewrap" data-pd="stage"><canvas class="pd-canvas" tabindex="0" aria-label="Poster canvas"></canvas></div>' +
                '<div class="pd-side"><div class="pd-tabs"><button type="button" data-tab="props" class="on">Properties</button><button type="button" data-tab="layers">Layers</button><button type="button" data-tab="page">Page</button></div><div class="pd-pane" data-pd="pane"></div></div></div>' +
                '<input type="file" data-pd="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" multiple hidden></div>';
            const canvas = q('canvas');
            ed = createEditor(canvas, { change: onChange }); app.editor = ed;
            const stage = q('[data-pd=stage]');
            if (window.ResizeObserver) new ResizeObserver(() => ed.resize()).observe(stage); else window.addEventListener('resize', () => ed.resize());
            q('[data-pd=name]').addEventListener('input', (e) => { if (app.project) { app.project.name = e.target.value; ed.doc.name = e.target.value; markDirty(); } });
            q('[data-pd=file]').addEventListener('change', async (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) await addFiles(f); });
            root.querySelector('[data-pd=editor]').addEventListener('click', onClick);
            const side = q('.pd-side'); side.addEventListener('input', onPanelInput); side.addEventListener('change', onPanelChange);
            canvas.addEventListener('keydown', () => { /* focus target for the keyboard handler */ });
        }
        async function openEditor(doc, bitmaps, isNew) {
            app.view = 'editor'; app.project = doc; buildEditor(); panelTab = 'props';
            ed.resize(); ed.load(doc, bitmaps || {}); q('[data-pd=name]').value = doc.name || '';
            renderPane(); syncBar();
            if (isNew) await saveNow(true);
            setTimeout(() => { ed.resize(); ed.fit(true); }, 60);
        }
        async function openProject(id) {
            let p = null; try { p = await store.get('projects', id); } catch (e) { /* ignore */ }
            if (!p) { await showHome(); return; }
            const doc = { id: p.id, name: p.name, w: p.w, h: p.h, bg: p.bg, objects: p.objects || [] }, bms = {};
            const ids = [...new Set(doc.objects.filter((o) => o.type === 'image').map((o) => o.imgId))];
            for (const iid of ids) { try { const r = await store.get('images', iid); if (r && r.blob) bms[iid] = await toBitmap(r.blob); } catch (e) { /* the picture shows a grey placeholder */ } }
            await openEditor(doc, bms, false);
        }

        // ------------------------------------------------ editor <-> UI
        function onChange(kind) {
            if (!ed || app.view !== 'editor') return;
            if (kind === 'select') { renderPane(); syncTools(); }
            else if (kind === 'doc') { if (panelTab === 'layers') renderPane(); else if (panelTab === 'props') renderPane(); }
            else if (kind === 'props') { syncValues(); if (panelTab === 'layers') renderLayers(); }
            else if (kind === 'history') syncBar();
            else if (kind === 'view') syncBar();
            else if (kind === 'dirty') markDirty();
            else if (kind === 'edit') { panelTab = 'props'; renderPane(); const t = q('textarea[data-p=text]'); if (t) { t.focus(); t.select(); } }
        }
        function syncBar() {
            if (!ed) return; const z = q('[data-pd=zoom]'); if (z) z.textContent = ed.percent() + '%';
            const u = q('[data-act=undo]'), r = q('[data-act=redo]'); if (u) u.disabled = !ed.canUndo(); if (r) r.disabled = !ed.canRedo();
            const set = (a, on) => { const b = q('[data-act=' + a + ']'); if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); } };
            set('grid', ed.gridOn); set('snap', ed.snap); set('ruler', ed.rulers);
        }
        function syncTools() { qa('.pd-tool').forEach((b) => { const t = b.dataset.tool; if (t === 'select' || t === 'hand') b.classList.toggle('on', ed.tool === t); }); }
        function markDirty() { if (!app.project || app.view !== 'editor') return; clearTimeout(saveTimer); say('Unsaved changes…'); saveTimer = setTimeout(() => { saveNow(false); }, 2200); }
        async function saveNow(quiet) {
            if (!ed || !app.project) return false; clearTimeout(saveTimer);
            const d = ed.doc; let thumb = '';
            try { const k = 240 / d.w, c = document.createElement('canvas'); c.width = 240; c.height = Math.max(1, Math.round(d.h * k)); const x = c.getContext('2d'); ed.renderTo(x, k); thumb = c.toDataURL('image/jpeg', 0.7); } catch (e) { thumb = ''; }
            const rec = { id: d.id, name: d.name || 'Untitled poster', w: d.w, h: d.h, bg: d.bg, objects: JSON.parse(JSON.stringify(d.objects)), updated: Date.now(), thumb };
            try { await store.put('projects', rec); storageOk = true; const t = new Date(); say('Saved ✓ ' + String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0'), quiet ? 0 : 0); return true; }
            catch (e) { say('Could not save (storage unavailable)'); storageOk = false; return false; }
        }
        async function addFiles(files) {
            let off = 0;
            for (const f of files) {
                const okType = /^image\/(jpeg|png|webp)$/.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name || '');
                if (!okType) { say('Only JPG, PNG or WebP pictures can be added: ' + (f.name || 'file'), 4000); continue; }
                if (f.size > 60 * 1024 * 1024) { say('This picture is too large (over 60 MB): ' + f.name, 4000); continue; }
                try {
                    say('Adding ' + (f.name || 'picture') + '…');
                    const rec = await toBitmap(f), iid = uid('i');
                    ed.bitmaps[iid] = rec;
                    try { await store.put('images', { id: iid, name: f.name || 'picture', blob: f, w: rec.origW, h: rec.origH, type: f.type }); } catch (e) { say('Picture added, but it cannot be saved on this browser', 4000); }
                    const d = ed.doc, ratio = rec.w / rec.h, maxW = d.w * 0.6, maxH = d.h * 0.6; let w = maxW, h = w / ratio; if (h > maxH) { h = maxH; w = h * ratio; }
                    const o = baseObj('image', d, { name: (f.name || 'Picture').replace(/\.[a-z0-9]+$/i, ''), imgId: iid, w, h, cx: d.w / 2 + off, cy: d.h / 2 + off, natW: rec.origW, natH: rec.origH, brightness: 0, contrast: 0, cropL: 0, cropT: 0, cropR: 0, cropB: 0 });
                    ed.add(o); off += Math.max(3, d.w * 0.02); say('');
                } catch (e) { say('This picture could not be opened: ' + (f.name || ''), 4500); }
            }
        }
        function addTool(t) {
            const d = ed.doc;
            if (t === 'text') { ed.add(makeText(d)); setTimeout(() => { const ta = q('textarea[data-p=text]'); if (ta) { ta.focus(); ta.select(); } }, 30); }
            else if (t === 'image') q('[data-pd=file]').click();
            else ed.add(makeShape(t, d));
        }

        // ------------------------------------------------ properties panel
        const valOf = (o, p) => {
            switch (p) {
                case 'x': return round1(o.cx - o.w / 2); case 'y': return round1(o.cy - o.h / 2); case 'w': return round1(o.w); case 'h': return round1(o.h); case 'rot': return round1(o.rot || 0);
                case 'opacity': return Math.round((o.opacity == null ? 1 : o.opacity) * 100); case 'fontPt': return round1(o.fontSize / PT);
                case 'cropL': case 'cropT': case 'cropR': case 'cropB': return Math.round((o[p] || 0) * 100);
                case 'strokeW': case 'shadowBlur': case 'shadowX': case 'shadowY': case 'radius': return round1(o[p] || 0);
                default: return o[p] == null ? '' : o[p];
            }
        };
        function applyProp(o, p, v) {
            switch (p) {
                case 'x': o.cx = num(v) + o.w / 2; break; case 'y': o.cy = num(v) + o.h / 2; break;
                case 'w': o.w = Math.max(0.5, num(v, o.w)); if (o.type === 'text') o.autoW = false; break; case 'h': o.h = Math.max(0.5, num(v, o.h)); break;
                case 'rot': o.rot = ((num(v) % 360) + 360) % 360; break; case 'opacity': o.opacity = clamp(num(v, 100) / 100, 0, 1); break;
                case 'fontPt': o.fontSize = Math.max(1, num(v, 12) * PT); break;
                case 'cropL': ed.setCrop(o.id, 'L', num(v)); break; case 'cropT': ed.setCrop(o.id, 'T', num(v)); break; case 'cropR': ed.setCrop(o.id, 'R', num(v)); break; case 'cropB': ed.setCrop(o.id, 'B', num(v)); break;
                default: o[p] = NUMERIC[p] ? num(v) : v;
            }
        }
        const F = (label, inner, cls) => '<label class="pd-f ' + (cls || '') + '"><span>' + label + '</span>' + inner + '</label>';
        const NI = (p, o, min, max, step) => '<input type="number" data-p="' + p + '" value="' + valOf(o, p) + '"' + (min != null ? ' min="' + min + '"' : '') + (max != null ? ' max="' + max + '"' : '') + ' step="' + (step || 1) + '">';
        const CI = (p, o) => '<input type="color" data-p="' + p + '" value="' + esc(valOf(o, p) || '#000000') + '">';
        const CK = (p, o, label) => '<label class="pd-ck"><input type="checkbox" data-p="' + p + '"' + (o[p] ? ' checked' : '') + '> ' + label + '</label>';
        const RG = (p, o, min, max) => '<input type="range" data-p="' + p + '" min="' + min + '" max="' + max + '" value="' + valOf(o, p) + '">';
        function propsHTML(o) {
            let h = '<div class="pd-grp"><b>' + esc(o.name || o.type) + '</b><div class="pd-acts">' +
                '<button type="button" class="pd-btn" data-act="dupobj" title="Duplicate (Ctrl+D)">⧉ Duplicate</button><button type="button" class="pd-btn dg" data-act="delobj" title="Delete">🗑 Delete</button>' +
                '<button type="button" class="pd-btn" data-act="front" title="Bring to front">⤒</button><button type="button" class="pd-btn" data-act="forward" title="Forward">↑</button><button type="button" class="pd-btn" data-act="backward" title="Backward">↓</button><button type="button" class="pd-btn" data-act="back" title="Send to back">⤓</button></div></div>';
            h += '<div class="pd-grp"><b>Align to page</b><div class="pd-acts">' + [['left', '⇤'], ['center', '↔'], ['right', '⇥'], ['top', '⤒'], ['middle', '↕'], ['bottom', '⤓']].map((a) => '<button type="button" class="pd-btn" data-align="' + a[0] + '" title="Align ' + a[0] + '">' + a[1] + ' ' + a[0] + '</button>').join('') + '</div></div>';
            h += '<div class="pd-grp"><b>Position and size (mm)</b><div class="pd-grid2">' + F('X', NI('x', o, null, null, 0.5)) + F('Y', NI('y', o, null, null, 0.5)) + F(o.type === 'line' ? 'Length' : 'Width', NI('w', o, 0.5, null, 0.5)) + (o.type === 'text' || o.type === 'line' ? '' : F('Height', NI('h', o, 0.5, null, 0.5))) + F('Rotate °', NI('rot', o, 0, 360, 1)) + F('Opacity %', NI('opacity', o, 0, 100, 5)) + '</div>' + RG('opacity', o, 0, 100) + '</div>';
            if (o.type === 'text') {
                h += '<div class="pd-grp"><b>Text</b><textarea data-p="text" rows="3">' + esc(o.text) + '</textarea><div class="pd-grid2">' +
                    F('Font', '<select data-p="fontFamily">' + FONTS.map((f) => '<option' + (f === o.fontFamily ? ' selected' : '') + '>' + f + '</option>').join('') + '</select>') + F('Size (pt)', NI('fontPt', o, 1, 2000, 1)) + '</div>' +
                    '<div class="pd-acts"><label class="pd-tg"><input type="checkbox" data-p="bold"' + (o.bold ? ' checked' : '') + '><b>B</b></label><label class="pd-tg"><input type="checkbox" data-p="italic"' + (o.italic ? ' checked' : '') + '><i>I</i></label><label class="pd-tg"><input type="checkbox" data-p="underline"' + (o.underline ? ' checked' : '') + '><u>U</u></label>' +
                    ['left', 'center', 'right'].map((a) => '<button type="button" class="pd-btn' + (o.align === a ? ' on' : '') + '" data-setalign="' + a + '">' + (a === 'left' ? '⯇' : a === 'right' ? '⯈' : '☰') + '</button>').join('') + '</div>' +
                    '<div class="pd-grid2">' + F('Text colour', CI('color', o)) + F('Line spacing', NI('lineHeight', o, 0.8, 3, 0.1)) + '</div>' +
                    CK('bg', o, 'Background box') + (o.bg ? F('Background colour', CI('bgColor', o)) : '') +
                    CK('stroke', o, 'Outline') + (o.stroke ? '<div class="pd-grid2">' + F('Outline colour', CI('strokeColor', o)) + F('Outline (mm)', NI('strokeW', o, 0, 20, 0.1)) + '</div>' : '') +
                    CK('shadow', o, 'Shadow') + (o.shadow ? '<div class="pd-grid2">' + F('Shadow colour', CI('shadowColor', o)) + F('Blur', NI('shadowBlur', o, 0, 50, 0.5)) + F('Offset X', NI('shadowX', o, -50, 50, 0.5)) + F('Offset Y', NI('shadowY', o, -50, 50, 0.5)) + '</div>' : '') + '</div>';
            } else if (o.type === 'image') {
                h += '<div class="pd-grp"><b>Picture</b>' + F('Brightness', RG('brightness', o, -100, 100) + '<output>' + valOf(o, 'brightness') + '</output>') + F('Contrast', RG('contrast', o, -100, 100) + '<output>' + valOf(o, 'contrast') + '</output>') +
                    '<button type="button" class="pd-btn" data-act="resetadj">Reset brightness / contrast</button>' +
                    '<b style="margin-top:10px;display:block">Crop (% cut from each side)</b><div class="pd-grid2">' + F('Left', NI('cropL', o, 0, 90, 1)) + F('Right', NI('cropR', o, 0, 90, 1)) + F('Top', NI('cropT', o, 0, 90, 1)) + F('Bottom', NI('cropB', o, 0, 90, 1)) + '</div>' +
                    '<small>' + (o.natW ? 'Original: ' + o.natW + '×' + o.natH + ' px' : '') + '</small></div>';
            } else if (o.type === 'line') {
                h += '<div class="pd-grp"><b>Line</b><div class="pd-grid2">' + F('Colour', CI('stroke', o)) + F('Thickness (mm)', NI('strokeW', o, 0.1, 100, 0.1)) + '</div>' + CK('dash', o, 'Dashed') + '</div>';
            } else {
                h += '<div class="pd-grp"><b>Shape</b>' + CK('fillOn', o, 'Fill') + (o.fillOn !== false ? F('Fill colour', CI('fill', o)) : '') + CK('strokeOn', o, 'Border') + (o.strokeOn ? '<div class="pd-grid2">' + F('Border colour', CI('stroke', o)) + F('Border (mm)', NI('strokeW', o, 0, 100, 0.1)) + '</div>' + CK('dash', o, 'Dashed border') : '') + (o.type === 'rect' ? F('Corner radius (mm)', NI('radius', o, 0, 500, 0.5)) : '') + '</div>';
            }
            h += '<div class="pd-grp"><div class="pd-acts"><button type="button" class="pd-btn' + (o.locked ? ' on' : '') + '" data-act="lock">' + (o.locked ? '🔒 Locked' : '🔓 Lock') + '</button><button type="button" class="pd-btn' + (o.visible === false ? ' on' : '') + '" data-act="vis">' + (o.visible === false ? '🙈 Hidden' : '👁 Visible') + '</button></div></div>';
            return h;
        }
        function layersHTML() {
            const a = ed.doc.objects; if (!a.length) return '<div class="pd-empty">No objects yet.<br>Use the tools on the left to add text, pictures and shapes.</div>';
            return '<div class="pd-layers">' + a.map((o, i) => ({ o, i })).reverse().map(({ o }) => '<div class="pd-layer' + (o.id === ed.sel ? ' on' : '') + '" data-lid="' + o.id + '"><button type="button" class="pd-ic" data-lact="vis" title="Show / hide">' + (o.visible === false ? '🙈' : '👁') + '</button><button type="button" class="pd-ic" data-lact="lock" title="Lock">' + (o.locked ? '🔒' : '🔓') + '</button><button type="button" class="pd-lname" data-lact="sel">' + ({ text: '🔤', image: '🖼️', rect: '⬛', ellipse: '⚪', triangle: '🔺', line: '➖' }[o.type] || '▫️') + ' ' + esc(o.type === 'text' ? (String(o.text).split('\n')[0] || 'Text').slice(0, 24) : (o.name || o.type)) + '</button><button type="button" class="pd-ic" data-lact="up" title="Move up">↑</button><button type="button" class="pd-ic" data-lact="down" title="Move down">↓</button></div>').join('') + '</div>';
        }
        function pageHTML() {
            const d = ed.doc;
            return '<div class="pd-grp"><b>Page</b><p style="margin:4px 0">' + esc(sizeLabel(d) || 'Custom') + ' · ' + round1(d.w) + ' × ' + round1(d.h) + ' mm</p>' + F('Background colour', '<input type="color" data-pg="bg" value="' + esc(d.bg || '#ffffff') + '">') + '</div>' +
                '<div class="pd-grp"><b>Grid</b>' + F('Grid spacing (mm)', '<input type="number" data-pg="grid" min="1" max="200" step="1" value="' + ed.gridMm + '">') + '<small>Turn the grid, snapping and rulers on or off from the top bar.</small></div>';
        }
        let lastSel = null;
        function renderPane() {
            const pane = q('[data-pd=pane]'); if (!pane || !ed) return; const keepTop = lastSel !== ed.sel; lastSel = ed.sel;
            qa('.pd-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === panelTab));
            if (panelTab === 'layers') pane.innerHTML = layersHTML();
            else if (panelTab === 'page') pane.innerHTML = pageHTML();
            else { const o = ed.selected(); pane.innerHTML = o ? propsHTML(o) : '<div class="pd-empty">Select an object on the page to edit it,<br>or add one with the tools on the left.</div>'; }
            if (keepTop) pane.scrollTop = 0;
        }
        const renderLayers = () => { if (panelTab === 'layers') renderPane(); };
        function syncValues() {                                         // keep the numbers in step while dragging, without rebuilding the panel
            if (panelTab !== 'props') return; const o = ed.selected(); if (!o) return;
            qa('.pd-side [data-p]').forEach((el) => { if (el === document.activeElement) return; const p = el.dataset.p; if (el.type === 'checkbox') el.checked = !!o[p]; else { const v = valOf(o, p); if (String(el.value) !== String(v)) el.value = v; } if (el.type === 'range' && el.nextElementSibling && el.nextElementSibling.tagName === 'OUTPUT') el.nextElementSibling.textContent = el.value; });
        }
        function onPanelInput(e) {
            const el = e.target, o = ed.selected();
            if (el.dataset.pg) { if (el.dataset.pg === 'bg') ed.setBackground(el.value); if (el.dataset.pg === 'grid') { ed.gridMm = clamp(num(el.value, 10), 1, 200); ed.draw(); } return; }
            if (!o || !el.dataset.p) return; const p = el.dataset.p;
            if (el.type === 'checkbox') return;                         // handled on change (it rebuilds the panel)
            ed.mutate(o.id, (ob) => applyProp(ob, p, el.value));
            if (el.type === 'range' && el.nextElementSibling && el.nextElementSibling.tagName === 'OUTPUT') el.nextElementSibling.textContent = el.value;
        }
        function onPanelChange(e) {
            const el = e.target, o = ed.selected();
            if (el.dataset.pg) { if (el.dataset.pg === 'bg') ed.commit(); return; }
            if (!o || !el.dataset.p) return; const p = el.dataset.p;
            if (el.type === 'checkbox') { ed.mutate(o.id, (ob) => { ob[p] = el.checked; }, true); renderPane(); return; }
            if (el.tagName === 'SELECT') ed.mutate(o.id, (ob) => applyProp(ob, p, el.value), true); else ed.commit();
            syncValues();
        }
        function onClick(e) {
            const t = e.target.closest('button'); if (!t) return;
            const act = t.dataset.act, o = ed.selected();
            if (t.dataset.tool) { const k = t.dataset.tool; if (k === 'select' || k === 'hand') { ed.tool = k; syncTools(); } else addTool(k); return; }
            if (t.dataset.tab) { panelTab = t.dataset.tab; renderPane(); return; }
            if (t.dataset.align && o) { ed.align(o.id, t.dataset.align); return; }
            if (t.dataset.setalign && o) { ed.mutate(o.id, (ob) => { ob.align = t.dataset.setalign; }, true); renderPane(); return; }
            if (t.dataset.lact) {
                const row = t.closest('[data-lid]'); if (!row) return; const id = row.dataset.lid, ob = ed.get(id); if (!ob) return;
                if (t.dataset.lact === 'sel') { ed.select(id); panelTab = 'layers'; renderPane(); }
                else if (t.dataset.lact === 'vis') ed.mutate(id, (x) => { x.visible = x.visible === false; }, true);
                else if (t.dataset.lact === 'lock') ed.mutate(id, (x) => { x.locked = !x.locked; }, true);
                else if (t.dataset.lact === 'up') ed.reorder(id, 'forward'); else if (t.dataset.lact === 'down') ed.reorder(id, 'backward');
                renderPane(); return;
            }
            switch (act) {
                case 'home': showHome(); break; case 'save': saveNow(false); break;
                case 'undo': ed.undo(); break; case 'redo': ed.redo(); break;
                case 'zin': ed.zoomBy(1.25); break; case 'zout': ed.zoomBy(0.8); break; case 'fit': ed.fit(); break; case 'actual': ed.setActualSize(); break;
                case 'grid': ed.gridOn = !ed.gridOn; ed.draw(); syncBar(); break; case 'snap': ed.snap = !ed.snap; syncBar(); break; case 'ruler': ed.rulers = !ed.rulers; ed.draw(); syncBar(); break;
                case 'dupobj': if (o) ed.duplicate(o.id); break; case 'delobj': if (o) ed.remove(o.id); break;
                case 'front': case 'forward': case 'backward': case 'back': if (o) { ed.reorder(o.id, act); renderPane(); } break;
                case 'lock': if (o) { ed.mutate(o.id, (x) => { x.locked = !x.locked; }, true); renderPane(); } break;
                case 'vis': if (o) { ed.mutate(o.id, (x) => { x.visible = x.visible === false; }, true); renderPane(); } break;
                case 'resetadj': if (o) { ed.mutate(o.id, (x) => { x.brightness = 0; x.contrast = 0; }, true); renderPane(); } break;
                default: break;
            }
        }
        root.addEventListener('click', (e) => {                         // projects list + dialog (the editor handles its own clicks)
            const t = e.target.closest('button'); if (!t || app.view !== 'home') return; const a = t.dataset.act, id = t.dataset.id;
            if (a === 'new') newDialog(); else if (a === 'open') openProject(id);
            else if (a === 'dup') duplicateProject(id); else if (a === 'delp') deleteProject(id);
        });
        async function duplicateProject(id) {
            try { const p = await store.get('projects', id); if (!p) return; const c = JSON.parse(JSON.stringify(p)); c.id = uid('p'); c.name = p.name + ' copy'; c.updated = Date.now(); await store.put('projects', c); } catch (e) { /* ignore */ }
            showHome();
        }
        async function deleteProject(id) {
            let p = null; try { p = await store.get('projects', id); } catch (e) { /* ignore */ }
            if (!window.confirm('Delete "' + (p ? p.name : 'this project') + '"? This cannot be undone.')) return;
            try {
                await store.del('projects', id); const all = await store.all('projects'), used = new Set(); all.forEach((x) => (x.objects || []).forEach((o) => { if (o.imgId) used.add(o.imgId); }));
                ((p && p.objects) || []).forEach((o) => { if (o.imgId && !used.has(o.imgId)) store.del('images', o.imgId).catch(() => { /* ignore */ }); });
            } catch (e) { /* ignore */ }
            showHome();
        }

        // keyboard (only while this editor is the visible one)
        document.addEventListener('keydown', (e) => {
            if (app.view !== 'editor' || !ed || !root.isConnected || root.offsetParent === null) return;
            const tg = e.target, typing = tg && (/^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName) || tg.isContentEditable); if (typing) return;
            const mod = e.ctrlKey || e.metaKey, k = e.key, o = ed.selected();
            if (mod && k.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) ed.redo(); else ed.undo(); }
            else if (mod && k.toLowerCase() === 'y') { e.preventDefault(); ed.redo(); }
            else if (mod && k.toLowerCase() === 'd') { e.preventDefault(); if (o) ed.duplicate(o.id); }
            else if (mod && k.toLowerCase() === 's') { e.preventDefault(); saveNow(false); }
            else if ((k === 'Delete' || k === 'Backspace') && o) { e.preventDefault(); ed.remove(o.id); }
            else if (k === 'Escape') ed.select(null);
            else if (/^Arrow/.test(k) && o && !o.locked) { e.preventDefault(); const st = e.shiftKey ? 10 : 1; ed.mutate(o.id, (x) => { if (k === 'ArrowLeft') x.cx -= st; if (k === 'ArrowRight') x.cx += st; if (k === 'ArrowUp') x.cy -= st; if (k === 'ArrowDown') x.cy += st; }, true); }
            else if (!mod && k.toLowerCase() === 'v') { ed.tool = 'select'; syncTools(); } else if (!mod && k.toLowerCase() === 'h') { ed.tool = 'hand'; syncTools(); }
        });
        window.addEventListener('pagehide', () => { if (app.view === 'editor') saveNow(true); });
        document.addEventListener('visibilitychange', () => { if (document.hidden && app.view === 'editor') saveNow(true); });

        app.showHome = showHome; app.openProject = openProject; app.save = () => saveNow(false); app.newProject = newDialog;
        showHome();
        return app;
    }

    // ---------------------------------------------------------------- D) mounting inside the admin dashboard tab
    const ICON = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.7-.8 1.7-1.6 0-.5-.2-.9-.5-1.3-.3-.4-.5-.8-.5-1.3 0-.9.8-1.6 1.7-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.1"/><circle cx="10.5" cy="7.2" r="1.1"/><circle cx="15" cy="7.6" r="1.1"/></svg>';
    function card(key, on, title, desc, demo) {
        return '<button type="button" class="pd-card' + (on ? ' on' : '') + '" data-pd-open="' + key + '" aria-pressed="' + (on ? 'true' : 'false') + '"><span class="pd-ico' + (demo ? ' demo' : '') + '">' + ICON + '</span><span><b>' + title + '</b><span class="d">' + desc + '</span></span></button>';
    }
    const instances = {};
    function mount(host, opts) {
        opts = opts || {}; const demo = !!opts.demo;
        host.classList.add('pd-root');
        host.innerHTML = '<div class="pd-wrap">' +
            '<div class="pd-head"><div><h2>' + ICON + (demo ? 'Poster Designer Demo' : 'Poster Designer') + '</h2><p>' + (demo ? 'Explore the poster designing and large-format printing features using sample projects.' : 'Create, Edit, Design and Print Large Posters.') + '</p></div>' + (demo ? '<span class="pd-badge" data-pd="demo-badge">DEMO MODE</span>' : '') + '</div>' +
            (demo ? '<div class="pd-banner" data-pd="demo-banner">DEMO MODE: practice projects only. Nothing here is saved to the Stationery Tracker records.</div>' : '') +
            '<div class="pd-cards">' + card('poster', !demo, 'Poster Designer', 'Create, Edit, Design and Print Large Posters.', false) + card('demo', demo, 'Poster Designer Demo', 'Explore the poster designing and large-format printing features using sample projects.', true) + '</div></div>';
        host.querySelectorAll('[data-pd-open]').forEach((b) => b.addEventListener('click', () => { if (typeof opts.onOpen === 'function') opts.onOpen(b.getAttribute('data-pd-open')); }));
        host.__pdMounted = demo ? 'demo' : 'poster';
        const app = createApp(host, { demo }); instances[demo ? 'demo' : 'poster'] = app;
        return { destroy() { host.innerHTML = ''; host.__pdMounted = null; delete instances[demo ? 'demo' : 'poster']; } };
    }
    window.PosterDesigner = { version: VERSION, phase: 3, mount, instances, _internals: { SIZES, layoutText, paintPage } };
})();
