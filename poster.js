/* Poster Designer - Phase 2: the module shell (two dashboard cards + an empty workspace). No Firebase, no storage, no network.
   Later phases add the editor, sizes, tiled printing, PDF export and the working Demo here, in separate files. */
(function () {
    'use strict';
    if (window.PosterDesigner) return;
    const VERSION = '0.2.0-phase2';
    const ICON = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.7-.8 1.7-1.6 0-.5-.2-.9-.5-1.3-.3-.4-.5-.8-.5-1.3 0-.9.8-1.6 1.7-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.1"/><circle cx="10.5" cy="7.2" r="1.1"/><circle cx="15" cy="7.6" r="1.1"/></svg>';
    const TOOLS = [['🖱️', 'Select'], ['🔤', 'Text'], ['🖼️', 'Image'], ['⬛', 'Shapes'], ['✂️', 'Crop'], ['↩️', 'Undo']];

    function card(key, on, title, desc, demo) {
        return '<button type="button" class="pd-card' + (on ? ' on' : '') + '" data-pd-open="' + key + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
            '<span class="pd-ico' + (demo ? ' demo' : '') + '">' + ICON + '</span><span><b>' + title + '</b><span class="d">' + desc + '</span></span></button>';
    }
    function mount(host, opts) {
        opts = opts || {};
        const demo = !!opts.demo;
        host.classList.add('pd-root');
        host.innerHTML =
            '<div class="pd-wrap">' +
            '<div class="pd-head"><div><h2>' + ICON + (demo ? 'Poster Designer Demo' : 'Poster Designer') + '</h2>' +
            '<p>' + (demo ? 'Explore the poster designing and large-format printing features using sample projects.' : 'Create, Edit, Design and Print Large Posters.') + '</p></div>' +
            (demo ? '<span class="pd-badge" data-pd="demo-badge">DEMO MODE</span>' : '') + '</div>' +
            (demo ? '<div class="pd-banner" data-pd="demo-banner">DEMO MODE: sample projects only. Nothing here is saved to the Stationery Tracker records.</div>' : '') +
            '<div class="pd-cards">' +
            card('poster', !demo, 'Poster Designer', 'Create, Edit, Design and Print Large Posters.', false) +
            card('demo', demo, 'Poster Designer Demo', 'Explore the poster designing and large-format printing features using sample projects.', true) +
            '</div>' +
            '<div class="pd-work" data-pd="workspace">' +
            '<div class="pd-tools" aria-label="Tools (coming soon)">' + TOOLS.map((t) => '<button type="button" class="pd-tool" disabled title="' + t[1] + ' (next phase)">' + t[0] + '</button>').join('') + '</div>' +
            '<div class="pd-stage"><div class="pd-sheet">Your poster canvas will appear here.<br>Editing tools arrive in the next phase.</div></div>' +
            '<div class="pd-panel"><h4>Layers</h4><div class="ph">No objects yet</div><h4>Properties</h4><div class="ph">Select an object to edit it</div></div>' +
            '</div>' +
            '<div class="pd-note" data-pd="note">Phase 2 preview: the Poster Designer is added to your dashboard and works next to the Stationery Tracker without changing it. The editor, poster sizes, tiled A4/A3 printing and PDF export are built in the next phases.</div>' +
            '</div>';
        host.querySelectorAll('[data-pd-open]').forEach((b) => b.addEventListener('click', () => { if (typeof opts.onOpen === 'function') opts.onOpen(b.getAttribute('data-pd-open')); }));
        host.__pdMounted = demo ? 'demo' : 'poster';
        return { destroy() { host.innerHTML = ''; host.__pdMounted = null; } };
    }
    window.PosterDesigner = { version: VERSION, mount };
})();
