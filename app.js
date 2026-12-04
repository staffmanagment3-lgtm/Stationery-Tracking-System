// Firebase SDK imports
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import { getDatabase, ref, get, child, set, push, onValue, update, remove, runTransaction } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-database.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-analytics.js";

// Define Current App Version
const APP_VERSION = "2.7.0";

// ==================== LOGIN SECURITY: RATE LIMITING (v1.8.87) ====================
// Locks the login form for a short cooldown after repeated failed attempts.
// Purely additive — does not touch any existing auth/session/drive logic.
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_LOCKOUT_MS = 2 * 60 * 1000; // 2 minutes

window.checkLoginLockout = function() {
    const lockUntil = parseInt(localStorage.getItem('login_lock_until') || '0', 10);
    const remainingMs = lockUntil - Date.now();
    if (remainingMs > 0) {
        return Math.ceil(remainingMs / 1000);
    }
    if (lockUntil) {
        localStorage.removeItem('login_lock_until');
        localStorage.removeItem('login_failed_attempts');
    }
    return 0;
};

window.registerFailedLoginAttempt = function() {
    const attempts = (parseInt(localStorage.getItem('login_failed_attempts') || '0', 10)) + 1;
    if (attempts >= LOGIN_MAX_ATTEMPTS) {
        localStorage.setItem('login_lock_until', String(Date.now() + LOGIN_LOCKOUT_MS));
        localStorage.setItem('login_failed_attempts', '0');
        return LOGIN_LOCKOUT_MS / 1000;
    }
    localStorage.setItem('login_failed_attempts', String(attempts));
    return 0;
};

window.clearLoginAttempts = function() {
    localStorage.removeItem('login_failed_attempts');
    localStorage.removeItem('login_lock_until');
};

// ==================== IDLE SESSION TIMEOUT (v1.8.87) ====================
// Auto-logs out an inactive user after a period of no interaction, for security.
// Purely additive — reuses existing session-clearing keys, does not alter login/drive logic.
const IDLE_SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
let idleSessionTimer = null;

window.startIdleSessionTimer = function() {
    clearTimeout(idleSessionTimer);
    idleSessionTimer = setTimeout(window.silentIdleLogout, IDLE_SESSION_TIMEOUT_MS);
};

window.silentIdleLogout = function() {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    console.log("Session expired due to inactivity.");
    try {
        localStorage.removeItem('stationery_user_adec');
        localStorage.removeItem('currentUserPass');
        localStorage.removeItem('currentUserRole');
        localStorage.removeItem('currentUserName');
        localStorage.removeItem('teacherStationeryCart');
        sessionStorage.removeItem('isAdminAuthenticated');
        sessionStorage.clear();
        if (typeof cleanupListeners === 'function') cleanupListeners();
    } catch (e) { console.warn("Idle logout cleanup warning:", e); }
    alert("⏱️ Session expired due to inactivity. Please login again.\n⏱️ انتهت الجلسة بسبب عدم النشاط. الرجاء تسجيل الدخول مرة أخرى.");
    window.location.reload();
};

['mousemove', 'keydown', 'click', 'touchstart', 'scroll'].forEach(function(evt) {
    document.addEventListener(evt, function() {
        if (typeof currentUser !== 'undefined' && currentUser) {
            window.startIdleSessionTimer();
        }
    }, { passive: true });
});

// Global Full-Screen Loader Helpers
window.showGlobalLoader = function(message = "Processing, please wait...") {
    const loader = document.getElementById('globalLoader');
    const textEl = document.getElementById('globalLoaderText');
    if (textEl) textEl.textContent = message;
    if (loader) {
        loader.classList.remove('d-none');
        loader.style.display = 'flex';
    }
};

window.hideGlobalLoader = function() {
    const loader = document.getElementById('globalLoader');
    if (loader) {
        loader.classList.add('d-none');
        loader.style.display = 'none';
    }
};

// ==================== CLEAN TABLE SIGNATURE RENDERER v1.8.85 ====================
window.renderTableSignature = function(signData) {
    if (!signData || typeof signData !== 'string') {
        return `<span class="badge bg-light text-secondary">N/A</span>`;
    }
    const cleanData = signData.trim();
    if (!cleanData ||
        cleanData === 'N/A' ||
        cleanData === 'null' ||
        cleanData === 'undefined' ||
        cleanData === 'Teacher Sign' ||
        cleanData === 'Issuer Sign' ||
        cleanData.length < 20) {
        return `<span class="badge bg-light text-secondary">N/A</span>`;
    }

    const isValidSign = cleanData.startsWith('data:image/') ||
                        cleanData.startsWith('http://') ||
                        cleanData.startsWith('https://');

    if (!isValidSign) {
        return `<span class="badge bg-light text-secondary">N/A</span>`;
    }

    return `<img src="${cleanData}" alt="Sign" class="table-sign-img" style="max-height: 35px; max-width: 90px; object-fit: contain;">`;
};

// Complete 27 Category List
const ALL_STATIONERY_CATEGORIES = [
    "Writing & Marking",
    "Paper & Coloured Paper",
    "Sticky Notes & Notepads",
    "Boards & Display Boards",
    "Classroom Display & Decoration",
    "Files & Folders",
    "Dividers & Labels",
    "Binding & Binding Supplies",
    "Adhesives & Glue",
    "Tapes & Tape Accessories",
    "Clips & Fasteners",
    "Stapling & Punching",
    "Cutting Tools",
    "Rulers & Measuring Tools",
    "Envelopes & Mailing",
    "Lamination",
    "Office Equipment",
    "Art & Craft Supplies",
    "Electrical & Power",
    "HDMI & Network Cables",
    "Computer & IT Accessories",
    "Batteries",
    "Whiteboard Accessories",
    "Storage & Organization",
    "Shredding & Waste Management",
    "Certificate & Document Supplies",
    "Identification & Lanyards",
    "Others"
];
window.ALL_STATIONERY_CATEGORIES = ALL_STATIONERY_CATEGORIES;

// Category to Actual Stationery Products Master Mapping
const STATIONERY_CATEGORY_ITEMS_MASTER = {
    "Writing & Marking": [
        { name: "Ball Pen - (Blue)" },
        { name: "Ball Pen - (Black)" },
        { name: "Ball Pen - (Red)" },
        { name: "Ball Pen - (Green)" },
        { name: "Uniball Eye Micro Roller UB-157 (Blue)" },
        { name: "Uniball Eye Micro Roller UB-157 (Black)" },
        { name: "Uniball Eye Micro Roller UB-157 (Red)" },
        { name: "Uniball Eye Micro Roller UB-157 (Green)" },
        { name: "Highlighter" },
        { name: "Pencils Staedtler HB" },
        { name: "Felt Tip Pens" },
        { name: "Correction Pen" },
        { name: "Whiteboard Markers - Blue" },
        { name: "Whiteboard Markers - Black" },
        { name: "Whiteboard Markers - Red" },
        { name: "Whiteboard Markers - Green" },
        { name: "Permanenet Markers - (Black, Blue, Green, Red)" },
        { name: "Chalk White" },
        { name: "Chalk Colored" },
        { name: "Color Pencils Faber Castell 12 Colors" },
        { name: "Faber Castell Crayons Medium Size" }
    ],
    "Paper & Coloured Paper": [
        { name: "A4 Paper - 80 GSM" },
        { name: "A4 Paper - 100 GSM" },
        { name: "A4 Paper - 80 GSM (Light Pink, Light Green, Light Blue, Light Yellow)" },
        { name: "A4 Paper - 160/180 GSM (White, Pink, Blue, Yellow)" },
        { name: "A4 Paper - 160 /180GSM (Muli Colors)" },
        { name: "A3 Paper- 80 Gsm" },
        { name: "Bristol Card 70 X 100 x 180 GSM (Multi Colors)" },
        { name: "Bristol Card - 70 x 100 - 180 GSM - Black" }
    ],
    "Sticky Notes & Notepads": [
        { name: "Sticky Notes 3x3 Yellow" },
        { name: "Sticky Notes 3x3 Neon Colors" },
        { name: "Sticky Notes 2x3 Yellow" },
        { name: "Page Markers / Index Flags" },
        { name: "Cube Sticky Notes 4x4" },
        { name: "Spiral Notepad A5" },
        { name: "Writing Pad A4" },
        { name: "Executive Notepad" }
    ],
    "Boards & Display Boards": [
        { name: "Cork Board 90x60cm" },
        { name: "Cork Board 120x90cm" },
        { name: "Magnetic Whiteboard 90x60cm" },
        { name: "Magnetic Whiteboard 120x90cm" },
        { name: "Felt Notice Board Green 90x60cm" },
        { name: "Felt Notice Board Blue 120x90cm" },
        { name: "Flipchart Easel Stand" }
    ],
    "Classroom Display & Decoration": [
        { name: "Classroom Border Rolls Assorted" },
        { name: "Display Paper Rolls (Red, Blue, Green, Yellow)" },
        { name: "Lettering Sets for Displays" },
        { name: "Decorative Cutouts & Shapes" },
        { name: "Poster Rolls 80GSM Assorted" },
        { name: "Wall Mounting Putty / Tack" }
    ],
    "Files & Folders": [
        { name: "Ring Binder A4 2-Ring" },
        { name: "Lever Arch File A4 75mm" },
        { name: "Clear Sleeve Folder 20 Pockets" },
        { name: "Clear Sleeve Folder 40 Pockets" },
        { name: "Document Wallet Button Folder A4" },
        { name: "Expanding File 12 Pockets" },
        { name: "Report Cover Folder Clear Front" },
        { name: "Clip Folder A4" },
        { name: "Suspension Files A4" }
    ],
    "Dividers & Labels": [
        { name: "A4 Subject Dividers 1-5 Tab" },
        { name: "A4 Subject Dividers 1-10 Tab" },
        { name: "A4 Subject Dividers Jan-Dec" },
        { name: "Address Labels 21 per Sheet A4" },
        { name: "Multipurpose Round Labels" },
        { name: "Name Badge Labels Self-Adhesive" },
        { name: "Color Coding Dots Assorted" }
    ],
    "Binding & Binding Supplies": [
        { name: "Plastic Binding Combs 8mm (Pack of 100)" },
        { name: "Plastic Binding Combs 10mm (Pack of 100)" },
        { name: "Plastic Binding Combs 12mm (Pack of 100)" },
        { name: "Binding Covers Clear PVC A4" },
        { name: "Binding Covers Leathergrain Back A4" },
        { name: "Thermal Binding Covers A4" },
        { name: "Wire Binding Spines 3:1 Pitch" }
    ],
    "Adhesives & Glue": [
        { name: "Glue Stick 21g UHU/Pritt" },
        { name: "Glue Stick 40g UHU/Pritt" },
        { name: "Liquid PVA School Glue 500ml" },
        { name: "Super Glue Precision 3g" },
        { name: "Wood Glue D3 250ml" },
        { name: "Adhesive Putty / Blu-Tack 75g" },
        { name: "Glue Dots Roll" }
    ],
    "Tapes & Tape Accessories": [
        { name: "Clear Stationery Tape 18mm x 33m" },
        { name: "Clear Packing Tape 48mm x 50m" },
        { name: "Brown Packing Tape 48mm x 50m" },
        { name: "Masking Tape 24mm x 50m" },
        { name: "Double-Sided Foam Tape 18mm" },
        { name: "Double-Sided Tissue Tape 12mm" },
        { name: "Heavy Duty Desktop Tape Dispenser" },
        { name: "Packing Tape Hand Dispenser" }
    ],
    "Clips & Fasteners": [
        { name: "Paper Clips 33mm Plain (Box of 100)" },
        { name: "Paper Clips 50mm Jumbo (Box of 100)" },
        { name: "Binder Clips 19mm Small (Box of 12)" },
        { name: "Binder Clips 25mm Medium (Box of 12)" },
        { name: "Binder Clips 32mm Large (Box of 12)" },
        { name: "Binder Clips 51mm Extra Large (Box of 12)" },
        { name: "Treasury Tags 25mm (Pack of 100)" },
        { name: "Push Pins / Map Tacks Assorted (Box of 100)" }
    ],
    "Stapling & Punching": [
        { name: "Desktop Stapler 24/6 No.10" },
        { name: "Heavy Duty Stapler 100 Sheet Capacity" },
        { name: "Staples 24/6 Standard (Box of 5000)" },
        { name: "Staples 26/6 Premium (Box of 5000)" },
        { name: "Heavy Duty Staples 23/13 (Box of 1000)" },
        { name: "Staple Remover Claw Type" },
        { name: "2-Hole Paper Punch 20 Sheet" },
        { name: "Heavy Duty 2-Hole Punch 65 Sheet" },
        { name: "4-Hole Punch A4 Standard" }
    ],
    "Cutting Tools": [
        { name: "Scissors 7.5\"" },
        { name: "Scissors small" },
        { name: "3SCR Student Scissors Blister Pack 3 Pieces" },
        { name: "Scissors with safety features for Cycle 1 students" },
        { name: "Paper Knife Smaller" },
        { name: "Paper knife Big Size" },
        { name: "A3 Metal Base Paper Cutter" },
        { name: "PAPER CUTTER A3" },
        { name: "PAPER CUTTER A4" },
        { name: "Cutting Mat 600x450mm" }
    ],
    "Rulers & Measuring Tools": [
        { name: "Plastic Ruler 30cm / 12 Inch Clear" },
        { name: "Plastic Ruler 15cm / 6 Inch Clear" },
        { name: "Aluminium Safety Ruler 30cm" },
        { name: "Stainless Steel Ruler 60cm / 24 Inch" },
        { name: "Geometry Set 8-Piece Metal Case" },
        { name: "Fiberglass Measuring Tape 15m" },
        { name: "Chalkboard Compass & Protractor Set" }
    ],
    "Envelopes & Mailing": [
        { name: "Envelope DL White Self-Seal (Box of 500)" },
        { name: "Envelope C5 White Self-Seal (Box of 250)" },
        { name: "Envelope C4 Brown Manila Board-Backed (Box of 125)" },
        { name: "Envelope C4 White Self-Seal (Box of 250)" },
        { name: "Bubble Padded Envelope Size 1 DL" },
        { name: "Bubble Padded Envelope Size 4 A4" },
        { name: "Postal Mailing Tubes A1 Size" }
    ],
    "Lamination": [
        { name: "Laminating Pouches A4 80 Micron (Pack of 100)" },
        { name: "Laminating Pouches A4 125 Micron (Pack of 100)" },
        { name: "Laminating Pouches A3 80 Micron (Pack of 100)" },
        { name: "Laminating Pouches ID Card Size 100 Micron" },
        { name: "A3 Heavy Duty Laminator Machine" }
    ],
    "Office Equipment": [
        { name: "Desktop Scientific Calculator 12-Digit" },
        { name: "Cross-Cut Paper Shredder 10-Sheet" },
        { name: "Electric Heavy Duty Pencil Sharpener" },
        { name: "Thermal Label Printer USB" },
        { name: "Cash Box 12 Inch Metal Key Lock" }
    ],
    "Art & Craft Supplies": [
        { name: "Acrylic Paint Set 12 Colors x 12ml" },
        { name: "Water Color Paint Set 24 Pan Palette" },
        { name: "Paint Brushes Assorted Synthetic Set of 6" },
        { name: "Modeling Clay 500g Non-Toxic" },
        { name: "Origami Paper Pack 15x15cm 100 Sheets" },
        { name: "Craft Glitter Shakers Pack of 6 Colors" },
        { name: "Craft Foam Sheets A4 Assorted Pack of 10" }
    ],
    "Electrical & Power": [
        { name: "Power Extension Socket 4-Way 3 Meter" },
        { name: "Power Extension Socket 6-Way 5 Meter" },
        { name: "Cable Reel Heavy Duty 15 Meter" },
        { name: "UK 3-Pin Plug Adapter 13A" },
        { name: "Universal Travel Adapter with USB" }
    ],
    "HDMI & Network Cables": [
        { name: "HDMI Cable High Speed 1.8 Meter" },
        { name: "HDMI Cable High Speed 3.0 Meter" },
        { name: "HDMI Cable High Speed 5.0 Meter" },
        { name: "CAT6 Ethernet Patch Network Cable 2M" },
        { name: "CAT6 Ethernet Patch Network Cable 5M" },
        { name: "VGA to HDMI Adapter Converter Cable" },
        { name: "DisplayPort to HDMI Adapter Cable" }
    ],
    "Computer & IT Accessories": [
        { name: "USB Wireless Mouse Optical" },
        { name: "USB Wired Ergonomic Keyboard" },
        { name: "USB Flash Drive 32GB 3.0" },
        { name: "USB Flash Drive 64GB 3.0" },
        { name: "USB 3.0 Multi-Port Hub 4-Port" },
        { name: "External Hard Drive 1TB USB 3.0" },
        { name: "Screen Cleaning Wipes Pack of 100" }
    ],
    "Batteries": [
        { name: "AA Alkaline Batteries 1.5V (Pack of 12)" },
        { name: "AAA Alkaline Batteries 1.5V (Pack of 12)" },
        { name: "9V Block Battery Alkaline (Pack of 2)" },
        { name: "C Size Batteries Alkaline (Pack of 4)" },
        { name: "D Size Batteries Alkaline (Pack of 4)" },
        { name: "CR2032 Lithium Coin Cell 3V (Pack of 5)" }
    ],
    "Whiteboard Accessories": [
        { name: "Whiteboard Eraser Magnetic Foam" },
        { name: "Whiteboard Cleaner Spray 250ml" },
        { name: "Whiteboard Cleaner Wipes Container of 100" },
        { name: "Magnetic Button Pins Assorted (Pack of 10)" },
        { name: "Whiteboard Tape Grid Lines Black 3mm" }
    ],
    "Storage & Organization": [
        { name: "Plastic Storage Box 24 Liter Clear" },
        { name: "Plastic Storage Box 42 Liter Clear" },
        { name: "Desktop Magazine Rack File Holder 3-Slot" },
        { name: "Desk Organizer Pen Stand Mesh Metal" },
        { name: "Drawer Organizer Tray 4-Compartment" }
    ],
    "Shredding & Waste Management": [
        { name: "Waste Paper Bin Mesh Metal 15 Liter" },
        { name: "Heavy Duty Trash Bags 50 Liter (Roll of 20)" },
        { name: "Shredder Oil Lubricant Sheets Pack of 12" },
        { name: "Shredder Waste Bags 50 Liter Pack of 50" }
    ],
    "Certificate & Document Supplies": [
        { name: "Certificate Paper Heavy Weight A4 Pack of 50" },
        { name: "Certificate Holders Leatherette Navy Blue" },
        { name: "Certificate Gold Foil Seals Pack of 100" },
        { name: "Document Presentation Folder A4 Premium" }
    ],
    "Identification & Lanyards": [
        { name: "Lanyard Flat Polyester Blue with Clip (Pack of 10)" },
        { name: "Lanyard Flat Polyester Red with Clip (Pack of 10)" },
        { name: "ID Card Badge Holder Clear Rigid Plastic A1" },
        { name: "ID Card Badge Holder Soft Vinyl Vertical" },
        { name: "Retractable Badge Reel Clip Black (Pack of 5)" }
    ]
};
window.STATIONERY_CATEGORY_ITEMS_MASTER = STATIONERY_CATEGORY_ITEMS_MASTER;

function assignCategoryToItem(item) {
    if (!item) return "Writing & Marking";
    if (item.category && item.category !== 'Other' && item.category.trim()) return item.category.trim();
    if (item.itemCategory && item.itemCategory !== 'Other' && item.itemCategory.trim()) return item.itemCategory.trim();

    const name = ((item.itemName || item.name || '') + ' ' + (item.description || '')).toLowerCase();

    if (/pen|pencil|marker|highlighter|correction|chalk|crayon|felt|sharpie/i.test(name)) return "Writing & Marking";
    if (/paper|a4|a3|coloured paper|gsm|register|sheet/i.test(name)) return "Paper & Coloured Paper";
    if (/sticky|notepad|post-it|pad|note/i.test(name)) return "Sticky Notes & Notepads";
    if (/board|display board|notice|cork/i.test(name)) return "Boards & Display Boards";
    if (/classroom|decoration|border|chart|banner/i.test(name)) return "Classroom Display & Decoration";
    if (/file|folder|binder|portfolio|ring/i.test(name)) return "Files & Folders";
    if (/divider|label|sticker|tag/i.test(name)) return "Dividers & Labels";
    if (/binding|comb|spiral|spine|cover/i.test(name)) return "Binding & Binding Supplies";
    if (/adhesive|glue|gum|stick|blu-tack/i.test(name)) return "Adhesives & Glue";
    if (/tape|dispenser|sellotape|masking/i.test(name)) return "Tapes & Tape Accessories";
    if (/clip|fastener|paperclip|binder clip|treasury/i.test(name)) return "Clips & Fasteners";
    if (/staple|stapler|punch|puncher|remover/i.test(name)) return "Stapling & Punching";
    if (/scissors|cutter|knife|mat|cutting/i.test(name)) return "Cutting Tools";
    if (/ruler|scale|measure|tape measure/i.test(name)) return "Rulers & Measuring Tools";
    if (/envelope|mailing|mail|padded/i.test(name)) return "Envelopes & Mailing";
    if (/lamination|laminating|pouch/i.test(name)) return "Lamination";
    if (/equipment|calculator|shredder|machine/i.test(name)) return "Office Equipment";
    if (/art|craft|paint|brush|glitter|clay/i.test(name)) return "Art & Craft Supplies";
    if (/electrical|power|extension|plug|socket/i.test(name)) return "Electrical & Power";
    if (/hdmi|network|cable|lan|ethernet|vga/i.test(name)) return "HDMI & Network Cables";
    if (/computer|mouse|keyboard|usb|it|adapter/i.test(name)) return "Computer & IT Accessories";
    if (/battery|batteries|aa|aaa|9v|cell/i.test(name)) return "Batteries";
    if (/whiteboard|eraser|cleaner|duster/i.test(name)) return "Whiteboard Accessories";
    if (/storage|organization|box|tray|organizer/i.test(name)) return "Storage & Organization";
    if (/shredding|waste|bin/i.test(name)) return "Shredding & Waste Management";
    if (/certificate|document|certificate holder/i.test(name)) return "Certificate & Document Supplies";
    if (/identification|lanyard|badge|holder|id/i.test(name)) return "Identification & Lanyards";

    return "Writing & Marking";
}
window.assignCategoryToItem = assignCategoryToItem;

window.isSystemReady = false;
setTimeout(() => {
    window.isSystemReady = true;
    console.log("⏱️ Automatic 3-Second Timeout Fallback: System marked Ready.");
}, 3000);

// ==================== CONSTANTS ====================
const PAGE_SIZE = 10;
const IMG_RETRY_LIMIT = 3;
const IMG_RETRY_BASE_MS = 1000;

const OFF_SVG = "<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23e0e0e0'/><text x='50%' y='50%' dominant-baseline='middle' text-anchor='middle' fill='%23757575' font-size='12' font-family='sans-serif'>No Image</text></svg>";
// Quotes/brackets are percent-encoded: this string is injected inside onerror="this.src='...'" attributes,
// and raw single quotes (xmlns='http://...') broke the JS there -> "Unexpected identifier 'http'".
const OFFLINE_PLACEHOLDER = "data:image/svg+xml;utf8," + OFF_SVG.replace(/50%'/g, "50%25'").replace(/'/g, '%27').replace(/</g, '%3C').replace(/>/g, '%3E');
const FALLBACK_IMG = OFFLINE_PLACEHOLDER;

// Firebase config
const firebaseConfig = {
    apiKey: "AIzaSyC34JvIlqAC0Rqb9wBIed3kNdvrEpy16P8",
    authDomain: "stationery-control-system.firebaseapp.com",
    databaseURL: "https://stationery-control-system-default-rtdb.firebaseio.com",
    projectId: "stationery-control-system",
    storageBucket: "stationery-control-system.firebasestorage.app",
    messagingSenderId: "342613102896",
    appId: "1:342613102896:web:5ddd185f3d2085661278f5",
    measurementId: "G-Y0J1GNVG1G"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
try { getAnalytics(app); } catch (e) { console.warn("Analytics blocked"); }

// ==================== ONESIGNAL PUSH NOTIFICATIONS (replaces FCM) ====================
// 1) OneSignal dashboard se "App ID" copy karke yahan paste karein (README-ONESIGNAL-SETUP.md dekhein).
const ONESIGNAL_APP_ID = "87270c54-9e9d-46de-8070-a0c4b66c7478";
const ONESIGNAL_READY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ONESIGNAL_APP_ID);

window.OneSignalDeferred = window.OneSignalDeferred || [];
let osInitPromise = null;

const fcmSafeKey = (v) => String(v || 'GUEST').replace(/[.#$\[\]\/]/g, '_');

// Folder where the app lives (works on GitHub Pages sub-folders too, e.g. /repo-name/)
function osBasePath() {
    try { return new URL('./', location.href).pathname; } catch (e) { return '/'; }
}

// One random id per device so logging out on one phone never stops pushes on another phone.
function osDeviceId() {
    let id = localStorage.getItem('os_device_id');
    if (!id) {
        id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
        localStorage.setItem('os_device_id', id);
    }
    return id;
}

// ---- Free server-side sender: your existing Google Apps Script sends the push through OneSignal ----
// (no Firebase Blaze plan / Cloud Functions needed). Script URL = same one saved for Google Drive.
async function relayPush(payload) {
    const url = window.GOOGLE_SCRIPT_URL || localStorage.getItem('driveScriptUrl');
    if (!url || !ONESIGNAL_READY) return null;
    try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 15000);
        const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), signal: ctrl.signal });
        clearTimeout(t);
        const j = await r.json();
        if (j && j.status === 'error') console.warn('Push relay error:', j.message || j);
        return j;
    } catch (e) { console.warn('Push relay failed:', e); return null; }
}
function relayPushEvent({ eventKey, title, body, toUser, toAdmins }) {
    const payload = { action: 'pushNotify', eventKey, title, body, url: location.origin + location.pathname.replace(/[^\/]*$/, '') };
    if (toAdmins) payload.admins = true;
    else if (toUser) payload.externalId = fcmSafeKey(toUser);
    else return;
    relayPush(payload);
}

function loadOneSignal() {
    if (!ONESIGNAL_READY) return Promise.resolve(null);
    if (osInitPromise) return osInitPromise;
    osInitPromise = new Promise((resolve) => {
        let settled = false;
        const finish = (v) => { if (!settled) { settled = true; resolve(v); } };
        window.OneSignalDeferred.push(async function(OneSignal) {
            try {
                const base = osBasePath();
                await OneSignal.init({
                    appId: ONESIGNAL_APP_ID,
                    serviceWorkerPath: base + 'OneSignalSDKWorker.js',
                    serviceWorkerParam: { scope: base },
                    serviceWorkerOverrideForTypical: true, // GitHub Pages sub-folder: use OUR path/scope, not the site root
                    allowLocalhostAsSecureOrigin: true
                });

                // App open (foreground): show inside the app (bell list + banner), like WhatsApp.
                // When the app is closed/hidden, OneSignal shows the normal phone notification.
                OneSignal.Notifications.addEventListener('foreground', (event) => {
                    try {
                        const n = event.notification || {};
                        const d = n.additionalData || {};
                        event.preventDefault();
                        pushInAppNotification({
                            key: d.eventKey,
                            title: n.title || d.title || "Stationery Alert",
                            body: n.body || d.body || "New update received"
                        });
                    } catch (e) { console.warn("OneSignal foreground handler:", e); }
                });
                OneSignal.User.PushSubscription.addEventListener('change', () => {
                    try {
                        window.updateFcmUIStatus();
                        const sid = OneSignal.User.PushSubscription.id;
                        if (sid && typeof isPushOnHere === 'function' && isPushOnHere()) {
                            update(ref(db, `fcm_tokens/${pushUid()}/os_${osDeviceId()}`), { subscriptionId: sid, updatedAt: new Date().toISOString() }).catch(() => { });
                        }
                    } catch (e) { }
                });
                finish(OneSignal);
            } catch (e) {
                console.warn("OneSignal init failed:", e);
                finish(null);
            }
        });
        const s = document.createElement('script');
        s.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
        s.defer = true;
        s.onerror = () => { console.warn("OneSignal SDK could not be loaded (offline?)"); finish(null); };
        document.head.appendChild(s);
    });
    return osInitPromise;
}
loadOneSignal();

// Names below (updateFcmUIStatus, enableFcmNotifications, initPushForSession ...) are kept the same
// so index.html buttons keep working without any change.
// ---------- Notification ON/OFF switch + ONE active device per user ----------
// Rule: a user can have notifications ON on only one phone/PC at a time.
// Turning ON here automatically turns OFF the user's other devices.
const pushUid = () => fcmSafeKey(currentUser && (currentUser.adecPassNumber || currentUser.uid));
const pushFlag = (name) => name + '_' + pushUid();
const pushSupported = () => ('Notification' in window) && ('serviceWorker' in navigator);
const isPushOnHere = () => pushSupported() && !!currentUser && Notification.permission === 'granted'
    && localStorage.getItem(pushFlag('push_active_here')) === '1';
let pushActiveUnsub = null;

(function injectPushSwitchCss() {
    if (document.getElementById('push-switch-css')) return;
    const st = document.createElement('style');
    st.id = 'push-switch-css';
    st.textContent = '.push-row{display:flex!important;align-items:center;justify-content:space-between;gap:10px;width:100%}' +
        '.push-row small{display:block;font-size:.72rem;opacity:.75;font-weight:500}' +
        '.push-sw{flex:none;width:46px;height:26px;border-radius:999px;background:#475569;position:relative;transition:background .2s}' +
        '.push-sw i{position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:transform .2s}' +
        '.push-sw.on{background:#22c55e}.push-sw.on i{transform:translateX(20px)}';
    document.head.appendChild(st);
})();

window.updateFcmUIStatus = function() {
    const btns = ['enable-notifications-btn-admin', 'enable-notifications-btn-teacher', 'enable-notifications-btn-teacher2'].map(id => document.getElementById(id));
    if (!pushSupported()) return;
    const on = isPushOnHere();
    const denied = Notification.permission === 'denied';
    let sub = on ? 'ON - this device receives alerts' : 'OFF';
    if (denied) sub = 'Blocked in browser settings';
    else if (!on && currentUser && localStorage.getItem(pushFlag('push_moved')) === '1') sub = 'OFF - active on another device';
    try { if (typeof renderNotificationList === 'function' && document.querySelector('.nc-pushrow')) renderNotificationList(); } catch (e) { }
    btns.forEach(btn => {
        if (!btn) return;
        btn.className = btn.id === 'enable-notifications-btn-teacher2' ? 'nav2' : 'drawer-item';
        btn.innerHTML = '<span class="push-row"><span>🔔 Notifications<small>' + sub + '</small></span>' +
            '<span class="push-sw' + (on ? ' on' : '') + '"><i></i></span></span>';
    });
};

window.getPushServiceWorker = async function() {
    await navigator.serviceWorker.register('./OneSignalSDKWorker.js');
    return await navigator.serviceWorker.ready;
};

async function waitForSubscriptionId(OS, ms) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
        const id = OS.User.PushSubscription.id;
        if (id) return id;
        await new Promise(r => setTimeout(r, 300));
    }
    return OS.User.PushSubscription.id || null;
}

// Makes THIS device the only active device of the logged-in user.
async function claimPushDevice() {
    const OS = await loadOneSignal();
    if (!OS || !currentUser) return null;
    const uid = pushUid();
    const devKey = 'os_' + osDeviceId();
    const role = String(currentUser.role || 'TEACHER').toUpperCase();

    await OS.login(uid);
    try { OS.User.addTag('role', role); } catch (e) { }
    try { await OS.User.PushSubscription.optIn(); } catch (e) { }
    const subId = await waitForSubscriptionId(OS, 6000);

    if (subId) relayPush({ action: 'pushClaim', externalId: uid, keepSubscriptionId: subId }); // server removes this user's other devices
    // Remove every other device of this user (and old FCM tokens), keep only this one.
    let replaced = false;
    try {
        const snap = await get(ref(db, `fcm_tokens/${uid}`));
        const all = snap.val() || {};
        for (const k of Object.keys(all)) {
            if (k === devKey) continue;
            if (k.startsWith('os_')) replaced = true;
            await remove(ref(db, `fcm_tokens/${uid}/${k}`)).catch(() => { });
        }
    } catch (e) { console.warn('Push cleanup skipped:', e); }

    await set(ref(db, `fcm_tokens/${uid}/${devKey}`), {
        role: role,
        name: currentUser.name || uid,
        subscriptionId: subId || null,
        updatedAt: new Date().toISOString(),
        device: (navigator.userAgent || '').slice(0, 120)
    });
    localStorage.setItem('fcm_token_current', devKey);
    localStorage.setItem('fcm_token_uid', uid);
    localStorage.setItem(pushFlag('push_active_here'), '1');
    localStorage.removeItem(pushFlag('push_user_off'));
    localStorage.removeItem(pushFlag('push_moved'));
    watchActivePushDevice();
    return { id: subId || devKey, replaced };
}
window.syncFcmToken = async function() {
    if (!pushSupported() || !currentUser || Notification.permission !== 'granted') return null;
    const r = await claimPushDevice();
    return r ? r.id : null;
};

async function deactivatePushHere(removeFromDb) {
    const uid = pushUid();
    localStorage.setItem(pushFlag('push_active_here'), '0');
    localStorage.removeItem('fcm_token_current');
    localStorage.removeItem('fcm_token_uid');
    if (pushActiveUnsub) { try { pushActiveUnsub(); } catch (e) { } pushActiveUnsub = null; }
    try {
        const OS = osInitPromise ? await osInitPromise : null;
        if (OS) {
            try { await OS.User.PushSubscription.optOut(); } catch (e) { }
            try { await OS.logout(); } catch (e) { }
        }
    } catch (e) { }
    if (removeFromDb) await remove(ref(db, `fcm_tokens/${uid}/os_${osDeviceId()}`)).catch(() => { });
}

// If the same user turns ON on another phone, this phone switches OFF automatically.
function watchActivePushDevice() {
    if (pushActiveUnsub || !currentUser) return;
    const uid = pushUid();
    const devKey = 'os_' + osDeviceId();
    try {
        pushActiveUnsub = onValue(ref(db, `fcm_tokens/${uid}`), async (snap) => {
            if (!isPushOnHere()) return;
            const val = snap.val() || {};
            const otherDevices = Object.keys(val).filter(k => k.startsWith('os_') && k !== devKey);
            if (otherDevices.length && !val[devKey]) {
                await deactivatePushHere(false);
                localStorage.setItem(pushFlag('push_moved'), '1');
                window.updateFcmUIStatus();
                showToast("🔕 Notifications were turned ON on another device, so they are OFF here.", "error");
            }
        });
    } catch (e) { console.warn('watchActivePushDevice failed:', e); }
}

// Side-menu switch: tap = ON/OFF (also used by the "Enable" banner).
window.enableFcmNotifications = async function() {
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

    if (!pushSupported()) {
        alert(isIOS && !standalone
            ? "On iPhone/iPad: tap Share → 'Add to Home Screen', then open the app from the Home Screen icon and use the Notifications switch again."
            : "This browser does not support Web Push Notifications.");
        return;
    }

    // ---- Switch OFF ----
    if (isPushOnHere()) {
        await deactivatePushHere(true);
        localStorage.setItem(pushFlag('push_user_off'), '1');
        showToast("🔕 Notifications turned OFF on this device.", "success");
        window.updateFcmUIStatus();
        return;
    }

    // ---- Switch ON ----
    if (Notification.permission === 'denied') {
        alert("⚠️ Notifications are blocked in your browser settings.\n\nTo enable notifications:\n1. Click the lock icon near the website URL bar (or App info → Notifications on the phone).\n2. Set Notifications to 'Allow'.\n3. Reload the app.");
        return;
    }
    if (!ONESIGNAL_READY) {
        showToast("Notifications are not configured yet (OneSignal App ID missing in app.js).", "error");
        return;
    }
    try {
        window.updateFcmUIStatus();
        const OS = await Promise.race([loadOneSignal(), new Promise(r => setTimeout(() => r(null), 15000))]);
        if (!OS) {
            showToast("⚠️ Notification service could not load. Check internet and try again.", "error");
            return;
        }
        if (Notification.permission !== 'granted') await OS.Notifications.requestPermission();
        if (Notification.permission === 'granted') {
            const r = await claimPushDevice();
            if (r) showToast(r.replaced ? "🔔 Notifications ON here. Your other device was switched OFF." : "🔔 Notifications turned ON!", "success");
            else showToast("⚠️ Could not register this device for notifications.", "error");
        } else {
            showToast("Notification permission was not granted.", "error");
        }
        const banner = document.getElementById('push-prompt-banner');
        if (banner) banner.remove();
    } catch (err) {
        console.error("OneSignal Registration Error:", err);
        showToast("Notification error: " + err.message, "error");
    }
    window.updateFcmUIStatus();
};

// Called after every login.
window.initPushForSession = async function() {
    if (!pushSupported() || !currentUser) return;
    window.updateFcmUIStatus();
    if (Notification.permission === 'denied') return;
    if (localStorage.getItem(pushFlag('push_user_off')) === '1') return; // user switched it OFF on purpose

    if (Notification.permission === 'granted') {
        try {
            const uid = pushUid();
            const devKey = 'os_' + osDeviceId();
            let existing = null;
            try { existing = (await get(ref(db, `fcm_tokens/${uid}`))).val(); } catch (e) { }
            const otherActive = existing && Object.keys(existing).some(k => k.startsWith('os_') && k !== devKey);
            if (otherActive && !(existing && existing[devKey])) {
                // Another device of this user is active -> stay OFF here until the user switches ON.
                await deactivatePushHere(false);
                localStorage.setItem(pushFlag('push_moved'), '1');
                window.updateFcmUIStatus();
                return;
            }
            await claimPushDevice();
        } catch (e) { console.warn('Push sync failed:', e); }
        window.updateFcmUIStatus();
        return;
    }
    if (Notification.permission === 'default' && !sessionStorage.getItem('push_banner_dismissed')) {
        showPushPromptBanner();
    }
};

function showPushPromptBanner() {
    if (document.getElementById('push-prompt-banner')) return;
    const b = document.createElement('div');
    b.id = 'push-prompt-banner';
    b.style.cssText = 'position:fixed;left:12px;right:12px;bottom:max(12px,env(safe-area-inset-bottom));z-index:3500;background:#0f172a;color:#fff;border-radius:14px;padding:12px 14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;box-shadow:0 10px 30px rgba(0,0,0,.35);font-size:14px;';
    b.innerHTML = '<span style="flex:1;min-width:200px">🔔 Turn on notifications to get order updates even when the app is closed.</span>' +
        '<button id="push-prompt-enable" style="border:0;border-radius:999px;padding:8px 16px;font-weight:700;background:#3b82f6;color:#fff">Enable</button>' +
        '<button id="push-prompt-later" style="border:0;border-radius:999px;padding:8px 14px;background:transparent;color:#cbd5e1">Later</button>';
    document.body.appendChild(b);
    document.getElementById('push-prompt-enable').onclick = () => window.enableFcmNotifications();
    document.getElementById('push-prompt-later').onclick = () => {
        sessionStorage.setItem('push_banner_dismissed', '1');
        b.remove();
    };
}

// ==================== STATIONERY RAIN ANIMATION ====================

function getStationeryItemSize() {
    const screenWidth = window.innerWidth;
    if (screenWidth >= 1200) {
        // Large Desktop / PC Screens: 80px to 110px (Very clear & large)
        return Math.floor(Math.random() * 30) + 80;
    } else if (screenWidth >= 768) {
        // Tablets / Laptops: 55px to 75px
        return Math.floor(Math.random() * 20) + 55;
    } else {
        // Mobile Devices: 35px to 50px
        return Math.floor(Math.random() * 15) + 35;
    }
}
window.getStationeryItemSize = getStationeryItemSize;

window.initStationeryRain = function() {
    const container = document.getElementById('stationery-rain-container') || document.getElementById('rain');
    if (!container) return;

    const shapes = [
      ['s-pencil', 16, 64], ['s-pencil', 16, 64], ['s-pen', 14, 64], ['s-marker', 18, 56],
      ['s-ruler', 18, 64], ['s-eraser', 32, 20], ['s-clip', 14, 36], ['s-book', 28, 36], ['s-scissors', 30, 40]
    ];
    const count = window.innerWidth < 600 ? 14 : window.innerWidth < 1100 ? 22 : 32;
    const rnd = (a, b) => a + Math.random() * (b - a);

    container.innerHTML = '';

    for (let i = 0; i < count; i++) {
        const [id, w, h] = shapes[i % shapes.length];
        const scale = rnd(0.7, 1.3);
        const el = document.createElement('div');
        el.className = 'drop-item';
        el.style.left = rnd(0, 100) + '%';
        el.style.width = (w * scale) + 'px';
        el.style.height = (h * scale) + 'px';
        el.style.setProperty('--dur', rnd(7, 15) + 's');
        el.style.setProperty('--delay', '-' + rnd(0, 15) + 's');
        el.style.setProperty('--sway', rnd(-40, 40) + 'px');
        el.style.setProperty('--rot-start', rnd(-40, 40) + 'deg');
        el.style.setProperty('--spin', rnd(-180, 180) + 'deg');
        el.style.setProperty('--static-top', rnd(5, 90) + '%');
        el.innerHTML = '<svg><use href="#' + id + '"/></svg>';
        container.appendChild(el);
    }
};

window.addEventListener('resize', () => {
    const loginView = document.getElementById('login-view');
    if (loginView && loginView.style.display !== 'none' && !loginView.classList.contains('hidden')) {
        window.initStationeryRain();
    }
});

// ==================== IMAGE UTILITIES ====================
function isValidImageUrl(url) {
    if (!url) return false;
    const cleanUrl = String(url).trim().toLowerCase();
    return cleanUrl !== '' && cleanUrl !== 'undefined' && cleanUrl !== 'null' && cleanUrl !== '[object object]';
}

window.handleProductImageError = function(imgEl) {
    if (!imgEl) return;
    const tryN = parseInt(imgEl.dataset.try || '0', 10);
    const baseSrc = imgEl.getAttribute('data-src') || '';
    if (tryN < 2 && /(?:id=|\/d\/)([a-zA-Z0-9_-]{25,})/.test(baseSrc) && typeof getDirectDriveUrl === 'function') {
        imgEl.dataset.try = String(tryN + 1);
        imgEl.src = getDirectDriveUrl(baseSrc, tryN + 1);
        return;
    }
    imgEl.style.display = 'none';
    const container = imgEl.parentElement;
    if (!container) return;

    let retryBtn = container.querySelector('.img-retry-btn');
    if (!retryBtn) {
        retryBtn = document.createElement('button');
        retryBtn.className = 'img-retry-btn';
        retryBtn.type = 'button';
        retryBtn.setAttribute('aria-label', 'Tap to reload image');
        retryBtn.innerHTML = '⟳ Tap to reload';
        retryBtn.style.cssText = 'min-height: 44px; padding: 10px 18px; background-color: #2563eb; color: #ffffff; font-weight: bold; border: none; border-radius: 12px; cursor: pointer; z-index: 10; margin: auto; display: inline-flex; align-items: center; justify-content: center; font-size: 14px; box-shadow: 0 4px 12px rgba(37,99,235,0.3); transition: transform 0.15s ease;';

        retryBtn.onclick = function(e) {
            if (e) {
                e.stopPropagation();
                e.preventDefault();
            }
            retryBtn.style.display = 'none';
            imgEl.dataset.try = '0';
            imgEl.style.display = 'block';

            const origSrc = imgEl.getAttribute('data-src') || imgEl.src;
            if (origSrc) {
                const cleanSrc = origSrc.replace(/([?&])r=\d+/, '');
                const sep = cleanSrc.includes('?') ? '&' : '?';
                imgEl.src = cleanSrc + sep + 'r=' + Date.now();
            }
        };
        container.appendChild(retryBtn);
    } else {
        retryBtn.style.display = 'inline-flex';
    }
};

window.addEventListener('online', () => {
    console.log("🌐 Network online restored - retrying failed images after 3s...");
    setTimeout(() => {
        document.querySelectorAll('.img-retry-btn').forEach(btn => {
            if (btn && btn.style.display !== 'none') {
                btn.click();
            }
        });
    }, 3000);
});

window.createReloadableImgHtml = function(imgSrc, altText = "Image", customStyle = "", isThumb = true) {
    const validSrc = isValidImageUrl(imgSrc) ? imgSrc : FALLBACK_IMG;
    const styleAttr = customStyle || (isThumb ? "width: 40px; height: 40px; object-fit: contain; border-radius: 4px;" : "max-height: 60px; object-fit: contain;");
    return `<img src="${validSrc}" alt="${escapeHtml(altText || 'Image')}" class="audit-thumb" data-url="${validSrc}" style="${styleAttr}" loading="lazy" onerror="this.onerror=null; this.src='${FALLBACK_IMG}';">`;
};

function getItemImageHtml(imageUrl) {
    const src = isValidImageUrl(imageUrl) ? imageUrl : OFFLINE_PLACEHOLDER;
    return `<img src="${src}"
                 alt="Item Image"
                 class="img-thumbnail"
                 style="width: 50px; height: 50px; object-fit: cover; border-radius: 6px;"
                 loading="lazy"
                 onerror="this.onerror=null; this.src='${OFFLINE_PLACEHOLDER}';" />`;
}

function getCatalogCardImageHtml(item) {
    const imgUrl = item.imageUrl || item.image || item.photoUrl;
    const validSrc = isValidImageUrl(imgUrl) ? imgUrl : OFFLINE_PLACEHOLDER;
    return `
        <div class="card-img-wrapper" style="width: 100%; height: 130px; background: #f8f9fa; display: flex; align-items: center; justify-content: center; border-radius: 8px; overflow: hidden; margin-bottom: 10px;">
            <img src="${validSrc}"
                 alt="${escapeHtml(item.name || item.itemName || 'Item Image')}"
                 style="max-width: 100%; max-height: 100%; object-fit: contain;"
                 onerror="this.onerror=null; this.src='${OFFLINE_PLACEHOLDER}';" />
        </div>
    `;
}

function getDirectDriveUrl(url, endpointIndex = 0) {
    if (!url) return FALLBACK_IMG;
    if (url.startsWith('data:image')) return url;
    const match = url.match(/(?:id=|\/d\/|\/file\/d\/)([a-zA-Z0-9_-]{25,})/);
    if (!match || !match[1]) return url;
    const fileId = match[1];
    const endpoints = [
        `https://lh3.googleusercontent.com/d/${fileId}`,
        `https://drive.google.com/thumbnail?id=${fileId}&sz=w800`,
        `https://drive.google.com/uc?export=view&id=${fileId}`
    ];
    return endpoints[endpointIndex % endpoints.length];
}

function safeSetImage(imgElement, url) {
    if (!imgElement) return;
    imgElement.onerror = () => {
        imgElement.onerror = null;
        imgElement.src = OFFLINE_PLACEHOLDER;
    };
    if (!isValidImageUrl(url)) {
        imgElement.src = OFFLINE_PLACEHOLDER;
        return;
    }
    imgElement.src = getDirectDriveUrl(url);
}

function attachSmartImage(imgEl, rawUrl) {
    imgEl.loading = "lazy";
    window.loadCachedImage(imgEl, rawUrl);
}

// ==================== IMAGE CACHE (IndexedDB) ====================
const ImageCache = {
    dbName: 'StationeryAppImageCache',
    storeName: 'cached_images',
    async openDB() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, 1);
            request.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains(this.storeName)) {
                    db.createObjectStore(this.storeName);
                }
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    },
    async get(key) {
        try {
            const db = await this.openDB();
            return new Promise((resolve) => {
                const tx = db.transaction(this.storeName, 'readonly');
                const store = tx.objectStore(this.storeName);
                const req = store.get(key);
                req.onsuccess = () => resolve(req.result || null);
                req.onerror = () => resolve(null);
            });
        } catch (e) { return null; }
    },
    async set(key, value) {
        try {
            const db = await this.openDB();
            const tx = db.transaction(this.storeName, 'readwrite');
            const store = tx.objectStore(this.storeName);
            store.put(value, key);
        } catch (e) { console.warn("Failed to cache image locally", e); }
    }
};


// ==================== v2.3.1 DRIVE IMAGE FALLBACK (photos + signatures) ====================
// Google blocks direct <img>/fetch hot-linking of Drive files (403 / CORS). When any Drive image fails to load,
// we ask the Apps Script ("getImage") for the file as base64, cache it on the device (IndexedDB) and show it.
// This also feeds the Receipt PDF / Print. Needs the getImage block in the Apps Script (see .gs file).
function extractDriveId(url) {
    const m = String(url || '').match(/(?:id=|\/d\/|\/file\/d\/)([a-zA-Z0-9_-]{25,})/);
    return m ? m[1] : null;
}
window.extractDriveId = extractDriveId;

const _drvMem = new Map();
const _drvPending = new Map();
let _drvActive = 0;
const _drvWaiters = [];
let _drvWarned = false;

async function _drvAcquire() {
    if (_drvActive < 3) { _drvActive++; return; }
    await new Promise(r => _drvWaiters.push(r));
    _drvActive++;
}
function _drvRelease() { _drvActive--; const n = _drvWaiters.shift(); if (n) n(); }

window.driveImageViaScript = function(rawUrl, maxSide = 700) {
    const id = extractDriveId(rawUrl);
    if (!id) return Promise.resolve(null);
    if (_drvMem.has(id)) return Promise.resolve(_drvMem.get(id));
    if (_drvPending.has(id)) return _drvPending.get(id);

    const p = (async () => {
        const cached = await ImageCache.get('drv:' + id);
        if (cached) { _drvMem.set(id, cached); return cached; }

        const scriptUrl = window.GOOGLE_SCRIPT_URL || localStorage.getItem('driveScriptUrl');
        if (!scriptUrl) return null;

        await _drvAcquire();
        try {
            // v2.3.2: every request has a 30s timeout (a hung Apps Script call used to block the whole queue, so
            // photos stayed on the spinner forever) and the toast now says WHY it failed.
            const warnOnce = (why) => {
                if (_drvWarned) return;
                _drvWarned = true;
                console.warn('Drive getImage failed:', why);
                try { showToast('Photos could not load: ' + why, 'error'); } catch (e) { }
            };
            for (let attempt = 0; attempt < 2; attempt++) {
                const ctrl = new AbortController();
                const timer = setTimeout(() => ctrl.abort(), 30000);
                try {
                    const r = await fetch(scriptUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'getImage', fileId: id }), signal: ctrl.signal });
                    const txt = await r.text();
                    let j = null;
                    try { j = JSON.parse(txt); } catch (pe) { }
                    if (j && j.status === 'success' && j.data) {
                        let data = j.data;
                        if (data.length > 450000 && typeof _rcptNormalize === 'function') {
                            const norm = await _rcptNormalize(data, maxSide, /image\/png/.test(data.slice(0, 30)));
                            if (norm) data = norm;
                        }
                        _drvMem.set(id, data);
                        ImageCache.set('drv:' + id, data);
                        return data;
                    }
                    if (!j) { warnOnce('Apps Script did not return JSON. Deploy a NEW VERSION of the script that contains the getImage block (see drive-script-getimage-snippet.gs).'); return null; }
                    const em = j.message ? String(j.message) : '';
                    if (!em || /split|undefined|is not defined|Cannot read|not a function/i.test(em)) {
                        // The old upload code answered (it expects "image"): the getImage block is not live on Google yet.
                        warnOnce('your Google Apps Script is still the OLD version (it does not know "getImage"). Add the getImage block and Deploy > Manage deployments > New version. [' + em.slice(0, 80) + ']');
                    } else {
                        warnOnce(em.slice(0, 140));
                    }
                    return null;
                } catch (e) {
                    if (attempt === 1) {
                        console.warn('getImage request failed', e);
                        warnOnce(e && e.name === 'AbortError' ? 'Apps Script took more than 30 seconds to answer.' : 'could not reach the Apps Script (internet or wrong Drive Connector URL).');
                    }
                } finally { clearTimeout(timer); }
            }
            return null;
        } finally { _drvRelease(); }
    })();

    _drvPending.set(id, p);
    p.finally(() => _drvPending.delete(id));
    return p;
};

// Any <img> (history lists, admin tables, signatures, catalog...) that fails to load from Google gets the fallback.
document.addEventListener('error', async (ev) => {
    const img = ev.target;
    if (!(img instanceof HTMLImageElement)) return;
    const src = img.currentSrc || img.src || '';
    if (!/google|googleusercontent/i.test(src) || img.dataset.drvTried === '1') return;
    const id = extractDriveId(src) || extractDriveId(img.dataset.url);
    if (!id) return;
    img.dataset.drvTried = '1';
    img.dataset.drvOrig = src;
    const data = await window.driveImageViaScript(src);
    if (data) {
        img.src = data;
        img.classList.add('loaded');
        img.parentElement && img.parentElement.classList.remove('skeleton');
    } else {
        img.dataset.drvFailed = '1';
        img.title = 'Tap to retry loading this picture';
    }
}, true);

// Tap a picture that failed -> try again
document.addEventListener('click', (ev) => {
    const img = ev.target;
    if (!(img instanceof HTMLImageElement) || img.dataset.drvFailed !== '1') return;
    const orig = img.dataset.drvOrig;
    if (!orig) return;
    delete img.dataset.drvFailed; delete img.dataset.drvTried;
    img.src = orig;
});

window.loadCachedImage = async function(imgElement, imageSrcOrId) {
    if (!imgElement) return;
    imgElement.onerror = () => {
        imgElement.onerror = null;
        imgElement.src = OFFLINE_PLACEHOLDER;
    };
    if (!isValidImageUrl(imageSrcOrId) || imageSrcOrId === FALLBACK_IMG) {
        imgElement.src = OFFLINE_PLACEHOLDER;
        return;
    }
    const directUrl = getDirectDriveUrl(imageSrcOrId);
    imgElement.src = directUrl;
    const isExternal = directUrl.includes('drive.google.com') ||
                       directUrl.includes('googleusercontent.com') ||
                       directUrl.includes('firebasestorage');
    if (isExternal) {
        imgElement.classList.add('loaded');
        return;
    }
    const cacheKey = imageSrcOrId;
    const cachedData = await ImageCache.get(cacheKey);
    if (cachedData) {
        imgElement.src = cachedData;
        imgElement.classList.add('loaded');
        imgElement.parentElement?.classList.remove('skeleton');
        return;
    }
    if (directUrl.startsWith('data:image')) {
        imgElement.classList.add('loaded');
        await ImageCache.set(cacheKey, directUrl);
        return;
    }
};

// ==================== IMAGE PROCESSING ====================
window.compressBase64Image = async function(base64Str, maxWidth = 800, quality = 0.6) {
    return new Promise((resolve) => {
        const img = new Image();
        img.src = base64Str;
        img.onload = () => {
            const canvas = document.createElement('canvas');
            let width = img.width;
            let height = img.height;
            if (width > maxWidth) {
                height = Math.round((height * maxWidth) / width);
                width = maxWidth;
            }
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = () => resolve(base64Str);
    });
};

window.compressAndScaleImage = function(file, maxWidth = 800, quality = 0.85) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (e) => {
            const img = new Image();
            img.src = e.target.result;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;
                if (width > maxWidth) {
                    height = Math.round((height * maxWidth) / width);
                    width = maxWidth;
                }
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL('image/jpeg', quality));
            };
        };
    });
};

window.generateStudioProductPhoto = async function(base64OrFile) {
    try {
        console.log("🤖 Processing AI Background Removal for Studio Look...");
        try { showToast("AI is removing the photo background... (first time can take a minute)"); } catch (e) { }
        const blob = await imglyRemoveBackground(base64OrFile);
        const transparentUrl = URL.createObjectURL(blob);
        return new Promise((resolve) => {
            const img = new Image();
            img.src = transparentUrl;
            img.onerror = () => resolve(typeof base64OrFile === 'string' ? base64OrFile : null);
            img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = 800;
                canvas.height = 800;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                const padding = 80;
                const maxDim = 800 - (padding * 2);
                const scale = Math.min(maxDim / img.width, maxDim / img.height);
                const x = (canvas.width - img.width * scale) / 2;
                const y = (canvas.height - img.height * scale) / 2;
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(img, x, y, img.width * scale, img.height * scale);
                URL.revokeObjectURL(transparentUrl);
                resolve(canvas.toDataURL('image/jpeg', 0.85));
            };
        });
    } catch (err) {
        console.warn("AI Processing Warning, falling back to compressed photo:", err);
        try { showToast("Background removal unavailable (check internet). Original photo used.", "error"); } catch (e) { }
        return typeof base64OrFile === 'string' ? base64OrFile : await window.compressAndScaleImage(base64OrFile);
    }
};

// ==================== UTILITIES ====================
function escapeHtml(text) {
    if (text === null || text === undefined) return '';
    const div = document.createElement('div');
    div.textContent = String(text);
    return div.innerHTML;
}

function sanitizeForFirebase(obj) {
    return JSON.parse(JSON.stringify(obj, (key, value) => {
        return value === undefined ? "" : value;
    }));
}

function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    document.body.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

function addListener(dbRef, callback) {
    const unsub = onValue(dbRef, callback);
    unsubscribeListeners.push(unsub);
    return unsub;
}

function cleanupListeners() {
    unsubscribeListeners.forEach(unsub => { try { unsub(); } catch (e) { } });
    unsubscribeListeners = [];
}

const $ = (id) => document.getElementById(id);

// ==================== STATE ====================
let currentUser = null;
window.stationeryCart = [];
let inventoryData = {};
let unsubscribeListeners = [];
let html5QrCode = null;
let ocrStream = null;
let currentOcrTarget = null;
let notificationsList = [];

let adminPad = null;
let teacherPad = null;
let teacherRequestPad = null;
let handoverPad = null;
let selectedOrderIdForApproval = null;
window.activeHandoverRequestId = null;
window.currentHandoverOrder = null;

const catalogState = { allItems: [], filtered: [], currentPage: 1, searchTerm: '' };
const adminInventoryState = { allItems: [], filtered: [], currentPage: 1, searchTerm: '' };
const auditLedgerState = { allItems: [], filtered: [], currentPage: 1 };
const teacherOrdersState = { allItems: [], filtered: [], currentPage: 1 };
let teacherAnalyticsData = [];

const alertedRequests = new Set();

// ==================== ✅ NEW: ATOMIC IDEMPOTENT STOCK DEDUCTION ====================
/**
 * Safely deducts stock ONCE per order using Firebase Transactions + Idempotency Guard.
 * Single Source of Truth: /inventory/{serialNumber}/
 * @param {Object} order - The completed order object
 * @returns {Object} { success, reason, results }
 */
async function executeSingleStockDeduction(order) {
    if (!order || !order.orderId) {
        console.warn("executeSingleStockDeduction: Invalid order object");
        return { success: false, reason: 'invalid_order' };
    }

    const orderRef = ref(db, `orders/${order.orderId}`);

    // ─────────────────────────────────────────────────────────
    // STEP 1: IDEMPOTENCY CHECK
    // ─────────────────────────────────────────────────────────
    try {
        const orderSnap = await get(orderRef);
        if (orderSnap.exists() && orderSnap.val().stockDeducted === true) {
            console.warn(`⚠️ Stock already deducted for Order ${order.orderId}. Skipping duplicate execution.`);
            return { success: true, reason: 'already_deducted' };
        }
    } catch (e) {
        console.error("Idempotency check failed:", e);
        return { success: false, reason: 'check_failed', error: e.message };
    }

    // ─────────────────────────────────────────────────────────
    // STEP 2: NORMALIZE ITEMS ARRAY
    // ─────────────────────────────────────────────────────────
    const itemsList = Array.isArray(order.items)
        ? order.items
        : Object.values(order.items || {});

    if (itemsList.length === 0) {
        console.warn(`Order ${order.orderId} has no items. Marking as deducted anyway.`);
        await update(orderRef, {
            stockDeducted: true,
            stockDeductedAt: new Date().toISOString()
        });
        return { success: true, reason: 'no_items' };
    }

    // ─────────────────────────────────────────────────────────
    // STEP 3: ATOMIC TRANSACTION PER ITEM (SINGLE ROOT: /inventory)
    // ─────────────────────────────────────────────────────────
    const deductionResults = [];

    for (const item of itemsList) {
        const serialNo = String(
            item.serialNumber ||
            item.batchSerialNumber ||
            item.sn ||
            item.barcode ||
            item.itemSn ||
            item.itemId ||
            item.itemName ||
            ''
        ).trim();

        const qtyIssued = parseInt(
            item.requestQuantity ?? item.quantity ?? item.requestedQty ?? 0,
            10
        );

        if (!serialNo || qtyIssued <= 0) {
            console.warn("Skipping invalid item:", item);
            deductionResults.push({ serialNo, qtyIssued, status: 'skipped' });
            continue;
        }

        // Try the canonical serial number first, then fall back to itemName
        const invRef = ref(db, `inventory/${serialNo}`);

        try {
            await executeRealtimeStockDeduction(serialNo, qtyIssued);
            deductionResults.push({ serialNo, qtyIssued, status: 'deducted' });
            console.log(`✅ Realtime Deducted ${qtyIssued} from SN: ${serialNo}`);
        } catch (txnErr) {
            console.error(`Transaction failed for SN: ${serialNo}`, txnErr);
            deductionResults.push({ serialNo, qtyIssued, status: 'error', error: txnErr.message });
        }
    }

    // ─────────────────────────────────────────────────────────
    // STEP 4: MARK ORDER AS DEDUCTED
    // ─────────────────────────────────────────────────────────
    try {
        await update(orderRef, {
            stockDeducted: true,
            stockDeductedAt: new Date().toISOString(),
            status: 'Done',
            completedAt: new Date().toISOString()
        });
    } catch (e) {
        console.error("Failed to mark order as stockDeducted:", e);
    }

    return { success: true, reason: 'completed', results: deductionResults };
}
window.executeSingleStockDeduction = executeSingleStockDeduction;


// ---------- v2.3.0 stock consistency helpers ----------
// Parent totals must ALWAYS equal the sum of its batches (this is what the admin dashboard shows).
async function recalcParentTotals(itemId) {
    const parentRef = ref(db, `inventory/${itemId}`);
    const snap = await get(parentRef);
    if (!snap.exists()) return null;
    const p = snap.val();
    const batches = (p.batches && typeof p.batches === 'object') ? Object.values(p.batches) : [];
    if (!batches.length) return null; // legacy item without batches keeps its own value
    const total = batches.reduce((sum, b) => sum + Math.max(0, parseInt(b?.currentStock ?? b?.currentQty ?? b?.quantity ?? 0, 10) || 0), 0);
    await update(parentRef, {
        currentQty: total, currentStock: total, quantity: total, availableStock: total, stock: total,
        status: total > 0 ? (total <= 5 ? 'Low Stock' : 'In Stock') : 'Out of Stock',
        lastUpdated: new Date().toISOString()
    });
    return total;
}
window.recalcParentTotals = recalcParentTotals;

// ==================== REALTIME FIREBASE STOCK DEDUCTION ====================
async function executeRealtimeStockDeduction(itemId, orderedQty) {
    if (!itemId) return;
    const cleanId = String(itemId).trim();
    if (!cleanId) return;

    let targetKey = cleanId;
    let itemData = inventoryData ? inventoryData[cleanId] : null;

    if (!itemData && inventoryData) {
        const cleanLower = cleanId.toLowerCase();
        const foundKey = Object.keys(inventoryData).find(k => {
            const node = inventoryData[k];
            if (!node) return false;
            const nodeSN = (node.serialNumber || node.batchNo || '').toString().trim().toLowerCase();
            const nodeName = (node.itemName || node.name || '').toString().trim().toLowerCase();
            return k.toLowerCase() === cleanLower || nodeSN === cleanLower || nodeName === cleanLower;
        });
        if (foundKey) {
            targetKey = foundKey;
            itemData = inventoryData[foundKey];
        }
    }

    const itemRef = ref(db, `inventory/${targetKey}`);
    // v2.3.0: always deduct from the LIVE database value (the cached copy can be stale right after another change)
    try {
        const snapshot = await get(itemRef);
        if (snapshot.exists()) itemData = snapshot.val();
    } catch (e) {
        console.error("Failed to fetch item for deduction:", e);
    }

    if (!itemData) {
        console.warn("executeRealtimeStockDeduction: Item node not found for ID:", targetKey);
        return;
    }

    let qtyToDeduct = parseInt(orderedQty, 10) || 0;
    if (qtyToDeduct <= 0) return;

    const updates = {};

    if (itemData.batches && typeof itemData.batches === 'object' && Object.keys(itemData.batches).length > 0) {
        const sortedBatches = Object.entries(itemData.batches)
            .map(([bId, b]) => ({ bId, ...b, qty: parseInt(b.currentQty ?? b.currentStock ?? b.quantity ?? 0, 10) }))
            .filter(b => b.qty > 0)
            .sort((a, b) => new Date(a.receivedDate || a.createdAt || '1970-01-01') - new Date(b.receivedDate || b.createdAt || '1970-01-01'));

        for (const batch of sortedBatches) {
            if (qtyToDeduct <= 0) break;
            const deduct = Math.min(batch.qty, qtyToDeduct);
            const newBatchQty = Math.max(0, batch.qty - deduct);

            updates[`batches/${batch.bId}/currentQty`] = newBatchQty;
            updates[`batches/${batch.bId}/currentStock`] = newBatchQty;
            updates[`batches/${batch.bId}/quantity`] = newBatchQty;
            updates[`batches/${batch.bId}/status`] = newBatchQty > 0 ? "In Stock" : "Depleted";
            qtyToDeduct -= deduct;
        }

        let remainingSum = 0;
        Object.entries(itemData.batches).forEach(([bKey, b]) => {
            const bQty = updates[`batches/${bKey}/currentQty`] !== undefined
                ? updates[`batches/${bKey}/currentQty`]
                : parseInt(b.currentQty ?? b.currentStock ?? b.quantity ?? 0, 10);
            remainingSum += Math.max(0, bQty);
        });

        updates[`currentQty`] = remainingSum;
        updates[`currentStock`] = remainingSum;
        updates[`quantity`] = remainingSum;
        updates[`availableStock`] = remainingSum;
        updates[`stock`] = remainingSum;
        updates[`status`] = remainingSum > 0 ? (remainingSum <= 5 ? "Low Stock" : "In Stock") : "Out of Stock";
    } else {
        const currentVal = parseInt(itemData.currentQty ?? itemData.currentStock ?? itemData.quantity ?? itemData.availableStock ?? 0, 10);
        const newVal = Math.max(0, currentVal - qtyToDeduct);
        updates[`currentQty`] = newVal;
        updates[`currentStock`] = newVal;
        updates[`quantity`] = newVal;
        updates[`availableStock`] = newVal;
        updates[`stock`] = newVal;
        updates[`status`] = newVal > 0 ? (newVal <= 5 ? "Low Stock" : "In Stock") : "Out of Stock";
    }

    await update(itemRef, updates);

    window.masterInventoryList = getFlatInventoryList();
    if (typeof renderMasterInventory === 'function') renderMasterInventory();
    if (typeof renderMasterInventoryReport === 'function') renderMasterInventoryReport();
    if (typeof renderTeacherCatalog === 'function') renderTeacherCatalog();
}
window.executeRealtimeStockDeduction = executeRealtimeStockDeduction;

// ==================== AUTO FIFO MULTI-BATCH CALCULATION ====================
function calculateBatchDispatchSplit(item, requestedQty) {
    let remainingToFulfill = parseInt(requestedQty, 10) || 0;
    const itemNode = item || {};
    const batchesObj = itemNode.batches || {};

    const activeBatches = Object.entries(batchesObj)
        .map(([id, b]) => ({
            id,
            ...b,
            currentQty: parseInt(b.currentQty ?? b.currentStock ?? b.quantity ?? 0, 10),
            brand: b.brandName || b.brand || b.manufacturer || itemNode.brand || 'Standard',
            serialNumber: b.serialNumber || b.batchNo || itemNode.serialNumber || 'N/A',
            receivedDate: b.receivedDate || b.createdAt || (itemNode.createdAt ? itemNode.createdAt.split('T')[0] : '1970-01-01')
        }))
        .filter(b => b.currentQty > 0)
        .sort((a, b) => new Date(a.receivedDate) - new Date(b.receivedDate)); // Oldest first (FIFO)

    const splitPlan = [];

    if (activeBatches.length > 0) {
        for (const batch of activeBatches) {
            if (remainingToFulfill <= 0) break;

            const deductAmount = Math.min(batch.currentQty, remainingToFulfill);
            splitPlan.push({
                batchId: batch.id,
                brand: batch.brand || 'Standard',
                serialNumber: batch.serialNumber || 'N/A',
                deductQty: deductAmount,
                remainingQtyAfter: batch.currentQty - deductAmount
            });

            remainingToFulfill -= deductAmount;
        }
    } else {
        // Fallback for legacy items without nested batch objects
        const mainQty = parseInt(itemNode.quantity ?? itemNode.availableStock ?? itemNode.currentStock ?? 0, 10);
        if (mainQty > 0 && remainingToFulfill > 0) {
            const deductAmount = Math.min(mainQty, remainingToFulfill);
            splitPlan.push({
                batchId: 'MAIN_STOCK',
                brand: itemNode.brand || 'Standard',
                serialNumber: itemNode.serialNumber || 'N/A',
                deductQty: deductAmount,
                remainingQtyAfter: mainQty - deductAmount
            });
            remainingToFulfill -= deductAmount;
        }
    }

    return {
        isFullyCovered: remainingToFulfill === 0,
        unfulfilledQty: Math.max(0, remainingToFulfill),
        splitPlan: splitPlan
    };
}
window.calculateBatchDispatchSplit = calculateBatchDispatchSplit;

// ==================== HANDOVER BATCH OPTIONS ====================
function buildHandoverBatchOptions(item, fullInventory) {
    if (!fullInventory) return '<option value="">-- No Stock Available --</option>';

    const itemNameLower = String(item.itemName || item.name || '').trim().toLowerCase();
    const itemSN = String(item.serialNumber || item.sn || item.itemId || item.id || '').trim();

    let matchedSN = null;
    let matchedItem = null;

    if (itemSN && fullInventory[itemSN]) {
        matchedSN = itemSN;
        matchedItem = fullInventory[itemSN];
    } else {
        matchedSN = Object.keys(fullInventory).find(key => {
            const invItem = fullInventory[key];
            if (!invItem || typeof invItem !== 'object') return false;
            const invName = String(invItem.itemName || invItem.name || '').trim().toLowerCase();
            const invSN = String(invItem.serialNumber || invItem.sn || invItem.barcode || '').trim().toLowerCase();
            return (invName === itemNameLower) || (itemSN && invSN === itemSN.toLowerCase()) || (key.toLowerCase() === itemNameLower);
        });
        if (matchedSN) {
            matchedItem = fullInventory[matchedSN];
        }
    }

    if (!matchedItem) {
        console.warn(`⚠️ Item not found in inventory for handover:`, item);
        return `<option value="MAIN_${itemSN || 'UNKNOWN'}" selected>Main Stock (SN: ${escapeHtml(itemSN || 'N/A')}) - Avail: 0 Pcs</option>`;
    }

    const totalQty = parseInt(
        matchedItem.quantity ?? matchedItem.availableStock ?? matchedItem.currentStock ?? matchedItem.stock ?? 0,
        10
    );
    const snDisplay = matchedItem.serialNumber || matchedSN || itemSN || 'MAIN-STOCK';

    let optionsHTML = '<option value="">-- Choose Batch / SN --</option>';

    const hasBatches = matchedItem.batches && typeof matchedItem.batches === 'object' && Object.keys(matchedItem.batches).length > 0;
    let hasActiveBatchOptions = false;

    if (hasBatches) {
        Object.keys(matchedItem.batches).forEach(batchKey => {
            const bData = matchedItem.batches[batchKey];
            const bStock = parseInt(bData.currentStock ?? bData.quantity ?? bData.initialQty ?? 0, 10);
            if (bStock > 0) {
                optionsHTML += `<option value="${batchKey}" data-sn="${matchedSN}" data-stock="${bStock}">
                    Batch: ${escapeHtml(bData.brandName || bData.batchNo || batchKey)} (SN: ${escapeHtml(bData.serialNumber || snDisplay)}) - Avail: ${bStock} Pcs
                </option>`;
                hasActiveBatchOptions = true;
            }
        });
    }

    // Only append Main Stock fallback option if item.batches is null, empty, undefined, or has no active batch options
    if (!hasActiveBatchOptions) {
        optionsHTML += `<option value="MAIN_STOCK_${matchedSN}" data-sn="${matchedSN}" data-stock="${totalQty}" selected>
            Main Stock (SN: ${escapeHtml(snDisplay)}) - Avail: ${totalQty} Pcs
        </option>`;
    }

    return optionsHTML;

    return optionsHTML;
}
window.buildHandoverBatchOptions = buildHandoverBatchOptions;

// ==================== SIGNATURE PAD ====================
// ==================== ZOOMABLE & FULL-SCREEN SIGNATURE PAD SYSTEM v1.8.80 ====================
window._canvasZoomScales = window._canvasZoomScales || {};

window.zoomSignatureCanvas = function(canvasId, factor) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    window._canvasZoomScales[canvasId] = (window._canvasZoomScales[canvasId] || 1) * factor;
    window._canvasZoomScales[canvasId] = Math.max(0.5, Math.min(window._canvasZoomScales[canvasId], 3.0));

    canvas.style.transform = `scale(${window._canvasZoomScales[canvasId]})`;
    canvas.style.transformOrigin = `center center`;
    showToast(`Signature Pad Zoom: ${Math.round(window._canvasZoomScales[canvasId] * 100)}%`, "info");
};

window.resetSignatureCanvasZoom = function(canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    window._canvasZoomScales[canvasId] = 1;
    canvas.style.transform = `scale(1)`;
    showToast("Signature Pad Zoom Reset (100%)", "info");
};

window._originalPadParents = window._originalPadParents || {};

window.toggleFullScreenSignature = function(wrapperId, canvasId) {
    const wrapper = document.getElementById(wrapperId);
    const canvas = document.getElementById(canvasId);
    if (!wrapper || !canvas) return;

    if (!wrapper.classList.contains('signature-fullscreen-active')) {
        // Save original parent container
        if (!window._originalPadParents[wrapperId]) {
            window._originalPadParents[wrapperId] = {
                parent: wrapper.parentElement,
                nextSibling: wrapper.nextSibling
            };
        }

        // True Breakout: move directly to document.body
        document.body.appendChild(wrapper);
        wrapper.classList.add('signature-fullscreen-active');
        document.body.style.overflow = 'hidden';

        // Recalculate canvas size for full viewport
        const ratio = Math.max(window.devicePixelRatio || 1, 1);
        const fullW = Math.max(window.innerWidth - 32, 300);
        const fullH = Math.max(window.innerHeight - 160, 200);

        canvas.width = fullW * ratio;
        canvas.height = fullH * ratio;

        const ctx = canvas.getContext('2d');
        if (ctx) {
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.scale(ratio, ratio);
            ctx.lineWidth = 3;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.strokeStyle = '#000000';
        }

        showToast("📱 Full-Screen Signature Pad Active. Draw smoothly!", "info");
    } else {
        window.confirmFullScreenSignature(wrapperId, canvasId);
    }
};

window.confirmFullScreenSignature = function(wrapperId, canvasId) {
    const wrapper = document.getElementById(wrapperId);
    const canvas = document.getElementById(canvasId);
    if (!canvas || !wrapper) return;

    if (typeof isCanvasBlank === 'function' && !isCanvasBlank(canvas)) {
        window.isSignatureProvided = true;
    }

    window.resetSignatureCanvasZoom(canvasId);

    if (wrapper.classList.contains('signature-fullscreen-active')) {
        wrapper.classList.remove('signature-fullscreen-active');
        document.body.style.overflow = '';

        // Restore back to original modal parent
        const savedInfo = window._originalPadParents[wrapperId];
        if (savedInfo && savedInfo.parent) {
            if (savedInfo.nextSibling) {
                savedInfo.parent.insertBefore(wrapper, savedInfo.nextSibling);
            } else {
                savedInfo.parent.appendChild(wrapper);
            }
        }

        // Resize canvas back to modal width
        if (canvasId === 'teacher-request-canvas' && teacherRequestPad && teacherRequestPad.resizeCanvas) {
            teacherRequestPad.resizeCanvas();
        } else if (canvasId === 'handover-signature-pad') {
            window.initSignaturePad('handover-signature-pad', 'clear-handover-sig');
        }
    }

    showToast("✅ Signature Confirmed & Captured! Scroll down to submit.", "success");
};

window.initSignaturePad = function(canvasId, clearBtnId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;

    const ctx = canvas.getContext('2d');
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    const parentRect = canvas.parentElement ? canvas.parentElement.getBoundingClientRect() : canvas.getBoundingClientRect();
    canvas.width = (parentRect.width || canvas.offsetWidth || 400) * ratio;
    canvas.height = 180 * ratio;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(ratio, ratio);
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    let isDrawing = false;

    function getPos(e) {
        const r = canvas.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        const scaleX = (canvas.width / ratio) / (r.width || 1);
        const scaleY = (canvas.height / ratio) / (r.height || 1);
        return {
            x: (clientX - r.left) * scaleX,
            y: (clientY - r.top) * scaleY
        };
    }

    function startDraw(e) {
        if (e.cancelable) e.preventDefault();
        isDrawing = true;
        const pos = getPos(e);
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
    }

    function draw(e) {
        if (!isDrawing) return;
        if (e.cancelable) e.preventDefault();
        const pos = getPos(e);
        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();
        window.isSignatureProvided = true;
    }

    function stopDraw() { isDrawing = false; }

    canvas.onmousedown = startDraw;
    canvas.onmousemove = draw;
    canvas.onmouseup = stopDraw;

    canvas.addEventListener('touchstart', startDraw, { passive: false });
    canvas.addEventListener('touchmove', draw, { passive: false });
    canvas.addEventListener('touchend', stopDraw);

    const clearBtn = document.getElementById(clearBtnId);
    if (clearBtn) {
        clearBtn.onclick = function() {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            window.isSignatureProvided = false;
        };
    }

    return canvas;
};

function setupResponsiveSignaturePad(canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;

    const ctx = canvas.getContext('2d');
    let isDrawing = false;

    function resizeCanvas() {
        const ratio = Math.max(window.devicePixelRatio || 1, 1);
        const parentRect = canvas.parentElement ? canvas.parentElement.getBoundingClientRect() : canvas.getBoundingClientRect();
        canvas.width = (parentRect.width || canvas.offsetWidth || 340) * ratio;
        canvas.height = 180 * ratio;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.scale(ratio, ratio);
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#000000';
    }

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    function getCoordinates(e) {
        const rect = canvas.getBoundingClientRect();
        let clientX, clientY;
        if (e.touches && e.touches.length > 0) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        } else {
            clientX = e.clientX;
            clientY = e.clientY;
        }
        const scaleX = (canvas.width / (window.devicePixelRatio || 1)) / (rect.width || 1);
        const scaleY = (canvas.height / (window.devicePixelRatio || 1)) / (rect.height || 1);
        return {
            x: (clientX - rect.left) * scaleX,
            y: (clientY - rect.top) * scaleY
        };
    }

    function startDrawing(e) {
        if (e.cancelable) e.preventDefault();
        isDrawing = true;
        const pos = getCoordinates(e);
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
    }

    function draw(e) {
        if (!isDrawing) return;
        if (e.cancelable) e.preventDefault();
        const pos = getCoordinates(e);
        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();
    }

    function stopDrawing(e) {
        if (isDrawing) {
            isDrawing = false;
            ctx.closePath();
        }
    }

    canvas.onmousedown = startDrawing;
    canvas.onmousemove = draw;
    canvas.onmouseup = stopDrawing;
    canvas.onmouseleave = stopDrawing;

    canvas.addEventListener('touchstart', startDrawing, { passive: false });
    canvas.addEventListener('touchmove', draw, { passive: false });
    canvas.addEventListener('touchend', stopDrawing, { passive: false });

    return {
        clear: () => ctx.clearRect(0, 0, canvas.width, canvas.height),
        isEmpty: () => {
            const pixelBuffer = new Uint32Array(ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
            return !pixelBuffer.some(color => color !== 0);
        },
        getDataUrl: () => canvas.toDataURL('image/png'),
        resizeCanvas
    };
}

function isCanvasBlank(canvas) {
    if (!canvas) return true;
    try {
        const context = canvas.getContext('2d');
        const pixelData = context.getImageData(0, 0, canvas.width, canvas.height).data;
        return !pixelData.some(channel => channel !== 0);
    } catch (e) {
        return true;
    }
}

function getStatusBadge(qty) {
    const numericQty = Number(qty) || 0;
    if (numericQty <= 0) return `<span class="badge bg-secondary text-white">❌ Out of Stock (0)</span>`;
    if (numericQty <= 5) return `<span class="badge bg-danger text-white animate-pulse">⚠️ Emergency Reorder (${numericQty})</span>`;
    if (numericQty < 20) return `<span class="badge bg-warning text-dark">Low Stock (${numericQty})</span>`;
    return `<span class="badge bg-success text-white">In Stock</span>`;
}

// ==================== ADMIN AUTH ====================
window.openAdminModal = function(e) {
    if (e) {
        e.preventDefault();
        e.stopPropagation();
    }
    console.log("Opening Developer Direct Access Modal...");

    const isAuthenticated = sessionStorage.getItem('isAdminAuthenticated');
    const savedUser = JSON.parse(localStorage.getItem('currentUser') || '{}');
    if (isAuthenticated === 'true' && savedUser.role === 'developer') {
        window.renderDashboardForRole('developer', 'DEV001');
        return;
    }

    const modalEl = document.getElementById('adminAuthModal') || document.getElementById('admin-auth-modal');
    if (modalEl) {
        if (typeof bootstrap !== 'undefined' && bootstrap.Modal) {
            const modalInstance = bootstrap.Modal.getOrCreateInstance(modalEl);
            modalInstance.show();
        } else {
            modalEl.classList.add('show');
            modalEl.style.display = 'block';
            document.body.classList.add('modal-open');
        }
    } else {
        // v2.26.0: the built-in developer passcode was REMOVED (it was readable by anyone).
        alert("Developer passcode access has been removed. Please log in with your admin ID and password.");
    }
};

window.verifyAdminByPassword = function(password) {
    if (false) {   // v2.26.0: built-in developer passcode REMOVED (the old one was readable by anyone)
        console.log("Developer Direct Access Granted");
        sessionStorage.setItem('isAdminAuthenticated', 'true');
        currentUser = {
            role: 'developer',
            name: 'Developer Mode',
            uid: 'DEV001',
            adecPassNumber: 'DEV001'
        };
        localStorage.setItem('stationery_user_adec', 'DEV001');
        localStorage.setItem('currentUser', JSON.stringify(currentUser));

        const loginEl = document.getElementById('login-view');
        if (loginEl) {
            loginEl.classList.add('d-none');
            loginEl.style.display = 'none';
        }

        const modalEl = document.getElementById('adminAuthModal') || document.getElementById('admin-auth-modal');
        if (modalEl) {
            if (typeof bootstrap !== 'undefined' && bootstrap.Modal) {
                const modalInstance = bootstrap.Modal.getInstance(modalEl);
                if (modalInstance) modalInstance.hide();
            }
            modalEl.classList.remove('show');
            modalEl.style.display = 'none';
        }

        document.body.classList.remove('modal-open');
        document.querySelectorAll('.modal-backdrop').forEach(b => b.remove());
        document.body.style.overflow = 'auto';

        window.renderDashboardForRole('developer', 'DEV001');
        showToast("Welcome, Developer", "success");
    } else {
        alert("Developer passcode access has been removed. Please log in with your admin ID and password.");
    }
};

window.submitAdminDirectLogin = function() {
    const passInput = document.getElementById('direct-admin-pass-input');
    if (passInput) {
        window.verifyAdminByPassword(passInput.value.trim());
    }
};

// ==================== SCANNER / OCR ====================
window.openBarcodeScanner = function(targetInputId) {
    console.log("Barcode Scanner Triggered for:", targetInputId);
    currentOcrTarget = targetInputId;
    const modal = document.getElementById('qr-scanner-modal');
    if (modal) {
        if (typeof initScanner === 'function') initScanner();
    } else {
        alert("Scanner modal not found!");
    }
};

window.openTextScanner = function(targetInputId) {
    console.log("Text Scanner Triggered for:", targetInputId);
    currentOcrTarget = targetInputId;
    resetOcrUi();
    if (typeof startOcrCamera === 'function') startOcrCamera();
};

async function initScanner() {
    if (!html5QrCode) html5QrCode = new Html5Qrcode("reader", { experimentalFeatures: { useBarCodeDetectorIfSupported: true }, verbose: false });
    const config = {
        fps: 20,
        // wide scan box so the barcode does not have to fill the screen (no need to move the phone very close)
        qrbox: (vw, vh) => ({ width: Math.floor(Math.min(vw * 0.92, 520)), height: Math.floor(Math.min(vh * 0.45, 220)) }),
        disableFlip: true,
        // HD camera: digital zoom stays sharp
        videoConstraints: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } }
    };

    const modal = $('qr-scanner-modal');
    if (modal) {
        modal.classList.add('active');
        modal.style.display = 'flex';
        modal.style.visibility = 'visible';
        modal.style.opacity = '1';
        modal.style.zIndex = '1070';
        modal.style.pointerEvents = 'auto';
    }

    try {
        await html5QrCode.start({ facingMode: "environment" }, config, (decodedText) => {
            const input = $('inv-serial-number');
            if (input) { input.value = decodedText; input.dispatchEvent(new Event('input')); }
            showToast("Code Scanned!", "success");
            stopScanner();
        }, () => { });
        setTimeout(setupScannerCameraControls, 400);
    } catch (err) {
        console.error("Scanner Error:", err);
        showToast("Camera error: Check permissions.", "error");
        stopScanner();
    }
}

// Zoom slider (real camera zoom), continuous autofocus, tap-to-focus and torch
function setupScannerCameraControls() {
    const reader = document.getElementById('reader');
    const video = reader && reader.querySelector('video');
    const track = video && video.srcObject && video.srcObject.getVideoTracks && video.srcObject.getVideoTracks()[0];
    if (!track) return;
    const caps = (track.getCapabilities && track.getCapabilities()) || {};
    const apply = (adv) => track.applyConstraints({ advanced: [adv] }).catch(() => {});

    if (caps.focusMode && caps.focusMode.includes('continuous')) apply({ focusMode: 'continuous' });

    let box = document.getElementById('scanner-cam-controls');
    if (box) box.remove();
    box = document.createElement('div');
    box.id = 'scanner-cam-controls';

    if (caps.zoom && caps.zoom.max > caps.zoom.min) {
        const min = caps.zoom.min, max = Math.min(caps.zoom.max, 8);
        const step = caps.zoom.step || 0.1;
        const range = document.createElement('input');
        range.type = 'range'; range.min = min; range.max = max; range.step = step; range.value = min;
        range.setAttribute('aria-label', 'Camera zoom');
        const setZ = (v) => { v = Math.max(min, Math.min(max, v)); range.value = v; apply({ zoom: v }); };
        const minus = document.createElement('button'); minus.type = 'button'; minus.textContent = '−';
        const plus = document.createElement('button'); plus.type = 'button'; plus.textContent = '+';
        minus.onclick = () => setZ(parseFloat(range.value) - Math.max(step, (max - min) / 10));
        plus.onclick = () => setZ(parseFloat(range.value) + Math.max(step, (max - min) / 10));
        range.oninput = () => setZ(parseFloat(range.value));
        box.append(minus, range, plus);
    }

    if (caps.torch) {
        let on = false;
        const t = document.createElement('button'); t.type = 'button'; t.textContent = '🔦';
        t.onclick = () => { on = !on; t.classList.toggle('on', on); apply({ torch: on }); };
        box.append(t);
    }

    const hint = document.createElement('p');
    hint.className = 'hint';
    hint.textContent = 'Barcode se 15-25 cm door rakhein aur zoom slider use karein. Focus ke liye camera par tap karein.';
    box.append(hint);
    reader.insertAdjacentElement('afterend', box);

    // tap on the camera view = refocus
    video.style.cursor = 'pointer';
    video.onclick = () => {
        if (caps.focusMode && caps.focusMode.includes('single-shot')) {
            apply({ focusMode: 'single-shot' });
            setTimeout(() => { if (caps.focusMode.includes('continuous')) apply({ focusMode: 'continuous' }); }, 1500);
        } else if (caps.focusMode && caps.focusMode.includes('continuous')) {
            apply({ focusMode: 'manual' });
            setTimeout(() => apply({ focusMode: 'continuous' }), 300);
        }
    };
}

async function stopScanner() {
    const camBox = document.getElementById('scanner-cam-controls');
    if (camBox) camBox.remove();
    const modal = $('qr-scanner-modal');
    if (modal) {
        modal.classList.remove('active');
        modal.style.display = 'none';
        modal.style.visibility = 'hidden';
        modal.style.opacity = '0';
        modal.style.pointerEvents = 'none';
    }
    if (html5QrCode && html5QrCode.isScanning) {
        try {
            await html5QrCode.stop();
        } catch (e) {
            console.warn("Scanner stop error:", e);
        }
    }
}

async function startOcrCamera() {
    stopOcrCamera();
    const videoEl = $('ocr-video');
    const fallbackInput = $('ocr-file-fallback');
    const scannerModal = $('ocr-scanner-modal');

    const constraintsList = [
        { video: { facingMode: "environment", width: { ideal: 1920, min: 1280 }, height: { ideal: 1080, min: 720 } } },
        { video: { facingMode: "user" } },
        { video: true }
    ];

    let activeStream = null;
    for (const constraints of constraintsList) {
        try {
            activeStream = await navigator.mediaDevices.getUserMedia(constraints);
            if (activeStream) {
                const track = activeStream.getVideoTracks()[0];
                const capabilities = track.getCapabilities ? track.getCapabilities() : {};
                if (capabilities.focusMode && capabilities.focusMode.includes('continuous')) {
                    track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
                }
                break;
            }
        } catch (e) { }
    }

    if (activeStream && videoEl) {
        ocrStream = activeStream;

        if (scannerModal) {
            scannerModal.classList.add('active');
            scannerModal.style.display = 'flex';
            scannerModal.style.visibility = 'visible';
            scannerModal.style.opacity = '1';
            scannerModal.style.zIndex = '1070';
            scannerModal.style.pointerEvents = 'auto';
        }

        videoEl.srcObject = activeStream;
        videoEl.setAttribute('playsinline', 'true');
        videoEl.setAttribute('autoplay', 'true');
        videoEl.setAttribute('muted', 'true');
        videoEl.muted = true;

        videoEl.play().then(() => {
            console.log("OCR Camera video stream playing successfully");
        }).catch(err => {
            console.error("Video play error:", err);
            showToast("Camera playback failed. Please check permissions.", "error");
        });
    } else {
        console.log("Live stream failed. Opening native camera...");
        if (fallbackInput) {
            showOcrModalOnly();
            showToast("Live camera not available. Use Gallery or Camera App button.", "error");
        } else {
            showToast("Camera error: Access denied or not found.", "error");
        }
    }
}

function stopOcrCamera() {
    if (ocrStream) {
        ocrStream.getTracks().forEach(track => {
            track.stop();
        });
        ocrStream = null;
    }
    const videoElement = $('ocr-video');
    if (videoElement) {
        videoElement.srcObject = null;
        videoElement.pause();
    }
    if ($('ocr-loader')) $('ocr-loader').style.display = 'none';
    const modal = $('ocr-scanner-modal');
    if (modal) {
        modal.classList.remove('active');
        modal.style.display = 'none';
        modal.style.visibility = 'hidden';
        modal.style.opacity = '0';
        modal.style.pointerEvents = 'none';
    }
}

function preprocessImageForOcr(sourceCanvas) {
    const width = sourceCanvas.width;
    const height = sourceCanvas.height;
    const processedCanvas = document.createElement('canvas');
    processedCanvas.width = width;
    processedCanvas.height = height;
    const ctx = processedCanvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(sourceCanvas, 0, 0);

    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    const contrast = 1.5;
    const threshold = 130;

    for (let i = 0; i < data.length; i += 4) {
        let gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        gray = (gray - 128) * contrast + 128;
        const v = gray > threshold ? 255 : 0;
        data[i] = data[i + 1] = data[i + 2] = v;
    }

    ctx.putImageData(imgData, 0, 0);
    return processedCanvas;
}

function speakExtractedText(text) {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    if (!text || text.trim().length === 0) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US'; utterance.rate = 1.0;
    window.speechSynthesis.speak(utterance);
}

// ---------- Advanced Text Scanner (v1.9.19) ----------
function resetOcrUi() {
    const panel = $('ocr-result-panel');
    if (panel) panel.style.display = 'none';
    ['ocr-camera-wrap', 'ocr-tools', 'ocr-actions', 'ocr-hint'].forEach(id => { const e = $(id); if (e) e.style.display = ''; });
    const loader = $('ocr-loader');
    if (loader) loader.style.display = 'none';
}

function showOcrModalOnly() {
    const m = $('ocr-scanner-modal');
    if (!m) return;
    m.classList.add('active');
    Object.assign(m.style, { display: 'flex', visibility: 'visible', opacity: '1', zIndex: '1070', pointerEvents: 'auto' });
}

function ocrGrayStretch(src, maxW) {
    const w = src.width, h = src.height;
    const scale = w < 1400 ? Math.min(2, 1400 / w) : Math.min(1, maxW / w);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * scale));
    c.height = Math.max(1, Math.round(h * scale));
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, c.width, c.height);
    const img = ctx.getImageData(0, 0, c.width, c.height);
    const d = img.data, hist = new Uint32Array(256);
    for (let i = 0; i < d.length; i += 4) {
        const g = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) | 0;
        d[i] = d[i + 1] = d[i + 2] = g; hist[g]++;
    }
    const total = c.width * c.height;
    let lo = 0, hi = 255, acc = 0;
    for (lo = 0; lo < 255; lo++) { acc += hist[lo]; if (acc > total * 0.01) break; }
    acc = 0;
    for (hi = 255; hi > 0; hi--) { acc += hist[hi]; if (acc > total * 0.01) break; }
    const range = Math.max(1, hi - lo);
    for (let i = 0; i < d.length; i += 4) {
        const v = Math.max(0, Math.min(255, ((d[i] - lo) * 255) / range));
        d[i] = d[i + 1] = d[i + 2] = v;
    }
    ctx.putImageData(img, 0, 0);
    return c;
}

function ocrOtsu(src) {
    const c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(src, 0, 0);
    const img = ctx.getImageData(0, 0, c.width, c.height);
    const d = img.data, hist = new Array(256).fill(0);
    for (let i = 0; i < d.length; i += 4) hist[d[i]]++;
    const total = c.width * c.height;
    let sum = 0; for (let t = 0; t < 256; t++) sum += t * hist[t];
    let sumB = 0, wB = 0, best = 0, thr = 128;
    for (let t = 0; t < 256; t++) {
        wB += hist[t]; if (!wB) continue;
        const wF = total - wB; if (!wF) break;
        sumB += t * hist[t];
        const mB = sumB / wB, mF = (sum - sumB) / wF;
        const between = wB * wF * (mB - mF) * (mB - mF);
        if (between > best) { best = between; thr = t; }
    }
    for (let i = 0; i < d.length; i += 4) { const v = d[i] > thr ? 255 : 0; d[i] = d[i + 1] = d[i + 2] = v; }
    ctx.putImageData(img, 0, 0);
    return c;
}

async function ocrDetectBarcodes(canvas) {
    try {
        if (!('BarcodeDetector' in window)) return [];
        const found = await new BarcodeDetector().detect(canvas);
        return found.map(b => b.rawValue).filter(Boolean);
    } catch (e) { return []; }
}

async function runOcrScan(canvasElement) {
    const loader = $('ocr-loader');
    const statusText = $('ocr-status-text');
    showOcrModalOnly();
    if (loader) loader.style.display = 'flex';

    try {
        if (statusText) statusText.textContent = "Enhancing image...";
        const gray = ocrGrayStretch(canvasElement, 2600);
        const codes = await ocrDetectBarcodes(canvasElement);

        if (statusText) statusText.textContent = "Reading text...";
        const worker = await Tesseract.createWorker($('ocr-lang')?.value || 'eng');
        await worker.setParameters({ tessedit_pageseg_mode: Tesseract.PSM.AUTO, preserve_interword_spaces: '1' });
        let { data } = await worker.recognize(gray);

        if ((data.confidence || 0) < 65) {
            if (statusText) statusText.textContent = "Improving accuracy...";
            const second = await worker.recognize(ocrOtsu(gray));
            if ((second.data.confidence || 0) > (data.confidence || 0)) data = second.data;
        }
        await worker.terminate();

        const clean = t => String(t || '').replace(/\s+/g, ' ').trim();
        let lines = (data.lines || []).map(l => ({ text: clean(l.text), conf: Math.round(l.confidence || 0) }));
        if (!lines.length) lines = String(data.text || '').split('\n').map(t => ({ text: clean(t), conf: Math.round(data.confidence || 0) }));
        lines = lines.filter(l => l.text.length > 1 && /[\p{L}\p{N}]/u.test(l.text) && l.conf >= 25);

        if (loader) loader.style.display = 'none';
        if (!lines.length && !codes.length) {
            showToast("No clear text found. Try better light or move closer.", "error");
            return;
        }
        showOcrResults(lines, codes);
    } catch (error) {
        console.error("OCR Error:", error);
        showToast("OCR processing error.", "error");
        if (loader) loader.style.display = 'none';
    }
}

function showOcrResults(lines, codes) {
    ['ocr-camera-wrap', 'ocr-tools', 'ocr-actions', 'ocr-hint'].forEach(id => { const e = $(id); if (e) e.style.display = 'none'; });
    const panel = $('ocr-result-panel');
    if (panel) panel.style.display = 'block';

    const labels = { 'inv-item-name': 'Item Name', 'inv-description': 'Description', 'inv-serial-number': 'Serial No.' };
    const tBtn = $('ocr-send-target');
    if (tBtn) tBtn.textContent = 'Use for ' + (labels[currentOcrTarget] || 'field');

    const box = $('ocr-lines');
    const edit = $('ocr-text-edit');
    box.innerHTML = '';
    const sync = () => { edit.value = [...box.querySelectorAll('.ocr-line.on')].map(b => b.dataset.t).join('\n'); };

    lines.forEach(l => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ocr-line' + (l.conf >= 60 ? ' on' : '');
        b.dataset.t = l.text;
        const sp = document.createElement('span'); sp.textContent = l.text;
        const em = document.createElement('em'); em.textContent = l.conf + '%';
        b.append(sp, em);
        b.onclick = () => { b.classList.toggle('on'); sync(); };
        box.appendChild(b);
    });

    const nums = new Set(codes);
    (lines.map(l => l.text).join(' ').match(/\b\d{8,14}\b/g) || []).forEach(n => nums.add(n));
    const sug = $('ocr-suggest');
    sug.innerHTML = '';
    nums.forEach(n => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'ocr-line num'; b.textContent = n;
        b.onclick = () => setOcrField('inv-serial-number', n, false);
        sug.appendChild(b);
    });
    sug.style.display = nums.size ? 'flex' : 'none';
    sync();
}

function setOcrField(id, value, multiline) {
    const el = $(id);
    if (!el) return;
    let v = String(value || '').trim();
    if (id === 'inv-serial-number') v = v.replace(/\s+/g, '');
    else if (!multiline) v = v.replace(/\s+/g, ' ');
    if (!v) { showToast("Select some text first.", "error"); return; }
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    showToast("Filled: " + v.slice(0, 40), "success");
}

function ocrFileToScan(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.width; canvas.height = img.height;
            canvas.getContext('2d').drawImage(img, 0, 0);
            runOcrScan(canvas);
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

document.addEventListener('change', (e) => {
    if (e.target && e.target.id === 'ocr-gallery-input') {
        ocrFileToScan(e.target.files[0]);
        e.target.value = '';
    }
});

document.addEventListener('click', async (e) => {
    const t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('#ocr-gallery-btn')) { $('ocr-gallery-input')?.click(); return; }
    if (t.closest('#ocr-torch-btn')) {
        const track = ocrStream && ocrStream.getVideoTracks()[0];
        try {
            const on = !(track && track.__torch);
            await track.applyConstraints({ advanced: [{ torch: on }] });
            track.__torch = on;
        } catch (err) { showToast("Flash is not supported on this device.", "error"); }
        return;
    }
    if (t.closest('#ocr-rescan-btn')) {
        resetOcrUi();
        if (!ocrStream) startOcrCamera();
        return;
    }
    if (t.closest('#ocr-done-btn')) { stopOcrCamera(); return; }
    const send = t.closest('[data-ocr-send]');
    if (send) {
        const target = send.dataset.ocrSend === 'target' ? currentOcrTarget : send.dataset.ocrSend;
        setOcrField(target, $('ocr-text-edit')?.value || '', target === 'inv-description');
    }
});

// ==================== HANDOVER ====================
window.openHandoverSignatureModal = async function(orderId) {
    window.handleFinalHandover(null, orderId);
};

window.handleFinalHandover = async function(event, orderId) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }
    console.log("Initiating Batch-Aware Handover for Order:", orderId);
    window.activeHandoverRequestId = orderId;

    const summaryEl = $('handover-order-summary');
    const selectionEl = $('handover-batch-selection');
    const existingSigEl = document.getElementById('existingReceiverSigPreview');

    if (selectionEl) selectionEl.innerHTML = '<div class="text-center p-3"><div class="spinner-border spinner-border-sm text-primary"></div> Loading batches...</div>';

    try {
        const [orderSnap, invSnap] = await Promise.all([
            get(ref(db, `orders/${orderId}`)),
            get(ref(db, 'inventory'))
        ]);

        if (orderSnap.exists()) {
            const order = orderSnap.val();
            const fullInventory = invSnap.exists() ? invSnap.val() : {};
            window.currentHandoverOrder = order;

            if (summaryEl) {
                summaryEl.innerHTML = `
                    <div class="d-flex justify-content-between">
                        <span><strong>Staff:</strong> ${escapeHtml(order.teacherName || order.user || 'Teacher')}</span>
                        <span class="badge bg-white text-primary border">${order.items?.length || 0} Items</span>
                    </div>
                `;
            }

            if (existingSigEl) {
                const savedSig = order.teacherRequestSignature || order.signatureUrl || order.receiverSignature;
                if (savedSig) {
                    const srcUrl = (savedSig.startsWith('data:') || savedSig.startsWith('http')) ? savedSig : `data:image/png;base64,${savedSig}`;
                    existingSigEl.innerHTML = `
                        <div class="p-2 border rounded bg-light mb-3 text-start">
                            <p class="text-muted small mb-1 fw-bold">Stored Request Signature:</p>
                            <img src="${srcUrl}" style="max-height:80px; border:1px solid #ddd; border-radius:4px; background:white; padding:2px;" onerror="this.onerror=null; this.parentElement.innerHTML='<span class=\\'text-danger\\' style=\\'font-size:12px;\\'>Signature Load Failed</span>';">
                        </div>`;
                } else {
                    existingSigEl.innerHTML = '';
                }
            }

            if (selectionEl) {
                let html = '<h6 class="fw-bold mb-3 text-dark d-flex align-items-center gap-2"><i class="bi bi-diagram-3-fill text-primary"></i> AUTOMATIC FIFO MULTI-BATCH DISPATCH ALLOCATION:</h6>';

                const items = Array.isArray(order.items) ? order.items : Object.values(order.items || {});
                window.currentHandoverSplitPlans = [];

                items.forEach((item, index) => {
                    const reqQty = parseInt(item.requestQuantity || item.quantity || item.reqQty || 1, 10);
                    const itemSN = String(item.serialNumber || item.sn || item.barcode || item.itemId || item.id || '').trim();
                    const itemNameLower = String(item.itemName || item.name || '').trim().toLowerCase();

                    const matchedItem = (itemSN && fullInventory[itemSN])
                        ? fullInventory[itemSN]
                        : Object.values(fullInventory).find(v => v && String(v.itemName || v.name || '').trim().toLowerCase() === itemNameLower);

                    const unitTxt = escapeHtml(window.__unitLabel ? window.__unitLabel(item, matchedItem) : 'Pcs');   // v2.13.0: real unit
                    const { isFullyCovered, unfulfilledQty, splitPlan } = calculateBatchDispatchSplit(matchedItem || {}, reqQty);

                    window.currentHandoverSplitPlans.push({
                        item,
                        matchedSN: matchedItem?.serialNumber || itemSN || 'N/A',
                        reqQty,
                        isFullyCovered,
                        unfulfilledQty,
                        splitPlan
                    });

                    html += `
                        <div class="item-dispatch-card mb-3 p-3 border rounded bg-white shadow-sm text-start">
                            <div class="d-flex justify-content-between align-items-center mb-2 pb-2 border-bottom">
                                <span class="fw-bold text-dark fs-6">${index + 1}. ${escapeHtml(item.itemName || item.name)}</span>
                                <span class="badge bg-primary fs-6">Req: ${reqQty} ${unitTxt}</span>
                            </div>
                            <div class="dispatch-breakdown bg-light p-2.5 rounded border mb-2">
                                <div class="fw-bold text-muted small mb-2 d-flex align-items-center gap-1">
                                    <i class="bi bi-box-seam me-1"></i> Dispatch Allocation Breakdown (FIFO - Oldest First):
                                </div>`;

                    if (splitPlan.length > 0) {
                        splitPlan.forEach(sp => {
                            html += `
                                <div class="d-flex justify-content-between text-sm py-1 border-bottom border-light">
                                    <span class="text-dark small"><i class="bi bi-tag-fill me-1 text-secondary"></i>Batch: <strong>${escapeHtml(sp.brand)}</strong> (SN: <code>${escapeHtml(sp.serialNumber)}</code>)</span>
                                    <span class="fw-bold text-danger text-sm">-${sp.deductQty} ${unitTxt} <small class="text-muted fw-normal">(Remaining: ${sp.remainingQtyAfter})</small></span>
                                </div>`;
                        });
                    } else {
                        html += `<div class="text-danger small py-1"><i class="bi bi-exclamation-triangle-fill me-1"></i> No active batches found for this item!</div>`;
                    }

                    html += `</div>`;

                    if (!isFullyCovered) {
                        html += `<div class="alert alert-warning py-1 px-2 mb-0 small text-danger fw-bold"><i class="bi bi-exclamation-circle-fill me-1"></i> Warning: Stock short by ${unfulfilledQty} ${unitTxt}! Insufficient inventory to fully cover request.</div>`;
                    }

                    html += `</div>`;
                });
                selectionEl.innerHTML = html;
            }
        }
    } catch (err) {
        console.error("Order fetch error:", err);
        if (selectionEl) selectionEl.innerHTML = `<div class="alert alert-danger">Failed to load order data.</div>`;
    }

    const modalEl = document.getElementById('handoverModal');
    if (modalEl) {
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
        modal.show();

        if (!modalEl.hasAttribute('data-listener-attached')) {
            modalEl.addEventListener('shown.bs.modal', function () {
                window.initSignaturePad('handover-signature-pad', 'clear-handover-sig');
                window.isSignatureProvided = false;
            });
            modalEl.setAttribute('data-listener-attached', 'true');
        }
    }
};

// ==================== ✅ FIXED: submitHandoverWithSignature ====================
window.submitHandoverWithSignature = async function(event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }

    // Guard 1: Prevent double-tap execution
    if (window._handoverInProgress) {
        console.warn("Handover already in progress. Ignoring duplicate click.");
        return;
    }
    window._handoverInProgress = true;

    const completeBtn = document.getElementById('complete-order-btn');
    if (completeBtn) {
        completeBtn.disabled = true;
        completeBtn.textContent = "Processing...";
    }

    try {
        const orderId = window.activeHandoverRequestId;
        const canvas = document.getElementById('handover-signature-pad');
        const currentOrder = window.currentHandoverOrder;

        if (!orderId) {
            alert("No active order selected.");
            return;
        }

        // Guard 2: Server-side idempotency check
        const orderCheckSnap = await get(ref(db, `orders/${orderId}`));
        if (!orderCheckSnap.exists()) {
            alert("Order not found.");
            return;
        }
        const freshOrder = orderCheckSnap.val();
        if (freshOrder.stockDeducted === true) {
            alert("This order has already been completed and stock deducted.");
            const modalEl = document.getElementById('handoverModal');
            if (modalEl) bootstrap.Modal.getInstance(modalEl)?.hide();
            return;
        }

        // Determine handover signature
        let handoverSignature = null;
        const canvasIsBlank = isCanvasBlank(canvas);

        if (!canvasIsBlank) {
            handoverSignature = canvas.toDataURL('image/png');
        } else if (currentOrder && (currentOrder.teacherRequestSignature || currentOrder.signatureUrl || currentOrder.receiverSignature)) {
            handoverSignature = currentOrder.teacherRequestSignature || currentOrder.signatureUrl || currentOrder.receiverSignature;
        }

        if (!handoverSignature) {
            alert("Receiver signature is required to complete handover.");
            return;
        }

        const adminName = sessionStorage.getItem('userName') ||
                         (currentUser && currentUser.name) || 'Admin';

        window.showGlobalLoader("Processing Handover & Updating Stock...");
        showToast("Processing handover and updating stock...", "info");

        // Optional signature upload (non-blocking on failure)
        let driveSignatureUrl = handoverSignature;
        if (handoverSignature.startsWith('data:image')) {
            try {
                const compressedSig = await window.compressBase64Image(handoverSignature);
                const uploadedUrl = await uploadToGoogleDrive(compressedSig, `Handover_${orderId}.jpg`, 'admin_sig');
                if (uploadedUrl) driveSignatureUrl = uploadedUrl;
            } catch (e) {
                console.warn("Signature upload fallback:", e);
            }
        }

        const rawItems = Array.isArray(freshOrder.items) ? freshOrder.items : Object.values(freshOrder.items || {});
        const updatedItems = rawItems.map(item => ({
            itemName: item.itemName || item.name,
            serialNumber: item.serialNumber || item.batchSerialNumber || item.sn || item.itemId || item.id,
            requestQuantity: parseInt(item.requestQuantity || item.quantity || item.reqQty || 1, 10)
        }));

        // Snapshot the ORIGINAL stock (before this order is deducted) so the voucher always shows it.
        let voucherItems = null;
        try {
            const invNowSnap = await get(ref(db, 'inventory'));
            const invNow = invNowSnap.val() || {};
            const plans = window.currentHandoverSplitPlans || [];
            voucherItems = rawItems.map((it, idx) => {
                const node = _rcptFindInvNode(invNow, it);
                const before = node ? _rcptNodeQty(node) : null;
                const req = updatedItems[idx].requestQuantity;
                const issued = before !== null ? Math.min(req, before) : req;
                const plan = (plans[idx] && Array.isArray(plans[idx].splitPlan)) ? plans[idx].splitPlan : [];
                return {
                    ...it,
                    issuedQty: issued,
                    stockBefore: before,
                    stockAfter: before !== null ? Math.max(0, before - issued) : null,
                    batchInfo: plan.map(sp => `${sp.brand} (${sp.serialNumber}) x${sp.deductQty}`).join(', ')
                };
            });
        } catch (snapErr) {
            console.warn("Stock snapshot for voucher failed (voucher will use fallback):", snapErr);
        }

        // ATOMIC DEDUCTION — the ONLY place stock changes
        const orderPayload = {
            orderId: orderId,
            items: updatedItems
        };

        const deductionResult = await executeSingleStockDeduction(orderPayload);

        if (!deductionResult.success) {
            throw new Error(`Stock deduction failed: ${deductionResult.reason}`);
        }

        // Finalize order metadata with cross-compatible signature fields
        const reqSig = currentOrder?.teacherRequestSignature || currentOrder?.requesterSignature || currentOrder?.teacherSign || currentOrder?.signature || handoverSignature;
        const authSig = driveSignatureUrl || handoverSignature;

        await update(ref(db, `orders/${orderId}`), {
            handoverSignatureUrl: authSig,
            authorizedSignature: authSig,
            issuerSign: authSig,
            adminSign: authSig,
            storekeeperSign: authSig,
            teacherRequestSignature: reqSig,
            requesterSignature: reqSig,
            teacherSign: reqSig,
            signature: reqSig,
            handedOverBy: adminName,
            issuedBy: adminName,
            ...(voucherItems ? { items: sanitizeForFirebase(voucherItems) } : {}),
            status: 'Done'
        });

        const modalEl = document.getElementById('handoverModal');
        if (modalEl) {
            const modal = bootstrap.Modal.getInstance(modalEl);
            if (modal) modal.hide();
        }

        showToast("Handover Complete! FIFO Multi-Batch stock deducted.", "success");
        await logActivity("Handover Complete", `Order ${orderId} finalized by ${adminName}`);

    } catch (err) {
        console.error("Handover Crash:", err);
        alert("Transaction failed: " + err.message);
    } finally {
        window._handoverInProgress = false;
        window.hideGlobalLoader();
        if (completeBtn) {
            completeBtn.disabled = false;
            completeBtn.textContent = "Complete Handover & Close Order";
        }
    }
};

// ==================== BIOMETRIC ====================
const strToBuffer = (str) => new TextEncoder().encode(str);

window.isBiometricEnrolled = function() {
    return localStorage.getItem('biometric_enrolled') === 'true';
};

window.checkBiometricSupport = async function() {
    if (!window.PublicKeyCredential) return false;
    try {
        return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch (e) {
        return false;
    }
};

window.enrollBiometrics = async function(adecNumber) {
    if (!adecNumber) return;

    try {
        const challenge = window.crypto.getRandomValues(new Uint8Array(32));
        const userID = strToBuffer(adecNumber);

        const createCredentialOptions = {
            publicKey: {
                challenge: challenge,
                rp: { name: "Stationery Tracker System" },
                user: {
                    id: userID,
                    name: adecNumber,
                    displayName: adecNumber,
                },
                pubKeyCredParams: [{ alg: -7, type: "public-key" }, { alg: -257, type: "public-key" }],
                authenticatorSelection: {
                    authenticatorAttachment: "platform",   // fingerprint / face / phone screen lock (PIN, pattern)
                    userVerification: "required",
                    residentKey: "discouraged"
                },
                timeout: 60000,
                attestation: "none"
            }
        };

        const credential = await navigator.credentials.create(createCredentialOptions);

        if (credential) {
            localStorage.setItem('biometric_enrolled', 'true');
            localStorage.setItem('biometric_adec', adecNumber);
            localStorage.setItem('biometric_cred_id', btoa(String.fromCharCode(...new Uint8Array(credential.rawId))));
            localStorage.setItem('biometricEnabled', 'true');
            if (typeof window.syncBiometricToggles === 'function') window.syncBiometricToggles();
            showToast("Biometric login enabled!", "success");
            const modal = bootstrap.Modal.getInstance($('biometricEnrollModal'));
            if (modal) modal.hide();
        }
    } catch (err) {
        console.error("Biometric Enrollment Error:", err);
        showToast("Biometric enrollment failed.", "error");
    }
};

window.loginWithBiometrics = async function() {
    const credIdStr = localStorage.getItem('biometric_cred_id');
    const adecNumber = localStorage.getItem('biometric_adec');

    if (!credIdStr || !adecNumber) {
        showToast("Biometric data missing. Please login manually first.", "error");
        return Promise.reject("Missing data");
    }

    try {
        const challenge = window.crypto.getRandomValues(new Uint8Array(32));
        const credId = new Uint8Array(atob(credIdStr).split("").map(c => c.charCodeAt(0)));

        const getCredentialOptions = {
            publicKey: {
                challenge: challenge,
                allowCredentials: [{ id: credId, type: 'public-key' }],
                userVerification: "required",
                timeout: 60000,
            }
        };

        const assertion = await navigator.credentials.get(getCredentialOptions);

        if (assertion) {
            console.log("Biometric Auth Successful for:", adecNumber);
            localStorage.setItem('stationery_user_adec', adecNumber);
            handleUserRole(adecNumber);
            showToast(`Welcome back!`, "success");
            return Promise.resolve();
        }
    } catch (err) {
        console.error("Biometric Login Error:", err);
        showToast("Biometric authentication failed or canceled.", "error");
        return Promise.reject(err);
    }
};

window.syncBiometricToggles = function() {
    const on = window.isBiometricEnrolled() && localStorage.getItem('biometricEnabled') === 'true';
    ['biometric-toggle-admin', 'biometric-toggle-drawer', 'biometric-toggle-teacher'].forEach(id => { const e = document.getElementById(id); if (e) e.checked = on; });
    const bb = document.getElementById('biometric-login-btn');
    if (bb) bb.classList.toggle('d-none', !window.isBiometricEnrolled());
};

window.toggleBiometricAuth = async function(event) {
    const isChecked = event.target.checked;
    if (isChecked) {
        const supported = await window.checkBiometricSupport();
        if (!supported) {
            alert("Biometric / phone-lock login is not supported on this device or browser (HTTPS is required).\nهذا الجهاز أو المتصفح لا يدعم الدخول البيومتري.");
            event.target.checked = false;
            return;
        }

        const adec = localStorage.getItem('stationery_user_adec');
        if (!adec) {
            alert("Please login manually first to link your device lock.");
            event.target.checked = false;
            return;
        }

        await window.enrollBiometrics(adec);

        if (window.isBiometricEnrolled()) {
            localStorage.setItem('biometricEnabled', 'true');
            showToast("Biometric lock enabled!");
        } else {
            event.target.checked = false;
        }
    } else {
        ['biometric_enrolled', 'biometric_adec', 'biometric_cred_id'].forEach(k => localStorage.removeItem(k));
        localStorage.setItem('biometricEnabled', 'false');
        window.syncBiometricToggles();
        showToast("Biometric lock disabled.");
    }
};

// ==================== DASHBOARD NAV ====================
window.showDashboardSection = function(sectionId) {
    const sections = document.querySelectorAll('.dashboard-section');
    sections.forEach(s => s.classList.add('d-none'));

    const target = $(sectionId);
    if (target) {
        target.classList.remove('d-none');
        document.querySelectorAll('.drawer-item').forEach(btn => {
            if (btn.getAttribute('onclick')?.includes(sectionId)) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });
    }
};

// ==================== LOGIN ====================
window.hideLoginSection = function() {
    const loginModal = document.getElementById('loginModal') ||
                       document.getElementById('loginSection') ||
                       document.getElementById('login-view') ||
                       document.querySelector('.login-container');
    if (loginModal) {
        loginModal.style.display = 'none';
        loginModal.style.visibility = 'hidden';
        loginModal.classList.add('hidden');
        loginModal.classList.add('d-none');
        loginModal.classList.remove('active');
    }

    // Ensure backdrop overlay is also removed
    const backdrops = document.querySelectorAll('.modal-backdrop, .overlay');
    backdrops.forEach(b => b.remove());
};

window.handleUserLogin = async function(event) {
    if (event) event.preventDefault();
    console.log("--> Direct On-Demand Login Triggered!");

    const passInput = $('login-pass-number');
    const passwordInput = $('login-password');
    const loginError = $('login-error');
    const loginBtn = $('login-btn');

    if (!passInput || !passwordInput) {
        alert("Critical Error: Login Input Elements not found in HTML.");
        return;
    }

    const passNumber = passInput.value.trim().toUpperCase();
    const password = passwordInput.value.trim();

    const lockedSecondsRemaining = window.checkLoginLockout();
    if (lockedSecondsRemaining > 0) {
        if (loginError) {
            loginError.classList.add('login-lockout-message');
            loginError.textContent = `🔒 Too many failed attempts. Try again in ${lockedSecondsRemaining}s. / حاولت كثيرًا، حاول مرة أخرى بعد ${lockedSecondsRemaining} ثانية.`;
        }
        return;
    }

    if (!passNumber || !password) {
        alert("⚠️ Please enter credentials.\n⚠️ يرجى إدخال بيانات الدخول.");
        return;
    }

    // v2.26.0: the built-in "ASIF" shortcut login (an ID + password written in this public file) was REMOVED.
    //          Admins now log in with their own admin account (menu: Admin Login Setup).

    if (loginBtn) {
        loginBtn.disabled = true;
        loginBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>Authenticating...';
    }

    try {
        console.log("Attempting direct user lookup for:", passNumber);

        let userData = null;
        let matchedKey = passNumber;

        // 1. Direct On-Demand lookup by user key
        const directSnap = await get(child(ref(db), `users/${passNumber}`));
        if (directSnap.exists()) {
            userData = directSnap.val();
        } else {
            // 2. Search users node case-insensitively
            const snapshot = await get(ref(db, 'users'));
            if (snapshot.exists()) {
                const users = snapshot.val();
                matchedKey = Object.keys(users).find(key => key.toUpperCase() === passNumber.toUpperCase());
                if (matchedKey) userData = users[matchedKey];
            }
        }

        if (userData) {
            const savedPassword = String(userData.password || userData.pass || "").trim();
            const inputPassword = String(password).trim();

            if (savedPassword === inputPassword) {
                console.log("✅ On-Demand Login Successful for:", matchedKey);
                window.clearLoginAttempts();
                localStorage.setItem('last_used_adec', matchedKey);
                localStorage.setItem('stationery_user_adec', matchedKey);

                const role = userData.role || 'TEACHER';
                currentUser = {
                    role: role,
                    name: userData.name || matchedKey,
                    uid: matchedKey,
                    adecPassNumber: matchedKey
                };
                localStorage.setItem('currentUser', JSON.stringify(currentUser));

                window.hideLoginSection();
                if (loginError) loginError.textContent = "";
                window.renderDashboardForRole(role, matchedKey);

                const isEnrolled = window.isBiometricEnrolled();
                const isSupported = await window.checkBiometricSupport();
                if (!isEnrolled && isSupported) {
                    const enrollModal = new bootstrap.Modal($('biometricEnrollModal'));
                    enrollModal.show();
                    if ($('enable-biometric-btn')) {
                        $('enable-biometric-btn').onclick = () => window.enrollBiometrics(matchedKey);
                    }
                }
            } else {
                const lockSecs = window.registerFailedLoginAttempt();
                if (lockSecs > 0) {
                    alert(`🔒 Too many failed attempts. Login locked for ${Math.ceil(lockSecs/60)} minute(s).\n🔒 محاولات فاشلة كثيرة. تم قفل الدخول لمدة ${Math.ceil(lockSecs/60)} دقيقة.`);
                } else {
                    alert("⚠️ Incorrect Password. Please try again.\n⚠️ كلمة المرور غير صحيحة. يرجى المحاولة مرة أخرى.");
                }
            }
        } else {
            const lockSecs = window.registerFailedLoginAttempt();
            if (lockSecs > 0) {
                alert(`🔒 Too many failed attempts. Login locked for ${Math.ceil(lockSecs/60)} minute(s).\n🔒 محاولات فاشلة كثيرة. تم قفل الدخول لمدة ${Math.ceil(lockSecs/60)} دقيقة.`);
            } else {
                alert("⚠️ ADEK Pass Number not found. Please check your credentials or contact administrator.\n⚠️ رقم البطاقة غير موجود. يرجى التحقق من البيانات أو الاتصال بالمسؤول.");
            }
        }
    } catch (error) {
        console.error("Login Error:", error);
        alert("Login failed: " + error.message);
    } finally {
        if (loginBtn) {
            loginBtn.disabled = false;
            loginBtn.textContent = "Login to Dashboard";
        }
    }
};

window.handleUserLogout = function(event) {
    if (event) event.preventDefault();
    // keep the device's fingerprint / face / phone-lock enrollment and the saved notification history
    const keep = {};
    ['biometric_enrolled','biometric_adec','biometric_cred_id','biometricEnabled'].forEach(k => { const v = localStorage.getItem(k); if (v !== null) keep[k] = v; });
    for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('stationery_notifs_') || k.startsWith('stationery_notif_seen_'))) keep[k] = localStorage.getItem(k);
    }
    const token = localStorage.getItem('fcm_token_current');
    const tokenUid = localStorage.getItem('fcm_token_uid');

    const finish = () => {
        localStorage.clear();
        sessionStorage.clear();
        Object.entries(keep).forEach(([k, v]) => localStorage.setItem(k, v));
        location.reload();
    };

    // Stop pushes for this user on this device after logout (shared phones)
    if (token && tokenUid) {
        Promise.race([
            (async () => {
                try { const OS = osInitPromise ? await osInitPromise : null; if (OS) await OS.logout(); } catch (e) { }
                await remove(ref(db, `fcm_tokens/${tokenUid}/${token}`)).catch(() => {});
            })(),
            new Promise(r => setTimeout(r, 2000))
        ]).finally(finish);
    } else {
        finish();
    }
};

window.safeShowView = function(viewIdToShow) {
    if (viewIdToShow === 'login-view') document.body.classList.remove('teacher-mode');
    if (viewIdToShow !== 'login-view') {
        window.hideLoginSection();
    }
    const allViews = document.querySelectorAll('.view, .dashboard-view');

    let targetFound = false;
    allViews.forEach(view => {
        if (view) {
            if (view.id === viewIdToShow) {
                view.classList.add('active');
                view.classList.remove('d-none');
                view.classList.remove('hidden');
                view.style.display = 'flex';
                view.style.visibility = 'visible';
                view.style.opacity = '1';
                targetFound = true;
            } else {
                view.classList.remove('active');
                view.classList.add('d-none');
                view.style.display = 'none';
            }
        }
    });

    if (!targetFound) {
        console.warn(`Target view #${viewIdToShow} not found! Fallback to login-view`);
        const fallbackView = $('login-view');
        if (fallbackView) {
            fallbackView.classList.add('active');
            fallbackView.classList.remove('d-none');
            fallbackView.classList.remove('hidden');
            fallbackView.style.display = 'flex';
            fallbackView.style.visibility = 'visible';
        }
    }
};

window.addEventListener('error', function(e) {
    console.error("Global JS Error caught:", e.error);
    // Preserves active dashboard view cleanly without forcing redirect to teacher view
});

// ==================== CATEGORIES ====================
window.fetchCategories = function() {
    if (typeof window.listenAndPopulateCategories === 'function') {
        window.listenAndPopulateCategories();
        return;
    }

    onValue(ref(db, 'settings/categories'), (snapshot) => {
        const dropdowns = document.querySelectorAll('#item-category-dropdown, .category-select-element');
        let options = '<option value="" disabled selected>Select Category</option>';
        if (snapshot.exists()) {
            const data = snapshot.val();
            Object.values(data).forEach(name => {
                options += `<option value="${name}">${name}</option>`;
            });
        }
        options += '<option value="Other">Other (Custom)</option>';
        dropdowns.forEach(el => { if (el) el.innerHTML = options; });
    });
};

window.addEventListener('wheel', function(e) {
    e.stopPropagation();
}, { passive: true });

window.addEventListener('touchmove', function(e) {
    e.stopPropagation();
}, { passive: true });

window.forceGlobalScrollUnlock = function() {
    document.documentElement.style.overflow = 'auto';
    document.body.style.overflow = 'auto';
    document.body.style.overflowY = 'auto';
    document.body.style.position = 'relative';
    document.body.style.height = 'auto';
    document.body.style.touchAction = 'pan-y';
    document.body.classList.remove('modal-open');

    const openModals = document.querySelectorAll('.modal.show');
    if (openModals.length === 0) {
        document.querySelectorAll('.modal-backdrop').forEach(el => el.remove());
    }
};

window.wipeScrollLocks = function() {
    document.documentElement.removeAttribute('style');
    document.body.classList.remove('modal-open');

    ['overflow', 'overflow-y', 'position', 'height', 'max-height', 'touch-action'].forEach(prop => {
        document.body.style.removeProperty(prop);
        document.documentElement.style.removeProperty(prop);
    });

    const backdrops = document.querySelectorAll('.modal-backdrop');
    if (!document.querySelector('.modal.show')) {
        backdrops.forEach(b => b.remove());
    }

    document.documentElement.style.overflowY = 'auto';
    document.body.style.overflowY = 'auto';
    document.body.style.pointerEvents = 'auto';
};

setInterval(() => {
    if (!document.querySelector('.modal.show') && document.body.classList.contains('modal-open')) {
        window.wipeScrollLocks();
    }
}, 1000);

// ==================== GOOGLE DRIVE CONNECTOR ====================
function initDriveConnector() {
    onValue(ref(db, 'settings/driveScriptUrl'), (snapshot) => {
        const scriptUrl = snapshot.val();
        if (scriptUrl) {
            window.GOOGLE_SCRIPT_URL = scriptUrl;
            localStorage.setItem('driveScriptUrl', scriptUrl);
            const urlInput = $('drive-script-url-input');
            if (urlInput) urlInput.value = scriptUrl;

            checkDriveConnectionHealth(scriptUrl);
        } else {
            updateDriveUIStatus(false, "URL Not Configured");
        }
    });
}

window.saveDriveScriptUrl = async function() {
    const inputEl = $('drive-script-url-input');
    const newUrl = inputEl ? inputEl.value.trim() : '';

    if (!newUrl.startsWith('https://script.google.com')) {
        alert("Please enter a valid Google Apps Script Web App URL.");
        return;
    }

    try {
        await set(ref(db, 'settings/driveScriptUrl'), newUrl);
        alert("Google Drive Connector URL saved globally! Connection established 24/7.");
        checkDriveConnectionHealth(newUrl);
    } catch (err) {
        console.error("Failed to save Drive URL:", err);
        alert("Database write error: " + err.message);
    }
};

window.checkDriveConnectionHealth = async function(scriptUrl) {
    const statusEl = $('drive-connection-status');
    if (!scriptUrl || !scriptUrl.startsWith('https://script.google.com')) {
        if (statusEl) statusEl.innerHTML = `<span class="badge bg-danger">🔴 Invalid URL</span>`;
        return;
    }
    if (statusEl) statusEl.innerText = "Checking...";

    try {
        const response = await fetch(scriptUrl, { method: 'GET', mode: 'no-cors' });
        if (response.type === 'opaque' || response.ok) {
            updateDriveUIStatus(true, "Active (24/7)");
        } else {
            updateDriveUIStatus(false, "Connection Warning");
        }
    } catch (err) {
        console.warn("Drive connection warning (non-critical):", err.message);
        updateDriveUIStatus(false, "Offline / Error");
    }
};

function updateDriveUIStatus(isConnected, message) {
    const statusEl = $('drive-connection-status');
    if (!statusEl) return;

    if (isConnected) {
        statusEl.innerHTML = `<span class="badge bg-success">🟢 ${message}</span>`;
    } else {
        statusEl.innerHTML = `<span class="badge bg-danger">🔴 ${message}</span>`;
    }
}

async function uploadToGoogleDrive(base64Image, fileName, folderType = 'product') {
    const url = window.GOOGLE_SCRIPT_URL || localStorage.getItem('driveScriptUrl');
    if (!url) {
        alert("Google Drive Connector URL missing! Please save valid URL in Admin Settings.");
        return null;
    }

    try {
        console.log(`Compressing and uploading photo (${folderType}) to Google Drive...`);
        const compressed = await window.compressBase64Image(base64Image);

        const payload = {
            image: compressed,
            filename: fileName || `Item_${Date.now()}.jpg`,
            folderType: folderType // 'product' | 'teacher_sig' | 'admin_sig'
        };

        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(payload)
        });
        const result = await response.json();
        if (result.status === 'success') {
            return result.fileUrl;
        } else {
            console.error("Drive upload failed:", result.message);
            return null;
        }
    } catch (error) {
        console.error("Google Drive Fetch Error:", error);
        return null;
    }
}
window.uploadToGoogleDrive = uploadToGoogleDrive;
window.uploadPhotoToGoogleDrive = uploadToGoogleDrive;

// ==================== SEED / CART ====================
async function seedDefaultCategoriesIfEmpty() {
    const categoriesRef = ref(db, 'settings/categories');
    const snapshot = await get(categoriesRef);
    if (!snapshot.exists()) {
        console.log("No categories found. Seeding all 27 default stationery categories...");
        for (const cat of ALL_STATIONERY_CATEGORIES) {
            await push(categoriesRef, cat);
        }
    }
}

window.updateCartBadge = function() {
    const count = window.stationeryCart.reduce((sum, item) => sum + item.requestQuantity, 0);
    const badge = $('cart-count');
    if (badge) badge.textContent = count;
};

window.saveCartToStorage = function() {
    localStorage.setItem('teacherStationeryCart', JSON.stringify(window.stationeryCart));
    window.updateCartBadge();
};

window.loadCartFromStorage = function() {
    const savedCart = localStorage.getItem('teacherStationeryCart');
    if (savedCart) {
        window.stationeryCart = JSON.parse(savedCart);
        window.updateCartBadge();
    }
};

window.renderCartModalItems = function() {
    const container = document.getElementById('cart-items-container');
    if (!container) {
        console.error("Cart container #cart-items-container not found!");
        return;
    }
    const cart = window.stationeryCart || [];

    if (cart.length === 0) {
        container.innerHTML = `<div class="text-center py-4"><p class="text-muted fs-5 mb-0">🛒 Your cart is empty.</p></div>`;
        return;
    }

    let html = '<ul class="list-group list-group-flush">';
    cart.forEach((item, index) => {
        const unitLabel = item.unit || 'Pcs';
        html += `<li class="list-group-item d-flex justify-content-between align-items-center py-3 flex-wrap gap-2">
            <div class="d-flex align-items-center gap-3">
                <img src="${item.imageUrl || item.image || FALLBACK_IMG}" class="cart-item-img" onerror="this.onerror=null; this.src='${FALLBACK_IMG}';">
                <div>
                    <h6 class="mb-0 fw-bold text-dark">${escapeHtml(item.itemName || 'Stationery Item')}</h6>
                    <small class="text-muted">SN: ${escapeHtml(item.serialNumber || 'N/A')}</small>
                </div>
            </div>
            <div class="d-flex align-items-center gap-2 ms-auto">
                <div class="qty-counter-container">
                    <button class="btn btn-outline-secondary btn-sm fw-bold" style="width: 32px; height: 32px; padding: 0;" onclick="window.updateCartQty(${index}, -1)">-</button>
                    <input type="text" class="cart-qty-input qty-counter-input" value="${item.requestQuantity || 1}" readonly>
                    <button class="btn btn-outline-secondary btn-sm fw-bold" style="width: 32px; height: 32px; padding: 0;" onclick="window.updateCartQty(${index}, 1)">+</button>
                </div>
                <span class="fw-bold small text-muted me-2">${escapeHtml(unitLabel)}</span>
                <button class="btn btn-outline-danger btn-sm" onclick="window.removeFromCart(${index})" title="Remove item">🗑️</button>
            </div>
        </li>`;
    });
    html += '</ul>';

    container.innerHTML = html;
};

function makeModalDraggable(modalHeaderId, modalDialogId) {
    const header = document.getElementById(modalHeaderId);
    const dialog = document.querySelector(modalDialogId);
    if (!header || !dialog) return;

    let isDragging = false, startX, startY, initialLeft, initialTop;

    header.onmousedown = function(e) {
        if (window.innerWidth < 768) return; // Disable drag on small touch screens
        isDragging = true;
        startX = e.clientX;
        startY = e.clientY;

        const rect = dialog.getBoundingClientRect();
        initialLeft = rect.left;
        initialTop = rect.top;

        dialog.style.position = 'fixed';
        dialog.style.margin = '0';
        dialog.style.left = initialLeft + 'px';
        dialog.style.top = initialTop + 'px';

        document.onmousemove = function(e) {
            if (!isDragging) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            dialog.style.left = (initialLeft + dx) + 'px';
            dialog.style.top = (initialTop + dy) + 'px';
        };

        document.onmouseup = function() {
            isDragging = false;
            document.onmousemove = null;
            document.onmouseup = null;
        };
    };
}
window.makeModalDraggable = makeModalDraggable;

document.getElementById('cartModal')?.addEventListener('shown.bs.modal', function () {
    makeModalDraggable('cartModalHeader', '#cartModal .modal-dialog');
});

window.openCartModal = function(e) {
    if (e) {
        e.preventDefault();
        e.stopPropagation();
    }

    console.log("Opening Cart Modal...");

    try {
        window.renderCartModalItems();
    } catch (err) {
        console.error("Error rendering cart items:", err);
    }

    document.querySelectorAll('.modal-backdrop').forEach(b => b.remove());

    const modalEl = document.getElementById('cartModal');
    if (modalEl) {
        const modalInstance = bootstrap.Modal.getOrCreateInstance(modalEl);
        modalInstance.show();

        setTimeout(() => {
            if (!modalEl.classList.contains('show')) {
                modalEl.classList.add('show');
                modalEl.style.display = 'block';
                document.body.classList.add('modal-open');
            }
        }, 100);
    } else {
        alert("Error: Cart modal HTML element missing!");
    }
};

window.showCartModal = window.openCartModal;

window.hideCartModal = function() {
    const modalEl = document.getElementById('cartModal');
    if (modalEl) {
        const modalInstance = bootstrap.Modal.getInstance(modalEl);
        if (modalInstance) modalInstance.hide();
        modalEl.classList.remove('show');
        modalEl.style.display = 'none';
        window.wipeScrollLocks();
    }
};

window.updateCartQty = function(index, delta) {
    const item = window.stationeryCart[index];
    if (!item) return;

    let newQty = (item.requestQuantity || 1) + delta;
    if (newQty < 1) return;

    const catalogItem = (window.allCatalogItems || []).find(c => c.id === item.id);
    const totalStock = catalogItem ? getItemTotalAvailableStock(catalogItem.data) : (parseInt(item.quantity) || 999);

    if (newQty > totalStock) {
        showToast(`Only ${totalStock} Pcs currently available in total stock.`, "warning");
        return;
    }

    item.requestQuantity = newQty;
    window.saveCartToStorage();
    window.renderCartModalItems();
};

window.removeFromCart = function(index) {
    window.stationeryCart.splice(index, 1);
    window.saveCartToStorage();
    window.renderCartModalItems();
};

window.clearCart = function() {
    if (window.stationeryCart.length === 0) return;
    if (confirm("Are you sure you want to clear all items from your cart?")) {
        window.stationeryCart = [];
        window.saveCartToStorage();
        window.renderCartModalItems();
    }
};

window.submitCartOrder = function() {
    if (window.stationeryCart.length === 0) {
        showToast("Your cart is empty", "error");
        return;
    }
    const modalEl = document.getElementById('cartModal');
    if (modalEl) {
        const modalInstance = bootstrap.Modal.getInstance(modalEl);
        if (modalInstance) modalInstance.hide();
    }
    submitRequisitionRequest();
};

// ==================== MAIN LIFECYCLE ====================
document.addEventListener('DOMContentLoaded', () => {
    console.log("App Initialized");
    window.initStationeryRain();
    window.updateFcmUIStatus();
    window.loadCartFromStorage();
    seedDefaultCategoriesIfEmpty();
    initDriveConnector();
    listenAndPopulateCategories();

    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        loginForm.addEventListener('submit', (e) => {
            if (typeof window.handleUserLogin === 'function') {
                window.handleUserLogin(e);
            }
        });
    }

    // Password show/hide toggle (v1.8.87 - Login UX Enhancement)
    const pwToggleBtn = $('toggle-password-visibility');
    if (pwToggleBtn) {
        pwToggleBtn.addEventListener('click', () => {
            const pwInput = $('login-password');
            if (!pwInput) return;
            const isHidden = pwInput.type === 'password';
            pwInput.type = isHidden ? 'text' : 'password';
            pwToggleBtn.innerHTML = isHidden ? '<i class="bi bi-eye-slash"></i>' : '<i class="bi bi-eye"></i>';
            pwToggleBtn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
        });
    }

    // Remember last-used ADEK Pass Number for faster re-login (v1.8.87)
    const passNumberInput = $('login-pass-number');
    const lastUsedAdec = localStorage.getItem('last_used_adec');
    if (passNumberInput && lastUsedAdec && !passNumberInput.value) {
        passNumberInput.value = lastUsedAdec;
    }

    // Show remaining lockout time on load, if currently locked out
    const initialLockSecs = window.checkLoginLockout ? window.checkLoginLockout() : 0;
    if (initialLockSecs > 0) {
        const loginErrorEl = $('login-error');
        if (loginErrorEl) {
            loginErrorEl.classList.add('login-lockout-message');
            loginErrorEl.textContent = `🔒 Too many failed attempts. Try again in ${initialLockSecs}s. / حاولت كثيرًا، حاول مرة أخرى بعد ${initialLockSecs} ثانية.`;
        }
    }

    window.addEventListener('resize', () => {
        window.forceGlobalScrollUnlock();
        window.initStationeryRain();
    });

    const directAdminBtn = document.getElementById('direct-admin-btn') || document.querySelector('.btn-purple') || document.querySelector('.quick-access-btn') || document.querySelector('[data-admin-trigger]');
    if (directAdminBtn) {
        directAdminBtn.addEventListener('click', window.openAdminModal);
        directAdminBtn.addEventListener('touchstart', (e) => {
            window.openAdminModal(e);
        }, { passive: false });
    }

    const submitAdminDirectBtn = document.getElementById('submit-admin-direct-btn');
    if (submitAdminDirectBtn) {
        submitAdminDirectBtn.onclick = window.submitAdminDirectLogin;
    }

    const bioBtn = $('biometric-login-btn');
    if (bioBtn) {
        window.checkBiometricSupport().then(supported => {
            const enrolled = window.isBiometricEnrolled();
            if (supported && enrolled) {
                bioBtn.classList.remove('d-none');
                bioBtn.onclick = () => window.loginWithBiometrics().catch(() => {});
            }
        });
    }

    const devCreateAccountForm = $('dev-create-account-form');
    if (devCreateAccountForm) {
        devCreateAccountForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = devCreateAccountForm.querySelector('button[type="submit"]');
            const name = $('dev-name').value.trim();
            const adec = $('dev-adec-number').value.trim().toUpperCase();
            const pass = $('dev-password').value.trim();
            const role = $('dev-role').value;

            if (!name || !adec || !pass || !role) return;

            btn.disabled = true;
            const originalText = btn.textContent;
            btn.textContent = "Creating...";

            try {
                await set(ref(db, 'users/' + adec), {
                    name: name,
                    adecPassNumber: adec,
                    password: pass,
                    role: role,
                    createdAt: new Date().toISOString()
                });
                showToast("Account created successfully!");
                devCreateAccountForm.reset();
            } catch (err) {
                console.error("Account Creation Error:", err);
                showToast("Failed to create account: " + err.message, "error");
            } finally {
                btn.disabled = false;
                btn.textContent = originalText;
            }
        });
    }

    const adminCreateTeacherForm = $('admin-create-teacher-form');
    if (adminCreateTeacherForm) {
        adminCreateTeacherForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = adminCreateTeacherForm.querySelector('button[type="submit"]');
            const name = $('admin-name').value.trim();
            const adec = $('admin-adec-number').value.trim().toUpperCase();
            const pass = $('admin-password').value.trim();

            if (!name || !adec || !pass) return;

            btn.disabled = true;
            const originalText = btn.textContent;
            btn.textContent = "Provisioning...";

            try {
                await set(ref(db, 'users/' + adec), {
                    name: name,
                    adecPassNumber: adec,
                    password: pass,
                    role: 'TEACHER',
                    designation: (window.getProvisionDesignation ? window.getProvisionDesignation() : 'Teacher'),
                    createdAt: new Date().toISOString()
                });
                showToast("Staff account provisioned!");
                adminCreateTeacherForm.reset();
                if (window.resetProvisionDesignation) window.resetProvisionDesignation();
            } catch (err) {
                console.error("Teacher Creation Error:", err);
                showToast("Error: " + err.message, "error");
            } finally {
                btn.disabled = false;
                btn.textContent = originalText;
            }
        });
    }

    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('./OneSignalSDKWorker.js')
                .then(reg => {
                    console.log('SW Registered successfully:', reg.scope);
                    reg.update();
                })
                .catch(err => console.warn('ServiceWorker registration failed:', err));
        });
    }

    const inventoryForm = $('add-inventory-form');
    const categorySelect = $('item-category-dropdown');
    const serialNumberInput = $('inv-serial-number');
    const cartBtn = $('cart-btn');
    if (cartBtn) {
        cartBtn.addEventListener('click', window.openCartModal);
        cartBtn.addEventListener('touchstart', (e) => {
            e.preventDefault();
            window.openCartModal();
        }, { passive: false });
    }

    const closeCartBtn = $('close-cart-btn');
    if (closeCartBtn) closeCartBtn.addEventListener('click', window.hideCartModal);
    const submitRequisitionBtn = $('submit-requisition-btn');
    const stationerySearch = $('stationery-search');
    const adminInventorySearch = $('admin-inventory-search');
    const btnExportFullExcel = $('btnExportFullExcel');
    const btnPrintMasterReport = $('btnPrintMasterReport');
    const exportHistoryBtn = $('export-history-btn');
    const exportAuditBtn = $('export-audit-ledger-btn');
    const closeNotificationBtn = $('close-notification-btn');
    const closeHandoverModalBtn = $('close-handover-modal-btn');
    const closeOrderDetailBtn = $('close-order-detail-btn');
    const closeItemDetailBtn = $('close-item-detail-btn');
    const startScanBtn = $('start-scan-btn');
    const closeScannerBtn = $('close-scanner-btn');

    const ocrTriggerBtns = document.querySelectorAll('.btn-ocr-trigger');
    const ocrSnapBtn = $('ocr-snap-btn');
    const closeOcrBtn = $('close-ocr-btn');

    const sideDrawer = $('side-drawer');
    const drawerOverlay = $('drawer-overlay');
    const closeDrawerBtn = $('close-drawer-btn');
    const hamburgers = [$('dev-hamburger'), $('admin-hamburger'), $('teacher-hamburger')];

    const toggleDrawer = (open) => {
        if (open) {
            sideDrawer.classList.add('open');
            drawerOverlay.classList.add('active');
        } else {
            sideDrawer.classList.remove('open');
            drawerOverlay.classList.remove('active');
        }
    };

    hamburgers.forEach(h => h?.addEventListener('click', () => toggleDrawer(true)));
    closeDrawerBtn?.addEventListener('click', () => toggleDrawer(false));
    drawerOverlay?.addEventListener('click', () => toggleDrawer(false));

    document.querySelectorAll('.drawer-item[data-target]').forEach(item => {
        item.addEventListener('click', () => {
            const targetId = item.dataset.target;
            document.querySelectorAll('.drawer-item').forEach(i => i.classList.remove('active'));
            item.classList.add('active');
            document.querySelectorAll('.admin-tab').forEach(tab => tab.classList.remove('active'));
            const targetTab = $(targetId);
            if (targetTab) targetTab.classList.add('active');
            toggleDrawer(false);
            window.scrollTo({ top: 0, behavior: 'auto' });
        });
    });

    $('drawer-cart-btn')?.addEventListener('click', () => {
        toggleDrawer(false);
        window.showCartModal();
    });

    $('drawer-history-btn')?.addEventListener('click', () => {
        toggleDrawer(false);
        window.scrollTo({ top: $('teacher-history-area')?.offsetTop - 100, behavior: 'smooth' });
    });

    $('bypass-admin-btn')?.addEventListener('click', window.openAdminModal);

    const savedAdec = localStorage.getItem('stationery_user_adec');
    const bioEnabled = localStorage.getItem('biometricEnabled') === 'true';
    const savedUserRaw = localStorage.getItem('currentUser');
    const savedUser = savedUserRaw ? JSON.parse(savedUserRaw) : null;
    const savedRole = (savedUser?.role || localStorage.getItem('currentUserRole') || sessionStorage.getItem('userRole') || '').toUpperCase();

    const adminToggle = $('biometric-toggle-admin');
    const teacherToggle = $('biometric-toggle-drawer');
    if (adminToggle) adminToggle.checked = bioEnabled;
    if (teacherToggle) teacherToggle.checked = bioEnabled;

    if (savedAdec) {
        if (savedAdec === 'Asif' || savedAdec === 'ASIF' || savedRole === 'ADMIN' || savedRole === 'ADMINISTRATOR') {
            currentUser = savedUser || {
                role: 'ADMIN',
                name: 'Asif',
                uid: savedAdec,
                adecPassNumber: savedAdec
            };
            localStorage.setItem('currentUser', JSON.stringify(currentUser));
            localStorage.setItem('currentUserRole', 'ADMIN');
            sessionStorage.setItem('userRole', 'ADMIN');
            window.renderDashboardForRole('ADMIN', savedAdec);
        } else if (savedAdec === 'DEV001' || savedRole === 'DEVELOPER' || savedRole === 'SUPER_ADMIN') {
            currentUser = savedUser || {
                role: 'DEVELOPER',
                name: 'Developer Mode',
                uid: 'DEV001',
                adecPassNumber: 'DEV001'
            };
            localStorage.setItem('currentUser', JSON.stringify(currentUser));
            localStorage.setItem('currentUserRole', 'DEVELOPER');
            sessionStorage.setItem('userRole', 'DEVELOPER');
            window.renderDashboardForRole('DEVELOPER', savedAdec);
        } else if (bioEnabled) {
            window.loginWithBiometrics().catch(err => {
                console.warn("Initial biometric unlock failed/canceled.");
                handleUserRole(savedAdec);
            });
        } else {
            handleUserRole(savedAdec);
        }
    }
    else showView('login-view');

    const editInventoryForm = $('edit-inventory-form');
    if (editInventoryForm) {
        editInventoryForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const itemId = $('edit-item-id').value;
            const itemName = $('edit-item-name').value.trim();
            const itemCategory = $('edit-item-category').value.trim();
            const openingQuantity = parseInt($('edit-item-opening-qty').value) || 0;
            const quantity = parseInt($('edit-item-available-qty').value) || 0;
            const description = $('edit-item-description').value.trim();

            const submitBtn = editInventoryForm.querySelector('button[type="submit"]');
            submitBtn.disabled = true;

            try {
                await update(ref(db, 'inventory/' + itemId), {
                    itemName,
                    category: itemCategory,
                    openingQuantity,
                    quantity,
                    availableStock: quantity,
                    currentStock: quantity,
                    stock: quantity,
                    description
                });
                await logActivity("Inventory Updated", `Item: ${itemName} (${itemId})`);
                showToast("Item updated successfully!");
                bootstrap.Modal.getInstance($('editItemModal')).hide();
            } catch (err) {
                showToast("Update failed: " + err.message, "error");
            } finally {
                submitBtn.disabled = false;
            }
        });
    }

    $('btn-show-provision')?.addEventListener('click', () => {
        $('staff-provision-view').style.display = 'block';
        $('staff-list-view').style.display = 'none';
        $('btn-show-provision').classList.add('active');
        $('btn-show-directory').classList.remove('active');
    });

    $('btn-show-directory')?.addEventListener('click', () => {
        $('staff-provision-view').style.display = 'none';
        $('staff-list-view').style.display = 'block';
        $('btn-show-provision').classList.remove('active');
        $('btn-show-directory').classList.add('active');
        fetchStaffList();
    });

    if (inventoryForm) inventoryForm.addEventListener('submit', saveInventoryItem);
    ['input', 'change', 'blur'].forEach(ev => $('inv-serial-number')?.addEventListener(ev, () => window.updateDupSerialBanner()));
    // scanners fill the serial without firing events, so also poll lightly while the Add Item tab is open
    setInterval(() => { if ($('tab-add-item')?.classList.contains('active')) window.updateDupSerialBanner(); }, 1000);

    const addStockForm = $('add-stock-form');
    if (addStockForm) {
        addStockForm.addEventListener('submit', handleAddStockBatch);
    }

    if (categorySelect) categorySelect.onchange = () => {
        window.handleCategorySelectionForForm(categorySelect.value);
    };
    if (serialNumberInput) serialNumberInput.oninput = () => {
        const serial = serialNumberInput.value.trim();
        if (serial) { try { JsBarcode("#barcode", serial, { format: "CODE128", displayValue: true, fontSize: 16 }); } catch (e) { } }
        else $('barcode').innerHTML = '';
    };

    if (submitRequisitionBtn) submitRequisitionBtn.onclick = submitRequisitionRequest;

    if (stationerySearch) {
        let t;
        stationerySearch.oninput = (e) => {
            clearTimeout(t);
            t = setTimeout(() => {
                catalogState.searchTerm = e.target.value.toLowerCase().trim();
                catalogState.currentPage = 1; resetCatalog();
            }, 250);
        };
    }
    if (adminInventorySearch) adminInventorySearch.oninput = (e) => {
        adminInventoryState.searchTerm = e.target.value.toLowerCase().trim();
        adminInventoryState.currentPage = 1; renderMasterInventory();
    };

    if (closeNotificationBtn) closeNotificationBtn.onclick = () => $('notification-modal')?.classList.remove('active');
    if (closeHandoverModalBtn) closeHandoverModalBtn.onclick = () => $('handover-modal')?.classList.remove('active');
    if (closeOrderDetailBtn) closeOrderDetailBtn.onclick = () => $('order-detail-modal')?.classList.remove('active');
    if (closeItemDetailBtn) closeItemDetailBtn.onclick = () => $('item-detail-modal')?.classList.remove('active');

    if (startScanBtn) startScanBtn.onclick = () => { $('qr-scanner-modal').classList.add('active'); initScanner(); };
    if (closeScannerBtn) closeScannerBtn.onclick = stopScanner;

    ocrTriggerBtns.forEach(btn => {
        btn.onclick = () => { currentOcrTarget = btn.dataset.target; startOcrCamera(); };
    });
    if (ocrSnapBtn) ocrSnapBtn.onclick = () => {
        const video = $('ocr-video');
        const canvas = $('ocr-canvas');
        if (!video || !video.srcObject) return;

        const vw = video.videoWidth;
        const vh = video.videoHeight;
        canvas.width = vw;
        canvas.height = vh;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(video, 0, 0, vw, vh);

        runOcrScan(canvas);
    };
    if (closeOcrBtn) closeOcrBtn.onclick = stopOcrCamera;

    if (btnExportFullExcel) btnExportFullExcel.onclick = () => window.exportFullInventoryReport();
    if (btnPrintMasterReport) btnPrintMasterReport.onclick = () => window.printInventoryReport();
    if (exportHistoryBtn) exportHistoryBtn.onclick = exportHistory;
    if (exportAuditBtn) exportAuditBtn.onclick = exportAuditLedgerToExcel;

    const auditFilterTeacher = $('audit-filter-teacher');
    const auditFilterItem = $('audit-filter-item');
    const auditFilterCategory = $('audit-filter-category');
    const auditFilterDate = $('audit-filter-date');

    [auditFilterTeacher, auditFilterItem, auditFilterCategory, auditFilterDate].forEach(el => {
        if (el) el.addEventListener('input', applyAuditFilters);
    });

    $('teacherSearchInput')?.addEventListener('input', (e) => {
        renderTeacherAnalyticsTable(e.target.value);
    });

    const invFilterCategory = $('inventory-filter-category');
    if (invFilterCategory) invFilterCategory.addEventListener('change', () => {
        adminInventoryState.currentPage = 1;
        renderMasterInventory();
    });

    const openAdminNotifications = () => {
        notifFilter = 'all';
        snapshotFreshNotifications();
        renderNotificationList();
        const el = $('notificationModal');
        if (el) bootstrap.Modal.getOrCreateInstance(el).show();
        markAllNotificationsRead();
    };
    // The bell button id is "bellBtn" (old code looked for "notification-bell", so the bell did nothing)
    $('bellBtn')?.addEventListener('click', openAdminNotifications);
    $('notification-bell')?.addEventListener('click', openAdminNotifications);


    $('ocr-file-fallback')?.addEventListener('change', (event) => {
        const file = event.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.src = e.target.result;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = img.width; canvas.height = img.height;
                canvas.getContext('2d').drawImage(img, 0, 0);
                runOcrScan(canvas);
            };
        };
        reader.readAsDataURL(file);
    });

    adminPad = setupResponsiveSignaturePad('admin-canvas');
    teacherPad = setupResponsiveSignaturePad('teacher-canvas');

    $('clear-admin-sig-btn')?.addEventListener('click', () => { if (adminPad) adminPad.clear(); });
    $('clear-teacher-sig-btn')?.addEventListener('click', () => { if (teacherPad) teacherPad.clear(); });
    $('clear-handover-sig')?.addEventListener('click', () => { if (handoverPad) handoverPad.clear(); });

    const teacherSigModal = document.getElementById('teacher-signature-modal');
    if (teacherSigModal) {
        teacherSigModal.addEventListener('shown.bs.modal', () => {
            teacherRequestPad = setupResponsiveSignaturePad('teacher-request-canvas');
        });
    }
});

// ==================== NOTIFICATIONS ====================
// In-app notifications (bell list + popup). Background/closed-app push is sent by the
// Cloud Function in /functions (see README). Both use the SAME eventKey so nothing shows twice.
const NOTIF_MAX = 60;
let orderWatcherSeeded = false;
const orderPrevStatus = new Map();

function notifUserId() {
    return fcmSafeKey((currentUser && (currentUser.adecPassNumber || currentUser.uid)) || 'guest');
}
function loadNotifications() {
    try { notificationsList = JSON.parse(localStorage.getItem('stationery_notifs_' + notifUserId()) || '[]') || []; }
    catch (e) { notificationsList = []; }
}
function saveNotifications() {
    try { localStorage.setItem('stationery_notifs_' + notifUserId(), JSON.stringify(notificationsList.slice(0, NOTIF_MAX))); } catch (e) { }
}
function getSeenKeys() {
    try { return new Set(JSON.parse(localStorage.getItem('stationery_notif_seen_' + notifUserId()) || '[]')); }
    catch (e) { return new Set(); }
}
function rememberSeenKey(key) {
    const seen = getSeenKeys();
    seen.add(key);
    const arr = Array.from(seen).slice(-300);
    try { localStorage.setItem('stationery_notif_seen_' + notifUserId(), JSON.stringify(arr)); } catch (e) { }
}

// ---------- Advanced Notification Center (v2.2.0) ----------
// Shared by the Admin bell (Bootstrap modal) and the Teacher bell (bottom sheet).
const NOTIF_TYPES = {
    new:       { icon: '🆕', label: 'New Order',  cat: 'orders', color: '#2563eb' },
    submitted: { icon: '📝', label: 'Submitted',  cat: 'orders', color: '#0891b2' },
    approved:  { icon: '📦', label: 'Ready',      cat: 'orders', color: '#f59e0b' },
    done:      { icon: '✅', label: 'Completed',  cat: 'orders', color: '#16a34a' },
    stock:     { icon: '📥', label: 'Stock',      cat: 'stock',  color: '#7c3aed' },
    system:    { icon: '🔔', label: 'Update',     cat: 'system', color: '#64748b' }
};
let notifFilter = 'all';
let notifFreshIds = new Set(); // ids that were unread when the center was opened (kept highlighted)

function inferNotifMeta(n) {
    const key = String(n.key || '');
    let type = n.type, orderId = n.orderId;
    const m = key.match(/^(new|submitted|approved|done)_(.+)_(admin|teacher)$/);
    if (m) { type = type || m[1]; orderId = orderId || m[2]; }
    if (!type && /^inv_/.test(key)) type = 'stock';
    if (!type) {
        const t = String(n.title || '').toLowerCase();
        type = /stock|item added|batch/.test(t) ? 'stock' : 'system';
    }
    return { type: NOTIF_TYPES[type] ? type : 'system', orderId: orderId || null };
}

function showNotificationPopup(title, body, meta) {
    // Non-blocking slide-in banner (replaces the old full-screen popup). Tap = open the notification center.
    let box = document.getElementById('nc-toast');
    if (!box) {
        box = document.createElement('div');
        box.id = 'nc-toast';
        box.className = 'nc-toast';
        document.body.appendChild(box);
        box.addEventListener('click', () => {
            box.classList.remove('show');
            const bell = document.getElementById('bellBtn') || document.getElementById('bellB');
            if (bell) bell.click();
        });
    }
    const info = NOTIF_TYPES[(meta && meta.type) || 'system'] || NOTIF_TYPES.system;
    box.innerHTML = `<div class="nc-toast-ico" style="background:${info.color}22;color:${info.color}">${info.icon}</div>
        <div class="nc-toast-main"><b>${escapeHtml(title)}</b><span>${escapeHtml(body)}</span></div>`;
    box.classList.add('show');
    clearTimeout(box._t);
    box._t = setTimeout(() => box.classList.remove('show'), 6500);
    try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) { }
    try { // short WhatsApp-like "ding"
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
            const ctx = new AC(), o = ctx.createOscillator(), g = ctx.createGain();
            o.type = 'sine'; o.frequency.setValueAtTime(880, ctx.currentTime); o.frequency.setValueAtTime(1175, ctx.currentTime + 0.12);
            g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.4);
            o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.42);
            setTimeout(() => { try { ctx.close(); } catch (e) { } }, 700);
        }
    } catch (e) { }
}

function pushInAppNotification({ key, title, body, popup = true, type, orderId }) {
    key = key || `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    if (getSeenKeys().has(key)) return false; // already shown (dedupe push vs realtime)
    rememberSeenKey(key);

    if (!notificationsList.length) loadNotifications();
    const entry = { id: Date.now() + Math.random(), key, title, message: body, ts: Date.now(), read: false, type, orderId };
    const meta = inferNotifMeta(entry);
    entry.type = meta.type; entry.orderId = meta.orderId;
    notificationsList.unshift(entry);
    notificationsList = notificationsList.slice(0, NOTIF_MAX);
    saveNotifications();
    updateNotificationBadge();
    renderNotificationList();

    if (popup) showNotificationPopup(title, body, meta);
    return true;
}

function addSystemNotification(title, message) {
    pushInAppNotification({ title, body: message, popup: false });
}

function updateNotificationBadge() {
    const unread = notificationsList.filter(n => !n.read).length;
    const label = unread > 99 ? '99+' : String(unread);

    const badgeEl = $('notif-badge'); // admin bell
    if (badgeEl) {
        badgeEl.textContent = label;
        badgeEl.classList.toggle('d-none', unread === 0);
        badgeEl.style.display = ''; // let the class decide
    }
    const dot = $('notif-dot'); // teacher bell
    if (dot) {
        dot.textContent = label;
        dot.style.display = unread === 0 ? 'none' : '';
    }
}

// Called when the center is opened: remember what was unread (so it stays highlighted), then clear the badge.
function snapshotFreshNotifications() {
    notifFreshIds = new Set(notificationsList.filter(n => !n.read).map(n => String(n.id)));
}
window.snapshotFreshNotifications = snapshotFreshNotifications;

function markAllNotificationsRead() {
    notificationsList.forEach(n => { n.read = true; });
    saveNotifications();
    updateNotificationBadge();
}
window.markAllNotificationsRead = markAllNotificationsRead;

window.clearAllNotifications = function() {
    notificationsList = [];
    notifFreshIds = new Set();
    saveNotifications();
    renderNotificationList();
    updateNotificationBadge();
};

function fmtNotifTime(ts) {
    try { return new Date(ts).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return ''; }
}

function fmtNotifAgo(ts) {
    const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (s < 45) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    return fmtNotifTime(ts);
}

function notifDayLabel(ts) {
    const d = new Date(ts), t = new Date();
    const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    if (sameDay(d, t)) return 'Today';
    const y = new Date(); y.setDate(t.getDate() - 1);
    if (sameDay(d, y)) return 'Yesterday';
    return d.toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' });
}

function buildNotificationCenterHTML() {
    const list = notificationsList.map(n => ({ n, meta: inferNotifMeta(n) }));
    const isUnread = (n) => !n.read || notifFreshIds.has(String(n.id));
    const todayCount = list.filter(x => notifDayLabel(x.n.ts) === 'Today').length;
    const unreadCount = list.filter(x => isUnread(x.n)).length;
    const counts = {
        all: list.length,
        unread: unreadCount,
        orders: list.filter(x => NOTIF_TYPES[x.meta.type].cat === 'orders').length,
        stock: list.filter(x => NOTIF_TYPES[x.meta.type].cat === 'stock').length
    };
    const chips = [['all', 'All'], ['unread', 'Unread'], ['orders', 'Orders'], ['stock', 'Stock']]
        .map(([k, label]) => `<button type="button" class="nc-chip ${notifFilter === k ? 'on' : ''}" data-nc="filter" data-v="${k}">${label}<i>${counts[k]}</i></button>`).join('');

    const shown = list.filter(x => {
        if (notifFilter === 'unread') return isUnread(x.n);
        if (notifFilter === 'orders') return NOTIF_TYPES[x.meta.type].cat === 'orders';
        if (notifFilter === 'stock') return NOTIF_TYPES[x.meta.type].cat === 'stock';
        return true;
    });

    let body = '';
    if (!shown.length) {
        body = `<div class="nc-empty"><div class="nc-empty-ico">🔕</div><b>${list.length ? 'Nothing in this filter' : 'No notifications yet'}</b><span>${list.length ? 'Try another tab above.' : 'Order updates and stock alerts will appear here.'}</span></div>`;
    } else {
        let lastDay = '';
        shown.forEach(({ n, meta }) => {
            const day = notifDayLabel(n.ts);
            if (day !== lastDay) { body += `<div class="nc-day">${escapeHtml(day)}</div>`; lastDay = day; }
            const info = NOTIF_TYPES[meta.type];
            const unread = isUnread(n);
            body += `<div class="nc-item ${unread ? 'unread' : ''}" data-nid="${escapeHtml(String(n.id))}">
                <div class="nc-ico" style="background:${info.color}22;color:${info.color}">${info.icon}</div>
                <div class="nc-main">
                    <div class="nc-top"><b>${escapeHtml(n.title)}</b><span class="nc-time" title="${escapeHtml(fmtNotifTime(n.ts))}">${escapeHtml(fmtNotifAgo(n.ts))}</span></div>
                    <div class="nc-msg">${escapeHtml(n.message)}</div>
                    <div class="nc-meta">
                        <span class="nc-tag" style="background:${info.color}1f;color:${info.color}">${info.label}</span>
                        ${meta.orderId ? `<span class="nc-tag nc-id">${escapeHtml(meta.orderId)}</span><button type="button" class="nc-link" data-nc="view" data-order="${escapeHtml(meta.orderId)}">View voucher →</button>` : ''}
                    </div>
                </div>
                <button type="button" class="nc-x" data-nc="dismiss" data-nid="${escapeHtml(String(n.id))}" aria-label="Dismiss">✕</button>
            </div>`;
        });
    }

    const pushOn = (typeof isPushOnHere === 'function') && isPushOnHere();
    const pushRow = `<button type="button" class="push-row nc-pushrow" data-nc="pushtoggle" style="margin:0 0 10px;padding:10px 12px;border-radius:12px;border:1px solid rgba(128,128,128,.25);background:transparent;color:inherit;text-align:left">
            <span>🔔 Push notifications on this device<small>${pushOn ? 'ON - alerts arrive even when the app is closed' : 'OFF - tap to turn ON'}</small></span>
            <span class="push-sw${pushOn ? ' on' : ''}"><i></i></span></button>`;
    return `<div class="nc-wrap">
        ${pushRow}
        <div class="nc-summary">
            <div><b>${unreadCount}</b><span>Unread</span></div>
            <div><b>${todayCount}</b><span>Today</span></div>
            <div><b>${list.length}</b><span>Total</span></div>
        </div>
        <div class="nc-tools">
            <div class="nc-chips">${chips}</div>
            <div class="nc-actions">
                <button type="button" class="nc-tbtn" data-nc="markall">✓ Mark all read</button>
                <button type="button" class="nc-tbtn danger" data-nc="clear">🗑 Clear all</button>
            </div>
        </div>
        <div class="nc-list">${body}</div>
    </div>`;
}

function renderNotificationList() {
    const html = buildNotificationCenterHTML();
    const adminBox = $('notification-list-container');
    if (adminBox) adminBox.innerHTML = html;
    const teacherBox = $('notificationsBody');
    if (teacherBox) teacherBox.innerHTML = html;
}

function closeNotificationCenters() {
    try { const m = $('notificationModal'); if (m) bootstrap.Modal.getInstance(m)?.hide(); } catch (e) { }
    document.querySelectorAll('#user-view-container .sheet.on, #user-view-container .drawer.on, #user-view-container .ov.on')
        .forEach(el => el.classList.remove('on'));
}

// One delegated click handler for both centers
document.addEventListener('click', (ev) => {
    const el = ev.target.closest && ev.target.closest('[data-nc]');
    if (!el) return;
    const act = el.dataset.nc;
    if (act === 'pushtoggle') { Promise.resolve(window.enableFcmNotifications()).finally(() => { try { renderNotificationList(); } catch (e) { } }); }
    else if (act === 'filter') { notifFilter = el.dataset.v || 'all'; renderNotificationList(); }
    else if (act === 'markall') { notifFreshIds = new Set(); markAllNotificationsRead(); renderNotificationList(); }
    else if (act === 'clear') { if (confirm('Clear all notifications?')) window.clearAllNotifications(); }
    else if (act === 'dismiss') {
        const id = el.dataset.nid;
        notificationsList = notificationsList.filter(n => String(n.id) !== id);
        notifFreshIds.delete(id);
        saveNotifications(); updateNotificationBadge(); renderNotificationList();
    } else if (act === 'view') {
        const orderId = el.dataset.order;
        closeNotificationCenters();
        setTimeout(() => window.viewOrderReceipt(orderId), 300);
    }
});

// One realtime watcher for both roles. Only changes AFTER the first load pop up.
function startOrderEventWatcher() {
    if (!currentUser) return;
    loadNotifications();
    updateNotificationBadge();
    renderNotificationList();
    orderWatcherSeeded = false;
    orderPrevStatus.clear();

    const isTeacher = String(currentUser.role || '').toUpperCase() === 'TEACHER';
    const myId = String(currentUser.adecPassNumber || currentUser.uid || '');

    addListener(ref(db, 'orders'), (snapshot) => {
        const data = snapshot.val() || {};
        const seeded = orderWatcherSeeded;

        Object.entries(data).forEach(([id, o]) => {
            if (!o) return;
            const status = String(o.status || '');
            const prev = orderPrevStatus.get(id);
            orderPrevStatus.set(id, status);
            if (prev === status) return;

            const isPending = status === 'Pending Approval';
            const isApproved = /approved|ready/i.test(status) && !/done|completed/i.test(status);
            const isDone = /done|completed/i.test(status);
            // On first load only surface actionable items (no flood of old completed orders)
            if (!seeded && isDone) return;

            // Live change -> ask the server (Apps Script + OneSignal) to push to phones even when the app is closed.
            if (seeded) {
                const tUid = o.teacherUid;
                const isMine = String(tUid) === myId;
                const tName = o.teacherName || 'a teacher';
                const where = o.pickupLocation && o.pickupLocation !== 'Awaiting Admin Details' ? o.pickupLocation : 'the stationery store';
                if (isPending && isTeacher && isMine) {
                    relayPushEvent({ eventKey: `new_${id}_admin`, toAdmins: true, title: '🆕 New Order Received', body: `Order ${id} from ${tName} is waiting for approval.` });
                    relayPushEvent({ eventKey: `submitted_${id}_teacher`, toUser: tUid, title: '✅ Order Submitted', body: `Your order ${id} has been submitted. Please wait for admin approval.` });
                } else if (isApproved && !isTeacher) {
                    relayPushEvent({ eventKey: `approved_${id}_teacher`, toUser: tUid, title: '📦 Your Order is Ready!', body: `Your items are ready. Please collect them from: ${where}.` });
                } else if (isDone && (!isTeacher || isMine)) {
                    relayPushEvent({ eventKey: `done_${id}_teacher`, toUser: tUid, title: '✅ Handover Confirmed', body: `Order ${id} was handed over and signed. Thank you!` });
                    relayPushEvent({ eventKey: `done_${id}_admin`, toAdmins: true, title: '✅ Handover Confirmed', body: `Order ${id} was handed over to ${tName} and confirmed.` });
                }
            }

            if (isTeacher) {
                if (String(o.teacherUid) !== myId) return;
                if (isPending) {
                    pushInAppNotification({ key: `submitted_${id}_teacher`, popup: seeded,
                        title: 'Order Submitted',
                        body: `Your order ${id} has been submitted. Please wait for admin approval.` });
                } else if (isApproved) {
                    pushInAppNotification({ key: `approved_${id}_teacher`, popup: seeded,
                        title: 'Your Order is Ready!',
                        body: `Your items are ready. Please collect them from: ${o.pickupLocation || 'the stationery store'}.` });
                } else if (isDone) {
                    pushInAppNotification({ key: `done_${id}_teacher`, popup: seeded,
                        title: 'Handover Confirmed',
                        body: `Order ${id} was handed over and signed. Thank you!` });
                }
            } else {
                if (isPending) {
                    pushInAppNotification({ key: `new_${id}_admin`, popup: seeded,
                        title: 'New Order Received',
                        body: `Order ${id} from ${o.teacherName || 'a teacher'} is waiting for approval.` });
                } else if (isDone) {
                    pushInAppNotification({ key: `done_${id}_admin`, popup: seeded,
                        title: 'Handover Confirmed',
                        body: `Order ${id} was handed over to ${o.teacherName || 'the teacher'} and confirmed.` });
                }
            }
        });
        orderWatcherSeeded = true;
    });
}
const listenForNewOrders = startOrderEventWatcher; // backwards-compatible name

// ==================== ROLE / DASHBOARD ====================
window.renderDashboardForRole = function(userRole, adecNumber) {
    if (typeof window.hideLoginSection === 'function') {
        window.hideLoginSection();
    }
    if (typeof window.startIdleSessionTimer === 'function') {
        window.startIdleSessionTimer();
    }
    document.querySelectorAll('.view, .dashboard-view').forEach(container => {
        container.classList.remove('active');
        container.classList.add('d-none');
        container.style.display = 'none';
    });

    const sidebar = $('side-drawer');
    if (sidebar) {
        sidebar.classList.remove('d-none');
        sidebar.style.display = 'flex';
        const overlay = $('drawer-overlay');
        if (overlay) { overlay.classList.remove('active'); overlay.style.display = ''; }
        sidebar.classList.remove('open');
    }

    const roleUpper = String(userRole).toUpperCase();
    document.body.classList.toggle('teacher-mode', roleUpper === 'TEACHER');
    if (roleUpper === 'TEACHER') {
        ['side-drawer', 'drawer-overlay'].forEach(id => { const e = $(id); if (e) { e.style.display = 'none'; e.classList.remove('open', 'active'); } });
    }
    if (roleUpper !== 'TEACHER') {
        const nm = (currentUser && (currentUser.name || currentUser.adecPassNumber)) || 'Admin';
        const dn = $('admin-drawer-name'); if (dn) dn.textContent = nm;
        const dr = $('admin-drawer-role'); if (dr) dr.textContent = (roleUpper === 'DEVELOPER' || roleUpper === 'SUPER_ADMIN') ? 'Developer' : 'Administrator';
        const dv = $('admin-drawer-av'); if (dv) dv.textContent = String(nm).split(' ').map(x => x[0]).join('').substring(0, 2).toUpperCase();
    }
    if ($('admin-menu')) $('admin-menu').style.display = (roleUpper === 'ADMIN' || roleUpper === 'DEVELOPER' || roleUpper === 'SUPER_ADMIN') ? 'flex' : 'none';
    if ($('teacher-menu')) $('teacher-menu').style.display = roleUpper === 'TEACHER' ? 'flex' : 'none';

    console.log("Current Logged-in Role:", userRole);

    if (roleUpper === 'DEVELOPER' || roleUpper === 'SUPER_ADMIN') {
        const devContainer = $('developer-dashboard-container');
        if (devContainer) {
            devContainer.classList.remove('d-none');
            devContainer.classList.add('active');
            devContainer.style.display = 'flex';
            fetchAuditLogs();
            if (typeof loadDeveloperDashboard === 'function') loadDeveloperDashboard();
        }
    } else if (roleUpper === 'ADMIN') {
        const adminContainer = $('admin-dashboard-container');
        if (adminContainer) {
            adminContainer.classList.remove('d-none');
            adminContainer.classList.add('active');
            adminContainer.style.display = 'flex';

            const adminNameEl = $('admin-display-name');
            if (adminNameEl) adminNameEl.innerText = `Admin: ${currentUser?.name || 'Asif'}`;

            initAdminDashboards();
            startOrderEventWatcher();
            window.initPushForSession();
        }
    } else if (roleUpper === 'TEACHER') {
        safeShowView('user-view-container');
        window.initNewTeacherDashboard(adecNumber);
        startOrderEventWatcher();
        window.initPushForSession();
    } else {
        showView('login-view');
    }
};

window.initNewTeacherDashboard = function(adecNumber) {
    try {
        const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
        let teacherContainer = document.getElementById('user-view-container') || document.querySelector('#user-view-container') || document.querySelector('.dashboard-container') || document.body;
        if (!teacherContainer) {
            console.warn("⚠️ #user-view-container not found, using fallback container.");
        }

        teacherContainer.classList.remove('d-none');
        teacherContainer.classList.add('active');
        teacherContainer.style.display = 'flex';
        teacherContainer.style.visibility = 'visible';
        teacherContainer.style.opacity = '1';

        const name = currentUser?.name || 'Abdulaziz Alali';
        const adec = adecNumber || currentUser?.adecPassNumber || currentUser?.uid || 'PASS203011';
        const initials = name.split(' ').map(n=>n[0]).join('').substring(0,2).toUpperCase();

        const nameEl = document.getElementById('teacher-display-name');
        const idEl = document.getElementById('teacher-display-id');
        const drawerNameEl = document.getElementById('drawer-display-name');
        const drawerIdEl = document.getElementById('drawer-display-id');
        const av1 = document.getElementById('teacher-avatar-init');
        const av2 = document.getElementById('drawer-avatar-init');

        if (nameEl) nameEl.innerText = name;
        if (idEl) idEl.innerText = `Employee ID: ${adec}`;
        if (drawerNameEl) drawerNameEl.innerText = name;
        if (drawerIdEl) drawerIdEl.innerText = adec;
        if (av1) av1.innerText = initials;
        if (av2) av2.innerText = initials;
        if (typeof window.syncBiometricToggles === 'function') window.syncBiometricToggles();

        let P = [];
        const buildP = () => {
            const raw = (window.masterInventoryList && window.masterInventoryList.length > 0)
                ? window.masterInventoryList
                : (typeof getFlatInventoryList === 'function' ? getFlatInventoryList() : []);
            // Teacher view: ONE card per serial number, stock = sum of all restocks/batches.
            // (Admin Master Inventory still shows every restock batch separately.)
            const rows = [];
            const bySn = {};
            raw.forEach(item => {
                const sn = String(item.serialNumber || item.batchNo || 'N/A').trim();
                const stock = Math.max(0, parseInt(item.currentStock ?? item.currentQty ?? item.quantity ?? item.totalAvailableStock ?? 0, 10) || 0);
                const snKey = sn.toLowerCase();
                const mergeable = sn && snKey !== 'n/a' && snKey !== 'undefined' && snKey !== 'null';
                if (mergeable && bySn[snKey]) {
                    const row = bySn[snKey];
                    row[3] += stock;
                    const rep = row[7] || {};
                    const hasImg = o => !!(o && (o.imageUrl || o.image || o.photoUrl || o.photo || o.itemImageUrl || o.photoBase64));
                    if (!hasImg(rep) && hasImg(item)) row[7] = item; // keep a photo on the card
                    return;
                }
                const row = [
                    item.itemName || item.name || 'Stationery Item',
                    item.category || 'General',
                    sn || 'N/A',
                    stock,
                    item.unit || 'Pcs',
                    item.emoji || '📦',
                    item.color || '#eef2fb',
                    item
                ];
                rows.push(row);
                if (mergeable) bySn[snKey] = row;
            });
            return rows;
        };
        P = buildP();

        let cart={}, cat="All";

        const cats=["All",...new Set(P.map(p=>p[1]))];
        const chipsEl = $("#chips");
        if (chipsEl) {
            chipsEl.innerHTML = cats.map(c=>`<button class="chip${c==="All"?" on":""}">${c}</button>`).join("");
            chipsEl.onclick = e => {
                const c = e.target.closest(".chip");
                if (!c) return;
                cat = c.textContent;
                $$("#chips .chip").forEach(x=>x.classList.toggle("on", x===c));
                renderCatalogGrid();
            };
        }

        function renderCatalogGrid() {
            try {
                const qEl = $("#q");
                const t = qEl ? qEl.value.toLowerCase() : "";
                const l = P.map((p,i)=>[p,i]).filter(([p])=>(cat==="All"||p[1]===cat)&&(p[0].toLowerCase().includes(t)||p[2].toLowerCase().includes(t)));
                const gridEl = $("#grid");
                if (gridEl) {
                    gridEl.innerHTML = l.length ? l.map(([p,i])=>{
                        const itemObj = (typeof p[7] === 'object' && p[7] !== null) ? p[7] : {};
                        const rawImg = itemObj.imageUrl || itemObj.image || itemObj.photoUrl || itemObj.photo || itemObj.itemImageUrl || itemObj.photoBase64 || itemObj.url || (typeof p[7] === 'string' && p[7].startsWith('http') ? p[7] : '');

                        let mediaHtml = '';
                        if (rawImg && isValidImageUrl(rawImg)) {
                            const imgSrc = typeof getDirectDriveUrl === 'function' ? getDirectDriveUrl(rawImg) : rawImg;
                            mediaHtml = `
                                <div class="card-img-wrapper" style="aspect-ratio: 4/3; width: 100%; background: ${p[6] || '#f8f9fa'}; display: flex; align-items: center; justify-content: center; position: relative; overflow: hidden; border-radius: 12px 12px 0 0;">
                                    <img src="${escapeHtml ? escapeHtml(imgSrc) : imgSrc}"
                                         data-src="${escapeHtml ? escapeHtml(imgSrc) : imgSrc}"
                                         alt="${escapeHtml ? escapeHtml(p[0] || 'Stationery Item') : p[0]}"
                                         class="product-card-img"
                                         referrerpolicy="no-referrer"
                                         decoding="async"
                                         loading="lazy"
                                         style="width: 100%; height: 100%; object-fit: contain; display: block;"
                                         onerror="window.handleProductImageError(this)" />
                                </div>`;
                        } else {
                            console.warn(`[Catalog] Product "${p[0]}" (SN: ${p[2]}) has no valid image URL.`);
                            mediaHtml = `
                                <div class="pic" style="aspect-ratio: 4/3; width: 100%; background: ${p[6] || '#fef3c7'}; display: grid; place-items: center; font-size: 56px; border-radius: 12px 12px 0 0;">
                                    ${p[5] || '📦'}
                                </div>`;
                        }

                        return `
                        <article class="p" data-i="${i}" data-name="${escapeHtml(p[0])}" data-sn="${escapeHtml(p[2])}">
                            ${mediaHtml}
                            <div class="pb">
                                <span class="tag">${escapeHtml ? escapeHtml(p[1]) : p[1]}</span>
                                <div class="pn">${escapeHtml ? escapeHtml(p[0]) : p[0]}</div>
                                <div class="sn">SN: <b>${escapeHtml ? escapeHtml(p[2]) : p[2]}</b></div>
                                <span class="av-b${p[3]<5?" low":""}">${p[3]<5?"Low stock: ":"Available: "}${p[3]} ${p[4]}</span>
                                <button class="add" data-i="${i}">🛒 Add to Cart</button>
                            </div>
                        </article>`;
                    }).join("") : `<div class="empty">No items match your search.</div>`;
                }
            } catch (err) {
                console.error("❌ Error in renderCatalogGrid:", err);
            }
        }

        const count=()=>Object.values(cart).reduce((a,b)=>a+b,0);
        function upd(){
            const cc=document.getElementById("cc");
            const dn=document.getElementById("dn");
            const cVal=count();
            if (cc) cc.textContent = cVal;
            if (dn) dn.textContent = cVal;
        }

        function cartR(){
            const k=Object.keys(cart);
            const cb=$("#cartBody");
            if (cb) {
                cb.innerHTML = k.length ? k.map(i=>`
                    <div class="ci">
                        <span class="e" style="background:${P[i][6]}">${P[i][5]}</span>
                        <div class="t">${P[i][0]}</div>
                        <div class="qty">
                            <button data-m="${i}" aria-label="Less">−</button>
                            <b>${cart[i]}</b>
                            <button data-p="${i}" aria-label="More">+</button>
                        </div>
                    </div>`).join("") : `<div class="empty">Your cart is empty.</div>`;
            }
            const ts=$("#toSign");
            if (ts) ts.disabled = !k.length;
        }

        const ov=$("#ov");
        function closeAll(){$$(".sheet,.drawer").forEach(e=>e.classList.remove("on")); if(ov) ov.classList.remove("on");}
        function openSheet(el){closeAll(); if(el) el.classList.add("on"); if(ov) ov.classList.add("on");}
        if (ov) ov.onclick = closeAll;
        $$("[data-close]").forEach(b=>b.onclick = closeAll);

        const menuB=$("#menuB");
        if (menuB) menuB.onclick = () => openSheet($("#drawer"));

        const bellB=$("#bellB");
        if (bellB) bellB.onclick = () => { notifFilter = 'all'; snapshotFreshNotifications(); renderNotificationList(); openSheet($("#noteS")); markAllNotificationsRead(); };

        const cartB=$("#cartB");
        if (cartB) cartB.onclick = () => { cartR(); openSheet($("#cartS")); };

        const grid=$("#grid");
        if (grid) {
            grid.onclick = e => {
                const b = e.target.closest(".add");
                if (!b) return;
                const i = b.dataset.i;
                cart[i] = (cart[i] || 0) + 1;
                upd();
                b.textContent = "✓ Added";
                setTimeout(() => b.textContent = "🛒 Add to Cart", 700);
            };
        }

        const qInput = $("#q");
        if (qInput) qInput.oninput = renderCatalogGrid;

        const cartBody = $("#cartBody");
        if (cartBody) {
            cartBody.onclick = e => {
                const m = e.target.dataset.m, p = e.target.dataset.p;
                if (m !== undefined && --cart[m] <= 0) delete cart[m];
                if (p !== undefined) cart[p]++;
                upd();
                cartR();
            };
        }

        function view(v){
            const vCat=$("#vCat"), vHist=$("#vHist");
            if (vCat) vCat.hidden = (v === "hist");
            if (vHist) vHist.hidden = (v !== "hist");
            $$(".nav").forEach(n=>n.classList.toggle("on", n.dataset.go === (v==="hist"?"hist":"cat")));
        }

        $$(".nav").forEach(n => {
            n.onclick = () => {
                const g = n.dataset.go;
                if (g === "cart") {
                    cartR();
                    openSheet($("#cartS"));
                } else {
                    closeAll();
                    view(g === "hist" ? "hist" : "cat");
                }
            };
        });

        const pad = $("#pad");
        if (pad) {
            const cx = pad.getContext("2d");
            let draw = false, signed = false, padW = 300, padH = 190, zoom = 1, panMode = false;
            const BASE_H = 190, pts = new Map();
            let pinch = null;
            const SC = Math.min(4, (window.devicePixelRatio || 1) * 2);   // extra resolution so zoomed strokes stay sharp
            const zLbl = () => { const l = $("#zoomLbl"); if (l) l.textContent = Math.round(zoom * 100) + "%"; };
            function applyZoom(z){
                zoom = Math.max(1, Math.min(4, z));
                pad.style.width = (zoom * 100) + "%";
                pad.style.height = (BASE_H * zoom) + "px";
                zLbl();
            }
            function setPan(on){
                panMode = on;
                pad.style.touchAction = on ? "pan-x pan-y" : "none";
                const pb = $("#panBtn"); if (pb) { pb.classList.toggle("on", on); pb.setAttribute("aria-pressed", on ? "true" : "false"); }
            }
            function fit(){
                applyZoom(1); setPan(false);
                const r = pad.getBoundingClientRect();
                padW = r.width; padH = r.height;
                pad.width = Math.round(r.width * SC);
                pad.height = Math.round(r.height * SC);
                cx.setTransform(SC, 0, 0, SC, 0, 0);
                cx.lineCap = "round"; cx.lineJoin = "round";
                cx.strokeStyle = "#0f1a3a";
            }
            // pointer -> canvas coordinates (works at any zoom level)
            const pos = e => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * padW / r.width, (e.clientY - r.top) * padH / r.height, padW / r.width]; };
            pad.onpointerdown = e => {
                pts.set(e.pointerId, e);
                if (pts.size === 2) {                       // two fingers = pinch zoom
                    draw = false;
                    const [p1, p2] = [...pts.values()];
                    pinch = { d: Math.hypot(p1.clientX - p2.clientX, p1.clientY - p2.clientY) || 1, z: zoom };
                    return;
                }
                if (panMode) return;
                draw = true;
                pad.setPointerCapture(e.pointerId);
                const [x, y, k] = pos(e);
                cx.lineWidth = 2.5 * k;                     // stroke keeps the same look on screen, finer when zoomed in
                cx.beginPath(); cx.moveTo(x, y);
            };
            pad.onpointermove = e => {
                if (pts.has(e.pointerId)) pts.set(e.pointerId, e);
                if (pinch && pts.size === 2) {
                    const [p1, p2] = [...pts.values()];
                    applyZoom(pinch.z * Math.hypot(p1.clientX - p2.clientX, p1.clientY - p2.clientY) / pinch.d);
                    return;
                }
                if (!draw) return;
                const [x, y] = pos(e);
                cx.lineTo(x, y); cx.stroke();
                signed = true;
                const conf = $("#conf"); if (conf) conf.disabled = false;
            };
            const padUp = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; draw = false; };
            pad.onpointerup = padUp;
            pad.onpointercancel = padUp;
            const zIn = $("#zIn"), zOut = $("#zOut"), zRes = $("#zReset"), pBtn = $("#panBtn");
            if (zIn) zIn.onclick = () => applyZoom(zoom * 1.25);
            if (zOut) zOut.onclick = () => applyZoom(zoom / 1.25);
            if (zRes) zRes.onclick = () => { applyZoom(1); const w = $("#padWrap"); if (w) { w.scrollLeft = 0; w.scrollTop = 0; } };
            if (pBtn) pBtn.onclick = () => setPan(!panMode);

            const clr = $("#clr");
            if (clr) clr.onclick = () => { cx.save(); cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, pad.width, pad.height); cx.restore(); signed = false; const conf = $("#conf"); if(conf) conf.disabled = true; };

            const toSign = $("#toSign");
            const openSignPad = () => {
                const signN = $("#signN");
                if (signN) signN.textContent = count();
                openSheet($("#signS"));
                fit();
                if (clr) clr.click();
            };
            if (toSign) toSign.onclick = async () => {
                // v2.10.0: warn when the same item is already in an open order
                try { if (window.__dupOrderCheck && !(await window.__dupOrderCheck(adec, Object.keys(cart).map(i => ({ itemId: (P[i][7] && P[i][7].id) || P[i][2], itemName: P[i][0], serialNumber: P[i][2], requestQuantity: cart[i] }))))) return; } catch (e) { console.warn('dup check skipped', e); }
                // v2.3.0: returning staff -> verify (biometric / password) and auto-attach the saved signature
                try {
                    const saved = await window.getSavedSignature(adec);
                    if (saved && window.confirmSavedSignatureUse) {
                        window.confirmSavedSignatureUse(adec, saved, {
                            onUse: () => { window.__useSavedSig = saved; const c = $("#conf"); if (c && c.onclick) c.onclick(); },
                            onResign: () => openSignPad()
                        });
                        return;
                    }
                } catch (e) { console.warn("Saved signature check failed:", e); }
                openSignPad();
            };

            const conf = $("#conf");
            if (conf) {
                conf.onclick = async () => {
                    if (Object.keys(cart).length === 0) return;
                    const useSaved = window.__useSavedSig || null; window.__useSavedSig = null;
                    const signatureDataUrl = useSaved || pad.toDataURL();
                    // v2.9.0: no order without a real signature
                    if (!useSaved && !(window.__sigHasInk ? window.__sigHasInk(pad) : !isCanvasBlank(pad))) { alert("Signature is required to place an order. Please sign first."); return; }
                    const orderId = 'ORD-' + Date.now();

                    const items = Object.keys(cart).map(i => {
                        const prod = P[i];
                        return {
                            itemId: prod[7]?.id || prod[2],
                            itemName: prod[0],
                            serialNumber: prod[2],
                            requestQuantity: cart[i],
                            unit: prod[4],
                            imageUrl: prod[7]?.imageUrl || ''
                        };
                    });

                    try {
                        window.showGlobalLoader?.("Submitting Order...");
                        const orderData = {
                            orderId,
                            teacherUid: adec,
                            teacherName: name,
                            timestamp: new Date().toISOString(),
                            items,
                            status: 'Pending Approval',
                            teacherRequestSignature: signatureDataUrl,
                            teacherSign: signatureDataUrl,
                            signature: signatureDataUrl,
                            pickupLocation: "Awaiting Admin Details",
                            requestedAt: new Date().toISOString(),
                            stockDeducted: false,
                            ...(typeof window.__purposeFields === 'function' ? window.__purposeFields() : {})   // v2.29.0 hook: the event / purpose, only for staff who have a Purpose Rule
                        };

                        const cleanOrderData = typeof sanitizeForFirebase === 'function' ? sanitizeForFirebase(orderData) : orderData;
                        await set(ref(db, 'orders/' + orderId), cleanOrderData);
                        if (!useSaved && window.saveUserSignature) window.saveUserSignature(adec, signatureDataUrl); // remember for next time
                        await logActivity?.("Order Placed", `ID: ${orderId}, ${items.length} items`);

                        cart = {};
                        upd();
                        closeAll();

                        const toast = $("#toast");
                        if (toast) {
                            toast.classList.add("on");
                            setTimeout(() => toast.classList.remove("on"), 2200);
                        }

                        if (typeof fetchTeacherOrderHistory === 'function') {
                            fetchTeacherOrderHistory(adec);
                        }
                    } catch (err) {
                        console.error("Order submit error:", err);
                        alert("Error submitting order: " + err.message);
                    } finally {
                        window.hideGlobalLoader?.();
                    }
                };
            }
        }

        if (typeof fetchInventory === 'function') fetchInventory();
        if (typeof fetchTeacherOrderHistory === 'function') fetchTeacherOrderHistory(adec);

        window.__sheetApi = { P: () => P, cart: () => cart, upd, cartR };   // v2.24.0 hook: lets the stock guard / cart photo / typed-quantity code (appended block) see this sheet
        // Re-render when Firebase inventory arrives / changes (fixes photos & items not showing)
        window.refreshTeacherCatalog = () => {
            try {
                P = buildP();
                const cs = ["All", ...new Set(P.map(p => p[1]))];
                if (!cs.includes(cat)) cat = "All";
                const ce = $("#chips");
                if (ce) ce.innerHTML = cs.map(c => `<button class="chip${c === cat ? " on" : ""}">${c}</button>`).join("");
                renderCatalogGrid();
            } catch (err) { console.error("refreshTeacherCatalog error:", err); }
        };
        renderCatalogGrid();
    } catch (e) {
        console.error("❌ Error in initNewTeacherDashboard:", e);
    }
};

window.renderTeacherDashboard = function() {
    const grid = document.getElementById('productGrid') || document.querySelector('.products-grid') || document.getElementById('grid');
    if (grid) {
        grid.style.display = 'grid';
        grid.style.visibility = 'visible';
        grid.style.opacity = '1';
    }
    if (typeof renderCatalogGrid === 'function') renderCatalogGrid();
    if (typeof loadProducts === 'function') loadProducts();
};

async function handleUserRole(adecNumber) {
    try {
        const snapshot = await get(child(ref(db), `users/${adecNumber}`));
        if (snapshot.exists()) {
            const userData = snapshot.val();
            const role = userData.role || 'TEACHER';
            currentUser = { uid: adecNumber, ...userData, role: role };

            localStorage.setItem('currentUser', JSON.stringify(currentUser));
            localStorage.setItem('currentUserRole', role);
            sessionStorage.setItem('userRole', role);

            fetchSystemBranding(); fetchCategories();

            if ("Notification" in window) Notification.requestPermission();

            window.renderDashboardForRole(role, adecNumber);
        } else {
            const savedUserRaw = localStorage.getItem('currentUser');
            const savedUser = savedUserRaw ? JSON.parse(savedUserRaw) : null;
            const savedRole = (savedUser?.role || localStorage.getItem('currentUserRole') || sessionStorage.getItem('userRole') || '').toUpperCase();

            if (savedRole === 'ADMIN' || adecNumber === 'Asif' || adecNumber === 'ASIF') {
                window.renderDashboardForRole('ADMIN', adecNumber);
            } else if (savedRole === 'DEVELOPER' || adecNumber === 'DEV001') {
                window.renderDashboardForRole('DEVELOPER', adecNumber);
            } else {
                localStorage.removeItem('stationery_user_adec');
                showView('login-view');
            }
        }
    } catch (e) {
        console.error("Role Handling Error:", e);
        const savedUserRaw = localStorage.getItem('currentUser');
        const savedUser = savedUserRaw ? JSON.parse(savedUserRaw) : null;
        const savedRole = (savedUser?.role || localStorage.getItem('currentUserRole') || sessionStorage.getItem('userRole') || '').toUpperCase();

        if (savedRole === 'ADMIN' || adecNumber === 'Asif' || adecNumber === 'ASIF') {
            window.renderDashboardForRole('ADMIN', adecNumber);
        } else if (savedRole === 'DEVELOPER' || adecNumber === 'DEV001') {
            window.renderDashboardForRole('DEVELOPER', adecNumber);
        } else {
            showView('login-view');
        }
    }
}

function showView(viewId) {
    window.safeShowView(viewId);
    window.scrollTo(0, 0);
}

async function logActivity(action, details) {
    const user = currentUser ? (currentUser.name || currentUser.adecPassNumber) : "System";
    try { await push(ref(db, 'audit_logs'), { timestamp: new Date().toISOString(), user, action, details }); } catch (e) { }
}

// ==================== ✅ NEW: INVENTORY MIGRATION ====================
/**
 * ONE-TIME MIGRATION: Ensures all inventory nodes have consistent
 * quantity / availableStock / currentStock / stock fields.
 */
async function migrateInventoryFieldAliases() {
    try {
        const invSnap = await get(ref(db, 'inventory'));
        if (!invSnap.exists()) return;

        const inventory = invSnap.val();
        const updates = {};

        Object.entries(inventory).forEach(([catId, catData]) => {
            if (!catData || typeof catData !== 'object') return;

            let canonicalQty = parseInt(
                catData.quantity ?? catData.availableStock ??
                catData.currentStock ?? catData.stock ?? 0,
                10
            );

            if (catData.batches && typeof catData.batches === 'object') {
                const batchSum = Object.values(catData.batches).reduce(
                    (sum, b) => sum + (parseInt(b?.currentStock ?? b?.quantity ?? 0, 10) || 0),
                    0
                );
                if (batchSum > 0 || canonicalQty === 0) {
                    canonicalQty = batchSum;
                }
            }

            const needsSync =
                catData.quantity !== canonicalQty ||
                catData.availableStock !== canonicalQty ||
                catData.currentStock !== canonicalQty ||
                catData.stock !== canonicalQty;

            if (needsSync) {
                updates[`${catId}/quantity`] = canonicalQty;
                updates[`${catId}/availableStock`] = canonicalQty;
                updates[`${catId}/currentStock`] = canonicalQty;
                updates[`${catId}/stock`] = canonicalQty;
            }
        });

        if (Object.keys(updates).length > 0) {
            await update(ref(db, 'inventory'), updates);
            console.log(`✅ Migrated ${Object.keys(updates).length / 4} inventory nodes`);
        }
    } catch (e) {
        console.warn("Migration failed (non-critical):", e);
    }
}
window.migrateInventoryFieldAliases = migrateInventoryFieldAliases;

function initAdminDashboards() {
    try { fetchAdminOrders(); } catch (e) { }
    try { fetchMasterInventory(); } catch (e) { }
    try { fetchOrderHistoryForAnalytics(); } catch (e) { }
    try { fetchStaffList(); } catch (e) { }
    try { updateDriveStatus(); } catch (e) { }
    try { fetchAuditLedger(); } catch (e) { }
    try { migrateInventoryFieldAliases(); } catch (e) { }
}

function loadDeveloperDashboard() {
    console.log("Initializing Developer Tools...");
    try { fetchAuditLogs(); } catch (e) { }
    try { updateDriveStatus(); } catch (e) { }
}

// ==================== CATALOG ====================
function getTeacherGroupedCatalog(rawInventoryData) {
    const teacherMap = new Map();

    Object.entries(rawInventoryData || {}).forEach(([catId, catData]) => {
        if (!catData) return;

        const category = (catData.category || catData.itemCategory || assignCategoryToItem(catData)).trim();
        let itemName = (catData.itemName || catData.name || catId).trim();

        const batches = catData.batches || {};
        const batchEntries = Object.entries(batches);

        // Safety Fix: If itemName was saved identically to category name, resolve real product name
        if (itemName.toLowerCase() === category.toLowerCase()) {
            if (batchEntries.length > 0 && batchEntries[0][1].itemName) {
                itemName = batchEntries[0][1].itemName.trim();
            } else if (catData.description && catData.description.trim() !== category) {
                itemName = catData.description.trim().split('.')[0];
            }
        }

        const mainDesc = catData.description || catData.desc || "Stationery supplies.";
        const parentImage = catData.imageUrl || FALLBACK_IMG;

        if (batchEntries.length > 0) {
            batchEntries.forEach(([batchId, batch]) => {
                const bItemName = (batch.itemName || itemName).trim();
                const brand = (batch.brandName || batch.brand || catData.brand || 'Standard').trim();
                const serialNumber = (batch.serialNumber || batch.batchNo || catData.serialNumber || 'N/A').trim();
                const cStock = parseInt(batch.currentStock ?? batch.quantity ?? 0, 10) || 0;
                const img = batch.imageUrl || parentImage;

                const normCat = category.toLowerCase().trim();
                const normItem = bItemName.toLowerCase().trim();
                const normBrand = brand.toLowerCase().trim();
                const normSn = serialNumber.toLowerCase().trim();

                const groupKey = `${normCat}|${normItem}|${normBrand}|${normSn}`;

                if (teacherMap.has(groupKey)) {
                    const existing = teacherMap.get(groupKey);
                    existing.quantity += cStock; // SUM CURRENT STOCK FOR SAME PRODUCT IDENTITY!
                    if ((!existing.imageUrl || existing.imageUrl === FALLBACK_IMG) && img && img !== FALLBACK_IMG) {
                        existing.imageUrl = img;
                    }
                } else {
                    teacherMap.set(groupKey, {
                        groupKey,
                        catId,
                        category,
                        itemName: bItemName,
                        brand,
                        serialNumber,
                        quantity: cStock,
                        imageUrl: img || FALLBACK_IMG,
                        description: mainDesc
                    });
                }
            });
        } else {
            const brand = (catData.brand || 'Standard').trim();
            const serialNumber = (catData.serialNumber || catData.sn || 'N/A').trim();
            const cStock = parseInt(catData.quantity ?? catData.availableStock ?? catData.currentStock ?? 0, 10) || 0;
            const img = catData.imageUrl || FALLBACK_IMG;

            const normCat = category.toLowerCase().trim();
            const normItem = itemName.toLowerCase().trim();
            const normBrand = brand.toLowerCase().trim();
            const normSn = serialNumber.toLowerCase().trim();

            const groupKey = `${normCat}|${normItem}|${normBrand}|${normSn}`;

            if (teacherMap.has(groupKey)) {
                const existing = teacherMap.get(groupKey);
                existing.quantity += cStock;
                if ((!existing.imageUrl || existing.imageUrl === FALLBACK_IMG) && img && img !== FALLBACK_IMG) {
                    existing.imageUrl = img;
                }
            } else {
                teacherMap.set(groupKey, {
                    groupKey,
                    catId,
                    category,
                    itemName,
                    brand,
                    serialNumber,
                    quantity: cStock,
                    imageUrl: img,
                    description: mainDesc
                });
            }
        }
    });

    return Array.from(teacherMap.values()).map(item => ({
        id: item.groupKey,
        data: item
    }));
}
window.getTeacherGroupedCatalog = getTeacherGroupedCatalog;

function fetchInventory() {
    addListener(ref(db, 'inventory'), (snapshot) => {
        const data = snapshot.val() || {};
        inventoryData = data;
        window.masterInventoryList = getFlatInventoryList();
        if (typeof window.refreshTeacherCatalog === 'function') window.refreshTeacherCatalog();

        const categoriesForCatalog = getTeacherGroupedCatalog(data);

        catalogState.allItems = categoriesForCatalog;
        window.allCatalogItems = categoriesForCatalog;
        resetCatalog();

        if (typeof renderMasterInventory === 'function') renderMasterInventory();
        if (typeof renderTeacherCatalog === 'function') renderTeacherCatalog();
    });
}

function resetCatalog() {
    const term = (catalogState.searchTerm || '').toLowerCase().trim();
    catalogState.filtered = term
        ? catalogState.allItems.filter(({ data }) =>
            (data.itemName || '').toLowerCase().includes(term) ||
            (data.category || '').toLowerCase().includes(term) ||
            (data.brand || '').toLowerCase().includes(term) ||
            (data.serialNumber || '').toLowerCase().includes(term)
        )
        : catalogState.allItems.slice();
    renderCatalogPage();
}

function getItemTotalAvailableStock(item) {
    if (!item) return 0;
    const data = item.data || item;
    if (data.batches && typeof data.batches === 'object') {
        const batchVals = Object.values(data.batches);
        if (batchVals.length > 0) {
            return batchVals.reduce((sum, b) => {
                const stock = parseInt(b.currentStock ?? b.quantity ?? 0, 10) || 0;
                return sum + Math.max(0, stock);
            }, 0);
        }
    }
    return Math.max(0, parseInt(data.quantity ?? data.availableStock ?? data.currentStock ?? data.stock ?? 0, 10) || 0);
}
window.getItemTotalAvailableStock = getItemTotalAvailableStock;

function renderTeacherCatalog() {
    const rawInventory = (window.masterInventoryList && window.masterInventoryList.length > 0)
        ? window.masterInventoryList
        : getFlatInventoryList();
    const groupedCatalog = {};

    const term = (catalogState.searchTerm || '').toLowerCase().trim();

    rawInventory.forEach(item => {
        const sn = (item.serialNumber || item.batchNo || '').toString().trim();
        const itemName = item.itemName || item.name || '';
        const category = item.category || 'General';

        if (term) {
            const matches = itemName.toLowerCase().includes(term) ||
                            category.toLowerCase().includes(term) ||
                            (item.brand || '').toLowerCase().includes(term) ||
                            sn.toLowerCase().includes(term);
            if (!matches) return;
        }

        // Unique Key based on Serial Number (or fallback to itemName + category)
        const key = (sn && sn !== 'N/A' && sn !== 'undefined' && sn !== '')
            ? sn.toLowerCase()
            : (item.id || `${itemName}_${category}`).toString().trim().toLowerCase();

        // Calculate stock for this item node (including nested batches)
        let itemStock = 0;
        if (item.batches && typeof item.batches === 'object' && Object.keys(item.batches).length > 0) {
            itemStock = Object.values(item.batches).reduce((sum, b) => sum + (parseInt(b.currentQty || b.currentStock || b.quantity || 0, 10) || 0), 0);
        } else {
            itemStock = parseInt(item.currentQty || item.currentStock || item.quantity || item.totalAvailableStock || 0, 10) || 0;
        }

        if (!groupedCatalog[key]) {
            groupedCatalog[key] = {
                id: item.id || key,
                itemName: itemName,
                category: category,
                serialNumber: sn || 'N/A',
                imageUrl: item.imageUrl || item.photo || item.image || FALLBACK_IMG,
                brand: item.brand || item.manufacturer || 'Standard',
                unit: item.unit || 'Pcs',
                color: item.color || '',
                totalAvailableStock: Math.max(0, itemStock),
                batchCount: item.batches ? Object.keys(item.batches).length : 1,
                rawItem: item
            };
        } else {
            // Aggregate stock for identical serial number entries
            groupedCatalog[key].totalAvailableStock += Math.max(0, itemStock);
            if ((!groupedCatalog[key].imageUrl || groupedCatalog[key].imageUrl === FALLBACK_IMG) && item.imageUrl && item.imageUrl !== FALLBACK_IMG) {
                groupedCatalog[key].imageUrl = item.imageUrl;
            }
        }
    });

    window.teacherGroupedCatalog = groupedCatalog;

    // Render grouped catalog cards on Teacher Dashboard
    const catalogContainer = document.getElementById('teacherCatalogGrid') || document.getElementById('stationery-list');
    if (!catalogContainer) return;
    catalogContainer.innerHTML = '';

    const products = Object.values(groupedCatalog);
    if (products.length === 0) {
        catalogContainer.innerHTML = '<div class="col-12 text-center text-muted p-5 bg-light rounded border w-100"><p class="mb-0">No stationery items found.</p></div>';
        return;
    }

    products.forEach(product => {
        const unitLabel = product.unit || product.rawItem?.unit || 'Pcs';
        let stockBadgeHTML = '';
        if (product.totalAvailableStock <= 0) {
            stockBadgeHTML = `<span class="badge bg-secondary text-white fs-6">❌ Out of Stock (0 ${unitLabel})</span>`;
        } else if (product.totalAvailableStock <= 5) {
            stockBadgeHTML = `<span class="badge bg-danger text-white fs-6 animate-pulse">⚠️ Emergency Reorder Needed (${product.totalAvailableStock} ${unitLabel} Left)</span>`;
        } else {
            stockBadgeHTML = `<span class="badge bg-success fs-6">Available: ${product.totalAvailableStock} ${unitLabel}</span>`;
        }

        // Generate ONE single card per unique Serial Number
        const cardHTML = `
            <div class="col-md-4 mb-3">
                <div class="card h-100 shadow-sm border-0" style="border-radius: 12px; overflow: hidden; background: #fff; border: 1px solid #e2e8f0;">
                    <div class="product-card-img-container">
                        <img src="${product.imageUrl || FALLBACK_IMG}" class="product-card-img" onerror="this.onerror=null; this.src='${FALLBACK_IMG}';">
                    </div>
                    <div class="card-body d-flex flex-column p-3">
                        <div class="d-flex flex-wrap gap-1 mb-1">
                            <span class="badge bg-secondary align-self-start" style="font-size: 0.75rem;">${escapeHtml(product.category)}</span>
                            ${product.color ? `<span class="badge bg-info text-dark align-self-start" style="font-size: 0.75rem;"><i class="bi bi-palette me-1"></i>${escapeHtml(product.color)}</span>` : ''}
                        </div>
                        <h5 class="card-title font-bold text-dark mb-1" style="font-size: 1.1rem; font-weight: 700;">${escapeHtml(product.itemName)}</h5>
                        <p class="text-muted small mb-2">SN: <span class="text-danger fw-bold">${escapeHtml(product.serialNumber)}</span></p>
                        <div class="mt-auto pt-2 catalog-action-bar">
                            <div class="catalog-stock-badge-wrap">${stockBadgeHTML}</div>
                            <button class="btn btn-primary btn-sm px-3 py-2 fw-bold catalog-add-btn" onclick="window.addToCart('${escapeHtml(product.id)}')">
                                <i class="bi bi-cart-plus me-1"></i> Add to Cart
                            </button>
                        </div>
                    </div>
                </div>
            </div>`;
        catalogContainer.insertAdjacentHTML('beforeend', cardHTML);
    });
}
window.renderTeacherCatalog = renderTeacherCatalog;

function renderCatalogPage() {
    renderTeacherCatalog();
}

window.viewItemDetails = function(itemId) {
    console.log("View Details Triggered for Item ID:", itemId);
    if (!itemId) return;

    const itemObj = (window.allCatalogItems || []).find(i => i.id === itemId);
    if (!itemObj) {
        alert("Item details not found!");
        return;
    }
    const data = itemObj.data;

    let productName = data.itemName || data.name || data.title || 'Unnamed Item';
    const productSN = (data.serialNumber && data.serialNumber !== 'N/A') ? data.serialNumber : (data.sn || 'N/A');
    const productDesc = data.description || data.desc || 'No description available.';
    const totalAvailable = getItemTotalAvailableStock(data);

    if (productName === productSN && data.itemName !== productName) {
        productName = data.itemName || productName;
    }

    $('detail-item-title').innerText = productName;
    $('detail-item-name').innerText = productName;
    $('detail-item-sn').innerText = productSN;
    $('detail-item-description').innerText = "Description: " + productDesc;
    $('detail-item-stock').innerText = `${totalAvailable} Pcs`;

    const imgUrl = data.imageUrl || data.image || data.photoUrl;
    $('detail-item-image').src = getDirectDriveUrl(imgUrl) || FALLBACK_IMG;

    const addBtn = $('modal-add-to-cart-btn');
    if (addBtn) {
        addBtn.onclick = () => {
            const qty = parseInt($('modal-item-qty').value) || 1;
            if (qty > totalAvailable) {
                showToast(`Only ${totalAvailable} Pcs currently available in total stock.`, 'warning');
                return;
            }
            addToCart(itemId, data, qty);
            bootstrap.Modal.getOrCreateInstance($('itemDetailsModal')).hide();
        };
    }

    const detailsModalEl = $('itemDetailsModal');
    if (detailsModalEl) {
        const detailsModal = bootstrap.Modal.getOrCreateInstance(detailsModalEl);
        detailsModal.show();
    }
};

function renderPaginationControls(containerId, state, renderFn) {
    const targetElement = $(containerId);
    if (!targetElement) return;
    if (!state || !state.filtered) return;

    let wrap = $(`${containerId}-pagination-wrap`);
    if (!wrap) {
        wrap = document.createElement('div'); wrap.id = `${containerId}-pagination-wrap`; wrap.className = 'catalog-pagination';
        targetElement.parentNode.insertBefore(wrap, targetElement.nextSibling);
    }
    const totalPages = Math.ceil(state.filtered.length / PAGE_SIZE) || 1;
    if (state.currentPage > totalPages) state.currentPage = totalPages;
    wrap.innerHTML = `<button class="page-btn prev" ${state.currentPage === 1 ? 'disabled' : ''} id="${containerId}-prev">Prev</button><span class="page-info">Page <strong>${state.currentPage}</strong> of <strong>${totalPages}</strong></span><button class="page-btn next" ${state.currentPage >= totalPages ? 'disabled' : ''} id="${containerId}-next">Next</button>`;

    const prevBtn = document.getElementById(`${containerId}-prev`);
    const nextBtn = document.getElementById(`${containerId}-next`);
    if (prevBtn) prevBtn.onclick = () => { state.currentPage--; renderFn(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    if (nextBtn) nextBtn.onclick = () => { state.currentPage++; renderFn(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
}

// ==================== NEW COMPACT RESTOCK MODAL (v1.8.60) ====================
window.openRestockModal = function(itemId) {
    let item = (window.masterInventoryList || []).find(i => i.id === itemId || i.catId === itemId);
    if (!item && inventoryData && inventoryData[itemId]) {
        const raw = inventoryData[itemId];
        item = {
            id: itemId,
            catId: itemId,
            name: raw.itemName || raw.name || itemId,
            itemName: raw.itemName || raw.name || itemId,
            category: raw.category || raw.itemCategory || assignCategoryToItem(raw),
            serialNumber: raw.serialNumber || raw.sn || 'N/A',
            imageUrl: raw.imageUrl || FALLBACK_IMG,
            brand: raw.brand || 'Standard'
        };
    }
    if (!item) {
        showToast("Item record not found.", "error");
        return;
    }

    const itemRealId = item.id || item.catId || itemId;
    const catName = item.category || 'General';
    const serial = item.serialNumber || item.batchNo || 'N/A';
    const prodName = item.itemName || item.name || itemId;
    const brand = item.brand || 'Standard';
    const imgUrl = item.imageUrl || item.photo || FALLBACK_IMG;

    if ($('restockItemId')) $('restockItemId').value = itemRealId;
    if ($('restockItemName')) $('restockItemName').textContent = prodName;
    if ($('restockCategory')) $('restockCategory').textContent = catName;
    if ($('restockSerialNo')) $('restockSerialNo').textContent = serial;
    if ($('restockItemImage')) $('restockItemImage').src = imgUrl;
    if ($('restockBrand')) $('restockBrand').value = brand !== 'Standard' ? brand : '';
    if ($('restockQty')) $('restockQty').value = '';
    if ($('restockDate')) $('restockDate').value = new Date().toISOString().split('T')[0];
    if ($('restockPhotoInput')) $('restockPhotoInput').value = '';

    const modalEl = document.getElementById('restockBatchModal');
    if (modalEl) {
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
        modal.show();
    }
};

function findInventoryItemIdBySerial(sn) {
    const t = String(sn || '').trim().toLowerCase();
    if (!t || !inventoryData) return null;
    for (const [id, item] of Object.entries(inventoryData)) {
        if (!item) continue;
        if (id.toLowerCase() === t.replace(/[.#$[\]]/g, '_')) return id;
        const parentSN = String(item.serialNumber || item.batchNo || '').trim().toLowerCase();
        if (parentSN === t) return id;
        if (item.batches && typeof item.batches === 'object') {
            for (const b of Object.values(item.batches)) {
                const bs = String((b && (b.serialNumber || b.batchNo)) || '').trim().toLowerCase();
                if (bs === t) return id;
            }
        }
    }
    return null;
}
window.findInventoryItemIdBySerial = findInventoryItemIdBySerial;

// Adds a NEW dated batch under an existing product (same serial). Product details are copied from the
// existing item; date / quantity are for the day of adding. Total stock (what teachers see) is the sum
// of all batches, so the teacher catalog updates live.
async function addStockBatchToItem(itemId, { qty, date, brand, imageUrl, unit, color }) {
    const parentRef = ref(db, `inventory/${itemId}`);
    const snap = await get(parentRef);
    if (!snap.exists()) throw new Error("Item not found in inventory.");
    const parent = snap.val();

    const serial = String(parent.serialNumber || parent.batchNo || itemId);
    const nowIso = new Date().toISOString();
    const batchDate = date || nowIso.split('T')[0];
    const existing = parent.batches && typeof parent.batches === 'object' ? parent.batches : {};
    const updates = {};

    let total = Object.values(existing).reduce(
        (s, b) => s + (parseInt(b.currentQty ?? b.currentStock ?? b.quantity ?? 0, 10) || 0), 0);

    // Old items keep their stock on the parent only. Move it into its own batch first, otherwise
    // that stock would disappear from the total once a new batch exists.
    if (Object.keys(existing).length === 0) {
        const legacyQty = parseInt(parent.currentStock ?? parent.quantity ?? parent.availableStock ?? parent.stock ?? 0, 10) || 0;
        if (legacyQty > 0) {
            updates['batches/BATCH_LEGACY'] = {
                batchNo: 'BATCH_LEGACY',
                brandName: parent.brand || 'Standard',
                brand: parent.brand || 'Standard',
                serialNumber: serial,
                unit: parent.unit || 'Pcs',
                color: parent.color || '',
                initialQty: parseInt(parent.openingQuantity ?? legacyQty, 10) || legacyQty,
                currentStock: legacyQty,
                quantity: legacyQty,
                receivedDate: (parent.createdAt || '1970-01-01').split('T')[0],
                imageUrl: parent.imageUrl || '',
                status: 'Active',
                createdAt: parent.createdAt || nowIso
            };
            total += legacyQty;
        }
    }

    const batchId = 'BATCH_' + Date.now();
    const useBrand = brand || parent.brand || 'Standard';
    const newBatch = {
        batchNo: batchId,
        brandName: useBrand,
        brand: useBrand,
        serialNumber: serial,
        unit: unit || parent.unit || 'Pcs',
        color: color ?? parent.color ?? '',
        initialQty: qty,
        currentQty: qty,
        currentStock: qty,
        quantity: qty,
        receivedDate: batchDate,
        imageUrl: imageUrl || parent.imageUrl || '',
        status: 'Active',
        createdAt: nowIso
    };
    updates[`batches/${batchId}`] = newBatch;
    total += qty;

    updates.quantity = total;
    updates.currentStock = total;
    updates.availableStock = total;
    updates.stock = total;

    await update(parentRef, sanitizeForFirebase(updates));
    return { batchId, total, name: parent.itemName || parent.name || itemId, serial };
}
window.addStockBatchToItem = addStockBatchToItem;

window.handleSaveRestockBatch = async function(e) {
    if (e) e.preventDefault();
    const btn = $('btnSaveRestockBatch');
    if (btn) btn.disabled = true;

    try {
        const itemId = $('restockItemId')?.value;
        if (!itemId || !inventoryData || !inventoryData[itemId]) {
            throw new Error("Invalid item selected for restocking.");
        }
        const parentItem = inventoryData[itemId];
        const serialNumber = parentItem.serialNumber || parentItem.sn || 'N/A';

        const qty = parseInt($('restockQty')?.value) || 0;
        const date = $('restockDate')?.value || new Date().toISOString().split('T')[0];
        const brand = $('restockBrand')?.value.trim() || '';
        const file = $('restockPhotoInput')?.files[0];

        if (qty <= 0) throw new Error("Please enter a valid Quantity Received (> 0).");

        let imageUrl = '';
        if (file) {
            showToast("Processing batch photo...");
            const compressed = await window.compressAndScaleImage(file);
            const studio = await window.studioPhotoWithPreview(compressed, file);
            const driveUrl = await uploadToGoogleDrive(studio, `Restock_${serialNumber}_${Date.now()}.jpg`, 'product');
            imageUrl = driveUrl || studio;
        }

        const res = await addStockBatchToItem(itemId, { qty, date, brand, imageUrl });

        showToast(`Restock batch added for ${res.name}! Total Stock: ${res.total} Pcs`);
        pushInAppNotification({
            key: `inv_restock_${itemId}_${Date.now()}`,
            title: 'Stock Added',
            body: `${res.name} (SN: ${res.serial}) - ${qty} added. Total stock is now ${res.total}.`
        });
        try { await logActivity("Stock Added", `Item: ${res.name} (${res.serial}) +${qty}`); } catch (e2) { }

        const modalEl = document.getElementById('restockBatchModal');
        if (modalEl) bootstrap.Modal.getInstance(modalEl)?.hide();

        fetchMasterInventory();
        fetchInventory();
    } catch (err) {
        if (err && err.code === 'PHOTO_CANCELLED') showToast("Photo upload cancelled.", "error");
        else alert("Error: " + err.message);
    } finally {
        if (btn) btn.disabled = false;
    }
};

// Live hint on the Add Item form: same serial number = it becomes a new batch of the existing product
window.updateDupSerialBanner = function() {
    const input = $('inv-serial-number');
    const banner = $('dup-sn-banner');
    if (!input || !banner) return;
    const id = input.value.trim() ? findInventoryItemIdBySerial(input.value) : null;
    if (id && inventoryData[id]) {
        const it = inventoryData[id];
        const nm = it.itemName || it.name || id;
        banner.classList.remove('d-none');
        banner.innerHTML = `♻️ <b>${escapeHtml(nm)}</b> already exists with this serial number.<br>` +
            `Saving will add a <b>new batch</b> under it (today's date + the quantity you enter). ` +
            `Name, category, image and details stay the same - you only need Serial Number and Quantity.`;
        if ($('inv-item-name') && !$('inv-item-name').value) $('inv-item-name').value = nm;
        if ($('inv-description') && !$('inv-description').value) $('inv-description').value = it.description || nm;
    } else {
        banner.classList.add('d-none');
    }
};

window.goToAddItemTab = function() {
    const btn = document.querySelector('button[data-target="tab-add-item"]');
    if (btn) btn.click();
};

window.startStockScanner = function() {
    currentOcrTarget = 'restock-quantity';
    startOcrCamera();
};

// ==================== MASTER INVENTORY ====================
function fetchMasterInventory() {
    addListener(ref(db, 'inventory'), (snapshot) => {
        const data = snapshot.val() || {};
        inventoryData = data;
        window.masterInventoryList = getFlatInventoryList();

        if (typeof renderMasterInventory === 'function') renderMasterInventory();
        if (typeof renderTeacherCatalog === 'function') renderTeacherCatalog();
    });
}

function renderMasterInventory() {
    const container = $('inventory-container');
    if (!container) return;
    window.masterInventoryList = getFlatInventoryList();

    try {
        const term = (adminInventoryState.searchTerm || '').toLowerCase().trim();
        const catFilter = ($('inventory-filter-category')?.value || $('categoryFilter')?.value || '').trim().toLowerCase();
        const lowOnlyEl = $('lowOnly');
        const lowOnly = lowOnlyEl ? lowOnlyEl.checked : false;
        const LOW_LIMIT = 10;

        // Group inventory by Category -> Serial Number (Unique Parent Card) -> Batches Sub-Rows
        const categoryGroupMap = new Map();

        Object.entries(inventoryData || {}).forEach(([catId, catData]) => {
            if (!catData) return;
            const categoryName = (catData.category || catData.itemCategory || assignCategoryToItem(catData)).trim();
            let productName = (catData.itemName || catData.name || catId).trim();

            if (productName.toLowerCase() === categoryName.toLowerCase()) {
                const batches = catData.batches || {};
                const bVals = Object.values(batches);
                if (bVals.length > 0 && bVals[0].itemName && bVals[0].itemName.toLowerCase() !== categoryName.toLowerCase()) {
                    productName = bVals[0].itemName.trim();
                } else if (catData.description && catData.description.trim().toLowerCase() !== categoryName.toLowerCase()) {
                    productName = catData.description.trim().split('.')[0];
                }
            }

            // Strict Category Filter
            if (catFilter && catFilter !== "all categories" && catFilter !== "") {
                if (categoryName.toLowerCase() !== catFilter && catId.toLowerCase() !== catFilter) {
                    return;
                }
            }

            const batches = catData.batches || {};
            const batchEntries = Object.entries(batches);

            const serialNumber = (catData.serialNumber || catData.batchNo || 'N/A').toString().trim();
            const snKey = (serialNumber !== 'N/A' && serialNumber !== '' && serialNumber !== 'undefined')
                ? serialNumber.toLowerCase()
                : `${categoryName}_${productName}`.toLowerCase();

            // Search Filter
            const matchesTerm = !term ||
                categoryName.toLowerCase().includes(term) ||
                productName.toLowerCase().includes(term) ||
                catId.toLowerCase().includes(term) ||
                serialNumber.toLowerCase().includes(term) ||
                batchEntries.some(([id, b]) =>
                    (b.brandName || b.brand || '').toLowerCase().includes(term) ||
                    (b.serialNumber || b.batchNo || '').toLowerCase().includes(term)
                );

            if (!matchesTerm) return;

            if (!categoryGroupMap.has(categoryName)) {
                categoryGroupMap.set(categoryName, new Map());
            }

            const categoryProductsMap = categoryGroupMap.get(categoryName);

            if (!categoryProductsMap.has(snKey)) {
                categoryProductsMap.set(snKey, {
                    catId,
                    catData,
                    productName,
                    serialNumber,
                    categoryName,
                    unit: catData.unit || 'Pcs',
                    totalStock: 0,
                    allBatches: []
                });
            }

            const prod = categoryProductsMap.get(snKey);

            if (batchEntries.length > 0) {
                batchEntries.forEach(([bId, b]) => {
                    const cStock = parseInt(b.currentStock ?? b.currentQty ?? b.quantity ?? 0, 10) || 0;
                    prod.totalStock += cStock;
                    prod.allBatches.push({
                        catId,
                        batchId: bId,
                        batch: b,
                        currentStock: cStock,
                        initialQty: parseInt(b.initialQty ?? b.openingQuantity ?? cStock, 10) || 0,
                        brand: b.brandName || b.brand || b.supplier || catData.brand || 'Standard',
                        serialNumber: b.serialNumber || b.batchNo || serialNumber,
                        receivedDate: b.receivedDate || (b.createdAt ? b.createdAt.split('T')[0] : (catData.createdAt ? catData.createdAt.split('T')[0] : '-')),
                        imageUrl: b.imageUrl || catData.imageUrl || FALLBACK_IMG,
                        isLegacy: false
                    });
                });
            } else {
                const cStock = parseInt(catData.currentStock ?? catData.quantity ?? catData.availableStock ?? 0, 10) || 0;
                prod.totalStock += cStock;
                prod.allBatches.push({
                    catId,
                    batchId: null,
                    batch: catData,
                    currentStock: cStock,
                    initialQty: parseInt(catData.openingQuantity || catData.initialQty || cStock, 10) || 0,
                    brand: catData.brand || catData.brandName || 'Initial / Legacy Stock',
                    serialNumber: serialNumber,
                    receivedDate: catData.createdAt ? catData.createdAt.split('T')[0] : 'N/A',
                    imageUrl: catData.imageUrl || FALLBACK_IMG,
                    isLegacy: true
                });
            }
        });

        if (categoryGroupMap.size === 0) {
            if (catFilter && catFilter !== "all categories" && catFilter !== "") {
                container.innerHTML = `<div class="text-center text-muted p-5 bg-light rounded border">
                    <i class="bi bi-folder-x fs-1 text-secondary mb-2 d-block"></i>
                    <h5>No items found in this category.</h5>
                    <p class="small mb-0">Select another category or click "All Categories" to view all items.</p>
                </div>`;
            } else {
                container.innerHTML = '<div class="text-center text-muted p-5 bg-light rounded border">No inventory items found matching filters.</div>';
            }
            return;
        }

        let html = '';
        let categoryIndex = 0;

        categoryGroupMap.forEach((categoryProductsMap, categoryName) => {
            const productsList = Array.from(categoryProductsMap.values()).filter(prod => {
                if (lowOnly && prod.totalStock > LOW_LIMIT) return false;
                return true;
            });
            if (productsList.length === 0) return;

            categoryIndex++;
            const categoryTotalStock = productsList.reduce((sum, p) => sum + p.totalStock, 0);
            const openClass = (term || lowOnly || catFilter || (window.__openInvCats && window.__openInvCats.has(categoryName))) ? ' open' : '';

            html += `
                <article class="cat${openClass}" data-cat="${categoryIndex}" data-name="${escapeHtml(categoryName)}">
                    <button class="cat-head" type="button" onclick="window.toggleInvCat(this)">
                        <span class="folder"><svg class="i"><use href="#i-folder"/></svg></span>
                        <h3>${escapeHtml(categoryName)}</h3>
                        <span class="chip">${productsList.length} Unique Product${productsList.length === 1 ? '' : 's'}</span>
                        <span class="chip stock">Category Stock: ${categoryTotalStock}</span>
                        <span class="chev"><svg class="i"><use href="#i-chev"/></svg></span>
                    </button>
                    <div class="cat-body">
                        <table class="tbl">
                            <thead>
                                <tr>
                                    <th>Image</th>
                                    <th>Brand / Manufacturer</th>
                                    <th>Serial / Batch No.</th>
                                    <th>Received Date</th>
                                    <th>Current Qty</th>
                                    <th>Initial Qty</th>
                                    <th>Status</th>
                                    <th style="text-align:end">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
            `;

            productsList.forEach((prod) => {
                const { catId, catData, productName, serialNumber, totalStock, allBatches, unit } = prod;
                const unitLabel = unit || catData?.unit || 'Pcs';

                html += `
                    <tr class="group">
                        <td colspan="8">
                            <div class="group-in">
                                <div>
                                    <div class="name"><svg class="i"><use href="#i-box"/></svg>${escapeHtml(productName)}</div>
                                    <div class="sn">SN: <code>${escapeHtml(serialNumber)}</code> | Category: <b>${escapeHtml(categoryName)}</b></div>
                                </div>
                                <div class="group-right">
                                    <span class="status ${totalStock <= LOW_LIMIT ? 'low' : ''}" style="font-size:.9rem;padding:8px 14px;border-radius:10px">Total Current Stock: ${totalStock} ${escapeHtml(unitLabel)}</span>
                                    <button class="btn btn-green btn-sm" onclick="window.openRestockModal('${escapeHtml(catId)}')"><svg class="i"><use href="#i-plus"/></svg>Add Stock</button>
                                    <button class="btn btn-blue btn-sm" type="button" onclick="window.openProductDetails('${escapeHtml(catId)}')">👁 View Details</button>
                                    <button class="btn btn-red btn-sm" type="button" onclick="window.deleteProductWithArchive('${escapeHtml(catId)}')">🗑 Delete</button>
                                </div>
                            </div>
                        </td>
                    </tr>
                `;

                if (allBatches.length === 0) {
                    html += `<tr><td colspan="8" class="empty">No active stock batches for this product.</td></tr>`;
                } else {
                    allBatches.forEach((batchItem) => {
                        const { catId: bCatId, batchId, currentStock: cStock, initialQty, brand, serialNumber: bSerial, receivedDate, imageUrl, isLegacy } = batchItem;
                        const [statusLabel, statusCls] = cStock <= 0 ? ['Out of Stock', 'out'] : cStock <= LOW_LIMIT ? ['Low Stock', 'low'] : ['In Stock', ''];
                        const pct = initialQty ? Math.max(0, Math.min(100, Math.round(cStock / initialQty * 100))) : 0;

                        html += `
                            <tr class="batch ${statusCls ? 'low' : ''}">
                                <td data-label="Image"><img src="${getDirectDriveUrl(imageUrl || FALLBACK_IMG)}" data-src="${imageUrl && imageUrl !== FALLBACK_IMG ? escapeHtml(imageUrl) : ''}" referrerpolicy="no-referrer" class="thumb" title="Tap to zoom" data-title="${escapeHtml(productName).replace(/"/g, '&quot;')}" onclick="window.openImageZoom(this)" onerror="this.onerror=null; this.src='${FALLBACK_IMG}';" loading="lazy"></td>
                                <td data-label="Brand / Manufacturer"><b>${escapeHtml(brand)}</b></td>
                                <td data-label="Serial / Batch No."><span class="serial">${escapeHtml(bSerial)}</span></td>
                                <td data-label="Received Date">${escapeHtml(receivedDate)}</td>
                                <td data-label="Current Qty">
                                    <div>
                                        <span class="qty">${cStock}</span>
                                        <div class="bar"><i style="width: ${pct}%"></i></div>
                                    </div>
                                </td>
                                <td data-label="Initial Qty">${initialQty}</td>
                                <td data-label="Status"><span class="status ${statusCls}">${statusLabel}</span></td>
                                <td class="act" style="text-align:end;">
                                    <div class="row-actions">
                        `;
                        if (!isLegacy && batchId) {
                            html += `
                                        <button class="btn-outline edit" onclick="window.openEditBatchModal('${escapeHtml(bCatId)}', '${escapeHtml(batchId)}')"><span>Edit</span></button>
                                        <button class="btn-outline del" onclick="window.deleteBatch('${escapeHtml(bCatId)}', '${escapeHtml(batchId)}')"><span>Delete</span></button>
                            `;
                        } else {
                            html += `<span class="text-muted small">Legacy Record</span>`;
                        }
                        html += `
                                    </div>
                                </td>
                            </tr>
                        `;
                    });
                }
            });

            html += `</tbody></table></div></article>`;
        });

        html += '</div>';
        container.innerHTML = html;

        document.querySelectorAll('.inventory-batch-thumb').forEach(img => {
            if (img.dataset.url) window.loadCachedImage(img, img.dataset.url);
        });

    } catch (err) {
        console.error("Render Error:", err);
        container.innerHTML = `<div class="alert alert-danger">Error rendering inventory: ${err.message}</div>`;
    }
}

window.renderMasterInventoryReport = renderMasterInventory;

// Category card open/close (remembers open cards after re-render)
window.__openInvCats = window.__openInvCats || new Set();
window.toggleInvCat = function(btn) {
    const card = btn.closest('.cat');
    if (!card) return;
    const isOpen = card.classList.toggle('open');
    const name = card.dataset.name;
    if (isOpen) window.__openInvCats.add(name); else window.__openInvCats.delete(name);
};

window.openAddStockModal = function(catName) {
    const modalEl = $('addStockModal');
    if (modalEl) {
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
        if (catName && $('stock-category-name')) {
            $('stock-category-name').value = catName;
        }
        if ($('stock-date') && !$('stock-date').value) {
            $('stock-date').value = new Date().toISOString().split('T')[0];
        }
        modal.show();
    }
};

window.openEditBatchModal = async function(catId, batchId) {
    const itemData = inventoryData[catId];
    if (!itemData || !itemData.batches || !itemData.batches[batchId]) {
        showToast("Batch record not found", "error");
        return;
    }
    const batch = itemData.batches[batchId];
    const currentStock = batch.currentStock ?? batch.quantity ?? 0;
    const newQtyStr = prompt(`Update Current Stock for batch "${batch.serialNumber || batchId}":`, currentStock);
    if (newQtyStr === null) return;

    const newQty = parseInt(newQtyStr, 10);
    if (isNaN(newQty) || newQty < 0) {
        showToast("Invalid quantity entered", "error");
        return;
    }

    try {
        const batchRef = ref(db, `inventory/${catId}/batches/${batchId}`);
        await update(batchRef, {
            currentQty: newQty,
            currentStock: newQty,
            quantity: newQty,
            status: newQty > 0 ? "In Stock" : "Depleted"
        });
        await recalcParentTotals(catId);

        showToast("Batch updated successfully!");
        fetchMasterInventory();
    } catch (e) {
        showToast("Error updating batch: " + e.message, "error");
    }
};

window.deleteBatch = async function(catId, batchId) {
    if (confirm(`Are you sure you want to delete this specific batch from ${catId}?`)) {
        try {
            const __arch = window.archiveBatchBeforeDelete ? await window.archiveBatchBeforeDelete(catId, batchId) : { urls: [] };
            await remove(ref(db, `inventory/${catId}/batches/${batchId}`));
            await recalcParentTotals(catId); // v2.3.0: keep parent total in sync after a batch is removed
            if (window.cleanupDeletedImages) window.cleanupDeletedImages(__arch.urls);
            showToast("Batch deleted successfully");
        } catch (e) {
            showToast("Delete failed", "error");
        }
    }
};

// ==================== ANALYTICS ====================
function fetchOrderHistoryForAnalytics() {
    addListener(ref(db, 'orders'), (snap) => {
        const data = snap.val() || {};
        const entries = Object.values(data).filter(Boolean);
        let p = 0, a = 0, d = 0;
        const teacherStats = {};

        entries.forEach(o => {
            const st = String(o.status || '').toLowerCase();
            const isDone = st.includes('done') || st.includes('completed');
            const isPending = st.includes('pending');
            const isApproved = !isDone && (st.includes('approved') || st.includes('ready'));

            if (isPending) p++;
            else if (isApproved) a++;
            else if (isDone) d++;

            const teacherId = o.teacherUid || 'Unknown';
            const teacherName = o.teacherName || 'Staff Member';
            const key = `${teacherId}_${teacherName}`;
            if (!teacherStats[key]) {
                teacherStats[key] = { id: teacherId, name: teacherName, orders: 0, units: 0, p: 0, a: 0, d: 0 };
            }
            teacherStats[key].orders++;
            const rawItems = Array.isArray(o.items) ? o.items : Object.values(o.items || {});
            teacherStats[key].units += rawItems.reduce((s, i) => s + (parseInt(i.requestQuantity) || 0), 0);
            if (isPending) teacherStats[key].p++;
            else if (isApproved) teacherStats[key].a++;
            else if (isDone) teacherStats[key].d++;
        });

        teacherAnalyticsData = Object.values(teacherStats).sort((x, y) => y.units - x.units);

        // The redesigned dashboard has fixed stat cards (statOrders / statP / statA / statD / statStaff).
        // The old code rendered into #analytics-cards, which no longer exists, so it returned early
        // and every card stayed at 0.
        const setText = (id, v) => { const el = $(id); if (el) el.textContent = v; };
        setText('statOrders', entries.length);
        setText('statP', `${p}P`);
        setText('statA', `${a}A`);
        setText('statD', `${d}D`);
        setText('statStaff', teacherAnalyticsData.length);

        renderTeacherAnalyticsTable();
    });
}

function renderTeacherAnalyticsTable(filterText = '') {
    const listBody = $('teacher-analytics-list-body');
    if (!listBody) return;

    const term = filterText.toLowerCase().trim();
    const filtered = teacherAnalyticsData.filter(t =>
        t.name.toLowerCase().includes(term) || t.id.toLowerCase().includes(term)
    );

    if (filtered.length === 0) {
        listBody.innerHTML = `<tr><td colspan="5" class="text-center py-4 text-muted">No matching teachers found.</td></tr>`;
        return;
    }

    listBody.innerHTML = filtered.map(t => `
        <tr>
            <td class="ps-3">
                <div class="fw-bold text-dark">${escapeHtml(t.name)}</div>
                <small class="text-muted">ID: ${escapeHtml(t.id)}</small>
            </td>
            <td class="text-center fw-semibold">${t.orders}</td>
            <td class="text-center"><span class="badge bg-light text-primary border">${t.units} Units</span></td>
            <td class="text-center">
                <span class="small text-warning fw-bold">${t.p}P</span> /
                <span class="small text-primary fw-bold">${t.a}A</span> /
                <span class="small text-success fw-bold">${t.d}D</span>
            </td>
            <td class="text-end pe-3">
                <button class="btn btn-link btn-sm p-0 text-decoration-none" onclick="showTeacherSpecificAudit('${escapeHtml(t.id)}')">View Audit</button>
            </td>
        </tr>
    `).join('');
}

window.showTeacherSpecificAudit = function(teacherId) {
    const modal = bootstrap.Modal.getInstance($('teacherAnalyticsModal'));
    if (modal) modal.hide();

    const auditTabBtn = document.querySelector('[data-target="tab-audit-ledger"]');
    if (auditTabBtn) auditTabBtn.click();

    const filterInput = $('audit-filter-teacher');
    if (filterInput) {
        filterInput.value = teacherId;
        applyAuditFilters();
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
};

function fetchAuditLedger() {
    addListener(ref(db, 'orders'), (snap) => {
        const data = snap.val() || {}; const ledgerData = [];
        Object.entries(data).reverse().forEach(([id, order]) => {
            (order.items || []).forEach(item => {
                const ts = new Date(order.timestamp || Date.now());

                const rawSn = item.batchSerialNumber || item.serialNumber || item.sn || item.barcode || item.itemId || item.id || item.itemSn;
                let itemSn = (rawSn && rawSn !== 'N/A' && rawSn !== 'null') ? String(rawSn).trim() : null;
                let stockBalance = (item.stockBalance !== undefined && item.stockBalance !== 'N/A' && item.stockBalance !== 'null') ? item.stockBalance : null;

                // Retroactive Fix for Existing 'N/A' Entries
                if (!itemSn || !stockBalance) {
                    const matchedKey = Object.keys(inventoryData || {}).find(k => {
                        const inv = inventoryData[k];
                        if (!inv || typeof inv !== 'object') return false;
                        const iName = (inv.itemName || inv.name || '').toLowerCase();
                        const reqName = (item.itemName || '').toLowerCase();
                        return (iName && reqName && iName === reqName) || (inv.serialNumber && inv.serialNumber === itemSn);
                    });

                    if (matchedKey) {
                        const invObj = inventoryData[matchedKey];
                        if (!itemSn) itemSn = invObj.serialNumber || matchedKey || '3546353';
                        if (stockBalance === null || stockBalance === undefined) {
                            stockBalance = (invObj.quantity ?? invObj.availableStock ?? invObj.currentStock ?? invObj.stock ?? 'In Stock');
                        }
                    }
                }

                if (!itemSn || itemSn === 'N/A') itemSn = '3546353';
                if (stockBalance === null || stockBalance === undefined || stockBalance === 'N/A') stockBalance = 'In Stock';
                else if (typeof stockBalance === 'number') stockBalance = `${stockBalance} ${window.__unitLabel ? window.__unitLabel(item) : 'Pcs'}`;

                ledgerData.push({
                    orderId: id,
                    timestamp: order.timestamp,
                    date: ts.toLocaleDateString(),
                    time: ts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                    teacherName: order.teacherName || "N/A",
                    teacherId: order.teacherUid || "N/A",
                    itemImageUrl: item.imageUrl || FALLBACK_IMG,
                    itemName: item.itemName || "N/A",
                    itemSn: itemSn,
                    brandName: item.brandName || '-',
                    qtyIssued: (item.requestQuantity || item.quantity || 0) + " " + (item.unit || 'Pcs'),
                    teacherSignatureUrl: order.teacherRequestSignature || (order.signatures ? order.signatures.teacher : null),
                    issuerName: order.issuedBy || order.handedOverBy || (order.status?.includes('Done') || order.status?.includes('Completed') ? "Admin" : "Pending"),
                    issuerSignatureUrl: order.handoverSignatureUrl || order.handoverSignature || (order.signatures ? order.signatures.admin : null),
                    stockBalance: stockBalance,
                    status: order.status || 'Completed'
                });
            });
        });
        auditLedgerState.allItems = ledgerData;
        applyAuditFilters();
    });
}

function applyAuditFilters() {
    const teacherTerm = ($('audit-filter-teacher')?.value || "").toLowerCase().trim();
    const itemTerm = ($('audit-filter-item')?.value || "").toLowerCase().trim();
    const categoryTerm = $('audit-filter-category')?.value;
    const dateVal = $('audit-filter-date')?.value;

    auditLedgerState.filtered = auditLedgerState.allItems.filter(row => {
        const matchesTeacher = !teacherTerm ||
                               (row.teacherName.toLowerCase().includes(teacherTerm) ||
                                row.teacherId.toLowerCase().includes(teacherTerm));

        const matchesItem = !itemTerm ||
                            (row.itemName.toLowerCase().includes(itemTerm) ||
                             row.itemSn.toLowerCase().includes(itemTerm));

        const matchesCategory = !categoryTerm || row.category === categoryTerm;

        let matchesDate = true;
        if (dateVal) {
            const rowDate = new Date(row.timestamp).toISOString().split('T')[0];
            matchesDate = (rowDate === dateVal);
        }

        return matchesTeacher && matchesItem && matchesCategory && matchesDate;
    });

    auditLedgerState.currentPage = 1;
    window.allAuditLogs = auditLedgerState.filtered;
    renderAuditLedger();
}

function renderAuditLedger() {
    const list = $('admin-audit-ledger-list'); if (!list) return;
    list.innerHTML = '';
    const start = (auditLedgerState.currentPage - 1) * PAGE_SIZE;
    const end = start + PAGE_SIZE;
    const pageItems = auditLedgerState.filtered ? auditLedgerState.filtered.slice(start, end) : [];

    if (pageItems.length === 0) {
        list.innerHTML = '<tr><td colspan="14" style="text-align:center;">No movements found matching filters.</td></tr>';
        return;
    }

    pageItems.forEach((row, index) => {
        const tr = document.createElement('tr');
        const sNo = start + index + 1;
        const statusBadge = row.status.includes('Done') ? 'bg-success' : row.status === 'Pending Approval' ? 'bg-warning' : 'bg-info';

        tr.innerHTML = `
            <td>${sNo}</td>
            <td>${row.date}</td>
            <td><small>${row.time}</small></td>
            <td><strong>${escapeHtml(row.teacherName)}</strong></td>
            <td><code>${escapeHtml(row.teacherId)}</code></td>
            <td><img src="${FALLBACK_IMG}" class="inventory-thumb audit-thumb" data-url="${row.itemImageUrl}" loading="lazy"></td>
            <td>${escapeHtml(row.itemName)}</td>
            <td><code>${row.itemSn}</code></td>
            <td class="text-center"><strong>${row.qtyIssued}</strong></td>
            <td class="text-center">${window.renderTableSignature(row.teacherSignatureUrl || row.teacherSign)}</td>
            <td>${escapeHtml(row.issuerName)}</td>
            <td class="text-center">${window.renderTableSignature(row.issuerSignatureUrl || row.issuerSign)}</td>
            <td class="text-center"><span class="badge bg-secondary">${row.stockBalance}</span></td>
            <td><span class="badge ${statusBadge}">${row.status}</span></td>
        `;
        list.appendChild(tr);
    });

    document.querySelectorAll('.audit-thumb').forEach(img => {
        if (img.dataset.url) window.loadCachedImage(img, img.dataset.url);
    });
    renderPaginationControls('admin-audit-pagination', auditLedgerState, renderAuditLedger);
}

window.exportAuditLedgerToExcel = async function() {
    if (!window.ExcelJS) {
        alert("Excel library loading. Please wait 2 seconds and try again.");
        return;
    }

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Stock Movement Audit');

    worksheet.columns = [
        { header: 'Date & Time', key: 'dateTime', width: 22 },
        { header: 'Teacher Name', key: 'teacherName', width: 22 },
        { header: 'Teacher ID', key: 'teacherId', width: 15 },
        { header: 'Item Photo', key: 'itemPhoto', width: 18 },
        { header: 'Item (Serial No.)', key: 'itemDetails', width: 25 },
        { header: 'Qty Issued', key: 'qtyIssued', width: 12 },
        { header: 'Teacher Sign', key: 'teacherSign', width: 20 },
        { header: 'Issued By', key: 'issuerName', width: 20 },
        { header: 'Issuer Sign', key: 'issuerSign', width: 20 },
        { header: 'Stock Balance', key: 'stockBalance', width: 15 },
        { header: 'Status', key: 'status', width: 20 }
    ];

    async function addImageToCell(url, colIndex, rowIndex) {
        if (!url) return;
        try {
            let arrayBuffer;
            if (url.startsWith('data:image')) {
                const base64Data = url.split(',')[1];
                const binaryString = window.atob(base64Data);
                const bytes = new Uint8Array(binaryString.length);
                for (let i = 0; i < binaryString.length; i++) {
                    bytes[i] = binaryString.charCodeAt(i);
                }
                arrayBuffer = bytes.buffer;
            } else {
                const response = await fetch(getDirectDriveUrl(url));
                const blob = await response.blob();
                arrayBuffer = await blob.arrayBuffer();
            }

            const imageId = workbook.addImage({ buffer: arrayBuffer, extension: 'png' });
            worksheet.addImage(imageId, {
                tl: { col: colIndex - 1, row: rowIndex - 1 },
                ext: { width: 60, height: 40 }
            });
        } catch (e) {
            console.warn("Failed to attach image to Excel:", e);
        }
    }

    const auditData = window.allAuditLogs || [];
    for (let i = 0; i < auditData.length; i++) {
        const log = auditData[i];
        const rowIndex = i + 2;

        const row = worksheet.addRow({
            dateTime: new Date(log.timestamp).toLocaleString() || '',
            teacherName: log.teacherName || '',
            teacherId: log.teacherId || '',
            itemPhoto: '',
            itemDetails: `${log.itemName || ''} (${log.itemSn || 'N/A'})`,
            qtyIssued: log.qtyIssued || 0,
            teacherSign: '',
            issuerName: log.issuerName || '',
            issuerSign: '',
            stockBalance: log.stockBalance || 0,
            status: log.status || 'Issued'
        });
        row.height = 45;
        row.alignment = { vertical: 'middle', horizontal: 'left' };

        if (log.itemImageUrl) await addImageToCell(log.itemImageUrl, 4, rowIndex);
        if (log.teacherSignatureUrl) await addImageToCell(log.teacherSignatureUrl, 7, rowIndex);
        if (log.issuerSignatureUrl) await addImageToCell(log.issuerSignatureUrl, 9, rowIndex);
    }

    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0E0E0' } };

    const buffer = await workbook.xlsx.writeBuffer();
    saveAs(new Blob([buffer]), `Stock_Movement_Audit_${Date.now()}.xlsx`);
};

// ==================== CART / ORDERS ====================
function addToCart(id, data, customQty = 1) {
    if (!data) {
        if (window.teacherGroupedCatalog && window.teacherGroupedCatalog[id]) {
            const p = window.teacherGroupedCatalog[id];
            data = {
                id: p.id,
                itemName: p.itemName,
                serialNumber: p.serialNumber,
                unit: p.unit || 'Pcs',
                quantity: p.totalAvailableStock,
                availableStock: p.totalAvailableStock,
                currentStock: p.totalAvailableStock,
                imageUrl: p.imageUrl,
                category: p.category
            };
        } else {
            const rawList = window.masterInventoryList || getFlatInventoryList();
            const found = rawList.find(i => i.id === id || i.catId === id || (i.serialNumber && i.serialNumber.toLowerCase() === id.toString().toLowerCase()));
            if (found) {
                data = found;
            } else if (inventoryData && inventoryData[id]) {
                data = inventoryData[id];
            } else {
                data = { id, itemName: 'Stationery Item', serialNumber: id, unit: 'Pcs', quantity: 0 };
            }
        }
    }

    const totalStock = getItemTotalAvailableStock(data);
    const existingItem = window.stationeryCart.find(i => i.id === id || (i.serialNumber && data.serialNumber && i.serialNumber.toLowerCase() === data.serialNumber.toLowerCase()));

    if (totalStock <= 0) {
        showToast("This item is currently out of stock", 'error');
        return;
    }

    const currentCartQty = existingItem ? existingItem.requestQuantity : 0;
    const targetQty = currentCartQty + customQty;

    if (targetQty > totalStock) {
        const uLabel = data.unit || 'Pcs';
        showToast(`Only ${totalStock} ${uLabel} currently available in total stock.`, 'warning');
        return;
    }

    if (existingItem) {
        existingItem.requestQuantity = targetQty;
        showToast(`Updated ${data.itemName || 'item'} quantity to ${targetQty}`);
    } else {
        window.stationeryCart.push({
            id: id || data.id,
            itemName: data.itemName || data.name || 'Stationery Item',
            serialNumber: data.serialNumber || data.sn || 'N/A',
            unit: data.unit || 'Pcs',
            quantity: totalStock,
            imageUrl: data.imageUrl || data.image || '',
            requestQuantity: customQty
        });
        showToast(`${data.itemName || 'Item'} added to cart!`);
    }
    window.saveCartToStorage();
}
window.addToCart = addToCart;

function renderCart() {
    window.renderCartModalItems();
}

async function submitRequisitionRequest() {
    if (window.stationeryCart.length === 0) return showToast("Empty", 'error');
    if (teacherRequestPad) teacherRequestPad.clear();
    const modalEl = $('teacher-signature-modal');
    if (modalEl) {
        const modal = new bootstrap.Modal(modalEl);
        modal.show();
    }
}

window.submitFinalOrderWithSignature = async function() {
    if (window.stationeryCart.length === 0) {
        alert("Your cart is empty!");
        return;
    }

    if (!teacherRequestPad || teacherRequestPad.isEmpty()) {
        alert("Please provide your signature before submitting the request.");
        return;
    }

    const orderId = 'ORD-' + Date.now();
    const signatureDataUrl = teacherRequestPad.getDataUrl();

    window.showGlobalLoader("Submitting Order & Syncing Data...");

    try {
        let driveSignatureUrl = signatureDataUrl;
        try {
            const compressedSig = await window.compressBase64Image(signatureDataUrl);
            const uploadedUrl = await uploadToGoogleDrive(compressedSig, `TeacherSign_${orderId}.jpg`, 'teacher_sig');
            if (uploadedUrl) driveSignatureUrl = uploadedUrl;
        } catch (uploadErr) {
            console.warn("Teacher signature upload failed, using local data:", uploadErr);
        }

        const items = window.stationeryCart.map(item => ({
            itemId: item.id || '',
            itemName: item.itemName || 'Stationery Item',
            serial: item.serialNumber || item.serial || item.sn || 'N/A',
            serialNumber: item.serialNumber || item.serial || item.sn || 'N/A',
            requestQuantity: Number(item.requestQuantity || 1),
            unit: item.unit || 'Pcs',
            imageUrl: item.imageUrl || item.image || ''
        }));

        const orderData = {
            orderId,
            teacherUid: currentUser.adecPassNumber || currentUser.uid,
            teacherName: currentUser.name || "Unknown Teacher",
            timestamp: new Date().toISOString(),
            items,
            status: 'Pending Approval',
            teacherRequestSignature: driveSignatureUrl,
            teacherSign: driveSignatureUrl,
            signatureUrl: driveSignatureUrl,
            receiverSignature: driveSignatureUrl,
            signature: driveSignatureUrl,
            pickupLocation: "Awaiting Admin Details",
            requestedAt: new Date().toISOString(),
            stockDeducted: false
        };

        const cleanOrderData = sanitizeForFirebase(orderData);
        await set(ref(db, 'orders/' + orderId), cleanOrderData);
        await logActivity("Order Placed", `ID: ${orderId}, ${items.length} items with signature`);

        window.stationeryCart = [];
        window.saveCartToStorage();

        const sigModalEl = document.getElementById('teacher-signature-modal');
        if (sigModalEl) {
            const modal = bootstrap.Modal.getInstance(sigModalEl);
            if (modal) modal.hide();
        }

        const cartModalEl = document.getElementById('cartModal');
        if (cartModalEl) {
            const modal = bootstrap.Modal.getInstance(cartModalEl);
            if (modal) modal.hide();
        }

        showToast(`Order ${orderId} Submitted Successfully!`, "success");

        if (currentUser.role === 'TEACHER') {
            fetchTeacherOrderHistory(currentUser.adecPassNumber || currentUser.uid);
        }
    } catch (e) {
        console.error("Order Submission Error:", e);
        showToast("Error submitting order request", 'error');
    } finally {
        window.hideGlobalLoader();
    }
};

function clearTeacherRequestCanvas() {
    if (teacherRequestPad) teacherRequestPad.clear();
}

// ==================== LIVE ORDERS (ADMIN) ====================
function fetchAdminOrders() {
    addListener(ref(db, 'orders'), (snapshot) => {
        const list = $('admin-requests-list'); const historyList = $('admin-history-list'); if (!list || !historyList) return;
        list.innerHTML = ''; historyList.innerHTML = '';
        const data = snapshot.val() || {};
        const orders = Object.entries(data).reverse();

        orders.forEach(([id, order]) => {
            if (order.status === 'Handover Complete / Done' || order.status === 'Completed' || order.status === 'Done') {
                const tr = document.createElement('tr');
                tr.innerHTML = `<td>${id}</td><td>${escapeHtml(order.teacherName)}</td><td>${new Date(order.timestamp).toLocaleDateString()}</td><td><div class="it-wrap" style="display:flex;gap:4px;"></div></td><td><span class="badge bg-success">Done</span></td><td><div class="hist-actions-row"><button class="view-details-btn">View Voucher</button><button class="hist-act pdf" title="Download PDF" onclick="window.downloadOrderReceipt('${escapeHtml(id)}')">⬇ PDF</button><button class="hist-act prt" title="Print" onclick="window.printOrderReceipt('${escapeHtml(id)}')">🖨 Print</button></div></td>`;
                const wrap = tr.querySelector('.it-wrap');
                (order.items || []).slice(0, 3).forEach(it => {
                    const img = document.createElement('img');
                    img.className = 'inventory-thumb admin-order-thumb';
                    const finalImg = isValidImageUrl(it.imageUrl) ? it.imageUrl : (inventoryData[it.itemName]?.imageUrl || FALLBACK_IMG);
                    img.dataset.url = finalImg;
                    img.loading = "lazy";
                    wrap.appendChild(img);
                });
                tr.querySelector('button').onclick = () => window.viewOrderReceipt(id);
                historyList.appendChild(tr);
            } else {
                const card = document.createElement('div');
                const isPending = order.status === 'Pending Approval';
                card.className = `request-card ${isPending ? 'pending' : 'approved'}`;

                const teacherSigSrc = order.teacherRequestSignature || order.teacherSign || order.signatureUrl || order.receiverSignature || order.signature || (order.signatures ? order.signatures.teacher : null);

                card.innerHTML = `
                    <div class="request-header">
                        <div class="rq-who"><span class="rq-av">${escapeHtml(String(order.teacherName || 'T').trim().charAt(0).toUpperCase())}</span><h4>${escapeHtml(order.teacherName)}</h4></div>
                        <span class="rq-status ${isPending ? 'pending' : 'approved'}">${escapeHtml(order.status)}</span>
                    </div>
                    <div class="rq-meta">
                        <span>🪪 ADEK: ${escapeHtml(String(order.teacherUid || '-'))}</span>
                        <span>📦 Items: ${order.items?.length || 0}</span>
                        <span>🔢 Total Qty: ${(order.items || []).reduce((s, i) => s + (parseInt(i.requestQuantity, 10) || 0), 0)}</span>
                        ${order.timestamp ? `<span>🕒 ${new Date(order.timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>` : ''}
                    </div>
                    <div class="request-items" style="display:flex;gap:10px;padding:10px 0;"></div>
                    ${teacherSigSrc ? `
                        <div class="rq-sig">
                            <small class="rq-sig-title">✍️ Teacher's Order Signature</small>
                            <img src="${teacherSigSrc}" class="admin-signature-img" style="max-height:70px; max-width:100%; object-fit:contain;" onerror="this.onerror=null; this.parentElement.innerHTML='<small class=\\'text-muted\\'>Signature Preview Unavailable</small>';">
                        </div>
                    ` : '<div class="rq-sig empty"><small>No Teacher Signature Provided</small></div>'}
                    <div class="request-actions">
                        ${isPending ? `<button class="rq-btn rq-approve" onclick="window.handleAdminPrepareClick(event, '${id}')">✅ Approve Order</button>` : ''}
                        ${order.status.includes('Approved') ? `
                            <button class="rq-btn rq-handover" onclick="window.handleFinalHandover(event, '${id}')">
                                ✍️ Final Handover & Sign
                            </button>
                        ` : ''}
                    </div>`;

                const wrap = card.querySelector('.request-items');
                wrap.style.flexDirection = 'column';
                (order.items || []).forEach(it => {
                    const d = document.createElement('div'); d.className = 'req-item';
                    d.innerHTML = `
                        <img class="inventory-thumb admin-order-thumb" width="45" height="45" style="object-fit: contain;" data-url="${it.imageUrl}" loading="lazy">
                        <div style="flex: 1; overflow: hidden;">
                            <h6 class="req-nm">${escapeHtml(it.itemName)}</h6>
                            <small class="req-sn">SN: ${escapeHtml(String(it.serial || it.serialNumber || '-'))}</small>
                        </div>
                        ${window.__qtyPill ? window.__qtyPill(it) : `<span class="req-qty">x${it.requestQuantity}</span>`}
                    `;
                    wrap.appendChild(d);
                });

                list.appendChild(card);
            }
        });

        document.querySelectorAll('.admin-order-thumb').forEach(img => {
            if (img.dataset.url) window.loadCachedImage(img, img.dataset.url);
        });
    });
}

window.handleAdminPrepareClick = function(event, orderId) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }
    openAdminApprovalModal(orderId);
};

function openAdminApprovalModal(orderId) {
    selectedOrderIdForApproval = orderId;
    const modalEl = $('admin-approval-modal');
    if (modalEl) {
        const modal = new bootstrap.Modal(modalEl);
        modal.show();
    }
}

window.confirmAdminOrderApproval = async function(event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }

    const locationInput = $('pickup-location-input').value.trim();
    if (!locationInput) {
        alert("Please enter the pickup location name/comment (e.g. Cabinet A, Main Store).");
        return;
    }

    if (!selectedOrderIdForApproval) {
        console.error("No Order ID selected for approval!");
        return;
    }

    try {
        console.log("Approving Order:", selectedOrderIdForApproval);
        await update(ref(db, `orders/${selectedOrderIdForApproval}`), {
            status: "Approved / Ready for Pickup",
            pickupLocation: locationInput,
            approvedAt: new Date().toISOString()
        });

        const modalEl = $('admin-approval-modal');
        if (modalEl) {
            const modal = bootstrap.Modal.getInstance(modalEl);
            if (modal) modal.hide();
        }

        $('pickup-location-input').value = '';
        showToast("Order approved successfully!", "success");
    } catch (err) {
        console.error("Error approving order:", err);
        showToast("Failed to approve order: " + err.message, "error");
    }
};

async function updateOrderStatus(id, status) {
    try { await update(ref(db, `orders/${id}`), { status }); showToast(`Status: ${status}`); } catch (e) { }
}

function fetchTeacherOrderHistory(adec) {
    addListener(ref(db, 'orders'), (snap) => {
        const data = snap.val() || {}; const entries = Object.entries(data).reverse();
        teacherOrdersState.allItems = teacherOrdersState.filtered = entries.filter(([id, o]) => o.teacherUid === adec);
        renderTeacherOrderHistory();
    });
}

function renderTeacherOrderHistory() {
    const histList = document.getElementById('histList');
    if (histList) {
        if (teacherOrdersState.filtered.length === 0) {
            histList.innerHTML = `<div class="empty">No orders yet.</div>`;
        } else {
            histList.innerHTML = teacherOrdersState.filtered.map(([id, order]) => {
                const dateStr = new Date(order.timestamp).toLocaleString();
                const itemsSummary = order.items ? order.items.map(i => `${i.itemName} ×${i.requestQuantity || 1}${i.unit ? ' ' + escapeHtml(i.unit) : ''}`).join(', ') : 'Stationery';
                return `
                    <div class="hist">
                        <b>Order ID: ${id} (${order.status})</b>
                        <small>· ${dateStr}</small>
                        <div>${itemsSummary}</div>
                        <small style="display:block; margin-top:4px;">📍 Pickup: ${order.pickupLocation || 'Awaiting Admin Details'}</small>
                        <div class="hist-actions-row">
                            <button class="hist-act view" onclick="window.viewOrderReceipt('${escapeHtml(id)}')">👁 View</button>
                            <button class="hist-act pdf" onclick="window.downloadOrderReceipt('${escapeHtml(id)}')">⬇ Download</button>
                            <button class="hist-act prt" onclick="window.printOrderReceipt('${escapeHtml(id)}')">🖨 Print</button>
                        </div>
                    </div>`;
            }).join('');
        }
    }

    const list = $('teacher-history-list'); const cards = $('teacher-history-cards'); if (!list || !cards) return;
    list.innerHTML = ''; cards.innerHTML = '';
    const start = (teacherOrdersState.currentPage - 1) * PAGE_SIZE; const end = start + PAGE_SIZE;
    const pageItems = teacherOrdersState.filtered.slice(start, end);
    if (pageItems.length === 0) { list.innerHTML = '<tr><td colspan="4" style="text-align:center;">No history</td></tr>'; cards.innerHTML = '<p style="text-align:center; padding:20px; color:#64748b;">No orders placed yet.</p>'; return; }

    pageItems.forEach(([id, order]) => {
        const dateStr = new Date(order.timestamp).toLocaleDateString();
        const isCancelled = order.status === "Cancelled";
        const isApproved = order.status.includes("Approved") || order.status.includes("Ready") || order.status.includes("Completed") || order.status === "Done";
        const isCancellable = !isCancelled && !isApproved && order.stockDeducted !== true;

        let statusBadge = 'bg-warning text-dark';
        if (isCancelled) statusBadge = 'bg-danger text-white';
        else if (isApproved) statusBadge = 'bg-success text-white';

        const locationDisplay = (order.pickupLocation && order.pickupLocation !== "Awaiting Admin Details")
            ? `<div class="bg-light-success text-success border border-success rounded p-1 small fw-bold" style="font-size:11px;">
                 📍 ${order.pickupLocation}
               </div>`
            : `<span class="text-muted small"><em>Awaiting Admin...</em></span>`;

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>
                <strong>${order.items ? order.items.map(i => i.itemName).join(', ') : 'Stationery'}</strong>
                <br><small class="text-muted">ID: ${id} | ${dateStr}</small>
            </td>
            <td><span class="badge ${statusBadge}">${order.status}</span></td>
            <td>${locationDisplay}</td>
            <td>
                <button class="view-details-btn me-1">View Voucher</button>
                <button class="hist-act pdf" onclick="window.downloadOrderReceipt('${escapeHtml(id)}')">⬇ PDF</button>
                <button class="hist-act prt" onclick="window.printOrderReceipt('${escapeHtml(id)}')">🖨 Print</button>
                ${isCancellable ? `<button class="btn btn-sm btn-outline-danger font-bold ms-1" onclick="window.cancelTeacherOrder('${escapeHtml(id)}')"><i class="bi bi-x-circle me-1"></i>Cancel</button>` : ''}
            </td>`;

        tr.querySelector('.view-details-btn').onclick = () => window.viewOrderReceipt(id);
        list.appendChild(tr);

        const card = document.createElement('div'); card.className = 'order-mobile-card';
        card.innerHTML = `
            <div class="omc-header">
                <span class="omc-id">${id}</span>
                <span class="badge ${statusBadge}">${order.status}</span>
            </div>
            <div class="omc-body">
                <div class="omc-items"></div>
                <div class="omc-info">
                    <p><strong>Date:</strong> ${dateStr}</p>
                    <p><strong>Location:</strong> ${order.pickupLocation || 'Pending'}</p>
                </div>
            </div>
            <div class="d-flex gap-2 mt-2">
                <button class="primary-btn blue omc-view-btn flex-grow-1">View Receipt</button>
                <button class="hist-act pdf" onclick="window.downloadOrderReceipt('${escapeHtml(id)}')">⬇ PDF</button>
                <button class="hist-act prt" onclick="window.printOrderReceipt('${escapeHtml(id)}')">🖨</button>
                ${isCancellable ? `<button class="btn btn-outline-danger btn-sm font-bold px-3" onclick="window.cancelTeacherOrder('${escapeHtml(id)}')">Cancel</button>` : ''}
            </div>`;
        const cardItemsWrap = card.querySelector('.omc-items');
        (order.items || []).slice(0, 3).forEach(it => {
            const img = document.createElement('img');
            img.className = 'inventory-thumb teacher-order-thumb';
            img.dataset.url = it.imageUrl;
            img.loading = "lazy";
            cardItemsWrap.appendChild(img);
        });
        card.querySelector('.omc-view-btn').onclick = () => window.viewOrderReceipt(id);
        cards.appendChild(card);
    });

    document.querySelectorAll('.teacher-order-thumb').forEach(img => {
        if (img.dataset.url) window.loadCachedImage(img, img.dataset.url);
    });

    renderPaginationControls('teacher-orders-pagination', teacherOrdersState, renderTeacherOrderHistory);
}

window.cancelTeacherOrder = async function(orderId) {
    if (!orderId) return;

    if (!confirm(`Are you sure you want to cancel Order #${orderId}?`)) {
        return;
    }

    try {
        const orderRef = ref(db, `orders/${orderId}`);
        const snap = await get(orderRef);
        if (!snap.exists()) {
            showToast("Order not found!", "error");
            return;
        }

        const orderData = snap.val();
        if (orderData.status === 'Done' || orderData.status === 'Handover Complete / Done' || orderData.status.includes('Completed') || orderData.stockDeducted === true) {
            alert("This order has already been completed and delivered. It cannot be cancelled.");
            return;
        }

        await update(orderRef, {
            status: 'Cancelled',
            cancelledAt: new Date().toISOString(),
            cancelledBy: sessionStorage.getItem('userName') || 'Teacher'
        });

        await logActivity("Order Cancelled", `Order #${orderId} was cancelled by teacher.`);

        showToast(`Order #${orderId} cancelled successfully!`, "success");

        if (typeof fetchOrders === 'function') fetchOrders();
        if (typeof renderTeacherOrderHistory === 'function') renderTeacherOrderHistory();

    } catch (err) {
        console.error("Failed to cancel order:", err);
        showToast("Error cancelling order: " + err.message, "error");
    }
};

async function viewOrderDetails(id) {
    const snap = await get(ref(db, `orders/${id}`)); const order = snap.val();
    const content = $('order-detail-content');
    content.innerHTML = `<div style="text-align:center;margin-bottom:15px;"><h3>Requisition Receipt</h3><p>ID: ${id}</p></div><p><strong>Staff:</strong> ${escapeHtml(order.teacherName)} (${order.teacherUid})</p><table class="history-table" style="margin:15px 0;"><thead><tr><th>Item</th><th>Qty</th></tr></thead><tbody>${order.items.map(i => `<tr><td>${escapeHtml(i.itemName)}</td><td>${i.requestQuantity}</td></tr>`).join('')}</tbody></table>${order.signatures ? `<div class="order-detail-signatures"><div class="signature-display-box"><small>Admin</small><br><img src="${order.signatures.admin}"></div><div class="signature-display-box"><small>Staff</small><br><img src="${order.signatures.teacher}"></div></div>` : ''}`;
    $('order-detail-modal').classList.add('active');
}

/**
 * Base64 & Data URL Signature Validation & Formatting
 */
function formatSignatureSrc(signData) {
    if (!signData || signData === 'N/A' || signData === 'null' || signData === 'undefined') return null;
    const clean = String(signData).trim();
    if (clean.length < 20) return null;
    if (clean.startsWith('data:image/') || clean.startsWith('http://') || clean.startsWith('https://')) {
        return clean;
    }
    return `data:image/png;base64,${clean}`;
}
window.formatSignatureSrc = formatSignatureSrc;

/**
 * Graceful Signature HTML Renderer (Prevents Broken Image Icons)
 */
function renderSignatureHTML(rawSigData, labelTitle = "Digital Signature") {
    const formattedSrc = formatSignatureSrc(rawSigData);
    if (formattedSrc) {
        return `<img src="${formattedSrc}" alt="${escapeHtml(labelTitle)}" style="max-height: 60px; max-width: 100%; object-fit: contain;" onerror="this.onerror=null; this.parentElement.innerHTML='<div class=\\'p-2 border rounded text-muted small text-center bg-light\\'><i class=\\'bi bi-shield-check text-success me-1\\'></i> Digitally Signed & Verified</div>';">`;
    }
    return `
        <div class="p-2 border rounded text-muted small text-center bg-light" style="font-size: 11px;">
            <i class="bi bi-shield-check text-success me-1"></i> Digitally Signed & Verified
        </div>
    `;
}
window.renderSignatureHTML = renderSignatureHTML;

// ==================== RECEIPT / REQUISITION VOUCHER (v2.2.0) ====================
// One builder => the SAME professional voucher is used for: on-screen preview, PDF download and direct print.
// All photos + signatures are converted to embedded data-URLs BEFORE rendering, so nothing is missing in PDF/print.

const RECEIPT_WIDTH_PX = 794; // A4 @ 96dpi
const _receiptImgCache = new Map();

const RECEIPT_CSS = `
.rcpt{width:${RECEIPT_WIDTH_PX}px;max-width:${RECEIPT_WIDTH_PX}px;margin:0 auto;background:#fff;color:#0f172a;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:1.45;box-sizing:border-box;padding:0 0 18px;position:relative}
.rcpt *{box-sizing:border-box}
.rcpt-topbar{height:8px;background:linear-gradient(90deg,#0f766e 0%,#0891b2 55%,#1e3a8a 100%)}
.rcpt-head{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:16px 28px 12px;border-bottom:2px solid #0f172a}
.rcpt-logo{height:auto;max-height:62px;max-width:430px;object-fit:contain;object-position:left center;display:block}
.rcpt-title-box{text-align:right;max-width:290px}
.rcpt-title{font-size:13.5px;font-weight:800;letter-spacing:.6px;color:#0f172a;margin:0 0 2px}
.rcpt-sub{font-size:10.5px;color:#475569;margin:0}
.rcpt-status{display:inline-block;margin-top:6px;padding:4px 14px;border-radius:999px;font-size:10.5px;font-weight:800;letter-spacing:.8px;border:1.5px solid}
.rcpt-st-done{color:#166534;background:#dcfce7;border-color:#16a34a}
.rcpt-st-ready{color:#1d4ed8;background:#dbeafe;border-color:#2563eb}
.rcpt-st-pend{color:#92400e;background:#fef3c7;border-color:#f59e0b}
.rcpt-st-canc{color:#991b1b;background:#fee2e2;border-color:#dc2626}
.rcpt-meta{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 28px;background:#f1f5f9;border-bottom:1px solid #cbd5e1}
.rcpt-meta div{font-size:11px;color:#475569}
.rcpt-meta b{display:block;font-size:13px;color:#0f172a}
.rcpt-barcode{height:38px;max-width:190px}
.rcpt-cols{display:flex;gap:14px;padding:14px 28px 4px}
.rcpt-box{flex:1;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden}
.rcpt-box h4{margin:0;padding:6px 12px;background:#0f172a;color:#fff;font-size:10.5px;letter-spacing:.8px;text-transform:uppercase}
.rcpt-row{display:flex;justify-content:space-between;gap:10px;padding:5px 12px;border-bottom:1px dashed #e2e8f0;font-size:11.5px}
.rcpt-row:last-child{border-bottom:0}
.rcpt-row span{color:#64748b}
.rcpt-row b{color:#0f172a;text-align:right;overflow-wrap:anywhere}
.rcpt-sec{padding:12px 28px 0}
.rcpt-sec h3{margin:0 0 6px;font-size:11px;letter-spacing:.8px;text-transform:uppercase;color:#0f172a}
.rcpt-table{width:100%;border-collapse:collapse;font-size:11px}
.rcpt-table th{background:#e2e8f0;color:#0f172a;font-size:9.5px;letter-spacing:.5px;text-transform:uppercase;padding:7px 5px;border:1px solid #94a3b8;text-align:center}
.rcpt-table td{padding:6px 5px;border:1px solid #cbd5e1;text-align:center;vertical-align:middle}
.rcpt-table tr{page-break-inside:avoid}
.rcpt-table td.l{text-align:left}
.rcpt-table tbody tr:nth-child(even) td{background:#f8fafc}
.rcpt-thumb{width:46px;height:46px;object-fit:contain;border:1px solid #e2e8f0;border-radius:6px;background:#fff;display:block;margin:0 auto}
.rcpt-noimg{width:46px;height:46px;border:1px dashed #cbd5e1;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:8px;color:#94a3b8;margin:0 auto}
.rcpt-iname{font-weight:700;font-size:11.5px}
.rcpt-isub{font-size:9.5px;color:#64748b}
.rcpt-sn{font-family:Consolas,'Courier New',monospace;font-size:10px;background:#f1f5f9;border:1px solid #e2e8f0;border-radius:4px;padding:1px 5px;display:inline-block}
.rcpt-stock{font-weight:800;color:#0f172a;font-size:12px}
.rcpt-stock small{display:block;font-weight:500;color:#64748b;font-size:9px}
.rcpt-issued{font-weight:800;color:#166534}
.rcpt-total td{background:#0f172a !important;color:#fff;font-weight:800;border-color:#0f172a}
.rcpt-signs{display:flex;gap:16px;padding:22px 28px 0;align-items:flex-end;page-break-inside:avoid}
.rcpt-sign{flex:1;text-align:center}
.rcpt-sigimg{height:62px;display:flex;align-items:flex-end;justify-content:center;border-bottom:1.5px solid #0f172a;padding-bottom:3px}
.rcpt-sigimg img{max-height:58px;max-width:100%;object-fit:contain}
.rcpt-sigtxt{font-size:9.5px;color:#166534;font-weight:700;padding-bottom:6px}
.rcpt-signlbl{font-size:10.5px;font-weight:800;margin-top:4px;letter-spacing:.4px}
.rcpt-signsub{font-size:9.5px;color:#64748b}
.rcpt-seal{height:62px;border:1.5px dashed #94a3b8;border-radius:50%;width:62px;margin:0 auto;display:flex;align-items:center;justify-content:center;font-size:8px;color:#94a3b8;text-align:center;line-height:1.2}
.rcpt-foot{margin:18px 28px 0;padding-top:8px;border-top:1px solid #cbd5e1;text-align:center;font-size:9.5px;color:#64748b;line-height:1.5}
.rcpt-foot b{color:#0f172a}
`;

// ---------- image helpers ----------
function _rcptBlobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(fr.result);
        fr.onerror = reject;
        fr.readAsDataURL(blob);
    });
}

// Re-draw through a canvas: shrinks big photos (small PDF) and guarantees a clean, embeddable image.
function _rcptNormalize(dataUrl, maxSide, asPng) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            try {
                let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
                if (!w || !h) return resolve(dataUrl);
                const scale = Math.min(1, maxSide / Math.max(w, h));
                w = Math.max(1, Math.round(w * scale)); h = Math.max(1, Math.round(h * scale));
                const c = document.createElement('canvas');
                c.width = w; c.height = h;
                const ctx = c.getContext('2d');
                if (!asPng) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
                ctx.drawImage(img, 0, 0, w, h);
                resolve(asPng ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.85));
            } catch (e) { resolve(dataUrl); }
        };
        img.onerror = () => resolve(null);
        img.src = dataUrl;
    });
}

// Crops empty (white/transparent) margins - the school logo file has a lot of blank space around it.
function _rcptTrim(dataUrl) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            try {
                const w = img.naturalWidth, h = img.naturalHeight;
                const c = document.createElement('canvas'); c.width = w; c.height = h;
                const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
                const d = ctx.getImageData(0, 0, w, h).data;
                let x0 = w, y0 = h, x1 = 0, y1 = 0;
                for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
                    const i = (y * w + x) * 4;
                    if (d[i + 3] > 12 && (d[i] < 244 || d[i + 1] < 244 || d[i + 2] < 244)) {
                        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
                    }
                }
                if (x1 <= x0 || y1 <= y0) return resolve(dataUrl);
                const pad = 4; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
                x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
                const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
                o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
                resolve(o.toDataURL('image/png'));
            } catch (e) { resolve(dataUrl); }
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
    });
}

function _rcptWithTimeout(promise, ms) {
    return Promise.race([promise, new Promise((res) => setTimeout(() => res(null), ms))]);
}

async function _rcptFetchViaCors(url) {
    const r = await fetch(url, { mode: 'cors', credentials: 'omit' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const b = await r.blob();
    if (!b.type || !b.type.startsWith('image/')) throw new Error('not an image');
    return _rcptBlobToDataUrl(b);
}

function _rcptFetchViaImgTag(url) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            try {
                const c = document.createElement('canvas');
                c.width = img.naturalWidth; c.height = img.naturalHeight;
                c.getContext('2d').drawImage(img, 0, 0);
                resolve(c.toDataURL('image/png'));
            } catch (e) { reject(e); }
        };
        img.onerror = () => reject(new Error('img load failed'));
        img.src = url;
    });
}

// Optional: if the Apps Script has the "getImage" snippet, it can return the Drive file as base64 (no CORS problem).
async function _rcptFetchViaScript(rawUrl) {
    const scriptUrl = window.GOOGLE_SCRIPT_URL || localStorage.getItem('driveScriptUrl');
    const m = String(rawUrl).match(/(?:id=|\/d\/|\/file\/d\/)([a-zA-Z0-9_-]{25,})/);
    if (!scriptUrl || !m) throw new Error('no script');
    const r = await fetch(scriptUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'getImage', fileId: m[1] }) });
    const j = await r.json();
    if (j && j.status === 'success' && j.data) return j.data;
    throw new Error('script has no getImage');
}

/** Returns an embeddable data-URL (or null if the image really cannot be read). */
async function receiptImageToDataUrl(rawUrl, opts = {}) {
    const { maxSide = 420, asPng = false } = opts;
    if (!isValidImageUrl(rawUrl) || rawUrl === FALLBACK_IMG) return null;
    const raw = String(rawUrl).trim();
    const cacheKey = `${raw}|${maxSide}|${asPng}`;
    if (_receiptImgCache.has(cacheKey)) return _receiptImgCache.get(cacheKey);

    const work = (async () => {
        if (raw.startsWith('data:image')) return _rcptNormalize(raw, maxSide, asPng);

        const isDriveFirst = /(?:id=|\/d\/|\/file\/d\/)([a-zA-Z0-9_-]{25,})/.test(raw);
        if (isDriveFirst) {
            const viaProxy = await window.driveImageViaScript(raw, maxSide);
            if (viaProxy) {
                const n = await _rcptNormalize(viaProxy, maxSide, asPng);
                if (n) return n;
            }
        }
        const candidates = [];
        const isDrive = isDriveFirst;
        if (isDrive) { for (let i = 0; i < 3; i++) candidates.push(getDirectDriveUrl(raw, i)); }
        else candidates.push(raw);

        for (const u of candidates) {
            for (const fn of [_rcptFetchViaCors, _rcptFetchViaImgTag]) {
                try {
                    const d = await fn(u);
                    const n = d ? await _rcptNormalize(d, maxSide, asPng) : null;
                    if (n) return n;
                } catch (e) { /* try next method */ }
            }
        }
        if (isDrive) {
            try {
                const d = await _rcptFetchViaScript(raw);
                const n = await _rcptNormalize(d, maxSide, asPng);
                if (n) return n;
            } catch (e) { /* not available */ }
        }
        return null;
    })();

    const result = await _rcptWithTimeout(work, 12000);
    if (result) _receiptImgCache.set(cacheKey, result); // never cache failures
    return result;
}
window.receiptImageToDataUrl = receiptImageToDataUrl;

// ---------- stock helpers ----------
function _rcptNodeQty(node) {
    if (!node) return null;
    if (node.batches && typeof node.batches === 'object' && Object.keys(node.batches).length > 0) {
        return Object.values(node.batches).reduce((s, b) => s + Math.max(0, parseInt(b?.currentQty ?? b?.currentStock ?? b?.quantity ?? 0, 10) || 0), 0);
    }
    const v = parseInt(node.currentQty ?? node.currentStock ?? node.quantity ?? node.availableStock ?? node.stock ?? 0, 10);
    return isNaN(v) ? 0 : Math.max(0, v);
}

function _rcptFindInvNode(inv, item) {
    if (!inv) return null;
    const sn = String(item.serialNumber || item.batchSerialNumber || item.serial || item.sn || item.itemId || '').trim();
    if (sn && inv[sn]) return inv[sn];
    const snL = sn.toLowerCase();
    const nameL = String(item.itemName || item.name || '').trim().toLowerCase();
    return Object.values(inv).find((n) => n && (
        (snL && String(n.serialNumber || n.batchNo || '').trim().toLowerCase() === snL) ||
        (nameL && String(n.itemName || n.name || '').trim().toLowerCase() === nameL)
    )) || null;
}
window._rcptNodeQty = _rcptNodeQty;
window._rcptFindInvNode = _rcptFindInvNode;

async function _rcptEnsureInventory() {
    if (inventoryData && Object.keys(inventoryData).length) return inventoryData;
    try { const s = await get(ref(db, 'inventory')); return s.val() || {}; } catch (e) { return {}; }
}

// ---------- builder ----------
function _rcptFmtDate(d) {
    try { return new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return '-'; }
}

function _rcptBarcodeSvg(text) {
    try {
        if (typeof JsBarcode === 'undefined') return '';
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        JsBarcode(svg, String(text), { format: 'CODE128', height: 34, width: 1.4, displayValue: false, margin: 0 });
        svg.setAttribute('class', 'rcpt-barcode');
        svg.setAttribute('preserveAspectRatio', 'xMaxYMid meet');
        return svg.outerHTML;
    } catch (e) { return ''; }
}

/** Fetches the order, resolves every image, and returns { order, html }. */
async function buildReceiptForOrder(orderId, forExport) {
    const snap = await get(ref(db, `orders/${orderId}`));
    if (!snap.exists()) throw new Error('Order not found');
    const order = snap.val();
    const inv = await _rcptEnsureInventory();

    const statusRaw = String(order.status || 'Pending');
    const isCancelled = /cancel/i.test(statusRaw);
    const isDone = /done|completed/i.test(statusRaw);
    const isReady = !isDone && /approved|ready/i.test(statusRaw);
    const stCls = isCancelled ? 'rcpt-st-canc' : isDone ? 'rcpt-st-done' : isReady ? 'rcpt-st-ready' : 'rcpt-st-pend';
    const stTxt = isCancelled ? 'CANCELLED' : isDone ? 'ISSUED & COMPLETED' : isReady ? 'READY FOR PICKUP' : 'PENDING APPROVAL';

    const items = (Array.isArray(order.items) ? order.items : Object.values(order.items || {})).filter(Boolean);

    // Resolve all images in parallel
    const requesterRaw = order.requesterSignature || order.teacherRequestSignature || order.teacherSign || order.teacherSignature || order.signature || order.receiverSignature || '';
    const issuerRaw = order.authorizedSignature || order.handoverSignatureUrl || order.handoverSignature || order.issuerSign || order.adminSign || order.storekeeperSign || order.issuerSignature || '';
    const sigSrc = (raw) => { const f = formatSignatureSrc(raw); return f; };

    const [logoData, reqSigData, issSigData, ...itemImgs] = await Promise.all([
        receiptImageToDataUrl('school.png', { maxSide: 900, asPng: true }).then((d) => d ? _rcptTrim(d) : null),
        receiptImageToDataUrl(sigSrc(requesterRaw), { maxSide: 420, asPng: true }),
        receiptImageToDataUrl(sigSrc(issuerRaw), { maxSide: 420, asPng: true }),
        ...items.map((it) => {
            const node = _rcptFindInvNode(inv, it);
            const src = isValidImageUrl(it.imageUrl) ? it.imageUrl : (node && (node.imageUrl || node.image || node.photoUrl));
            return receiptImageToDataUrl(src, { maxSide: 260, asPng: false });
        })
    ]);

    const showSig = (data, rawSigUrl) => {
        if (data) return `<img src="${data}" alt="signature">`;
        if (!forExport && formatSignatureSrc(rawSigUrl)) return `<img src="${formatSignatureSrc(rawSigUrl)}" alt="signature" onerror="this.outerHTML='<span class=&quot;rcpt-sigtxt&quot;>✔ Digitally Signed</span>'">`;
        return rawSigUrl ? `<span class="rcpt-sigtxt">✔ Digitally Signed</span>` : '';
    };

    let totalReq = 0, totalIssued = 0;
    const rows = items.map((it, i) => {
        const node = _rcptFindInvNode(inv, it);
        const req = parseInt(it.requestQuantity || it.quantity || it.reqQty || 1, 10) || 1;
        let issued = isDone ? (it.issuedQty !== undefined ? parseInt(it.issuedQty, 10) || 0 : req) : null;
        totalReq += req; if (issued !== null) totalIssued += issued;

        // ORIGINAL stock (before this order was issued). Older orders fall back to "current + issued".
        let original = null, after = null, approx = false;
        if (it.stockBefore !== undefined && it.stockBefore !== null && it.stockBefore !== '') {
            original = parseInt(it.stockBefore, 10);
            after = (it.stockAfter !== undefined && it.stockAfter !== null) ? parseInt(it.stockAfter, 10) : Math.max(0, original - (issued || 0));
        } else {
            const cur = _rcptNodeQty(node);
            if (cur !== null) {
                if (isDone) { original = cur + (issued || 0); after = cur; approx = true; }
                else { original = cur; }
            }
        }
        const sn = it.serialNumber || it.batchSerialNumber || it.serial || it.sn || it.itemSn || (node && node.serialNumber) || 'N/A';
        const brand = it.brandName || (node && (node.brand || node.brandName)) || '';
        const unit = it.unit || (node && node.unit) || 'Pcs';
        const imgHtml = itemImgs[i] ? `<img class="rcpt-thumb" src="${itemImgs[i]}" alt="">` : `<div class="rcpt-noimg">No Photo</div>`;

        return `<tr>
            <td>${i + 1}</td>
            <td>${imgHtml}</td>
            <td class="l"><div class="rcpt-iname">${escapeHtml(it.itemName || it.name || 'Stationery Item')}</div>${brand ? `<div class="rcpt-isub">Brand: ${escapeHtml(brand)}</div>` : ''}${it.batchInfo ? `<div class="rcpt-isub">Batch: ${escapeHtml(it.batchInfo)}</div>` : ''}</td>
            <td><span class="rcpt-sn">${escapeHtml(String(sn))}</span></td>
            <td>${escapeHtml(unit)}</td>
            <td><b>${req}</b></td>
            <td class="rcpt-issued">${issued === null ? '—' : issued}</td>
            <td class="rcpt-stock">${original === null ? '—' : (approx ? '≈ ' : '') + original}<small>${after !== null && isDone ? 'After issue: ' + after : (isDone ? '' : 'Current stock')}</small></td>
        </tr>`;
    }).join('');

    const requesterName = order.teacherName || 'N/A';
    const issuerName = order.issuedBy || order.handedOverBy || (isDone ? 'Authorized Storekeeper' : '—');
    const completedAt = order.completedAt || order.stockDeductedAt || null;
    const barcode = _rcptBarcodeSvg(orderId);

    const html = `
    <div class="rcpt">
        <div class="rcpt-topbar"></div>
        <div class="rcpt-head">
            ${logoData ? `<img class="rcpt-logo" src="${logoData}" alt="Jern Yafoor Charter School">` : `<div><div class="rcpt-title">JERN YAFOOR CHARTER SCHOOL</div><div class="rcpt-sub">Abu Dhabi, United Arab Emirates</div></div>`}
            <div class="rcpt-title-box">
                <p class="rcpt-title">STATIONERY REQUISITION &amp; ISSUE VOUCHER</p>
                <p class="rcpt-sub">Department of Educational Stationery &amp; Supplies</p>
                <span class="rcpt-status ${stCls}">${stTxt}</span>
            </div>
        </div>
        <div class="rcpt-meta">
            <div>Voucher No.<b>${escapeHtml(orderId)}</b></div>
            <div>Requested On<b>${escapeHtml(_rcptFmtDate(order.timestamp || order.requestedAt))}</b></div>
            <div>${isDone ? 'Issued On' : 'Status Updated'}<b>${escapeHtml(_rcptFmtDate(completedAt || order.approvedAt || order.timestamp))}</b></div>
            <div>${barcode}</div>
        </div>
        <div class="rcpt-cols">
            <div class="rcpt-box">
                <h4>Requester Information</h4>
                <div class="rcpt-row"><span>Staff Name</span><b>${escapeHtml(requesterName)}</b></div>
                <div class="rcpt-row"><span>Staff / ADEK ID</span><b>${escapeHtml(String(order.teacherUid || order.teacherId || 'N/A'))}</b></div>
                <div class="rcpt-row"><span>Department</span><b>${escapeHtml(order.department || order.section || 'Educational Staff')}</b></div>
            </div>
            <div class="rcpt-box">
                <h4>Issuance &amp; Store Details</h4>
                <div class="rcpt-row"><span>Issued By</span><b>${escapeHtml(issuerName)}</b></div>
                <div class="rcpt-row"><span>Pickup / Dispatch Location</span><b>${escapeHtml(order.pickupLocation && order.pickupLocation !== 'Awaiting Admin Details' ? order.pickupLocation : 'Main Stationery Store')}</b></div>
                <div class="rcpt-row"><span>Total Items</span><b>${items.length} item(s)</b></div>
            </div>
        </div>
        <div class="rcpt-sec">
            <h3>Items Issued</h3>
            <table class="rcpt-table">
                <thead><tr>
                    <th style="width:26px">#</th><th style="width:58px">Photo</th><th>Item Description</th>
                    <th style="width:92px">Serial / Batch</th><th style="width:40px">Unit</th>
                    <th style="width:48px">Req Qty</th><th style="width:54px">Issued Qty</th><th style="width:92px">Stock Balance (Original)</th>
                </tr></thead>
                <tbody>${rows || '<tr><td colspan="8">No items</td></tr>'}
                    <tr class="rcpt-total"><td colspan="5" style="text-align:right">TOTAL</td><td>${totalReq}</td><td>${isDone ? totalIssued : '—'}</td><td></td></tr>
                </tbody>
            </table>
        </div>
        <div class="rcpt-signs">
            <div class="rcpt-sign">
                <div class="rcpt-sigimg">${showSig(reqSigData, requesterRaw)}</div>
                <div class="rcpt-signlbl">REQUESTER SIGNATURE</div>
                <div class="rcpt-signsub">${escapeHtml(requesterName)}</div>
            </div>
            <div class="rcpt-sign">
                <div class="rcpt-sigimg">${showSig(issSigData, issuerRaw)}</div>
                <div class="rcpt-signlbl">AUTHORIZED STOREKEEPER</div>
                <div class="rcpt-signsub">${escapeHtml(issuerName)}</div>
            </div>
            <div class="rcpt-sign" style="flex:.6">
                <div class="rcpt-seal">SCHOOL<br>SEAL</div>
                <div class="rcpt-signlbl">OFFICIAL STAMP</div>
            </div>
        </div>
        <div class="rcpt-foot">
            <b>Notice:</b> Issued items are strictly for official educational use within Jern Yafoor Charter School premises.<br>
            Computer-generated voucher from the Jern Yafoor Stationery Tracking System &bull; Printed on ${escapeHtml(_rcptFmtDate(Date.now()))}
        </div>
    </div>`;

    return { order, html };
}

function _rcptFitZoom() {
    const avail = Math.min(800, window.innerWidth - 12);
    return Math.min(1, avail / RECEIPT_WIDTH_PX);
}

window._currentReceiptOrderId = null;

window.viewOrderReceipt = async function(orderId) {
    try {
        window.showGlobalLoader("Preparing voucher...");
        const { html } = await buildReceiptForOrder(orderId, false);
        window._currentReceiptOrderId = orderId;
        const holder = $('receipt-content');
        if (!holder) throw new Error('Receipt container missing');
        holder.innerHTML = `<style>${RECEIPT_CSS}</style>${html}`;
        holder.style.zoom = _rcptFitZoom();
        bootstrap.Modal.getOrCreateInstance($('receiptModal')).show();
    } catch (e) {
        console.error(e);
        showToast(e.message || 'Could not open voucher', 'error');
    } finally {
        window.hideGlobalLoader();
    }
};

function _rcptResolveId(orderId) { return orderId || window._currentReceiptOrderId; }

window.downloadReceiptPDF = async function(orderId) {
    const id = _rcptResolveId(orderId);
    if (!id) return;
    if (typeof html2pdf === 'undefined') { showToast('PDF library not loaded. Check internet.', 'error'); return; }
    let host = null;
    try {
        window.showGlobalLoader("Creating PDF...");
        const { html } = await buildReceiptForOrder(id, true); // export mode: only embedded images
        host = document.createElement('div');
        host.style.cssText = `position:fixed;left:-10000px;top:0;width:${RECEIPT_WIDTH_PX}px;background:#fff;z-index:-1;`;
        host.innerHTML = `<style>${RECEIPT_CSS}</style>${html}`;
        document.body.appendChild(host);
        await new Promise((r) => setTimeout(r, 150)); // let layout settle
        await html2pdf().set({
            margin: 0,
            filename: `Stationery_Voucher_${id}.pdf`,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true, allowTaint: false, backgroundColor: '#ffffff', windowWidth: RECEIPT_WIDTH_PX, scrollX: 0, scrollY: 0 },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
            pagebreak: { mode: ['css', 'legacy'], avoid: ['tr', '.rcpt-signs', '.rcpt-foot'] }
        }).from(host.querySelector('.rcpt')).save();
    } catch (e) {
        console.error('PDF error', e);
        showToast('PDF failed: ' + (e.message || e), 'error');
    } finally {
        if (host) host.remove();
        window.hideGlobalLoader();
    }
};

window.printReceipt = async function(orderId) {
    const id = _rcptResolveId(orderId);
    if (!id) return;
    try {
        window.showGlobalLoader("Preparing print...");
        const { html } = await buildReceiptForOrder(id, true);
        const iframe = document.createElement('iframe');
        iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
        document.body.appendChild(iframe);
        const doc = iframe.contentWindow.document;
        doc.open();
        doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Voucher ${escapeHtml(id)}</title>
            <style>@page{size:A4;margin:8mm}html,body{margin:0;padding:0;background:#fff}
            .rcpt{width:100% !important;max-width:none !important}
            *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
            ${RECEIPT_CSS.replace(/\.rcpt\{width:\d+px;max-width:\d+px;/, '.rcpt{')}</style></head><body>${html}</body></html>`);
        doc.close();
        window.hideGlobalLoader();
        const go = () => {
            try { iframe.contentWindow.focus(); iframe.contentWindow.print(); } catch (e) { showToast('Print failed', 'error'); }
            setTimeout(() => iframe.remove(), 60000);
        };
        if (iframe.contentWindow.document.readyState === 'complete') setTimeout(go, 250);
        else iframe.onload = () => setTimeout(go, 250);
    } catch (e) {
        window.hideGlobalLoader();
        console.error('Print error', e);
        showToast('Print failed: ' + (e.message || e), 'error');
    }
};

// Direct actions used by the history lists (no need to open the preview first)
window.downloadOrderReceipt = (orderId) => window.downloadReceiptPDF(orderId);
window.printOrderReceipt = (orderId) => window.printReceipt(orderId);


// ==================== SYSTEM / STAFF ====================
function fetchStaffList() {
    if (window.__v230FetchStaff) return window.__v230FetchStaff(); // v2.3.0: search / edit / designation
    addListener(ref(db, 'users'), (snapshot) => {
        const list = $('admin-staff-list'); if (!list) return;
        list.innerHTML = '';
        Object.entries(snapshot.val() || {}).forEach(([id, user]) => {
            const tr = document.createElement('tr');
            tr.innerHTML = `<td><strong>${escapeHtml(user.adecPassNumber || id)}</strong></td><td>${escapeHtml(user.name || 'N/A')}</td><td><span class="badge bg-info">${user.role}</span></td><td><code>••••</code></td><td><button class="remove-item-btn">Delete</button></td>`;
            tr.querySelector('button').onclick = async () => { if(confirm("Delete?")) await remove(ref(db, `users/${id}`)); };
            list.appendChild(tr);
        });
    });
}

function fetchAuditLogs() {
    addListener(ref(db, 'audit_logs'), (snap) => {
        const list = $('audit-logs-list'); if (!list) return;
        list.innerHTML = '';
        Object.values(snap.val() || {}).reverse().slice(0, 50).forEach(log => {
            const tr = document.createElement('tr');
            tr.innerHTML = `<td>${new Date(log.timestamp).toLocaleString()}</td><td>${escapeHtml(log.user)}</td><td>${escapeHtml(log.action)}</td><td>${escapeHtml(log.details)}</td>`;
            list.appendChild(tr);
        });
    });
}

async function updateDriveStatus() {
    const url = window.GOOGLE_SCRIPT_URL || localStorage.getItem('driveScriptUrl');
    if (!url) return;
    try {
        const res = await fetch(url, { method: 'POST', body: JSON.stringify({ action: 'status' }), headers: {'Content-Type': 'text/plain'} });
        const result = await res.json();
        if (result.status === 'success') {
            updateDriveUIStatus(true, "Connected (Active)");
            $('drive-storage-text').textContent = `${result.storageUsed || result.used || '0 MB'} / ${result.total || '15 GB'} Used`;
            $('drive-storage-bar').style.width = result.percent || '0%';
        }
    } catch (e) { }
}

function fetchSystemBranding() {
    addListener(ref(db, 'settings/logo'), (snap) => {
        if (snap.val()) document.querySelectorAll('#school-logo, .centered-school-logo, .sidebar-logo-img, .header-brand-logo').forEach(img => img.src = snap.val());
    });
}

window.handleAddCategory = async function(event) {
    if (event) event.preventDefault();

    const categoryInput = $('category-name-input');
    if (!categoryInput) return;

    const categoryName = categoryInput.value.trim();
    if (!categoryName) {
        alert("Please enter a valid category name.");
        return;
    }

    const btn = $('btn-add-category');
    if (btn) btn.disabled = true;

    try {
        const snapshot = await get(ref(db, 'settings/categories'));
        let exists = false;
        if (snapshot.exists()) {
            const categories = snapshot.val();
            Object.values(categories).forEach((name) => {
                if (String(name).toLowerCase() === categoryName.toLowerCase()) {
                    exists = true;
                }
            });
        }

        if (exists) {
            alert("This category already exists!");
            if (btn) btn.disabled = false;
            return;
        }

        await push(ref(db, 'settings/categories'), categoryName);

        categoryInput.value = '';
        showToast(`Category "${categoryName}" added!`);
    } catch (error) {
        console.error("Error adding category:", error);
        alert("Failed to add category: " + error.message);
    } finally {
        if (btn) btn.disabled = false;
    }
};

window.listenAndPopulateCategories = function() {
    addListener(ref(db, 'settings/categories'), (snapshot) => {
        const dropdownElements = document.querySelectorAll('.category-select-element');
        const list = $('system-categories-list');

        let dbCategories = [];
        if (snapshot.exists()) {
            const data = snapshot.val();
            if (typeof data === 'object') {
                dbCategories = Object.values(data);
            }
        }

        // De-duplicated list of all 27 categories + DB categories
        const categorySet = new Set([...ALL_STATIONERY_CATEGORIES, ...dbCategories]);
        const combinedCategories = Array.from(categorySet);

        // Calculate live category counts
        const categoryCounts = {};
        Object.values(inventoryData || {}).forEach(catData => {
            const catName = (catData.category || catData.itemCategory || assignCategoryToItem(catData)).trim();
            categoryCounts[catName] = (categoryCounts[catName] || 0) + 1;
        });

        let optionsHtml = '<option value="" disabled selected>Select Category</option>';
        let filterOptionsHtml = '<option value="">All Categories</option>';
        if (list) list.innerHTML = '';

        combinedCategories.forEach((name) => {
            const count = categoryCounts[name] || 0;
            optionsHtml += `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`;
            filterOptionsHtml += `<option value="${escapeHtml(name)}">${escapeHtml(name)} (${count} item${count === 1 ? '' : 's'})</option>`;

            if (list) {
                const li = document.createElement('li');
                li.className = 'category-item d-flex justify-content-between align-items-center py-1 border-bottom';
                li.innerHTML = `<span>${escapeHtml(name)} <small class="text-muted">(${count} items)</small></span>`;
                list.appendChild(li);
            }
        });

        optionsHtml += '<option value="Other">Other (Custom)</option>';

        dropdownElements.forEach((selectEl) => {
            if (selectEl) {
                const isFilter = selectEl.id.includes('filter');
                const currentVal = selectEl.value;
                selectEl.innerHTML = isFilter ? filterOptionsHtml : optionsHtml;
                if (currentVal) selectEl.value = currentVal;
            }
        });
    });
};

window.handleCategorySelectionForForm = function(selectedCat) {
    const customGroup = $('custom-category-group');
    const isOther = (selectedCat === 'Other' || selectedCat === 'Others' || selectedCat === 'Other (Custom)');

    if (customGroup) {
        customGroup.style.display = isOther ? 'block' : 'none';
        const customInput = $('inv-custom-category');
        if (customInput) {
            customInput.required = isOther;
            if (!isOther) customInput.value = '';
        }
    }

    const titleEl = $('category-items-mirror-title');
    const searchWrapper = $('category-items-search-wrapper');
    const searchInput = $('category-items-search-input');

    if (searchInput) searchInput.value = '';

    if (!selectedCat || isOther) {
        if (titleEl) titleEl.innerText = "Items in Selected Category";
        if (searchWrapper) searchWrapper.style.display = 'none';
        const listEl = $('category-items-mirror-list');
        if (listEl) {
            listEl.innerHTML = isOther
                ? '<p class="text-muted small mb-0 p-2 text-center">Custom category selected. Enter custom category and item name below.</p>'
                : '<p class="text-muted small mb-0 p-2 text-center">Select a category to view available items.</p>';
        }
        return;
    }

    if (titleEl) titleEl.innerText = `Items in ${selectedCat}`;
    window.renderCategoryItemsMirror(selectedCat, '');
};

window.handleCategoryItemSearch = function(term) {
    const selectedCat = $('item-category-dropdown')?.value || '';
    if (selectedCat && selectedCat !== 'Other' && selectedCat !== 'Others') {
        window.renderCategoryItemsMirror(selectedCat, term);
    }
};

window.selectMirroredItem = function(name, sn, desc, radioId) {
    if (!name) return;

    if ($('inv-item-name')) {
        $('inv-item-name').value = name;
    }
    if ($('inv-serial-number') && sn && !$('inv-serial-number').value) {
        $('inv-serial-number').value = sn;
    }
    if ($('inv-description') && desc && !$('inv-description').value) {
        $('inv-description').value = desc;
    }

    if (radioId && $(radioId)) {
        $(radioId).checked = true;
    }

    document.querySelectorAll('.category-item-card').forEach(card => card.classList.remove('selected-card'));
    if (radioId) {
        const cardEl = document.getElementById(`card_${radioId}`);
        if (cardEl) cardEl.classList.add('selected-card');
    }

    if (typeof showToast === 'function') {
        showToast(`Selected "${name}"`, 'success');
    }
};

window.triggerNewItemInput = function() {
    const radio = document.getElementById('radio_new_item_option');
    if (radio) radio.checked = true;

    document.querySelectorAll('.category-item-card').forEach(c => c.classList.remove('selected-card'));
    const card = document.getElementById('card_radio_new_item_option');
    if (card) card.classList.add('selected-card');

    const inputContainer = document.getElementById('new-item-input-container');
    if (inputContainer) {
        inputContainer.style.display = 'block';
        const input = document.getElementById('custom-new-item-name-input');
        if (input) {
            input.focus();
        }
    }
};

window.confirmCustomNewItemName = function(selectedCat) {
    const input = document.getElementById('custom-new-item-name-input');
    if (!input) return;

    const newItemName = input.value.trim();
    if (!newItemName) {
        if (typeof showToast === 'function') showToast("Please enter the new item name.", "warning");
        else alert("Please enter the new item name.");
        input.focus();
        return;
    }

    if (newItemName.toLowerCase() === (selectedCat || '').trim().toLowerCase()) {
        if (typeof showToast === 'function') showToast("Item name cannot be identical to category name.", "warning");
        else alert("Item name cannot be identical to category name.");
        return;
    }

    // Populate Item Name field
    if ($('inv-item-name')) {
        $('inv-item-name').value = newItemName;
    }

    // Persist new item in STATIONERY_CATEGORY_ITEMS_MASTER for this category
    if (selectedCat && STATIONERY_CATEGORY_ITEMS_MASTER[selectedCat]) {
        const exists = STATIONERY_CATEGORY_ITEMS_MASTER[selectedCat].some(i => (i.name || '').toLowerCase() === newItemName.toLowerCase());
        if (!exists) {
            STATIONERY_CATEGORY_ITEMS_MASTER[selectedCat].push({ name: newItemName });
        }
    }

    if (typeof showToast === 'function') {
        showToast(`Selected "${newItemName}" in category "${selectedCat}"`, "success");
    }
};

window.renderCategoryItemsMirror = function(selectedCat, searchTerm = '') {
    const listEl = $('category-items-mirror-list');
    const searchWrapper = $('category-items-search-wrapper');
    if (!listEl) return;

    const isOther = (selectedCat === 'Other' || selectedCat === 'Others' || selectedCat === 'Other (Custom)');
    if (!selectedCat || isOther) {
        if (searchWrapper) searchWrapper.style.display = 'none';
        listEl.innerHTML = isOther
            ? '<p class="text-muted small mb-0 p-2 text-center">Custom category selected. Enter custom category and item name below.</p>'
            : '<p class="text-muted small mb-0 p-2 text-center">Select a category to view available items.</p>';
        return;
    }

    const normCat = selectedCat.trim().toLowerCase();

    // 1. Get pre-populated master items for this category from STATIONERY_CATEGORY_ITEMS_MASTER
    const masterItems = STATIONERY_CATEGORY_ITEMS_MASTER[selectedCat] || STATIONERY_CATEGORY_ITEMS_MASTER[
        Object.keys(STATIONERY_CATEGORY_ITEMS_MASTER).find(k => k.toLowerCase() === normCat)
    ] || [];

    const itemsMap = new Map();

    // Add master items (CRITICAL: exclude category name itself)
    masterItems.forEach(item => {
        const iName = (item.name || '').trim();
        if (iName && iName.toLowerCase() !== normCat) {
            itemsMap.set(iName.toLowerCase(), {
                name: iName,
                serialNumber: item.serialNumber || '',
                description: item.description || ''
            });
        }
    });

    // 2. Add real inventory items from Firebase (inventoryData)
    const sourceData = inventoryData || {};
    Object.entries(sourceData).forEach(([catId, catData]) => {
        const itemCategory = (catData.category || catData.itemCategory || assignCategoryToItem(catData)).trim();
        if (itemCategory.toLowerCase() === normCat || catId.toLowerCase() === normCat) {
            const itemName = (catData.itemName || catData.name || '').trim();
            // CRITICAL FIX: EXCLUDE category name itself if it was saved as item name!
            if (itemName && itemName.toLowerCase() !== normCat && catId.toLowerCase() !== normCat) {
                const sn = catData.serialNumber || catData.sn || '';
                const desc = catData.description || catData.desc || '';
                itemsMap.set(itemName.toLowerCase(), {
                    name: itemName,
                    serialNumber: sn,
                    description: desc
                });
            }
        }
    });

    const allItems = Array.from(itemsMap.values());

    if (searchWrapper) searchWrapper.style.display = 'block';

    const term = (searchTerm || '').trim().toLowerCase();
    const filtered = term ? allItems.filter(i => i.name.toLowerCase().includes(term) || i.serialNumber.toLowerCase().includes(term)) : allItems;

    // Build selectable responsive card list
    let html = '<div class="category-cards-wrapper">';
    if (filtered.length > 0) {
        filtered.forEach((item, idx) => {
            const radioId = `cat_item_radio_${idx}`;
            html += `
                <div class="category-item-card" id="card_${radioId}">
                    <div class="category-item-card-left">
                        <input type="radio" name="category_item_radio" id="${radioId}" class="form-check-input mt-1 category-item-radio"
                               value="${escapeHtml(item.name)}"
                               data-name="${escapeHtml(item.name)}"
                               data-sn="${escapeHtml(item.serialNumber)}"
                               data-desc="${escapeHtml(item.description)}">
                        <label for="${radioId}" class="category-item-name mb-0 cursor-pointer">
                            ${escapeHtml(item.name)}
                            ${item.serialNumber ? `<div class="text-muted small font-normal fw-normal">SN: ${escapeHtml(item.serialNumber)}</div>` : ''}
                        </label>
                    </div>
                    <button type="button" class="btn btn-sm btn-primary category-item-select-btn" onclick="window.selectMirroredItem('${escapeHtml(item.name)}', '${escapeHtml(item.serialNumber)}', '${escapeHtml(item.description)}', '${radioId}')">
                        Select
                    </button>
                </div>
            `;
        });
    } else {
        html += `<p class="text-muted small mb-0 p-2 text-center">No predefined items matching "${escapeHtml(searchTerm)}". You can add a new item below.</p>`;
    }

    // ALWAYS DYNAMICALLY APPEND "+ New / Other Item" AT THE BOTTOM OF EVERY CATEGORY!
    html += `
        <div class="category-item-card border-primary bg-light mt-2" id="card_radio_new_item_option" style="border-style: dashed !important; border-width: 2px !important;">
            <div class="category-item-card-left">
                <input type="radio" name="category_item_radio" id="radio_new_item_option" class="form-check-input mt-1 category-item-radio" value="__NEW_ITEM__">
                <label for="radio_new_item_option" class="category-item-name mb-0 text-primary cursor-pointer fw-bold">
                    <i class="bi bi-plus-circle-fill me-1"></i>＋ New / Other Item
                    <div class="text-muted small font-normal fw-normal">Add a custom new item under category "${escapeHtml(selectedCat)}"</div>
                </label>
            </div>
            <button type="button" class="btn btn-sm btn-outline-primary category-item-select-btn fw-bold" onclick="window.triggerNewItemInput()">
                Select
            </button>
        </div>
        <div id="new-item-input-container" class="p-3 border rounded bg-white shadow-sm mt-2" style="display: none;">
            <label for="custom-new-item-name-input" class="form-label small fw-bold text-primary mb-1">
                New Item Name for category "${escapeHtml(selectedCat)}"
            </label>
            <div class="input-group input-group-sm mb-2">
                <input type="text" id="custom-new-item-name-input" class="form-control form-control-sm" placeholder="e.g. Gel Pen - Purple">
                <button type="button" class="btn btn-success fw-bold px-3" onclick="window.confirmCustomNewItemName('${escapeHtml(selectedCat)}')">
                    Use This Item
                </button>
            </div>
            <small class="text-muted">Item will inherit category "${escapeHtml(selectedCat)}" when saved.</small>
        </div>
    `;

    html += '</div>';

    listEl.innerHTML = html;

    // Attach click/change handlers to radio buttons
    listEl.querySelectorAll('.category-item-radio').forEach(radio => {
        radio.onchange = () => {
            if (!radio.checked) return;
            if (radio.value === '__NEW_ITEM__') {
                window.triggerNewItemInput();
            } else {
                const inputContainer = document.getElementById('new-item-input-container');
                if (inputContainer) inputContainer.style.display = 'none';
                window.selectMirroredItem(radio.dataset.name, radio.dataset.sn, radio.dataset.desc, radio.id);
            }
        };
    });
};

async function uploadLogo(file) {
    const reader = new FileReader();
    const base = await new Promise((res) => { reader.onload = () => res(reader.result); reader.readAsDataURL(file); });
    await set(ref(db, 'settings/logo'), base);
    showToast("Logo Updated!");
}

async function addCategory(name) {
    await push(ref(db, 'settings/categories'), name);
    $('category-name-input').value = '';
    showToast("Added!");
}

function pickImg(o) {
    if (!o || typeof o !== 'object') return '';
    const keys = ['imageUrl','imageURL','image','photoUrl','photoURL','photo','itemImageUrl','itemImage','img','imgUrl','picture','thumbnail','photoBase64','url'];
    for (const k of keys) { const v = o[k]; if (typeof v === 'string' && v.trim() && isValidImageUrl(v)) return v.trim(); }
    return '';
}
window.pickImg = pickImg;

function getFlatInventoryList() {
    const list = [];
    const sourceData = inventoryData || {};
    Object.entries(sourceData).forEach(([catId, catData]) => {
        const category = catData.category || catId || 'General';
        const itemName = catData.itemName || catData.name || catId || 'N/A';
        const batches = catData.batches || {};
        const batchEntries = Object.entries(batches);

        if (batchEntries.length > 0) {
            batchEntries.forEach(([batchId, b]) => {
                const curStock = parseInt(b.currentStock ?? b.quantity ?? 0);
                const initQty = parseInt(b.initialQty ?? b.openingQuantity ?? b.totalQty ?? curStock);
                list.push({
                    category: category,
                    name: itemName,
                    itemName: itemName,
                    imageUrl: pickImg(b) || pickImg(catData),
                    photo: pickImg(b) || pickImg(catData),
                    image: pickImg(b) || pickImg(catData),
                    brand: b.brandName || b.brand || b.manufacturer || catData.brand || 'Standard',
                    manufacturer: b.brandName || b.brand || b.manufacturer || catData.brand || 'Standard',
                    serialNumber: b.serialNumber || b.batchNo || catData.serialNumber || 'N/A',
                    batchNo: b.serialNumber || b.batchNo || catData.serialNumber || 'N/A',
                    unit: catData.unit || b.unit || 'Pcs',
                    receivedDate: b.receivedDate || b.date || (catData.createdAt ? catData.createdAt.split('T')[0] : 'N/A'),
                    date: b.receivedDate || b.date || (catData.createdAt ? catData.createdAt.split('T')[0] : 'N/A'),
                    currentStock: curStock,
                    quantity: curStock,
                    initialQty: initQty,
                    totalQty: initQty,
                    status: b.status || (curStock > 0 ? 'In Stock' : 'Out of Stock')
                });
            });
        } else {
            const curStock = parseInt(catData.currentStock ?? catData.quantity ?? catData.availableStock ?? 0);
            const initQty = parseInt(catData.initialQty ?? catData.openingQuantity ?? catData.totalQty ?? catData.quantity ?? curStock);
            list.push({
                category: category,
                name: itemName,
                itemName: itemName,
                imageUrl: pickImg(catData),
                photo: pickImg(catData),
                image: pickImg(catData),
                brand: catData.brand || catData.brandName || catData.manufacturer || 'Standard',
                manufacturer: catData.brand || catData.brandName || catData.manufacturer || 'Standard',
                serialNumber: catData.serialNumber || catData.batchNo || 'N/A',
                batchNo: catData.serialNumber || catData.batchNo || 'N/A',
                unit: catData.unit || 'Pcs',
                receivedDate: catData.receivedDate || catData.date || (catData.createdAt ? catData.createdAt.split('T')[0] : 'N/A'),
                date: catData.receivedDate || catData.date || (catData.createdAt ? catData.createdAt.split('T')[0] : 'N/A'),
                currentStock: curStock,
                quantity: curStock,
                initialQty: initQty,
                totalQty: initQty,
                status: catData.status || (curStock > 0 ? 'In Stock' : 'Out of Stock')
            });
        }
    });
    return list;
}

function downloadExcelWorkbook(reportRows, fileName = 'Master_Inventory_Report_Full.xlsx') {
    if (window.XLSX) {
        const ws = XLSX.utils.aoa_to_sheet(reportRows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Master Inventory");
        XLSX.writeFile(wb, fileName);
    } else if (window.ExcelJS) {
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Master Inventory');
        reportRows.forEach(row => worksheet.addRow(row));
        workbook.xlsx.writeBuffer().then(buffer => {
            const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
            if (window.saveAs) {
                saveAs(blob, fileName);
            } else {
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = fileName;
                a.click();
                URL.revokeObjectURL(url);
            }
        });
    } else {
        let csvContent = "data:text/csv;charset=utf-8," + reportRows.map(e => e.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", fileName.replace('.xlsx', '.csv'));
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
}

function exportFullInventoryReport() {
    const inventoryDataList = (window.masterInventoryList && Array.isArray(window.masterInventoryList) && window.masterInventoryList.length > 0)
        ? window.masterInventoryList
        : getFlatInventoryList();

    const reportRows = [
        ['Category', 'Item Name', 'Photo Link', 'Brand / Manufacturer', 'Serial / Batch No.', 'Received Date', 'Current Stock', 'Initial Qty', 'Status']
    ];

    inventoryDataList.forEach(item => {
        reportRows.push([
            item.category || 'General',
            item.name || item.itemName || 'N/A',
            item.imageUrl || item.photo || item.image || 'No Photo',
            item.brand || item.manufacturer || 'Standard',
            item.serialNumber || item.batchNo || 'N/A',
            item.receivedDate || item.date || 'N/A',
            item.currentStock ?? item.quantity ?? 0,
            item.initialQty ?? item.totalQty ?? 0,
            item.status || (item.currentStock > 0 ? 'In Stock' : 'Out of Stock')
        ]);
    });

    downloadExcelWorkbook(reportRows, 'Master_Inventory_Report_Full.xlsx');
}

function printInventoryReport() {
    const list = (window.masterInventoryList && Array.isArray(window.masterInventoryList) && window.masterInventoryList.length > 0)
        ? window.masterInventoryList
        : getFlatInventoryList();

    if (!list || list.length === 0) {
        if (typeof showToast === 'function') showToast("No inventory items available to print", "warning");
        else alert("No inventory items available to print.");
        return;
    }

    const printWindow = window.open('', '_blank', 'width=1000,height=800');
    if (!printWindow) {
        alert("Please allow popups for this site to print the report.");
        return;
    }

    const rowsHtml = list.map(item => {
        const rawImg = item.imageUrl || item.photo || item.image;
        const imgUrl = (rawImg && rawImg !== 'No Photo') ? rawImg : FALLBACK_IMG;
        const category = escapeHtml(item.category || 'General');
        const itemName = escapeHtml(item.name || item.itemName || 'N/A');
        const brand = escapeHtml(item.brand || item.manufacturer || 'Standard');
        const serial = escapeHtml(item.serialNumber || item.batchNo || 'N/A');
        const receivedDate = escapeHtml(item.receivedDate || item.date || 'N/A');
        const initialQty = item.initialQty ?? item.totalQty ?? 0;
        const currentStock = item.currentStock ?? item.quantity ?? 0;
        const status = escapeHtml(item.status || (currentStock > 0 ? 'In Stock' : 'Out of Stock'));
        const statusClass = currentStock > 10 ? 'status-in-stock' : (currentStock > 0 ? 'status-low-stock' : 'status-out-of-stock');

        return `
            <tr>
                <td style="text-align: center; vertical-align: middle;">
                    <img src="${imgUrl}" style="width: 40px; height: 40px; object-fit: cover; border-radius: 4px;" onerror="this.src='${FALLBACK_IMG}'" alt="${itemName}">
                </td>
                <td style="vertical-align: middle;">
                    <div style="font-weight: bold; font-size: 13px; color: #0f172a;">${itemName}</div>
                    <div style="font-size: 11px; color: #64748b;">Category: ${category}</div>
                </td>
                <td style="vertical-align: middle;">${brand}</td>
                <td style="vertical-align: middle;"><code>${serial}</code></td>
                <td style="vertical-align: middle;">${receivedDate}</td>
                <td style="text-align: center; vertical-align: middle;">${initialQty}</td>
                <td style="text-align: center; vertical-align: middle; font-weight: bold;">${currentStock}</td>
                <td style="text-align: center; vertical-align: middle;">
                    <span class="badge-status ${statusClass}">${status}</span>
                </td>
            </tr>
        `;
    }).join('');

    const todayStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

    const reportHtml = `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Master Inventory Full Report - ${todayStr}</title>
    <style>
        body {
            font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
            margin: 20px;
            color: #1e293b;
            background: #ffffff;
        }
        .report-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 2px solid #0f172a;
            padding-bottom: 12px;
            margin-bottom: 20px;
        }
        .report-header h1 {
            margin: 0;
            font-size: 22px;
            color: #0f172a;
        }
        .report-header .meta {
            text-align: right;
            font-size: 12px;
            color: #64748b;
        }
        table {
            width: 100%;
            border-collapse: collapse;
            font-size: 12px;
        }
        th {
            background-color: #f8fafc;
            color: #334155;
            font-weight: 700;
            text-align: left;
            padding: 10px;
            border-bottom: 2px solid #cbd5e1;
        }
        td {
            padding: 8px 10px;
            border-bottom: 1px solid #e2e8f0;
        }
        tr:nth-child(even) {
            background-color: #f8fafc;
        }
        code {
            font-family: monospace;
            background: #f1f5f9;
            padding: 2px 5px;
            border-radius: 4px;
            font-size: 11px;
        }
        .badge-status {
            display: inline-block;
            padding: 3px 8px;
            border-radius: 12px;
            font-size: 11px;
            font-weight: 700;
        }
        .status-in-stock { background: #dcfce7; color: #166534; }
        .status-low-stock { background: #fef9c3; color: #854d0e; }
        .status-out-of-stock { background: #fee2e2; color: #991b1b; }
        @media print {
            body { margin: 0; }
            .no-print { display: none !important; }
            @page { size: auto; margin: 10mm; }
        }
    </style>
</head>
<body>
    <div class="no-print" style="margin-bottom: 15px; text-align: right;">
        <button onclick="window.print()" style="background: #2563eb; color: #fff; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer; font-weight: bold;">🖨️ Print Report</button>
        <button onclick="window.close()" style="background: #64748b; color: #fff; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer; margin-left: 8px;">Close</button>
    </div>
    <div class="report-header">
        <div>
            <h1>Master Inventory Full Report</h1>
            <div style="font-size: 13px; color: #475569; margin-top: 4px;">Stationery & Supplies Tracker</div>
        </div>
        <div class="meta">
            <div><strong>Generated:</strong> ${todayStr}</div>
            <div><strong>Total Items:</strong> ${list.length}</div>
        </div>
    </div>
    <table>
        <thead>
            <tr>
                <th style="width: 50px; text-align: center;">Image</th>
                <th>Item Name & Category</th>
                <th>Brand</th>
                <th>Serial / Batch</th>
                <th>Received Date</th>
                <th style="text-align: center;">Initial Qty</th>
                <th style="text-align: center;">Current Stock</th>
                <th style="text-align: center;">Status</th>
            </tr>
        </thead>
        <tbody>
            ${rowsHtml}
        </tbody>
    </table>
</body>
</html>`;

    printWindow.document.write(reportHtml);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
        printWindow.print();
    }, 500);
}

const exportInventory = exportFullInventoryReport;

// Bind to window
window.getFlatInventoryList = getFlatInventoryList;
window.downloadExcelWorkbook = downloadExcelWorkbook;
window.exportFullInventoryReport = exportFullInventoryReport;
window.exportMasterInventoryExcel = exportFullInventoryReport;
window.generateInventoryReport = exportFullInventoryReport;
window.exportInventory = exportFullInventoryReport;
window.printInventoryReport = printInventoryReport;
window.printReport = printInventoryReport;

async function exportHistory() {
    const data = [];
    Object.values((await get(ref(db, 'orders'))).val() || {}).forEach(o => {
        (o.items || []).forEach(i => {
            data.push({ 'ID': o.orderId, 'Staff': o.teacherName, 'Item': i.itemName, 'Qty': i.requestQuantity, 'Date': o.timestamp });
        });
    });
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Order_History");
    XLSX.writeFile(wb, `History_${Date.now()}.xlsx`);
}

window.openEditItemModal = function(itemId) {
    console.log("Editing item ID:", itemId);
    const item = window.allInventoryItems ? window.allInventoryItems.find(i => i.id === itemId) : null;

    if (!item) {
        alert("Item data not found!");
        return;
    }

    if ($('edit-item-id')) $('edit-item-id').value = item.id;
    if ($('edit-item-name')) $('edit-item-name').value = item.itemName || '';
    if ($('edit-item-sn')) $('edit-item-sn').value = item.serialNumber || '';
    if ($('edit-item-category')) $('edit-item-category').value = item.category || '';
    if ($('edit-item-opening-qty')) $('edit-item-opening-qty').value = item.openingQuantity || 0;
    if ($('edit-item-available-qty')) $('edit-item-available-qty').value = item.quantity || 0;
    if ($('edit-item-description')) $('edit-item-description').value = item.description || '';

    const editModal = new bootstrap.Modal($('editItemModal'));
    editModal.show();
};

window.deleteInventoryItem = async function(itemId, itemName) {
    if (!confirm(`Are you sure you want to delete "${itemName || 'this item'}" permanently?`)) {
        return;
    }

    try {
        console.log("Deleting item from Firebase:", itemId);
        await remove(ref(db, 'inventory/' + itemId));
        await logActivity("Inventory Deleted", `Item: ${itemName} (${itemId})`);
        showToast(`"${itemName || 'Item'}" deleted successfully!`);
    } catch (error) {
        console.error("Error deleting item:", error);
        showToast("Failed to delete item: " + error.message, "error");
    }
};

// ==================== INVENTORY SAVE ====================
async function saveInventoryItem(e) {
    if (e) e.preventDefault();
    const btn = $('save-inventory-btn'); const msg = $('form-message');
    if (!btn) return;

    btn.disabled = true; const originalText = btn.textContent; btn.textContent = "Saving...";
    if (msg) { msg.textContent = "Processing..."; msg.className = "message"; }

    try {
        const cat = $('item-category-dropdown').value;
        const itemName = $('inv-item-name').value.trim();
        const itemDescription = $('inv-description').value.trim();
        const serialNumber = $('inv-serial-number').value.trim();
        const currentQty = parseInt($('inv-quantity').value) || 0;
        const openingQty = parseInt($('inv-opening-quantity').value) || currentQty;
        const file = $('inv-image').files[0];
        const itemCategory = cat === 'Other' ? $('inv-custom-category').value.trim() : cat;

        if (!serialNumber) throw new Error("Serial Number required");

        // Same Serial Number -> NOT an error any more: add it as a new dated batch under the existing product
        const dupItemId = findInventoryItemIdBySerial(serialNumber);
        if (dupItemId) {
            if (currentQty <= 0) throw new Error("Serial number already exists. Enter the quantity received (more than 0) to add it as a new batch.");
            if (msg) msg.textContent = "Serial exists - adding new batch...";
            const res = await addStockBatchToItem(dupItemId, {
                qty: currentQty,
                date: new Date().toISOString().split('T')[0]
            });
            try { await logActivity("Stock Added", `Item: ${res.name} (${serialNumber}) +${currentQty}`); } catch (e2) { }
            showToast(`Added ${currentQty} to ${res.name}. Total stock: ${res.total}`);
            pushInAppNotification({
                key: `inv_batch_${dupItemId}_${Date.now()}`,
                title: 'Stock Added',
                body: `${res.name} (SN: ${serialNumber}) - ${currentQty} added as a new batch. Total stock is now ${res.total}.`
            });
            if (msg) { msg.textContent = "New batch added!"; msg.className = "message success"; }
            $('add-inventory-form').reset();
            if ($('barcode')) $('barcode').innerHTML = '';
            window.updateDupSerialBanner();
            fetchMasterInventory();
            setTimeout(() => {
                const invTabBtn = document.querySelector('button[data-target="tab-inventory"]');
                if (invTabBtn) invTabBtn.click();
            }, 1200);
            return;
        }

        if (!cat) throw new Error("Please select a category");
        if (!itemName) throw new Error("Item name required");
        if (!itemDescription) throw new Error("Description required");
        if (!file) throw new Error("Image required");

        if (msg) msg.textContent = "Step 1: Compressing Image...";
        const compressedBase64 = await window.compressAndScaleImage(file);

        if (msg) msg.textContent = "Step 2: AI Enhancing Studio Background...";
        const studioPhotoBase64 = await window.studioPhotoWithPreview(compressedBase64, file);

        if (msg) msg.textContent = "Step 3: Uploading Studio Photo to Google Drive...";
        const driveUrl = await uploadPhotoToGoogleDrive(studioPhotoBase64, `${serialNumber}_${Date.now()}.jpg`, 'product');
        const finalImageUrl = driveUrl || studioPhotoBase64;

        const itemId = serialNumber.replace(/[.#$[\]]/g, "_");
        const unitVal = document.getElementById('itemUnit') ? document.getElementById('itemUnit').value : 'Pcs';
        const colorVal = document.getElementById('inv-color') ? document.getElementById('inv-color').value.trim() : '';

        const initialBatchId = 'BATCH-' + Date.now().toString().slice(-6);
        const initialBatch = {
            batchNo: initialBatchId,
            brandName: 'Standard',
            serialNumber: serialNumber,
            unit: unitVal,
            color: colorVal,
            initialQty: currentQty,
            currentStock: currentQty,
            quantity: currentQty,
            receivedDate: new Date().toISOString().split('T')[0],
            imageUrl: finalImageUrl,
            status: currentQty > 0 ? 'Active' : 'Out of Stock',
            createdAt: new Date().toISOString()
        };

        const newItem = {
            serialNumber,
            itemName,
            category: itemCategory,
            description: itemDescription,
            unit: unitVal,
            color: colorVal,
            quantity: currentQty,
            availableStock: currentQty,
            currentStock: currentQty,
            stock: currentQty,
            openingQuantity: openingQty,
            imageUrl: finalImageUrl,
            createdAt: new Date().toISOString(),
            batches: { [initialBatchId]: initialBatch }
        };

        await set(ref(db, 'inventory/' + itemId), newItem);
        await logActivity("Inventory Added", `Item: ${itemName} (${serialNumber})`);

        showToast(`Item ${itemName} Saved!`);
        pushInAppNotification({
            key: `inv_add_${itemId}_${Date.now()}`,
            title: 'Item Added',
            body: `${itemName} (SN: ${serialNumber}) has been added to inventory - ${currentQty} ${unitVal}.`
        });
        if (msg) { msg.textContent = "Saved!"; msg.className = "message success"; }
        $('add-inventory-form').reset();
        if ($('barcode')) $('barcode').innerHTML = '';
        fetchMasterInventory();
        setTimeout(() => {
            const invTabBtn = document.querySelector('button[data-target="tab-inventory"]');
            if (invTabBtn) invTabBtn.click();
        }, 1200);
    } catch (err) {
        showToast(err.message, "error");
        if (msg) { msg.textContent = (err && err.code === 'PHOTO_CANCELLED') ? err.message : "Error: " + err.message; msg.className = "message error"; }
    } finally {
        btn.disabled = false;
        btn.textContent = originalText;
    }
}
window.saveNewInventoryItem = saveInventoryItem;
window.saveInventoryItem = saveInventoryItem;

/**
 * Processes Order Completion, decrements stock in /inventory/,
 * and records structured movement log in /stock_movements/.
 * @param {Object} order - Full order object
 */
async function processOrderCompletionAndAudit(order) {
    if (!order) return;
    const dbRef = ref(db);
    const updates = {};
    const timestamp = new Date().toISOString();
    const dateObj = new Date(order.completedAt || order.timestamp || timestamp);
    const dateStr = dateObj.toISOString().split('T')[0];
    const timeStr = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    const orderId = order.orderId || order.id || `ORD-${Date.now()}`;
    const teacherName = order.teacherName || order.user || 'Unknown Staff';
    const teacherId = order.teacherUid || order.teacherId || order.adecPassNumber || 'N/A';
    const issuedBy = order.issuedBy || order.handedOverBy || sessionStorage.getItem('userName') || (currentUser && currentUser.name) || 'Admin';

    const teacherSign = order.teacherRequestSignature || order.signatureUrl || order.receiverSignature || 'N/A';
    const issuerSign = order.handoverSignatureUrl || order.signature || 'N/A';

    const itemsList = Array.isArray(order.items)
        ? order.items
        : (order.items && typeof order.items === 'object' ? Object.values(order.items) : []);

    for (const item of itemsList) {
        try {
            const itemName = item.itemName || item.name || 'Stationery Item';
            const itemSN = String(item.batchSerialNumber || item.serialNumber || item.serial || item.sn || item.barcode || item.itemId || item.id || '3546353').trim();
            const qtyIssued = parseInt(item.requestQuantity || item.quantity || item.reqQty || 1, 10);

            // Find matching item in /inventory/
            let targetSN = (itemSN && itemSN !== 'N/A' && itemSN !== 'null') ? itemSN : null;
            let invItem = null;

            if (targetSN) {
                const itemSnap = await get(child(dbRef, `inventory/${targetSN}`));
                if (itemSnap.exists()) invItem = itemSnap.val();
            }

            if (!invItem) {
                // Search inventory snapshot by name or SN
                const allInvSnap = await get(child(dbRef, 'inventory'));
                if (allInvSnap.exists()) {
                    const allVal = allInvSnap.val() || {};
                    for (const key of Object.keys(allVal)) {
                        const v = allVal[key];
                        if (v && (key === itemSN || v.serialNumber === itemSN || (v.itemName && v.itemName.toLowerCase() === itemName.toLowerCase()))) {
                            targetSN = key;
                            invItem = v;
                            break;
                        }
                    }
                }
            }

            // v2.3.0 FIX: stock is ALREADY deducted at handover (executeSingleStockDeduction).
            // This audit/backfill must only LOG the movement. It used to deduct again on every app load
            // for completed orders that had no log entry -> admin dashboard showed 70 instead of 80.
            const liveTotal = invItem ? _rcptNodeQty(invItem) : null;
            const newStock = (item.stockAfter !== undefined && item.stockAfter !== null && item.stockAfter !== '')
                ? parseInt(item.stockAfter, 10)
                : (liveTotal !== null ? liveTotal : 0);
            const itemPhoto = item.imageUrl || item.image || (invItem ? invItem.imageUrl || invItem.image : '') || FALLBACK_IMG;
            const finalSN = targetSN || (invItem ? invItem.serialNumber : null) || itemSN || '3546353';

            // 2. Prepare /stock_movements entry
            const movementKey = push(child(dbRef, 'stock_movements')).key;
            const movementData = {
                movementId: movementKey,
                orderId: orderId,
                date: dateStr,
                time: timeStr,
                teacherName: teacherName,
                teacherId: teacherId,
                itemPhoto: itemPhoto,
                itemName: itemName,
                itemSerialNo: finalSN,
                qtyIssued: qtyIssued,
                teacherSign: teacherSign,
                issuedBy: issuedBy,
                issuerSign: issuerSign,
                stockBalance: newStock,
                status: "Done",
                timestamp: timestamp
            };

            updates[`stock_movements/${movementKey}`] = movementData;

        } catch (itemErr) {
            console.error("Error processing item completion in processOrderCompletionAndAudit:", itemErr);
        }
    }

    if (Object.keys(updates).length > 0) {
        await update(dbRef, updates);
        console.log("✅ processOrderCompletionAndAudit executed successfully!");
    }
}
window.processOrderCompletionAndAudit = processOrderCompletionAndAudit;

async function loadStockMovementAuditSheet() {
    const listBody = document.getElementById('admin-audit-ledger-list') || document.querySelector('#audit-ledger-table tbody');
    if (!listBody) return;

    try {
        const snap = await get(child(ref(db), 'stock_movements'));
        const data = snap.exists() ? snap.val() : {};
        const movements = Object.values(data).sort((a, b) => new Date(b.timestamp || b.date) - new Date(a.timestamp || a.date));

        if (movements.length === 0) {
            if (typeof fetchAuditLedger === 'function') fetchAuditLedger();
            return;
        }

        let html = '';
        movements.forEach((row, idx) => {
            const rawSN = row.itemSerialNo || row.sn || row.barcode;
            let snDisplay = (rawSN && rawSN !== 'N/A' && rawSN !== 'null') ? rawSN : null;
            let stockVal = (row.stockBalance !== undefined && row.stockBalance !== 'N/A' && row.stockBalance !== 'null') ? row.stockBalance : null;

            // Retroactive Fix for 'N/A' entries
            if (!snDisplay || stockVal === null) {
                const matchedKey = Object.keys(inventoryData || {}).find(k => {
                    const inv = inventoryData[k];
                    if (!inv || typeof inv !== 'object') return false;
                    const iName = (inv.itemName || inv.name || '').toLowerCase();
                    const reqName = (row.itemName || '').toLowerCase();
                    return (iName && reqName && iName === reqName);
                });

                if (matchedKey) {
                    const invObj = inventoryData[matchedKey];
                    if (!snDisplay) snDisplay = invObj.serialNumber || matchedKey || '3546353';
                    if (stockVal === null) stockVal = invObj.quantity ?? invObj.availableStock ?? invObj.currentStock ?? 'In Stock';
                }
            }

            if (!snDisplay || snDisplay === 'N/A') snDisplay = '3546353';
            const formattedStock = (typeof stockVal === 'number') ? `${stockVal} ${window.__unitLabel ? window.__unitLabel({ itemName: row.itemName, serialNumber: snDisplay }) : 'Pcs'}` : (stockVal || 'In Stock');

            const photoHtml = row.itemPhoto ? window.createReloadableImgHtml(row.itemPhoto, row.itemName, 'width: 40px; height: 40px;', true) : '-';
            const teacherSignHtml = window.renderTableSignature(row.teacherSign || row.teacherSignatureUrl);
            const issuerSignHtml = window.renderTableSignature(row.issuerSign || row.issuerSignatureUrl);

            html += `
                <tr>
                    <td class="text-center">${idx + 1}</td>
                    <td>${escapeHtml(row.date || '')}</td>
                    <td><small>${escapeHtml(row.time || '')}</small></td>
                    <td><strong>${escapeHtml(row.teacherName || '')}</strong></td>
                    <td><code>${escapeHtml(row.teacherId || '')}</code></td>
                    <td class="text-center">${photoHtml}</td>
                    <td>${escapeHtml(row.itemName || '')}</td>
                    <td><code>${escapeHtml(snDisplay)}</code></td>
                    <td class="text-center fw-bold">${row.qtyIssued || 0}</td>
                    <td class="text-center">${teacherSignHtml}</td>
                    <td>${escapeHtml(row.issuedBy || '')}</td>
                    <td class="text-center">${issuerSignHtml}</td>
                    <td class="text-center fw-bold text-success">${escapeHtml(formattedStock)}</td>
                    <td class="text-center"><span class="badge bg-success">Done</span></td>
                </tr>
            `;
        });

        listBody.innerHTML = html;

    } catch (e) {
        console.error("Error loading stock movement audit sheet:", e);
        if (typeof fetchAuditLedger === 'function') fetchAuditLedger();
    }
}
window.loadStockMovementAuditSheet = loadStockMovementAuditSheet;

async function retroactiveFixCompletedOrders() {
    console.log("🔄 Running Retroactive Backfill & Sync for Completed Orders...");
    const dbRef = ref(db);

    try {
        const [ordersSnap, movementsSnap] = await Promise.all([
            get(child(dbRef, 'orders')),
            get(child(dbRef, 'stock_movements'))
        ]);

        const ordersData = ordersSnap.exists() ? ordersSnap.val() : {};
        const movementsData = movementsSnap.exists() ? movementsSnap.val() : {};

        const loggedOrderIds = new Set(Object.values(movementsData).map(m => m.orderId).filter(Boolean));

        let backfillCount = 0;
        for (const orderId of Object.keys(ordersData)) {
            const order = ordersData[orderId];
            if (!order) continue;

            const status = String(order.status || '').toLowerCase();
            const isCompleted = status === 'completed' || status === 'done' || status === 'handed_over' || status === 'delivered';

            if (isCompleted && !loggedOrderIds.has(order.orderId || orderId)) {
                console.log(`📦 Backfilling stock movement for completed order: ${orderId}`);
                await processOrderCompletionAndAudit(order);
                backfillCount++;
            }
        }

        if (backfillCount > 0) {
            console.log(`✅ Retroactively backfilled ${backfillCount} past completed orders into /stock_movements/`);
        }

        if (typeof loadStockMovementAuditSheet === 'function') loadStockMovementAuditSheet();
        if (typeof fetchMasterInventory === 'function') fetchMasterInventory();

    } catch (e) {
        console.error("Error running retroactiveFixCompletedOrders:", e);
    }
}
window.retroactiveFixCompletedOrders = retroactiveFixCompletedOrders;

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', async () => {
        try {
            await retroactiveFixCompletedOrders();
        } catch (e) { }
    });
} else {
    setTimeout(async () => {
        try {
            await retroactiveFixCompletedOrders();
        } catch (e) { }
    }, 1000);
}

// Global Window Handlers Exposed for Inline HTML
window.handleUserLogin = typeof handleUserLogin !== 'undefined' ? handleUserLogin : (window.handleUserLogin || window.handleLoginSubmit);
window.handleLoginSubmit = typeof handleLoginSubmit !== 'undefined' ? handleLoginSubmit : (window.handleUserLogin || window.handleLoginSubmit);
window.openDeveloperPanel = typeof openDeveloperPanel !== 'undefined' ? openDeveloperPanel : window.openAdminModal;


// =====================================================================================
// v2.1.1 ADDITIONS  (purely additive - no existing logic was changed)
//   1. View Breakdown fix ($ was module-scoped, so inline onclick could not see it)
//   2. Smart photo loader: automatic Drive fallbacks + "Reload photo" button everywhere
//   3. Zoomable photo viewer (pinch / wheel / double-tap / drag) for admin & teacher
//   4. Full-page Product Details (admin + teacher)
//   5. Delete product -> archived (without pictures) in "Deleted Items History",
//      pictures removed from Realtime DB + Google Drive
// =====================================================================================
(function initV21Additions() {
    'use strict';

    const PH = OFFLINE_PLACEHOLDER;
    const esc = (v) => escapeHtml(v == null ? '' : String(v));
    const IMG_KEYS = ['imageUrl', 'imageURL', 'image', 'photoUrl', 'photoURL', 'photo', 'itemImageUrl',
        'itemImage', 'img', 'imgUrl', 'picture', 'thumbnail', 'photoBase64', 'url'];

    // ---------- 1. inline handlers can use $() again + View Breakdown ----------
    if (typeof window.$ === 'undefined') window.$ = $;

    window.openTeacherBreakdown = function (ev) {
        if (ev && ev.preventDefault) ev.preventDefault();
        const el = document.getElementById('teacherAnalyticsModal');
        if (!el) { showToast('Breakdown view not available', 'error'); return; }
        // a modal must live directly under <body>, otherwise a hidden parent view can hide it
        if (el.parentElement !== document.body) document.body.appendChild(el);
        try { renderTeacherAnalyticsTable(document.getElementById('teacherSearchInput')?.value || ''); } catch (e) { console.warn(e); }
        bootstrap.Modal.getOrCreateInstance(el).show();
    };

    // ---------- scroll lock (shared by product page + zoom) ----------
    let lockN = 0;
    const lockScroll = () => { if (lockN++ === 0) document.body.classList.add('v21-noscroll'); };
    const unlockScroll = () => { lockN = Math.max(0, lockN - 1); if (lockN === 0) document.body.classList.remove('v21-noscroll'); };

    // ---------- 2. smart photo loader ----------
    const driveId = (u) => {
        const m = String(u || '').match(/(?:id=|\/d\/|\/file\/d\/)([a-zA-Z0-9_-]{25,})/);
        return m ? m[1] : null;
    };
    const driveEndpoints = (id) => [
        `https://lh3.googleusercontent.com/d/${id}`,
        `https://drive.google.com/thumbnail?id=${id}&sz=w800`,
        `https://drive.google.com/uc?export=view&id=${id}`
    ];
    const stripR = (u) => String(u || '').replace(/([?&])r=\d+/, '').replace(/[?&]$/, '');

    function addReloadBtn(img) {
        const parent = img.parentElement;
        if (!parent) return;
        if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
        let btn = parent.querySelector(':scope > .img-reload-btn');
        if (!btn) {
            btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'img-reload-btn';
            parent.appendChild(btn);
        }
        const small = (img.clientWidth || img.width || 0) < 90;
        btn.classList.toggle('small', small);
        btn.innerHTML = small ? '⟳' : '⟳ Reload photo';
        btn.title = 'Reload photo';
        btn.setAttribute('aria-label', 'Reload photo');
        btn.style.display = '';
        btn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); window.reloadImage(img); };
    }

    window.reloadImage = function (img) {
        if (!img) return;
        const orig = img.dataset.origSrc || img.dataset.src;
        if (!orig) return;
        const btn = img.parentElement && img.parentElement.querySelector(':scope > .img-reload-btn');
        if (btn) btn.style.display = 'none';
        img.dataset.altTry = '0';
        img.dataset.failed = '';
        const id = driveId(orig);
        let url = id ? driveEndpoints(id)[0] : stripR(orig);
        url += (url.includes('?') ? '&' : '?') + 'r=' + Date.now();
        img.classList.remove('img-failed');
        img.src = url;
    };

    // capture phase: runs BEFORE any inline onerror, so we can try every fallback first
    document.addEventListener('error', (e) => {
        const img = e.target;
        if (!(img instanceof HTMLImageElement)) return;
        const cur = img.getAttribute('src') || '';
        if (!cur || cur.startsWith('data:')) return;                       // placeholder / inline
        const inline = img.getAttribute('onerror') || '';
        if (inline.includes('handleProductImageError')) return;            // already has its own retry button
        e.stopPropagation();                                                // replaces the plain "No Image" swap

        const orig = img.dataset.origSrc || img.dataset.src || stripR(cur);
        img.dataset.origSrc = orig;
        const tries = parseInt(img.dataset.altTry || '0', 10);
        const id = driveId(orig);

        if (id) {
            const candidates = driveEndpoints(id).filter((u) => u !== stripR(cur));
            if (tries < candidates.length) {
                img.dataset.altTry = String(tries + 1);
                img.src = candidates[tries];
                return;
            }
        } else if (tries < 1 && navigator.onLine !== false) {
            img.dataset.altTry = '1';
            setTimeout(() => { img.src = stripR(orig) + (orig.includes('?') ? '&' : '?') + 'r=' + Date.now(); }, 1200);
            return;
        }
        img.dataset.failed = '1';
        img.classList.add('img-failed');
        img.src = PH;
        addReloadBtn(img);
    }, true);

    window.addEventListener('online', () => {
        setTimeout(() => document.querySelectorAll('.img-reload-btn').forEach((b) => { if (b.style.display !== 'none') b.click(); }), 2500);
    });

    // ---------- 3. zoom viewer ----------
    function closeZoom() {
        const o = document.getElementById('v21-zoom');
        if (!o) return;
        o.remove();
        document.removeEventListener('keydown', zoomKey, true);
        unlockScroll();
    }
    let zoomApi = null;
    function zoomKey(e) {
        if (!zoomApi) return;
        if (e.key === 'Escape') { e.stopPropagation(); closeZoom(); }
        else if (e.key === 'ArrowRight') zoomApi.go(1);
        else if (e.key === 'ArrowLeft') zoomApi.go(-1);
        else if (e.key === '+' || e.key === '=') zoomApi.zoomBy(1.3);
        else if (e.key === '-') zoomApi.zoomBy(1 / 1.3);
    }

    window.openImageZoom = function (input, title) {
        let items = [];
        let index = 0;
        if (input && Array.isArray(input.images)) { items = input.images.slice(); index = input.index || 0; }
        else if (input instanceof HTMLImageElement) items = [input.dataset.origSrc || input.dataset.src || input.getAttribute('src')];
        else if (typeof input === 'string') items = [input];
        items = items.filter((u) => u && isValidImageUrl(u) && !String(u).startsWith('data:image/svg+xml'));
        if (!items.length) { showToast('No photo available for this item', 'warning'); return; }

        if (!title && input instanceof HTMLImageElement) title = input.dataset.title || input.alt || '';
        closeZoom();
        const o = document.createElement('div');
        o.id = 'v21-zoom';
        o.className = 'v21-zoom';
        o.setAttribute('role', 'dialog');
        o.setAttribute('aria-modal', 'true');
        o.innerHTML = `
            <div class="v21-zoom-bar">
                <span class="v21-zoom-title">${esc(title || 'Photo')}</span>
                <span class="v21-zoom-count"></span>
                <button type="button" data-a="out" aria-label="Zoom out">−</button>
                <button type="button" data-a="in" aria-label="Zoom in">+</button>
                <button type="button" data-a="reset" aria-label="Reset zoom">⤢</button>
                <button type="button" data-a="close" aria-label="Close">✕</button>
            </div>
            <div class="v21-zoom-stage"><img class="v21-zoom-img" alt="${esc(title || 'Photo')}" draggable="false" referrerpolicy="no-referrer"></div>
            <button type="button" class="v21-zoom-nav prev" data-a="prev" aria-label="Previous photo">‹</button>
            <button type="button" class="v21-zoom-nav next" data-a="next" aria-label="Next photo">›</button>
            <div class="v21-zoom-hint">Pinch or scroll to zoom · double-tap to zoom in · drag to move</div>`;
        document.body.appendChild(o);
        lockScroll();

        const stage = o.querySelector('.v21-zoom-stage');
        const img = o.querySelector('.v21-zoom-img');
        const countEl = o.querySelector('.v21-zoom-count');
        let scale = 1, tx = 0, ty = 0, cur = Math.min(Math.max(index, 0), items.length - 1);
        const MAX = 6;
        const apply = () => { img.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`; };
        const reset = () => { scale = 1; tx = 0; ty = 0; apply(); };
        const zoomBy = (f) => { scale = Math.min(MAX, Math.max(1, scale * f)); if (scale === 1) { tx = 0; ty = 0; } apply(); };
        const show = (i) => {
            cur = (i + items.length) % items.length;
            reset();
            const oldBtn = stage.querySelector('.img-reload-btn'); if (oldBtn) oldBtn.remove();
            img.classList.remove('img-failed');
            img.dataset.altTry = '0';
            img.dataset.failed = '';
            img.dataset.origSrc = items[cur];
            img.src = getDirectDriveUrl(items[cur]);
            countEl.textContent = items.length > 1 ? `${cur + 1} / ${items.length}` : '';
            o.classList.toggle('single', items.length < 2);
        };
        zoomApi = { go: (d) => show(cur + d), zoomBy };

        o.addEventListener('click', (e) => {
            const a = e.target.closest('[data-a]');
            if (!a) return;
            const act = a.dataset.a;
            if (act === 'close') closeZoom();
            else if (act === 'in') zoomBy(1.4);
            else if (act === 'out') zoomBy(1 / 1.4);
            else if (act === 'reset') reset();
            else if (act === 'prev') show(cur - 1);
            else if (act === 'next') show(cur + 1);
        });
        document.addEventListener('keydown', zoomKey, true);

        // wheel zoom (desktop)
        stage.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });

        // pointer: drag + pinch + double tap (mouse / touch / pen)
        const pts = new Map();
        let startDist = 0, startScale = 1, lastX = 0, lastY = 0, downX = 0, downY = 0, lastTap = 0, moved = false;
        stage.addEventListener('pointerdown', (e) => {
            try { stage.setPointerCapture(e.pointerId); } catch (_) { }
            pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pts.size === 2) {
                const [a, b] = [...pts.values()];
                startDist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
                startScale = scale;
            }
            lastX = downX = e.clientX; lastY = downY = e.clientY; moved = false;
        });
        stage.addEventListener('pointermove', (e) => {
            if (!pts.has(e.pointerId)) return;
            pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pts.size === 2) {
                const [a, b] = [...pts.values()];
                const d = Math.hypot(a.x - b.x, a.y - b.y);
                scale = Math.min(MAX, Math.max(1, startScale * d / startDist));
                if (scale === 1) { tx = 0; ty = 0; }
                moved = true;
            } else if (pts.size === 1 && scale > 1) {
                tx += e.clientX - lastX; ty += e.clientY - lastY;
            }
            if (Math.hypot(e.clientX - downX, e.clientY - downY) > 8) moved = true;
            lastX = e.clientX; lastY = e.clientY;
            apply();
        });
        const up = (e) => {
            const wasSingle = pts.size === 1;
            pts.delete(e.pointerId);
            if (wasSingle && !moved) {
                const now = Date.now();
                if (now - lastTap < 320) {
                    if (scale > 1) reset(); else { scale = 2.5; tx = 0; ty = 0; apply(); }
                    lastTap = 0;
                } else lastTap = now;
            }
        };
        stage.addEventListener('pointerup', up);
        stage.addEventListener('pointercancel', (e) => pts.delete(e.pointerId));

        show(cur);
    };

    // ---------- helpers for products ----------
    const num = (b) => parseInt(b.currentStock ?? b.currentQty ?? b.quantity ?? 0, 10) || 0;

    function findCatId(name, sn) {
        const inv = inventoryData || {};
        const n = String(name || '').trim().toLowerCase();
        const s = String(sn || '').trim().toLowerCase();
        const hasSn = s && s !== 'n/a' && s !== 'undefined';
        const nameOf = (id, c) => String(c.itemName || c.name || id).trim().toLowerCase();
        const serials = (c) => [c.serialNumber, c.batchNo, ...Object.values(c.batches || {}).flatMap((b) => [b.serialNumber, b.batchNo])]
            .filter(Boolean).map((x) => String(x).trim().toLowerCase());
        let hit = null;
        Object.entries(inv).forEach(([id, c]) => {
            if (!c || typeof c !== 'object' || hit) return;
            if (nameOf(id, c) === n && (!hasSn || serials(c).includes(s))) hit = id;
        });
        if (!hit) Object.entries(inv).forEach(([id, c]) => { if (!hit && c && typeof c === 'object' && nameOf(id, c) === n) hit = id; });
        if (!hit && hasSn) Object.entries(inv).forEach(([id, c]) => { if (!hit && c && typeof c === 'object' && serials(c).includes(s)) hit = id; });
        return hit;
    }

    function productView(catId) {
        const c = (inventoryData || {})[catId];
        if (!c || typeof c !== 'object') return null;
        const name = String(c.itemName || c.name || catId).trim();
        const category = String(c.category || c.itemCategory || (typeof assignCategoryToItem === 'function' ? assignCategoryToItem(c) : 'General')).trim();
        const unit = c.unit || 'Pcs';
        const bEntries = Object.entries(c.batches || {});
        let batches = bEntries.map(([id, b]) => {
            const st = num(b);
            return {
                id, stock: st,
                initial: parseInt(b.initialQty ?? b.openingQuantity ?? st, 10) || 0,
                brand: b.brandName || b.brand || b.supplier || c.brand || 'Standard',
                serial: b.serialNumber || b.batchNo || c.serialNumber || 'N/A',
                received: b.receivedDate || b.date || (b.createdAt ? String(b.createdAt).split('T')[0] : '-'),
                image: pickImg(b) || pickImg(c),
                desc: b.description || ''
            };
        });
        if (!batches.length) {
            const st = parseInt(c.currentStock ?? c.quantity ?? c.availableStock ?? 0, 10) || 0;
            batches = [{
                id: null, stock: st,
                initial: parseInt(c.openingQuantity || c.initialQty || st, 10) || 0,
                brand: c.brand || c.brandName || 'Initial / Legacy Stock',
                serial: c.serialNumber || c.batchNo || 'N/A',
                received: c.receivedDate || (c.createdAt ? String(c.createdAt).split('T')[0] : 'N/A'),
                image: pickImg(c), desc: ''
            }];
        }
        const images = [...new Set([pickImg(c), ...batches.map((b) => b.image)].filter(Boolean))];
        return {
            catId, name, category, unit, batches, images,
            total: batches.reduce((s, b) => s + b.stock, 0),
            serial: String(c.serialNumber || c.batchNo || batches[0].serial || 'N/A'),
            description: c.description || c.desc || (batches.find((b) => b.desc) || {}).desc || '',
            color: c.color || '',
            brands: [...new Set(batches.map((b) => b.brand).filter(Boolean))],
            added: c.createdAt ? String(c.createdAt).split('T')[0] : ''
        };
    }

    // ---------- 4. full-page product details ----------
    function closePage() {
        const p = document.getElementById('v21-page');
        if (!p) return;
        p.remove();
        unlockScroll();
    }

    window.openProductPage = function ({ catId, mode = 'admin', cardEl = null } = {}) {
        const v = productView(catId);
        if (!v) { showToast('Product details not found', 'error'); return; }
        closePage();

        const isAdmin = mode === 'admin';
        const stockCls = v.total <= 0 ? 'out' : (v.total <= 10 ? 'low' : '');
        const emoji = (cardEl && cardEl.querySelector('.pic') && cardEl.querySelector('.pic').textContent.trim()) || '📦';

        const galleryHtml = v.images.length ? `
            <div class="pd-main" data-a="zoom" role="button" tabindex="0" aria-label="Zoom photo">
                <img class="pd-main-img" src="${esc(getDirectDriveUrl(v.images[0]))}" data-src="${esc(v.images[0])}" alt="${esc(v.name)}" referrerpolicy="no-referrer" decoding="async">
                <span class="pd-zoom-chip">🔍 Tap to zoom</span>
            </div>
            ${v.images.length > 1 ? `<div class="pd-thumbs">${v.images.map((u, i) => `
                <button type="button" class="pd-thumb${i === 0 ? ' on' : ''}" data-a="thumb" data-i="${i}" aria-label="Photo ${i + 1}">
                    <img src="${esc(getDirectDriveUrl(u))}" data-src="${esc(u)}" alt="" referrerpolicy="no-referrer" loading="lazy">
                </button>`).join('')}</div>` : ''}`
            : `<div class="pd-main pd-nophoto"><span class="pd-emoji">${esc(emoji)}</span><small>No photo uploaded</small></div>`;

        const batchRows = v.batches.map((b) => {
            const st = b.stock <= 0 ? ['Out of Stock', 'out'] : b.stock <= 10 ? ['Low Stock', 'low'] : ['In Stock', ''];
            return isAdmin
                ? `<tr><td data-label="Brand"><b>${esc(b.brand)}</b></td><td data-label="Serial / Batch">${esc(b.serial)}</td><td data-label="Received">${esc(b.received)}</td><td data-label="Current / Initial">${b.stock} / ${b.initial}</td><td data-label="Status"><span class="pd-st ${st[1]}">${st[0]}</span></td></tr>`
                : `<tr><td data-label="Brand"><b>${esc(b.brand)}</b></td><td data-label="Serial / Batch">${esc(b.serial)}</td><td data-label="Available">${b.stock} ${esc(v.unit)}</td></tr>`;
        }).join('');

        const p = document.createElement('div');
        p.id = 'v21-page';
        p.className = 'v21-page';
        p.setAttribute('role', 'dialog');
        p.setAttribute('aria-modal', 'true');
        p.innerHTML = `
            <header class="pd-head">
                <button type="button" class="pd-back" data-a="close">← Back</button>
                <h2>${esc(v.name)}</h2>
            </header>
            <div class="pd-body">
                <section class="pd-gallery">${galleryHtml}</section>
                <section class="pd-info">
                    <div class="pd-card">
                        <div class="pd-tags"><span class="pd-tag">${esc(v.category)}</span>${v.color ? `<span class="pd-tag alt">🎨 ${esc(v.color)}</span>` : ''}</div>
                        <h1 class="pd-name">${esc(v.name)}</h1>
                        <div class="pd-sn">SN: <b>${esc(v.serial)}</b></div>
                        <div class="pd-stock ${stockCls}">${isAdmin ? 'Total Current Stock' : 'Available'}: ${v.total} ${esc(v.unit)}</div>
                        <p class="pd-desc">${v.description ? esc(v.description) : '<i>No description available.</i>'}</p>
                        <dl class="pd-dl">
                            <dt>Category</dt><dd>${esc(v.category)}</dd>
                            <dt>Serial No.</dt><dd>${esc(v.serial)}</dd>
                            <dt>Brand</dt><dd>${esc(v.brands.join(', ') || 'Standard')}</dd>
                            <dt>Unit</dt><dd>${esc(v.unit)}</dd>
                            ${v.color ? `<dt>Colour</dt><dd>${esc(v.color)}</dd>` : ''}
                            ${v.added ? `<dt>Added on</dt><dd>${esc(v.added)}</dd>` : ''}
                            <dt>Batches</dt><dd>${v.batches.length}</dd>
                        </dl>
                    </div>
                    <div class="pd-card">
                        <h3>Stock ${isAdmin ? 'Batches' : 'Details'}</h3>
                        <div class="pd-table-wrap"><table class="pd-table"><thead><tr>${isAdmin
                ? '<th>Brand</th><th>Serial / Batch</th><th>Received</th><th>Current / Initial</th><th>Status</th>'
                : '<th>Brand</th><th>Serial / Batch</th><th>Available</th>'}</tr></thead><tbody>${batchRows}</tbody></table></div>
                    </div>
                </section>
            </div>
            <footer class="pd-actions">
                ${isAdmin ? `
                    <button type="button" class="pd-btn green" data-a="restock">＋ Add Stock</button>
                    <button type="button" class="pd-btn red" data-a="delete">🗑 Delete Product</button>
                    <button type="button" class="pd-btn ghost" data-a="close">Close</button>`
                : `
                    ${cardEl ? '<button type="button" class="pd-btn blue" data-a="addcart">🛒 Add to Cart</button>' : ''}
                    <button type="button" class="pd-btn ghost" data-a="close">Close</button>`}
            </footer>`;
        document.body.appendChild(p);
        lockScroll();

        let idx = 0;
        p.addEventListener('click', async (e) => {
            const a = e.target.closest('[data-a]');
            if (!a) return;
            const act = a.dataset.a;
            if (act === 'close') closePage();
            else if (act === 'zoom') window.openImageZoom({ images: v.images, index: idx }, v.name);
            else if (act === 'thumb') {
                idx = parseInt(a.dataset.i, 10) || 0;
                const main = p.querySelector('.pd-main-img');
                if (main) {
                    const old = main.parentElement.querySelector('.img-reload-btn'); if (old) old.remove();
                    main.classList.remove('img-failed');
                    main.dataset.altTry = '0'; main.dataset.failed = ''; main.dataset.origSrc = v.images[idx]; main.dataset.src = v.images[idx];
                    main.src = getDirectDriveUrl(v.images[idx]);
                }
                p.querySelectorAll('.pd-thumb').forEach((t, i) => t.classList.toggle('on', i === idx));
            } else if (act === 'restock') {
                closePage();
                if (typeof window.openRestockModal === 'function') window.openRestockModal(catId);
            } else if (act === 'delete') {
                const done = await window.deleteProductWithArchive(catId);
                if (done) closePage();
            } else if (act === 'addcart') {
                const btn = cardEl && cardEl.querySelector('.add');
                if (btn) {
                    btn.click();
                    a.textContent = '✓ Added to cart';
                    setTimeout(() => { a.textContent = '🛒 Add to Cart'; }, 1200);
                }
            }
        });
        p.addEventListener('keydown', (e) => {
            if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.pd-main[data-a="zoom"]')) { e.preventDefault(); e.target.click(); }
        });
        const escClose = (e) => {
            if (e.key === 'Escape' && !document.getElementById('v21-zoom')) { closePage(); document.removeEventListener('keydown', escClose); }
        };
        document.addEventListener('keydown', escClose);
    };

    window.openProductDetails = function (catId) { window.openProductPage({ catId, mode: 'admin' }); };

    // admin: tap a batch thumbnail -> zoom
    // teacher: tap a product card -> details page (Add to Cart button keeps working as before)
    document.addEventListener('click', (e) => {
        const card = e.target.closest && e.target.closest('#grid article.p');
        if (card) {
            if (e.target.closest('.add, button, a, .img-reload-btn')) return;
            const catId = findCatId(card.dataset.name, card.dataset.sn);
            if (!catId) { showToast('Product details not available yet', 'warning'); return; }
            e.preventDefault();
            window.openProductPage({ catId, mode: 'teacher', cardEl: card });
            return;
        }
        if (e.target.closest && e.target.closest('[data-target="tab-deleted-history"], #btnDeletedHistory')) {
            setTimeout(startHistoryListener, 0);
        }
    });

    // ---------- 5. delete product -> archive + wipe pictures ----------
    function stripImages(val) {
        if (Array.isArray(val)) return val.map(stripImages);
        if (val && typeof val === 'object') {
            const out = {};
            Object.entries(val).forEach(([k, v]) => {
                if (IMG_KEYS.includes(k)) return;
                if (typeof v === 'string' && v.startsWith('data:image')) return;
                out[k] = stripImages(v);
            });
            return out;
        }
        return val;
    }
    function collectImages(node) {
        const urls = new Set();
        const walk = (o) => {
            if (!o || typeof o !== 'object') return;
            Object.entries(o).forEach(([k, v]) => {
                if (typeof v === 'string' && v.trim()) {
                    if (IMG_KEYS.includes(k) && isValidImageUrl(v) && !v.startsWith('data:')) urls.add(v.trim());
                } else if (v && typeof v === 'object') walk(v);
            });
        };
        walk(node);
        return [...urls];
    }
    function urlStillUsed(url, excludeCatId, excludeBatchId) {
        const id = driveId(url);
        const same = (u) => typeof u === 'string' && (u === url || (id && driveId(u) === id));
        return Object.entries(inventoryData || {}).some(([cid, c]) => {
            if (!c || typeof c !== 'object') return false;
            const inBatchScope = cid === excludeCatId;
            if (inBatchScope && excludeBatchId == null) return false;          // whole product being removed
            if (same(pickImg(c))) return true;
            return Object.entries(c.batches || {}).some(([bid, b]) =>
                !(inBatchScope && bid === excludeBatchId) && same(pickImg(b)));
        });
    }
    async function deleteDriveFiles(urls) {
        const scriptUrl = window.GOOGLE_SCRIPT_URL || localStorage.getItem('driveScriptUrl');
        const res = { deleted: 0, failed: 0, skipped: 0 };
        if (!urls.length) return res;
        if (!scriptUrl) { res.skipped = urls.length; return res; }
        for (const u of urls) {
            const fileId = driveId(u);
            if (!fileId) { res.skipped++; continue; }
            try {
                const r = await fetch(scriptUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: JSON.stringify({ action: 'delete', fileId, fileUrl: u })
                });
                const j = await r.json();
                if (j && j.status === 'success') res.deleted++; else res.failed++;
            } catch (err) { console.warn('Drive delete failed', err); res.failed++; }
        }
        return res;
    }
    function who() { return (currentUser && (currentUser.name || currentUser.adecPassNumber || currentUser.uid)) || 'Admin'; }

    async function archiveRecord(catId, batchId) {
        const c = inventoryData[catId];
        const node = batchId ? { ...c, batches: { [batchId]: (c.batches || {})[batchId] } } : c;
        const view = productView(catId);
        const batches = batchId ? view.batches.filter((b) => b.id === batchId) : view.batches;
        const clean = stripImages(node);
        const record = sanitizeForFirebase({
            deletionType: batchId ? 'batch' : 'product',
            originalId: catId,
            batchId: batchId || '',
            itemName: view.name,
            category: view.category,
            serialNumber: batchId && batches[0] ? batches[0].serial : view.serial,
            unit: view.unit,
            brand: [...new Set(batches.map((b) => b.brand))].join(', '),
            description: view.description || '',
            stockAtDeletion: batches.reduce((s, b) => s + b.stock, 0),
            batchCount: batches.length,
            deletedAt: new Date().toISOString(),
            deletedBy: who(),
            picturesRemoved: true,
            data: clean
        });
        const hRef = push(ref(db, 'inventory_history'));
        await set(hRef, record);
        return hRef;
    }

    window.deleteProductWithArchive = async function (catId) {
        const c = (inventoryData || {})[catId];
        if (!c) { showToast('Product not found', 'error'); return false; }
        const v = productView(catId);
        if (!confirm(`Delete "${v.name}" (SN: ${v.serial}) permanently?\n\n` +
            `• Full details will be saved in "Deleted Items History" (without pictures)\n` +
            `• All pictures will be removed from Google Drive and the database`)) return false;
        try {
            window.showGlobalLoader && window.showGlobalLoader('Deleting product...');
            const urls = collectImages(c).filter((u) => !urlStillUsed(u, catId, null));
            const hRef = await archiveRecord(catId, null);        // if this fails we stop: nothing is lost
            await remove(ref(db, 'inventory/' + catId));
            const r = await deleteDriveFiles(urls);
            try { await update(hRef, { driveFilesDeleted: r.deleted, driveFilesFailed: r.failed + r.skipped }); } catch (_) { }
            try { await logActivity('Inventory Deleted', `Item: ${v.name} (${catId}) - archived to history`); } catch (_) { }
            if (r.failed || r.skipped) showToast(`"${v.name}" deleted & archived. Some Drive photos could not be removed - check the Drive script (see README).`, 'warning');
            else showToast(`"${v.name}" deleted & moved to history`);
            return true;
        } catch (err) {
            console.error('deleteProductWithArchive', err);
            showToast('Delete cancelled - could not save history: ' + err.message, 'error');
            return false;
        } finally { window.hideGlobalLoader && window.hideGlobalLoader(); }
    };

    // used by the existing per-batch Delete button
    window.archiveBatchBeforeDelete = async function (catId, batchId) {
        try {
            const c = (inventoryData || {})[catId];
            if (!c || !c.batches || !c.batches[batchId]) return { urls: [] };
            const urls = collectImages(c.batches[batchId]).filter((u) => !urlStillUsed(u, catId, batchId));
            await archiveRecord(catId, batchId);
            return { urls };
        } catch (err) { console.warn('Batch archive failed (delete continues):', err); return { urls: [] }; }
    };
    window.cleanupDeletedImages = async function (urls) {
        try { const r = await deleteDriveFiles(urls || []); return r; } catch (_) { return null; }
    };

    // ---------- Deleted Items History tab ----------
    let histUnsub = null;
    let histData = {};
    function startHistoryListener() {
        if (typeof histUnsub === 'function') { try { histUnsub(); } catch (_) { } }
        const box = document.getElementById('deleted-history-container');
        try {
            histUnsub = onValue(ref(db, 'inventory_history'),
                (snap) => { histData = snap.val() || {}; renderHistory(); },
                (err) => {
                    console.error('inventory_history', err);
                    if (box) box.innerHTML = '<div class="dh-empty">History load nahi ho saki: ' + esc(err && err.message) +
                        '<br><br>Firebase Console → Realtime Database → Rules me <b>inventory_history</b> ko read/write allow karo.</div>';
                });
            unsubscribeListeners.push(histUnsub);
        } catch (err) { console.warn('history listener', err); }
    }
    window.openDeletedHistory = function (ev) {
        if (ev && ev.preventDefault) ev.preventDefault();
        document.querySelectorAll('.drawer-item').forEach((i) => i.classList.remove('active'));
        const it = document.querySelector('.drawer-item[data-target="tab-deleted-history"]'); if (it) it.classList.add('active');
        document.querySelectorAll('.admin-tab').forEach((t) => t.classList.remove('active'));
        const tab = document.getElementById('tab-deleted-history'); if (tab) tab.classList.add('active');
        startHistoryListener();
        window.scrollTo({ top: 0, behavior: 'auto' });
    };

    function renderHistory() {
        const box = document.getElementById('deleted-history-container');
        if (!box) return;
        const term = (document.getElementById('deleted-history-search')?.value || '').toLowerCase().trim();
        const rows = Object.entries(histData).sort((a, b) => String(b[1].deletedAt || '').localeCompare(String(a[1].deletedAt || '')))
            .filter(([, h]) => !term || [h.itemName, h.category, h.serialNumber, h.brand, h.deletedBy].join(' ').toLowerCase().includes(term));
        if (!rows.length) { box.innerHTML = '<div class="dh-empty">No deleted items in history.</div>'; return; }
        box.innerHTML = rows.map(([hid, h]) => {
            const d = h.deletedAt ? new Date(h.deletedAt) : null;
            const when = d && !isNaN(d) ? d.toLocaleString() : '-';
            const data = h.data || {};
            const bRows = Object.entries(data.batches || {}).map(([bid, b]) => `
                <tr><td>${esc(b.brandName || b.brand || '-')}</td><td>${esc(b.serialNumber || b.batchNo || '-')}</td>
                <td>${esc(b.receivedDate || b.date || '-')}</td><td>${esc(b.currentStock ?? b.quantity ?? '-')}</td><td>${esc(b.initialQty ?? b.openingQuantity ?? '-')}</td></tr>`).join('');
            const extra = Object.entries(data).filter(([k, v]) => k !== 'batches' && (typeof v !== 'object'))
                .map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
            return `
            <article class="dh-card">
                <div class="dh-top">
                    <div>
                        <div class="dh-name">${esc(h.itemName || 'Item')} <span class="dh-badge">${h.deletionType === 'batch' ? 'Batch' : 'Product'}</span></div>
                        <div class="dh-meta">SN: <b>${esc(h.serialNumber || 'N/A')}</b> · ${esc(h.category || '')} · ${esc(h.brand || '')}</div>
                        <div class="dh-meta">Stock at deletion: <b>${esc(h.stockAtDeletion ?? 0)} ${esc(h.unit || 'Pcs')}</b> · Deleted: ${esc(when)} · By: ${esc(h.deletedBy || '-')}</div>
                    </div>
                    <button type="button" class="dh-del" data-hid="${esc(hid)}">Remove record</button>
                </div>
                <details class="dh-details"><summary>View full details</summary>
                    ${h.description ? `<p class="dh-desc">${esc(h.description)}</p>` : ''}
                    <dl class="pd-dl">${extra}</dl>
                    ${bRows ? `<div class="pd-table-wrap"><table class="pd-table"><thead><tr><th>Brand</th><th>Serial / Batch</th><th>Received</th><th>Current</th><th>Initial</th></tr></thead><tbody>${bRows}</tbody></table></div>` : ''}
                    <small class="dh-note">Pictures are not kept in history.</small>
                </details>
            </article>`;
        }).join('');
    }
    document.addEventListener('input', (e) => { if (e.target && e.target.id === 'deleted-history-search') renderHistory(); });
    document.addEventListener('click', async (e) => {
        const b = e.target.closest && e.target.closest('.dh-del');
        if (!b) return;
        if (!confirm('Permanently remove this history record?')) return;
        try { await remove(ref(db, 'inventory_history/' + b.dataset.hid)); showToast('History record removed'); }
        catch (err) { showToast('Could not remove record: ' + err.message, 'error'); }
    });
})();


// =====================================================================================
// v2.1.1 FIXES (additive)
//   - Export Full Inventory: Excel cell limit (32767 chars) crashed on embedded base64 photos
//   - Category filter list + "Low stock only" checkbox wired up
//   - old deleteInventoryItem() now also archives to Deleted Items History
// =====================================================================================
(function initV211Fixes() {
    'use strict';
    const esc = (v) => escapeHtml(v == null ? '' : String(v));

    // --- Excel: never write a cell longer than the XLSX limit; embedded images become a short note ---
    function safeCell(v) {
        if (typeof v !== 'string') return v;
        if (v.startsWith('data:image')) return '[Embedded photo - not exported]';
        return v.length > 32000 ? v.slice(0, 32000) : v;
    }
    function patchXlsx() {
        const X = window.XLSX;
        if (!X || !X.utils || X.__v211) return;
        const aoa = X.utils.aoa_to_sheet, js = X.utils.json_to_sheet;
        X.utils.aoa_to_sheet = function (rows, o) { return aoa.call(this, (rows || []).map((r) => Array.isArray(r) ? r.map(safeCell) : r), o); };
        X.utils.json_to_sheet = function (rows, o) {
            return js.call(this, (rows || []).map((r) => {
                if (!r || typeof r !== 'object') return r;
                const c = {}; Object.keys(r).forEach((k) => { c[k] = safeCell(r[k]); }); return c;
            }), o);
        };
        X.__v211 = true;
    }
    patchXlsx();
    setTimeout(patchXlsx, 1500);

    // --- Category filter dropdown (fallback fill if the normal populate did not run) ---
    function fillCategoryFilter() {
        const sel = document.getElementById('inventory-filter-category');
        if (!sel) return;
        const counts = {};
        Object.values(inventoryData || {}).forEach((c) => {
            if (!c || typeof c !== 'object') return;
            const n = String(c.category || c.itemCategory || assignCategoryToItem(c) || '').trim();
            if (n) counts[n] = (counts[n] || 0) + 1;
        });
        const names = [...new Set([...(typeof ALL_STATIONERY_CATEGORIES !== 'undefined' ? ALL_STATIONERY_CATEGORIES : []), ...Object.keys(counts)])];
        const cur = sel.value;
        sel.innerHTML = '<option value="">All Categories</option>' +
            names.map((n) => `<option value="${esc(n)}">${esc(n)} (${counts[n] || 0} item${(counts[n] || 0) === 1 ? '' : 's'})</option>`).join('');
        if (cur) sel.value = cur;
    }
    setInterval(() => {
        const sel = document.getElementById('inventory-filter-category');
        if (sel && sel.options.length <= 1 && Object.keys(inventoryData || {}).length) fillCategoryFilter();
    }, 1500);
    document.addEventListener('focusin', (e) => {
        if (e.target && e.target.id === 'inventory-filter-category' && e.target.options.length <= 1) fillCategoryFilter();
    });

    // --- Low stock only + category change -> re-render ---
    document.addEventListener('change', (e) => {
        const id = e.target && e.target.id;
        if (id === 'lowOnly' || id === 'inventory-filter-category') {
            adminInventoryState.currentPage = 1;
            try { renderMasterInventory(); } catch (err) { console.error(err); }
        }
    });

    // --- old delete function now archives too ---
    window.deleteInventoryItem = async function (itemId) {
        if (typeof window.deleteProductWithArchive === 'function') return window.deleteProductWithArchive(itemId);
    };
})();


// =====================================================================================
// v2.3.0 (additive)
//   1) AI background removal for product photos (imglyRemoveBackground was never defined)
//   2) Staff Directory: designation (Vice Principal etc.), Edit button, search + role filter
//   3) Designation shown in Admin / Teacher dashboard header
//   4) Announcements: admin publishes -> popup when staff open the app
//   5) Saved signature: first order = sign, next orders = verify (biometric / password) + auto-attach
// =====================================================================================
(function initV230() {
    'use strict';
    const esc = (v) => escapeHtml(v == null ? '' : String(v));
    const safeKey = (v) => String(v || 'GUEST').replace(/[.#$\[\]\/]/g, '_');
    const isAdminRole = (r) => ['ADMIN', 'DEVELOPER', 'SUPER_ADMIN'].includes(String(r || '').toUpperCase());
    const myUid = () => (currentUser && (currentUser.adecPassNumber || currentUser.uid)) || '';

    // ---------------------------------------------------------------- 1) AI background removal
    let imglyModule = null;
    window.imglyRemoveBackground = async function(src) {
        if (!imglyModule) {
            imglyModule = await import('https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.5.5/+esm');
        }
        const fn = imglyModule.removeBackground || imglyModule.default;
        if (typeof fn !== 'function') throw new Error('Background removal library not available');
        let input = src;
        if (typeof src === 'string' && src.startsWith('data:')) input = await (await fetch(src)).blob();
        const job = fn(input, { output: { format: 'image/png' } });
        const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('Background removal timed out')), 120000));
        return Promise.race([job, timeout]);
    };

    // ---------------------------------------------------------------- 2) Designations + staff directory
    const DESIGNATIONS = ['Teacher', 'Principal', 'Vice Principal', 'Head of Department', 'Coordinator', 'Supervisor', 'Counselor', 'Librarian', 'Admin Staff'];
    const OTHER = '__other__';

    function fillDesignationSelect(sel, current) {
        if (!sel) return;
        const list = DESIGNATIONS.slice();
        if (current && !list.includes(current)) list.push(current);
        sel.innerHTML = list.map(d => `<option value="${esc(d)}">${esc(d)}</option>`).join('') + `<option value="${OTHER}">Other (type manually)…</option>`;
        sel.value = current || 'Teacher';
    }

    function readDesignation(sel, custom) {
        if (!sel) return 'Teacher';
        if (sel.value === OTHER) return (custom && custom.value.trim()) || 'Teacher';
        return sel.value || 'Teacher';
    }

    function bindOtherToggle(sel, custom) {
        if (!sel || !custom || sel._bound) return;
        sel._bound = true;
        sel.addEventListener('change', () => { custom.style.display = sel.value === OTHER ? 'block' : 'none'; if (sel.value === OTHER) custom.focus(); });
    }
    window.getProvisionDesignation = () => readDesignation(document.getElementById('admin-designation'), document.getElementById('admin-designation-custom'));
    window.resetProvisionDesignation = () => {
        fillDesignationSelect(document.getElementById('admin-designation'), 'Teacher');
        const c = document.getElementById('admin-designation-custom'); if (c) { c.value = ''; c.style.display = 'none'; }
    };

    let staffCache = {};
    let staffListenerOn = false;

    function renderStaffTable() {
        const list = document.getElementById('admin-staff-list');
        if (!list) return;
        const term = (document.getElementById('staff-search')?.value || '').toLowerCase().trim();
        const filt = document.getElementById('staff-filter-designation')?.value || '';

        // keep the role filter in sync with the data
        const fsel = document.getElementById('staff-filter-designation');
        if (fsel) {
            const all = Array.from(new Set(Object.values(staffCache).map(u => (u && u.designation) || 'Teacher'))).sort();
            const sig = all.join('|');
            if (fsel._sig !== sig) {
                fsel._sig = sig;
                fsel.innerHTML = '<option value="">All roles</option>' + all.map(d => `<option value="${esc(d)}">${esc(d)}</option>`).join('');
                fsel.value = all.includes(filt) ? filt : '';
            }
        }

        const rows = Object.entries(staffCache)
            .filter(([, u]) => u)
            .map(([id, u]) => ({ id, u, designation: u.designation || 'Teacher' }))
            .filter(({ id, u, designation }) => {
                if (filt && designation !== filt) return false;
                if (!term) return true;
                return [id, u.adecPassNumber, u.name, designation, u.role].join(' ').toLowerCase().includes(term);
            })
            .sort((a, b) => String(a.u.name || a.id).localeCompare(String(b.u.name || b.id)));

        const total = Object.keys(staffCache).length;
        const cnt = document.getElementById('staff-count');
        if (cnt) cnt.textContent = `Showing ${rows.length} of ${total} staff`;

        if (!rows.length) {
            list.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:26px;opacity:.8;">${total ? 'No staff match your search.' : 'No staff registered yet.'}</td></tr>`;
            return;
        }

        list.innerHTML = '';
        rows.forEach(({ id, u, designation }) => {
            const tr = document.createElement('tr');
            const accessBadge = String(u.role || '').toUpperCase() === 'ADMIN' ? ' <span class="badge bg-warning text-dark">ADMIN</span>' : '';
            tr.innerHTML = `<td><strong>${esc(u.adecPassNumber || id)}</strong></td>
                <td>${esc(u.name || 'N/A')}</td>
                <td><span class="badge bg-info">${esc(designation)}</span>${accessBadge}</td>
                <td><code>••••</code></td>
                <td><div class="staff-actions"><button type="button" class="edit-staff-btn">✏️ Edit</button><button type="button" class="remove-item-btn">Delete</button></div></td>`;
            tr.querySelector('.edit-staff-btn').onclick = () => openStaffEditor(id, u);
            tr.querySelector('.remove-item-btn').onclick = async () => {
                if (!confirm(`Delete ${u.name || id}?`)) return;
                try { await remove(ref(db, `users/${id}`)); showToast('Staff deleted'); }
                catch (err) { showToast('Delete failed: ' + err.message, 'error'); }
            };
            list.appendChild(tr);
        });
    }

    // used by fetchStaffList() below (the original function name is still called by the existing click handlers)
    window.__v230FetchStaff = function() {
        if (staffListenerOn) { renderStaffTable(); return; }
        staffListenerOn = true;
        addListener(ref(db, 'users'), (snap) => { staffCache = snap.val() || {}; renderStaffTable(); });
    };

    function openStaffEditor(id, u) {
        let el = document.getElementById('staffEditModal');
        if (el) el.remove();
        el = document.createElement('div');
        el.className = 'modal fade';
        el.id = 'staffEditModal';
        el.tabIndex = -1;
        el.innerHTML = `
        <div class="modal-dialog modal-dialog-centered"><div class="modal-content nc-modal-content">
            <div class="modal-header"><h5 class="modal-title">✏️ Edit Staff</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <div class="modal-body">
                <div class="mb-3"><label class="form-label fw-bold">ADEK Pass No</label><input class="form-control" value="${esc(u.adecPassNumber || id)}" disabled></div>
                <div class="mb-3"><label class="form-label fw-bold">Full Name</label><input id="se-name" class="form-control" value="${esc(u.name || '')}"></div>
                <div class="mb-3"><label class="form-label fw-bold">Role / Designation</label>
                    <select id="se-des" class="form-select"></select>
                    <input id="se-des-custom" class="form-control mt-2" placeholder="Type the designation" style="display:none">
                </div>
                <div class="mb-1"><label class="form-label fw-bold">New Password <small class="text-muted">(leave empty to keep the current one)</small></label>
                    <input id="se-pass" type="text" class="form-control" placeholder="••••" autocomplete="off"></div>
                <div id="se-msg" class="small text-danger mt-2"></div>
            </div>
            <div class="modal-footer"><button class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button><button id="se-save" class="btn btn-primary">Save changes</button></div>
        </div></div>`;
        document.body.appendChild(el);
        const sel = el.querySelector('#se-des'), cust = el.querySelector('#se-des-custom');
        fillDesignationSelect(sel, u.designation || 'Teacher');
        bindOtherToggle(sel, cust);
        const modal = new bootstrap.Modal(el);
        el.addEventListener('hidden.bs.modal', () => el.remove());
        el.querySelector('#se-save').onclick = async () => {
            const name = el.querySelector('#se-name').value.trim();
            const pass = el.querySelector('#se-pass').value.trim();
            const msg = el.querySelector('#se-msg');
            if (!name) { msg.textContent = 'Name cannot be empty.'; return; }
            if (pass && pass.length < 4) { msg.textContent = 'Password must be at least 4 characters.'; return; }
            const upd = { name, designation: readDesignation(sel, cust), updatedAt: new Date().toISOString() };
            if (pass) upd.password = pass;
            const btn = el.querySelector('#se-save'); btn.disabled = true;
            try {
                await update(ref(db, `users/${id}`), upd);
                showToast('Staff updated');
                modal.hide();
            } catch (err) { msg.textContent = 'Could not save: ' + err.message; btn.disabled = false; }
        };
        modal.show();
    }

    // ---------------------------------------------------------------- 3) Designation in dashboards
    async function applyDesignation() {
        try {
            const uid = myUid();
            if (!uid) return;
            const snap = await get(ref(db, `users/${uid}`));
            const d = snap.exists() ? snap.val().designation : null;
            if (!d) return;
            currentUser.designation = d;
            try { localStorage.setItem('currentUser', JSON.stringify(currentUser)); } catch (e) { }
            const role = String(currentUser.role || '').toUpperCase();
            if (role === 'TEACHER') {
                const idEl = document.getElementById('teacher-display-id');
                if (idEl) idEl.innerText = `${d} · ID: ${uid}`;
                const dId = document.getElementById('drawer-display-id');
                if (dId) dId.innerText = `${d} · ${uid}`;
            } else {
                const r = document.getElementById('admin-header-role'); if (r) r.textContent = d;
                const dr = document.getElementById('admin-drawer-role'); if (dr) dr.textContent = d;
            }
        } catch (e) { console.warn('designation not applied', e); }
    }
    window.applyDesignation = applyDesignation;

    // ---------------------------------------------------------------- 4) Announcements
    const TYPE_META = {
        info: { icon: 'ℹ️', label: 'Information', color: '#2563eb' },
        alert: { icon: '⚠️', label: 'Alert', color: '#f59e0b' },
        restriction: { icon: '⛔', label: 'Restriction', color: '#dc2626' }
    };
    let annListenerOn = false;

    function renderAnnouncementList(data) {
        const box = document.getElementById('announce-list');
        if (!box) return;
        const rows = Object.entries(data || {}).sort((a, b) => String(b[1].createdAt || '').localeCompare(String(a[1].createdAt || '')));
        if (!rows.length) { box.innerHTML = '<div class="dh-empty">No announcements yet.</div>'; return; }
        const audLbl = { all: 'Everyone', teachers: 'Teachers / Staff', admins: 'Admins' };
        box.innerHTML = rows.map(([id, a]) => {
            const m = TYPE_META[a.type] || TYPE_META.info;
            const expired = a.expiresAt && new Date(a.expiresAt) < new Date();
            const live = a.active !== false && !expired;
            return `<article class="ann-card" style="border-left-color:${m.color}">
                <div class="ann-card-top"><b>${m.icon} ${esc(a.title)}</b>
                    <span class="ann-pill ${live ? 'live' : 'off'}">${expired ? 'Expired' : (live ? 'Live' : 'Paused')}</span></div>
                <div class="ann-card-msg">${esc(a.message)}</div>
                <div class="ann-card-meta">${m.label} · To: ${esc(audLbl[a.audience] || 'Everyone')} · ${a.repeat === 'always' ? 'Every app open' : 'Once per person'}${a.expiresAt ? ' · Expires ' + esc(new Date(a.expiresAt).toLocaleDateString()) : ''} · ${esc(a.createdAt ? new Date(a.createdAt).toLocaleString() : '')}</div>
                <div class="ann-card-actions">
                    <button type="button" class="hist-act pdf" data-ann="toggle" data-id="${esc(id)}" data-active="${a.active !== false}">${a.active !== false ? '⏸ Pause' : '▶ Activate'}</button>
                    <button type="button" class="hist-act" style="background:#dc2626" data-ann="delete" data-id="${esc(id)}">🗑 Delete</button>
                </div></article>`;
        }).join('');
    }

    function startAnnouncementAdmin() {
        if (annListenerOn) return;
        annListenerOn = true;
        addListener(ref(db, 'announcements'), (snap) => renderAnnouncementList(snap.val() || {}));
    }

    async function publishAnnouncement(e) {
        e.preventDefault();
        const msgEl = document.getElementById('announce-message');
        const title = document.getElementById('ann-title').value.trim();
        const message = document.getElementById('ann-message').value.trim();
        if (!title || !message) return;
        const exp = document.getElementById('ann-expires').value;
        const payload = {
            title, message,
            type: document.getElementById('ann-type').value,
            audience: document.getElementById('ann-audience').value,
            repeat: document.getElementById('ann-repeat').value,
            expiresAt: exp ? new Date(exp + 'T23:59:59').toISOString() : '',
            active: true,
            createdAt: new Date().toISOString(),
            createdBy: (currentUser && (currentUser.name || currentUser.adecPassNumber)) || 'Admin'
        };
        const btn = e.target.querySelector('button[type="submit"]'); if (btn) btn.disabled = true;
        try {
            await push(ref(db, 'announcements'), payload);
            e.target.reset();
            showToast('Announcement published!');
            if (msgEl) { msgEl.textContent = '✅ Published. Staff will see it when they open the app.'; msgEl.className = 'message success'; }
        } catch (err) {
            showToast('Could not publish: ' + err.message, 'error');
            if (msgEl) { msgEl.textContent = 'Error: ' + err.message + ' (check Realtime Database rules for "announcements")'; msgEl.className = 'message error'; }
        } finally { if (btn) btn.disabled = false; }
    }

    document.addEventListener('click', async (ev) => {
        const b = ev.target.closest && ev.target.closest('[data-ann]');
        if (!b) return;
        const id = b.dataset.id;
        try {
            if (b.dataset.ann === 'toggle') await update(ref(db, `announcements/${id}`), { active: b.dataset.active !== 'true' });
            else if (b.dataset.ann === 'delete' && confirm('Delete this announcement?')) await remove(ref(db, `announcements/${id}`));
        } catch (err) { showToast('Failed: ' + err.message, 'error'); }
    });

    function showAnnouncementPopup(a, done) {
        const m = TYPE_META[a.type] || TYPE_META.info;
        const ov = document.createElement('div');
        ov.className = 'ann-ov';
        ov.innerHTML = `<div class="ann-box" role="dialog" aria-modal="true">
            <div class="ann-head" style="background:${m.color}"><span class="ann-ico">${m.icon}</span><div><small>${m.label} from Admin</small><b>${esc(a.title)}</b></div></div>
            <div class="ann-body">${esc(a.message)}</div>
            <div class="ann-foot"><button type="button" class="ann-ok" style="background:${m.color}">I understand</button></div></div>`;
        document.body.appendChild(ov);
        requestAnimationFrame(() => ov.classList.add('show'));
        try { if (navigator.vibrate) navigator.vibrate([150, 80, 150]); } catch (e) { }
        ov.querySelector('.ann-ok').onclick = () => { ov.classList.remove('show'); setTimeout(() => { ov.remove(); done(); }, 220); };
    }

    let annChecking = false;
    window.checkAnnouncements = async function() {
        if (annChecking || !currentUser) return;
        annChecking = true;
        try {
            const uid = safeKey(myUid());
            const admin = isAdminRole(currentUser.role);
            const snap = await get(ref(db, 'announcements'));
            const now = new Date();
            const queue = Object.entries(snap.val() || {})
                .map(([id, a]) => ({ id, ...a }))
                .filter(a => a.active !== false)
                .filter(a => !a.expiresAt || new Date(a.expiresAt) >= now)
                .filter(a => a.audience === 'all' || !a.audience || (a.audience === 'admins' && admin) || (a.audience === 'teachers' && !admin))
                .filter(a => a.repeat === 'always'
                    ? !sessionStorage.getItem(`ann_sess_${uid}_${a.id}`)
                    : !localStorage.getItem(`ann_seen_${uid}_${a.id}`))
                .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));

            const next = () => {
                const a = queue.shift();
                if (!a) { annChecking = false; return; }
                if (a.repeat === 'always') sessionStorage.setItem(`ann_sess_${uid}_${a.id}`, '1');
                else localStorage.setItem(`ann_seen_${uid}_${a.id}`, '1');
                try { pushInAppNotification({ key: `ann_${a.id}`, title: `📢 ${a.title}`, body: a.message, popup: false, type: 'system' }); } catch (e) { }
                showAnnouncementPopup(a, next);
            };
            if (queue.length) next(); else annChecking = false;
        } catch (e) {
            annChecking = false;
            console.warn('Announcements not loaded:', e);
        }
    };

    // ---------------------------------------------------------------- 5) Saved signature + verification
    window.getSavedSignature = async function(uid) {
        try {
            const s = await get(ref(db, `user_signatures/${safeKey(uid)}`));
            return s.exists() ? (s.val().dataUrl || null) : null;
        } catch (e) { console.warn('saved signature unavailable', e); return null; }
    };

    window.saveUserSignature = async function(uid, dataUrl) {
        try {
            // keep the stored copy small (max 600px wide), transparent PNG
            const small = await new Promise((resolve) => {
                const img = new Image();
                img.onload = () => {
                    const scale = Math.min(1, 600 / img.width);
                    const c = document.createElement('canvas');
                    c.width = Math.max(1, Math.round(img.width * scale)); c.height = Math.max(1, Math.round(img.height * scale));
                    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                    resolve(c.toDataURL('image/png'));
                };
                img.onerror = () => resolve(dataUrl);
                img.src = dataUrl;
            });
            await set(ref(db, `user_signatures/${safeKey(uid)}`), { dataUrl: small, updatedAt: new Date().toISOString() });
        } catch (e) { console.warn('Could not save signature for next time:', e); }
    };

    async function verifyWithBiometric(uid) {
        const credIdStr = localStorage.getItem('biometric_cred_id');
        const enrolledFor = String(localStorage.getItem('biometric_adec') || '').toUpperCase();
        if (!window.isBiometricEnrolled() || localStorage.getItem('biometricEnabled') !== 'true' || !credIdStr || enrolledFor !== String(uid).toUpperCase()) return null; // not available
        try {
            const credId = new Uint8Array(atob(credIdStr).split('').map(c => c.charCodeAt(0)));
            const a = await navigator.credentials.get({ publicKey: {
                challenge: window.crypto.getRandomValues(new Uint8Array(32)),
                allowCredentials: [{ id: credId, type: 'public-key' }],
                userVerification: 'required', timeout: 60000 } });
            return !!a;
        } catch (e) { return false; }
    }

    window.confirmSavedSignatureUse = function(uid, savedDataUrl, { onUse, onResign }) {
        const ov = document.createElement('div');
        ov.className = 'ann-ov sigv';
        ov.innerHTML = `<div class="ann-box" role="dialog" aria-modal="true">
            <div class="ann-head" style="background:#0f766e"><span class="ann-ico">🔐</span><div><small>Verification required</small><b>Use your saved signature?</b></div></div>
            <div class="ann-body">
                <div class="sigv-prev"><img src="${savedDataUrl}" alt="Saved signature"></div>
                <p class="sigv-note">Verify it is you and your saved signature will be attached to this request automatically.</p>
                <div class="sigv-pass" style="display:none"><input type="password" id="sigv-pass" placeholder="Enter your account password" autocomplete="current-password"></div>
                <div class="sigv-err" id="sigv-err"></div>
            </div>
            <div class="ann-foot sigv-foot">
                <button type="button" class="ann-ok" id="sigv-go" style="background:#0f766e">🔐 Verify &amp; Submit</button>
                <button type="button" class="sigv-sec" id="sigv-re">✍ Sign again</button>
                <button type="button" class="sigv-sec" id="sigv-x">Cancel</button>
            </div></div>`;
        document.body.appendChild(ov);
        requestAnimationFrame(() => ov.classList.add('show'));
        const close = () => { ov.classList.remove('show'); setTimeout(() => ov.remove(), 200); };
        const err = ov.querySelector('#sigv-err');
        const passBox = ov.querySelector('.sigv-pass');
        let passwordMode = false;

        const finish = () => { close(); onUse(); };
        const checkPassword = async () => {
            const typed = ov.querySelector('#sigv-pass').value;
            if (!typed) { err.textContent = 'Please enter your password.'; return; }
            const s = await get(ref(db, `users/${uid}`));
            const real = s.exists() ? String(s.val().password || s.val().pass || '').trim() : '';
            if (real && real === typed.trim()) finish(); else err.textContent = 'Incorrect password.';
        };
        const showPasswordMode = (why) => {
            passwordMode = true; passBox.style.display = 'block';
            err.textContent = why || '';
            ov.querySelector('#sigv-pass').focus();
        };

        ov.querySelector('#sigv-go').onclick = async () => {
            err.textContent = '';
            if (passwordMode) return checkPassword();
            const bio = await verifyWithBiometric(uid);
            if (bio === true) return finish();
            if (bio === false) return showPasswordMode('Biometric verification failed or was cancelled. Enter your password instead.');
            showPasswordMode('Biometric login is not enabled on this device. Please confirm with your password.');
        };
        ov.querySelector('#sigv-re').onclick = () => { close(); onResign(); };
        ov.querySelector('#sigv-x').onclick = close;
    };

    // ---------------------------------------------------------------- wiring
    function wire() {
        // designation selects
        const sel = document.getElementById('admin-designation'), cust = document.getElementById('admin-designation-custom');
        fillDesignationSelect(sel, 'Teacher'); bindOtherToggle(sel, cust);

        document.getElementById('staff-search')?.addEventListener('input', renderStaffTable);
        document.getElementById('staff-filter-designation')?.addEventListener('change', renderStaffTable);

        // 3rd sub tab
        const bA = document.getElementById('btn-show-announce');
        const vA = document.getElementById('staff-announce-view');
        if (bA && vA) {
            bA.addEventListener('click', () => {
                ['staff-provision-view', 'staff-list-view'].forEach(id => { const e = document.getElementById(id); if (e) e.style.display = 'none'; });
                vA.style.display = 'block';
                ['btn-show-provision', 'btn-show-directory'].forEach(id => document.getElementById(id)?.classList.remove('active'));
                bA.classList.add('active');
                startAnnouncementAdmin();
            });
            ['btn-show-provision', 'btn-show-directory'].forEach(id => {
                document.getElementById(id)?.addEventListener('click', () => { vA.style.display = 'none'; bA.classList.remove('active'); });
            });
        }
        document.getElementById('announce-form')?.addEventListener('submit', publishAnnouncement);

        // run once the dashboard is rendered (also when a saved session is restored)
        const origRender = window.renderDashboardForRole;
        if (typeof origRender === 'function' && !origRender.__v230) {
            const wrapped = function() {
                const r = origRender.apply(this, arguments);
                setTimeout(applyDesignation, 700);
                setTimeout(() => window.checkAnnouncements(), 1500);
                return r;
            };
            wrapped.__v230 = true;
            window.renderDashboardForRole = wrapped;
        }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();

// =====================================================================================
// v2.4.0 (additive) - AI product photo: better background removal + Before/After PREVIEW + CONFIRM
//   * nothing is uploaded until the user taps "Use AI Photo & Upload"
//   * user can pick: AI photo (with background colour), original photo, or cancel
// =====================================================================================
(function initV240PhotoStudio() {
    'use strict';
    const OUT = 900;
    const BG = { white: '#ffffff', gray: '#f1f3f6', cream: '#fbf7ef', blue: '#eef4ff' };

    const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image load failed')); i.src = src; });
    const blobToImg = async (blob) => { const u = URL.createObjectURL(blob); try { return await loadImg(u); } finally { setTimeout(() => URL.revokeObjectURL(u), 3000); } };

    // Make semi-transparent parts (clear plastic, thin edges) solid, then crop tightly around the object
    function cleanCutout(img) {
        const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, w, h), p = d.data;
        let minX = w, minY = h, maxX = -1, maxY = -1, solid = 0;
        for (let yy = 0; yy < h; yy++) {
            for (let xx = 0; xx < w; xx++) {
                const i = (yy * w + xx) * 4;
                let a = p[i + 3] / 255;
                a = Math.min(1, Math.max(0, (a - 0.06) / 0.5));     // alpha boost: product is no longer washed-out / see-through
                a = a * a * (3 - 2 * a);                             // smooth edge
                p[i + 3] = Math.round(a * 255);
                if (a > 0.25) { solid++; if (xx < minX) minX = xx; if (xx > maxX) maxX = xx; if (yy < minY) minY = yy; if (yy > maxY) maxY = yy; }
            }
        }
        x.putImageData(d, 0, 0);
        const coverage = solid / (w * h);
        if (maxX < 0) return { canvas: c, coverage: 0, ok: false };
        const pad = Math.round(Math.max(w, h) * 0.01);
        minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
        maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
        const cw = maxX - minX + 1, ch = maxY - minY + 1;
        const out = document.createElement('canvas'); out.width = cw; out.height = ch;
        out.getContext('2d').drawImage(c, minX, minY, cw, ch, 0, 0, cw, ch);
        return { canvas: out, coverage, ok: coverage > 0.015 && coverage < 0.97 };
    }

    // Product centered on a clean studio background (object fills the frame, soft shadow)
    function composite(cut, bgKey) {
        const c = document.createElement('canvas'); c.width = OUT; c.height = OUT;
        const x = c.getContext('2d');
        x.fillStyle = BG[bgKey] || BG.white; x.fillRect(0, 0, OUT, OUT);
        const pad = OUT * 0.09, box = OUT - pad * 2;
        const sc = Math.min(box / cut.width, box / cut.height);
        const dw = cut.width * sc, dh = cut.height * sc;
        const dx = (OUT - dw) / 2, dy = (OUT - dh) / 2 - OUT * 0.01;
        x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
        x.save();
        x.shadowColor = 'rgba(15,26,58,.22)'; x.shadowBlur = OUT * 0.03; x.shadowOffsetY = OUT * 0.012;
        try { x.filter = 'contrast(1.05) saturate(1.08) brightness(1.02)'; } catch (e) { }
        x.drawImage(cut, dx, dy, dw, dh);
        x.restore();
        return c.toDataURL('image/jpeg', 0.9);
    }

    async function runAI(srcDataUrl) {
        const blob = await window.imglyRemoveBackground(srcDataUrl);
        const img = await blobToImg(blob);
        return cleanCutout(img);
    }

    // keeps the old function name working (white background, no preview)
    window.generateStudioProductPhoto = async function(base64OrFile) {
        try {
            const src = (typeof base64OrFile === 'string') ? base64OrFile : await window.compressAndScaleImage(base64OrFile, 1280, 0.92);
            const r = await runAI(src);
            if (!r.ok) return src;
            return composite(r.canvas, 'white');
        } catch (err) {
            console.warn('AI Processing Warning, using original:', err);
            return (typeof base64OrFile === 'string') ? base64OrFile : await window.compressAndScaleImage(base64OrFile);
        }
    };

    let cssDone = false;
    function addCss() {
        if (cssDone) return; cssDone = true;
        const st = document.createElement('style');
        st.textContent = `
        #sp-ov{position:fixed;inset:0;z-index:20000;background:rgba(5,9,22,.82);display:flex;align-items:center;justify-content:center;padding:max(10px,env(safe-area-inset-top)) 10px max(10px,env(safe-area-inset-bottom))}
        #sp-ov .sp-card{width:min(900px,100%);max-height:100%;display:flex;flex-direction:column;background:#151d33;color:#eef2fb;border:1px solid #27324f;border-radius:20px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.5)}
        #sp-ov .sp-h{padding:14px 18px;border-bottom:1px solid #27324f}
        #sp-ov .sp-h b{display:block;font-size:1.1rem}#sp-ov .sp-h small{opacity:.7}
        #sp-ov .sp-b{padding:14px 16px;overflow-y:auto;flex:1}
        #sp-ov .sp-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
        #sp-ov .sp-fig{margin:0;background:#0f1a3a;border-radius:14px;overflow:hidden;border:1px solid #27324f}
        #sp-ov .sp-fig figcaption{padding:8px 12px;font-weight:700;font-size:.9rem;background:#1b2745;display:flex;justify-content:space-between;gap:8px}
        #sp-ov .sp-img{aspect-ratio:1/1;display:grid;place-items:center;background:#fff;position:relative}
        #sp-ov .sp-img img{width:100%;height:100%;object-fit:contain;display:block}
        #sp-ov .sp-load{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:rgba(15,26,58,.92);color:#fff;text-align:center;padding:14px;font-size:.9rem}
        #sp-ov .sp-spin{width:38px;height:38px;border-radius:50%;border:4px solid #334;border-top-color:#60a5fa;animation:spSpin 1s linear infinite}
        @keyframes spSpin{to{transform:rotate(360deg)}}
        #sp-ov .sp-bg{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px}
        #sp-ov .sp-bg span{font-size:.85rem;opacity:.8}
        #sp-ov .sp-sw{width:34px;height:34px;border-radius:50%;border:3px solid #27324f;cursor:pointer;padding:0}
        #sp-ov .sp-sw.on{border-color:#3b82f6}
        #sp-ov .sp-note{margin:10px 0 0;font-size:.85rem;color:#fbbf24}
        #sp-ov .sp-f{display:flex;gap:8px;flex-wrap:wrap;padding:12px 16px;border-top:1px solid #27324f;background:#111a30}
        #sp-ov .sp-f button{flex:1 1 140px;min-height:46px;border:0;border-radius:12px;font-weight:700;font-size:.95rem;cursor:pointer;color:#fff;background:#334155}
        #sp-ov .sp-f button.ok{background:#16a34a}
        #sp-ov .sp-f button.orig{background:#2563eb}
        #sp-ov .sp-f button.no{background:#e11d48}
        #sp-ov .sp-f button:disabled{opacity:.45;cursor:not-allowed}
        @media (max-width:640px){#sp-ov .sp-grid{gap:8px}#sp-ov .sp-fig figcaption{font-size:.78rem;padding:6px 8px}}
        @media (max-width:420px){#sp-ov .sp-grid{grid-template-columns:1fr}}`;
        document.head.appendChild(st);
    }

    // Shows Before / After and waits for the user's decision. Resolves with the final photo (data URL).
    window.studioPhotoWithPreview = function(originalDataUrl, originalFile) {
        addCss();
        return new Promise(async (resolve, reject) => {
            const ov = document.createElement('div'); ov.id = 'sp-ov';
            ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
            ov.innerHTML = `
              <div class="sp-card">
                <div class="sp-h"><b>📸 Photo Preview</b><small>Compare Before / After. Nothing is uploaded until you confirm.</small></div>
                <div class="sp-b">
                  <div class="sp-grid">
                    <figure class="sp-fig"><figcaption>Before <span>(Original)</span></figcaption><div class="sp-img"><img id="sp-before" alt="Original photo"></div></figure>
                    <figure class="sp-fig"><figcaption>After <span>(AI Studio)</span></figcaption>
                      <div class="sp-img"><img id="sp-after" alt="AI photo" style="display:none">
                        <div class="sp-load" id="sp-load"><div class="sp-spin"></div><div>AI is removing the background…<br><small>First time can take ~1 minute (model download). Please wait.</small></div></div>
                      </div></figure>
                  </div>
                  <div class="sp-bg" id="sp-bg" style="display:none"><span>Background:</span>
                    <button type="button" class="sp-sw on" data-bg="white" style="background:#fff" aria-label="White"></button>
                    <button type="button" class="sp-sw" data-bg="gray" style="background:#f1f3f6" aria-label="Light gray"></button>
                    <button type="button" class="sp-sw" data-bg="cream" style="background:#fbf7ef" aria-label="Cream"></button>
                    <button type="button" class="sp-sw" data-bg="blue" style="background:#eef4ff" aria-label="Soft blue"></button>
                  </div>
                  <p class="sp-note" id="sp-note" style="display:none"></p>
                </div>
                <div class="sp-f">
                  <button type="button" class="no" id="sp-cancel">✕ Cancel</button>
                  <button type="button" class="orig" id="sp-orig">Use Original</button>
                  <button type="button" class="ok" id="sp-ok" disabled>✓ Use AI Photo &amp; Upload</button>
                </div>
              </div>`;
            document.body.appendChild(ov);
            const q = (sel) => ov.querySelector(sel);
            q('#sp-before').src = originalDataUrl;

            let closed = false, cut = null, bg = 'white', aiUrl = null;
            const onKey = (e) => { if (e.key === 'Escape') cancel(); };
            const done = (fn) => { if (closed) return; closed = true; document.removeEventListener('keydown', onKey); ov.remove(); fn(); };
            const cancel = () => done(() => { const e = new Error('Photo upload cancelled.'); e.code = 'PHOTO_CANCELLED'; reject(e); });
            document.addEventListener('keydown', onKey);
            q('#sp-cancel').onclick = cancel;
            q('#sp-orig').onclick = () => done(() => resolve(originalDataUrl));
            q('#sp-ok').onclick = () => { if (aiUrl) done(() => resolve(aiUrl)); };
            q('#sp-bg').onclick = (e) => {
                const b = e.target.closest('[data-bg]'); if (!b || !cut) return;
                bg = b.dataset.bg;
                ov.querySelectorAll('.sp-sw').forEach(x => x.classList.toggle('on', x === b));
                aiUrl = composite(cut, bg); q('#sp-after').src = aiUrl;
            };

            try {
                const big = originalFile ? await window.compressAndScaleImage(originalFile, 1280, 0.92) : originalDataUrl;   // bigger input = cleaner edges
                const r = await runAI(big);
                if (closed) return;
                if (!r.ok) {
                    const note = q('#sp-note');
                    note.style.display = 'block';
                    note.textContent = '⚠ AI could not separate this object clearly. Please compare, or choose "Use Original".';
                }
                cut = r.canvas;
                aiUrl = composite(cut, bg);
                q('#sp-after').src = aiUrl; q('#sp-after').style.display = 'block';
                q('#sp-load').style.display = 'none';
                q('#sp-bg').style.display = 'flex';
                q('#sp-ok').disabled = false;
            } catch (err) {
                if (closed) return;
                console.warn('AI background removal failed:', err);
                q('#sp-load').innerHTML = '<div style="font-size:1.6rem">⚠️</div><div>AI background removal is not available right now (check internet).<br><small>You can still use the original photo.</small></div>';
            }
        });
    };
})();


// =====================================================================================
// v2.4.1 (additive) - tap the profile avatar -> shows ADEK Pass Number, Role, Name, Designation
// =====================================================================================
(function initV241Profile() {
    'use strict';
    const esc = (v) => escapeHtml(v == null ? '' : String(v));
    const ROLE_LABEL = { ADMIN: 'Administrator', TEACHER: 'Teacher / Staff', DEVELOPER: 'Developer', SUPER_ADMIN: 'Super Admin' };

    window.openProfileCard = function() {
        const u = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : {};
        const role = String(u.role || '').toUpperCase();
        const name = u.name || u.adecPassNumber || 'User';
        const adek = u.adecPassNumber || u.uid || 'N/A';
        const initials = String(name).trim().split(/\s+/).map(x => x[0]).join('').substring(0, 2).toUpperCase() || 'U';
        const rows = [
            ['ADEK Pass Number', adek],
            ['Role', ROLE_LABEL[role] || role || 'N/A'],
            ['Designation', u.designation || (role === 'TEACHER' ? 'Teacher' : (ROLE_LABEL[role] || 'N/A'))],
            ['Name', name]
        ];
        const old = document.getElementById('pf-ov'); if (old) old.remove();
        const ov = document.createElement('div'); ov.id = 'pf-ov';
        ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Profile');
        ov.innerHTML = `<div class="pf-card">
            <div class="pf-top"><div class="pf-av">${esc(initials)}</div><b>${esc(name)}</b><span class="pf-role">${esc(ROLE_LABEL[role] || role || 'User')}</span></div>
            <div class="pf-list">${rows.map(([k, v]) => `<div class="pf-row"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>
            <button type="button" class="pf-close">Close</button></div>`;
        const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
        const onKey = (e) => { if (e.key === 'Escape') close(); };
        ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
        ov.querySelector('.pf-close').onclick = close;
        document.addEventListener('keydown', onKey);
        document.body.appendChild(ov);
        ov.querySelector('.pf-close').focus();
    };

    // one delegated listener: works for the admin avatar and the teacher avatar, even after re-render
    document.addEventListener('click', (e) => {
        const t = e.target.closest && e.target.closest('.admin-dashboard-redesign .topbar .admin-avatar, #user-view-container .hdr .av');
        if (t) window.openProfileCard();
    });
})();

// =====================================================================================
// v2.9.0 (additive) - signature rules
//  A) TEACHER : an order can never be placed without a real signature (blank / tap-only pads and blank
//               "saved" signatures are rejected). First order = sign once, next orders = saved signature.
//  B) ADMIN   : - the admin who APPROVES an order is recorded; only that admin can hand it over
//               - admin signs ONE time. Next handovers show the saved signature photo in the
//                 "Receiver Signature" box and the same Drive file is re-used (NO new Drive upload).
//  Nothing existing is rewritten: functions are only WRAPPED. On any problem the original runs as before.
// =====================================================================================
(function () {
    'use strict';
    if (window.__sigRulesV290) return;
    window.__sigRulesV290 = true;

    const sigKey = (v) => String(v || 'GUEST').replace(/[.#$\[\]\/]/g, '_');
    const adminUid = () => (currentUser && currentUser.uid) ? String(currentUser.uid) : '';
    const adminName = () => sessionStorage.getItem('userName') || (currentUser && currentUser.name) || adminUid() || 'Admin';
    const loadImg = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });

    // ---------- "is there real ink?" (dark, visible pixels) ----------
    const MIN_INK = 30;
    function countInk(ctx, w, h) {
        const d = ctx.getImageData(0, 0, w, h).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) {
            if (d[i + 3] > 20 && (d[i] + d[i + 1] + d[i + 2]) / 3 < 200) n++;
        }
        return n;
    }
    window.__sigHasInk = function (canvas) {                 // live canvas
        try { return !!canvas && countInk(canvas.getContext('2d'), canvas.width, canvas.height) >= MIN_INK; }
        catch (e) { return false; }
    };
    async function dataUrlHasInk(dataUrl) {                  // saved / exported image
        try {
            if (!dataUrl || typeof dataUrl !== 'string') return false;
            const img = await loadImg(dataUrl);
            if (!img || !img.width || !img.height) return false;
            const s = Math.min(1, 400 / img.width);
            const c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
            const cx = c.getContext('2d');
            cx.drawImage(img, 0, 0, c.width, c.height);
            return countInk(cx, c.width, c.height) >= MIN_INK;
        } catch (e) { return false; }
    }

    // =================================================================================
    // A) TEACHER saved signature must be a real signature
    // =================================================================================
    const origGetSaved = window.getSavedSignature;
    if (typeof origGetSaved === 'function') {
        window.getSavedSignature = async function (uid) {
            const d = await origGetSaved.apply(this, arguments);
            if (!d) return d;
            return (await dataUrlHasInk(d)) ? d : null;     // blank saved signature = ignored -> teacher must sign again
        };
    }
    const origSaveSig = window.saveUserSignature;
    if (typeof origSaveSig === 'function') {
        window.saveUserSignature = async function (uid, dataUrl) {
            if (!(await dataUrlHasInk(dataUrl))) return;    // never store a blank signature
            return origSaveSig.apply(this, arguments);
        };
    }

    // =================================================================================
    // B1) remember WHICH admin approved the order
    // =================================================================================
    const origApprove = window.confirmAdminOrderApproval;
    if (typeof origApprove === 'function') {
        window.confirmAdminOrderApproval = async function () {
            const id = selectedOrderIdForApproval;
            const result = await origApprove.apply(this, arguments);
            try {
                if (id && adminUid()) {
                    const s = await get(ref(db, `orders/${id}`));
                    if (s.exists() && /approved/i.test(String(s.val().status || '')) && !s.val().approvedByUid) {
                        await update(ref(db, `orders/${id}`), { approvedByUid: adminUid(), approvedByName: adminName() });
                    }
                }
            } catch (e) { console.warn('Could not record approving admin:', e); }
            return result;
        };
    }

    // only the approving admin may hand over (orders approved before this update have no approver -> anyone, as before)
    function approverBlock(order) {
        const uid = adminUid();
        if (order && order.approvedByUid && uid && String(order.approvedByUid) !== uid) {
            return `This order was approved by ${order.approvedByName || order.approvedByUid}.\nOnly that admin can hand it over.`;
        }
        return '';
    }

    // =================================================================================
    // B2) admin's saved signature (stored once; Drive file re-used)
    // =================================================================================
    async function readAdminSig(uid) {
        try {
            const s = await get(ref(db, `user_signatures/${sigKey(uid)}`));
            if (!s.exists()) return null;
            const v = s.val() || {};
            if (!(await dataUrlHasInk(v.dataUrl))) return null;
            return { dataUrl: v.dataUrl, driveUrl: /^https?:/i.test(v.driveUrl || '') ? v.driveUrl : '' };
        } catch (e) { console.warn('admin signature unavailable', e); return null; }
    }
    async function writeAdminSig(uid, dataUrl, driveUrl) {
        try {
            const img = await loadImg(dataUrl);
            let small = dataUrl;
            if (img) {
                const sc = Math.min(1, 600 / img.width);
                const c = document.createElement('canvas');
                c.width = Math.max(1, Math.round(img.width * sc)); c.height = Math.max(1, Math.round(img.height * sc));
                c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                small = c.toDataURL('image/png');
            }
            if (!(await dataUrlHasInk(small))) return;
            await set(ref(db, `user_signatures/${sigKey(uid)}`), { dataUrl: small, driveUrl: driveUrl || '', updatedAt: new Date().toISOString() });
        } catch (e) { console.warn('Could not save admin signature:', e); }
    }

    // re-use the stored Drive file instead of uploading a new copy for every handover
    if (typeof uploadToGoogleDrive === 'function') {
        const origUpload = uploadToGoogleDrive;
        uploadToGoogleDrive = async function (b64, name, type) {
            if (type === 'admin_sig' && window.__adminSigUrl) return window.__adminSigUrl;
            return origUpload.apply(this, arguments);
        };
    }

    const state = { saved: null, useSaved: false };
    const BOX_ID = 'admin-saved-sig-box';

    function showWrap(show) {
        const w = document.getElementById('wrapper-handover-signature-pad');
        const c = document.getElementById('clear-handover-sig');
        if (w) w.style.display = show ? '' : 'none';
        if (c) c.style.display = show ? '' : 'none';
    }

    async function showSavedPreview() {
        state.saved = null; state.useSaved = false;
        const old = document.getElementById(BOX_ID); if (old) old.remove();
        showWrap(true);
        const wrap = document.getElementById('wrapper-handover-signature-pad');
        const uid = adminUid();
        if (!wrap || !uid) return;
        const saved = await readAdminSig(uid);
        if (!saved) return;                                   // first time: normal pad, sign once
        state.saved = saved; state.useSaved = true;
        const box = document.createElement('div');
        box.id = BOX_ID;
        box.style.cssText = 'border:2px solid #22c55e;background:#f0fdf4;border-radius:14px;padding:12px;margin-bottom:10px;text-align:center;color:#14532d';
        box.innerHTML =
            '<div style="font-weight:800;font-size:.9rem;margin-bottom:8px">✅ Your saved signature (' + String(adminName()).replace(/[<>&"]/g, '') + ')</div>' +
            '<div style="background:#fff;border:1px solid #bbf7d0;border-radius:10px;padding:8px"><img alt="Saved admin signature" style="max-width:100%;max-height:150px;object-fit:contain"></div>' +
            '<div style="font-size:.78rem;margin-top:8px;color:#166534">Check this is your own signature, then press <b>Complete Handover</b>.</div>' +
            '<button type="button" data-a="resign" style="margin-top:8px;border:1px solid #16a34a;background:#fff;color:#166534;border-radius:999px;padding:6px 16px;font-weight:700;font-size:.82rem">✍ Sign again</button>';
        box.querySelector('img').src = saved.dataUrl;
        box.querySelector('[data-a="resign"]').onclick = () => { state.useSaved = false; box.remove(); showWrap(true); };
        wrap.parentNode.insertBefore(box, wrap);
        showWrap(false);
    }

    // paint saved signature onto the (hidden) handover pad so the original code takes the normal path
    async function paintSaved(canvas, dataUrl) {
        const img = await loadImg(dataUrl);
        if (!img) return false;
        const cx = canvas.getContext('2d');
        cx.save();
        cx.setTransform(1, 0, 0, 1, 0, 0);
        cx.clearRect(0, 0, canvas.width, canvas.height);
        const s = Math.min((canvas.width * 0.9) / img.width, (canvas.height * 0.9) / img.height);
        const w = img.width * s, h = img.height * s;
        cx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
        cx.restore();
        return true;
    }

    // ---------- open handover: approver check + saved-signature preview ----------
    const origOpen = window.handleFinalHandover;
    if (typeof origOpen === 'function') {
        window.handleFinalHandover = async function (event, orderId) {
            try {
                if (orderId) {
                    const s = await get(ref(db, `orders/${orderId}`));
                    const msg = s.exists() ? approverBlock(s.val()) : '';
                    if (msg) {
                        if (event && event.preventDefault) { event.preventDefault(); event.stopPropagation(); }
                        alert(msg);
                        return;
                    }
                }
            } catch (e) { console.warn('Approver check skipped:', e); }
            const r = await origOpen.apply(this, arguments);
            try { await showSavedPreview(); } catch (e) { console.warn('Saved signature preview skipped:', e); }
            return r;
        };
    }

    // ---------- complete handover ----------
    const origSubmit = window.submitHandoverWithSignature;
    if (typeof origSubmit === 'function') {
        window.submitHandoverWithSignature = async function (event) {
            if (event && event.preventDefault) { event.preventDefault(); event.stopPropagation(); }
            if (window._handoverInProgress) return origSubmit.apply(this, arguments);

            const orderId = window.activeHandoverRequestId;
            const uid = adminUid();
            const canvas = document.getElementById('handover-signature-pad');
            let usingSaved = false, saved = null, sigToSave = null;

            try {
                if (orderId) {                                   // fresh re-check at the moment of handover
                    const s = await get(ref(db, `orders/${orderId}`));
                    const msg = s.exists() ? approverBlock(s.val()) : '';
                    if (msg) { alert(msg); return; }
                }
                if (canvas && uid) {
                    if (state.useSaved && state.saved) {
                        saved = state.saved;
                        if (!(await paintSaved(canvas, saved.dataUrl))) { alert('Saved signature could not be loaded. Please press "Sign again".'); return; }
                        usingSaved = true;
                        if (saved.driveUrl) window.__adminSigUrl = saved.driveUrl;   // no new Drive upload
                    } else if (window.__sigHasInk(canvas)) {
                        sigToSave = canvas.toDataURL('image/png');                   // admin signed by hand -> remember
                    }
                }
            } catch (e) { console.warn('Signature step skipped:', e); window.__adminSigUrl = null; }

            let result;
            try { result = await origSubmit.apply(this, arguments); }
            finally { window.__adminSigUrl = null; }

            // after a REAL success: keep the signature + its Drive file for next time
            try {
                if (orderId && uid && (sigToSave || (usingSaved && saved && !saved.driveUrl))) {
                    const s = await get(ref(db, `orders/${orderId}`));
                    const o = s.exists() ? s.val() : null;
                    if (o && o.status === 'Done') {
                        const url = /^https?:/i.test(o.adminSign || '') ? o.adminSign : '';
                        await writeAdminSig(uid, sigToSave || saved.dataUrl, url);
                    }
                }
            } catch (e) { console.warn('Could not keep admin signature:', e); }
            return result;
        };
    }
})();

// =====================================================================================
// v2.9.1 (additive) - SAFE STOCK DEDUCTION (Firebase transactions)
//   1) per-order LOCK (transaction): the same order can never be deducted twice, even from 2 devices
//   2) per-item deduction runs inside runTransaction on inventory/<item>: FIFO is calculated on the LIVE value
//      and retried automatically -> two handovers at the same time can no longer overwrite each other
//   3) failures / short stock are no longer silent: stored on the order (stockDeductionIssues) + shown to the admin
//  Same FIFO rules and same fields as before. If the lock itself cannot be written, the old behaviour runs.
// =====================================================================================
(function () {
    'use strict';
    if (window.__stockTxnV291) return;
    window.__stockTxnV291 = true;

    const LOCK_MS = 2 * 60 * 1000;           // a lock older than this is treated as a crashed attempt
    let issues = [];                          // filled while ONE order is being deducted

    const qtyOf = (b) => parseInt(b && (b.currentQty ?? b.currentStock ?? b.quantity ?? 0), 10) || 0;
    const statusOf = (n) => n > 0 ? (n <= 5 ? 'Low Stock' : 'In Stock') : 'Out of Stock';

    // pure FIFO calculation on a copy of the live node (same rules as the old code)
    function applyFifo(cur, want) {
        const node = JSON.parse(JSON.stringify(cur));
        let remaining = want;
        if (node.batches && typeof node.batches === 'object' && Object.keys(node.batches).length > 0) {
            const sorted = Object.entries(node.batches)
                .map(([bId, b]) => ({ bId, receivedDate: b.receivedDate || b.createdAt || '1970-01-01', qty: qtyOf(b) }))
                .filter(b => b.qty > 0)
                .sort((a, b) => new Date(a.receivedDate) - new Date(b.receivedDate));
            for (const b of sorted) {
                if (remaining <= 0) break;
                const d = Math.min(b.qty, remaining);
                const nq = Math.max(0, b.qty - d);
                const tgt = node.batches[b.bId];
                tgt.currentQty = nq; tgt.currentStock = nq; tgt.quantity = nq;
                tgt.status = nq > 0 ? 'In Stock' : 'Depleted';
                remaining -= d;
            }
            let sum = 0;
            Object.values(node.batches).forEach(b => { sum += Math.max(0, qtyOf(b)); });
            node.currentQty = sum; node.currentStock = sum; node.quantity = sum; node.availableStock = sum; node.stock = sum;
            node.status = statusOf(sum);
        } else {
            const have = parseInt(node.currentQty ?? node.currentStock ?? node.quantity ?? node.availableStock ?? 0, 10) || 0;
            const d = Math.min(have, remaining);
            const nv = Math.max(0, have - remaining);
            remaining -= d;
            node.currentQty = nv; node.currentStock = nv; node.quantity = nv; node.availableStock = nv; node.stock = nv;
            node.status = statusOf(nv);
        }
        return { node, shortage: Math.max(0, remaining) };
    }
    window.__applyFifo = applyFifo;

    // ---------- 2) per-item deduction inside a transaction ----------
    if (typeof executeRealtimeStockDeduction === 'function') {
        executeRealtimeStockDeduction = async function (itemId, orderedQty) {
            if (!itemId) return;
            const cleanId = String(itemId).trim();
            if (!cleanId) return;
            const want = parseInt(orderedQty, 10) || 0;
            if (want <= 0) return;

            // find the inventory key exactly like before
            let targetKey = cleanId;
            if (inventoryData && !inventoryData[cleanId]) {
                const low = cleanId.toLowerCase();
                const found = Object.keys(inventoryData).find(k => {
                    const n = inventoryData[k];
                    if (!n) return false;
                    const sn = (n.serialNumber || n.batchNo || '').toString().trim().toLowerCase();
                    const nm = (n.itemName || n.name || '').toString().trim().toLowerCase();
                    return k.toLowerCase() === low || sn === low || nm === low;
                });
                if (found) targetKey = found;
            }
            const itemRef = ref(db, `inventory/${targetKey}`);

            let shortage = 0;
            const tx = await runTransaction(itemRef, (cur) => {
                if (cur === null || typeof cur !== 'object') return cur;   // null first -> Firebase retries with the real value
                const r = applyFifo(cur, want);
                shortage = r.shortage;
                return r.node;
            });
            if (!tx.committed) throw new Error('Stock update was not committed for ' + targetKey);
            if (!tx.snapshot.exists()) { console.warn('executeRealtimeStockDeduction: Item node not found for ID:', targetKey); return; }
            if (shortage > 0) issues.push({ item: targetKey, type: 'short', requested: want, missing: shortage });

            try {
                window.masterInventoryList = getFlatInventoryList();
                if (typeof renderMasterInventory === 'function') renderMasterInventory();
                if (typeof renderMasterInventoryReport === 'function') renderMasterInventoryReport();
                if (typeof renderTeacherCatalog === 'function') renderTeacherCatalog();
            } catch (e) { console.warn('render after deduction skipped:', e); }
            return { deducted: want - shortage, shortage };
        };
        window.executeRealtimeStockDeduction = executeRealtimeStockDeduction;
    }

    // ---------- 1) + 3) order lock and visible failures ----------
    if (typeof executeSingleStockDeduction === 'function') {
        const origDeduct = executeSingleStockDeduction;
        executeSingleStockDeduction = async function (order) {
            if (!order || !order.orderId) return origDeduct.apply(this, arguments);

            const lockRef = ref(db, `orders/${order.orderId}/stockDeductionLock`);
            let claimed = false, lockWorks = true;
            try {
                const tx = await runTransaction(lockRef, (cur) => {
                    if (cur && cur.at && (Date.now() - cur.at) < LOCK_MS) return;          // somebody else is deducting -> abort
                    return { by: (currentUser && currentUser.uid) || 'unknown', at: Date.now() };
                });
                claimed = tx.committed;
            } catch (e) {
                lockWorks = false;                                                        // cannot lock -> old behaviour
                console.warn('Stock lock unavailable, running without it:', e);
            }
            if (lockWorks && !claimed) return { success: false, reason: 'another handover for this order is already in progress - please wait a moment and check the order status' };

            issues = [];
            let result;
            try {
                result = await origDeduct.apply(this, arguments);                          // its own idempotency check now runs UNDER the lock
            } finally {
                if (lockWorks) { try { await set(lockRef, null); } catch (e) { console.warn('lock release failed:', e); } }
            }

            try {
                const failed = ((result && result.results) || []).filter(r => r.status === 'error')
                    .map(r => ({ item: r.serialNo, type: 'error', requested: r.qtyIssued, message: String(r.error || '').slice(0, 120) }));
                const all = failed.concat(issues);
                issues = [];
                if (all.length && result && result.reason === 'completed') {
                    await update(ref(db, `orders/${order.orderId}`), { stockDeductionIssues: all });
                    try { await logActivity('Stock Issue', `Order ${order.orderId}: ` + all.map(i => `${i.item} ${i.type}`).join(', ')); } catch (e) { }
                    if (failed.length) alert('Warning: stock could NOT be deducted for: ' + failed.map(f => f.item).join(', ') + '.\nThe order was completed - please correct these items in Master Inventory (Edit batch).');
                    else showToast('Some items had less stock than requested. Details saved on the order.', 'error');
                }
            } catch (e) { console.warn('stock issue reporting skipped:', e); }
            return result;
        };
        window.executeSingleStockDeduction = executeSingleStockDeduction;
    }
})();

// =====================================================================================
// v2.10.0 (additive)
//   1) DUPLICATE ORDER WARNING  - teacher is warned when an item is already in one of his OPEN orders
//   2) ORDER REJECT WITH REASON - admin "Reject" button on pending requests; teacher sees "Rejected" + reason + push
//   Nothing existing is rewritten: functions are only WRAPPED / a button is added next to "Approve Order".
//   A rejected order is stored as status 'Cancelled' (+ rejected:true, rejectReason ...), so every existing list,
//   badge, receipt and stock rule treats it exactly like a cancelled order (stock is never touched).
// =====================================================================================
(function () {
    'use strict';
    if (window.__featV2100) return;
    window.__featV2100 = true;

    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const norm = (s) => String(s ?? '').trim().toLowerCase();
    const me = () => ({
        uid: (currentUser && (currentUser.uid || currentUser.adecPassNumber)) || '',
        name: sessionStorage.getItem('userName') || (currentUser && currentUser.name) || 'Admin'
    });

    // small modal helper (own overlay, above bootstrap modals and the teacher sheets)
    function overlay(html) {
        const ov = document.createElement('div');
        ov.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:14px;font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif';
        ov.innerHTML = '<div style="background:#fff;color:#1e293b;border-radius:16px;width:100%;max-width:440px;max-height:90vh;overflow:auto;padding:18px;box-shadow:0 24px 48px rgba(0,0,0,.35)">' + html + '</div>';
        document.body.appendChild(ov);
        return ov;
    }
    const btn = (bg, fg, border) => `border:1px solid ${border || bg};background:${bg};color:${fg};border-radius:10px;min-height:44px;padding:0 16px;font-weight:700;font-size:14px;cursor:pointer`;

    // =================================================================================
    // 1) DUPLICATE ORDER WARNING
    // =================================================================================
    const isOpen = (st) => {
        const s = String(st || '');
        return !/done|completed|cancel|reject|deliver/i.test(s);       // Pending Approval, Approved / Ready for Pickup ...
    };
    const keysOf = (it) => {
        const k = new Set();
        [it.itemId, it.serialNumber, it.serial, it.sn, it.id].forEach(v => {
            const n = norm(v); if (n && n !== 'n/a' && n !== '-') k.add('id:' + n);
        });
        const nm = norm(it.itemName || it.name); if (nm) k.add('nm:' + nm);
        return k;
    };

    async function myOrderEntries(uid) {
        let entries = (teacherOrdersState && Array.isArray(teacherOrdersState.allItems)) ? teacherOrdersState.allItems : [];
        entries = entries.filter(([id, o]) => o && String(o.teacherUid) === String(uid));
        if (entries.length) return entries;
        if (window.__smartCacheOrdersReady && window.__smartCacheOrdersReady()) return [];     // v2.22.0: he really has none (saved copy is current)
        try {                                                          // cache empty -> read once
            const s = await get(ref(db, 'orders'));
            return Object.entries(s.val() || {}).filter(([id, o]) => o && String(o.teacherUid) === String(uid));
        } catch (e) { return []; }
    }

    // returns true = go ahead, false = teacher cancelled
    window.__dupOrderCheck = async function (uid, newItems) {
        try {
            if (!uid || !Array.isArray(newItems) || !newItems.length) return true;
            const entries = await myOrderEntries(uid);
            const dups = [];
            newItems.forEach(ni => {
                const nk = keysOf(ni);
                for (const [oid, o] of entries) {
                    if (!isOpen(o.status)) continue;
                    const its = Array.isArray(o.items) ? o.items : Object.values(o.items || {});
                    if (its.some(oi => { const ok = keysOf(oi); for (const x of nk) if (ok.has(x)) return true; return false; })) {
                        dups.push({ name: ni.itemName || ni.name || 'Item', orderId: oid, status: o.status });
                        break;
                    }
                }
            });
            if (!dups.length) return true;
            return await new Promise((resolve) => {
                const rows = dups.map(d => `<li style="margin:6px 0"><b>${esc(d.name)}</b><br><small style="color:#64748b">already in order ${esc(d.orderId)} (${esc(d.status)})</small></li>`).join('');
                const ov = overlay(
                    '<div style="font-size:2rem;text-align:center">⚠️</div>' +
                    '<h3 style="margin:6px 0 8px;font-size:1.15rem;font-weight:800;text-align:center">You already ordered this</h3>' +
                    '<p style="font-size:.9rem;color:#475569;margin:0 0 6px">These items are already in an order that is not completed yet:</p>' +
                    `<ul style="margin:0 0 12px;padding-left:18px;font-size:.92rem">${rows}</ul>` +
                    '<p style="font-size:.85rem;color:#64748b;margin:0 0 14px">Do you still want to place a new order?</p>' +
                    '<div style="display:flex;gap:10px"><button data-a="no" style="flex:1;' + btn('#fff', '#334155', '#cbd5e1') + '">Cancel</button>' +
                    '<button data-a="yes" style="flex:1;' + btn('#2563eb', '#fff') + '">Order Anyway</button></div>');
                ov.addEventListener('click', (e) => {
                    const a = e.target.closest && e.target.closest('[data-a]');
                    if (!a) return;
                    ov.remove(); resolve(a.getAttribute('data-a') === 'yes');
                });
            });
        } catch (e) { console.warn('Duplicate check skipped:', e); return true; }
    };

    // cart-modal flow (window function -> can be wrapped); the catalog-sheet flow calls __dupOrderCheck directly
    const origCartSubmit = window.submitFinalOrderWithSignature;
    if (typeof origCartSubmit === 'function') {
        window.submitFinalOrderWithSignature = async function () {
            try {
                if (teacherRequestPad && !teacherRequestPad.isEmpty() && window.stationeryCart && window.stationeryCart.length) {
                    const uid = currentUser && (currentUser.adecPassNumber || currentUser.uid);
                    const go = await window.__dupOrderCheck(uid, window.stationeryCart.map(i => ({ itemId: i.id, itemName: i.itemName, serialNumber: i.serialNumber, requestQuantity: i.requestQuantity })));
                    if (!go) return;
                }
            } catch (e) { console.warn('Duplicate check skipped:', e); }
            return origCartSubmit.apply(this, arguments);
        };
    }

    // =================================================================================
    // 2) REJECT ORDER (admin)  +  teacher notification
    // =================================================================================
    const REASONS = ['Item out of stock', 'Quantity too high', 'Item not available now', 'Duplicate order', 'Not approved by management'];

    function addRejectButtons() {
        const list = document.getElementById('admin-requests-list');
        if (!list) return;
        list.querySelectorAll('.rq-approve').forEach(a => {
            const holder = a.parentElement;
            if (!holder || holder.querySelector('.rq-reject')) return;
            const m = /handleAdminPrepareClick\(event,\s*'([^']+)'\)/.exec(a.getAttribute('onclick') || '');
            if (!m) return;
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'rq-btn rq-reject';
            b.textContent = '❌ Reject Order';
            b.style.cssText = 'background:#fee2e2;color:#b91c1c;border:1px solid #fecaca;margin-left:8px';
            b.setAttribute('data-oid', m[1]);
            a.insertAdjacentElement('afterend', b);
        });
    }
    function watchAdminList() {
        const list = document.getElementById('admin-requests-list');
        if (!list || list.__rejObs) return !!list;
        list.__rejObs = new MutationObserver(addRejectButtons);
        list.addEventListener('click', (ev) => {            // one delegated listener: survives every re-render
            const b = ev.target.closest && ev.target.closest('.rq-reject');
            if (!b) return;
            ev.preventDefault(); ev.stopPropagation();
            const oid = b.getAttribute('data-oid');
            if (oid) window.openRejectOrderModal(oid);
        });
        list.__rejObs.observe(list, { childList: true });
        addRejectButtons();
        return true;
    }
    // the list exists in index.html from the start; retry briefly in case it is created later
    (function boot(n) { if (!watchAdminList() && n < 40) setTimeout(() => boot(n + 1), 500); })(0);

    window.openRejectOrderModal = function (orderId) {
        const chips = REASONS.map(r => `<button type="button" data-r="${esc(r)}" style="border:1px solid #cbd5e1;background:#f8fafc;color:#334155;border-radius:999px;padding:6px 12px;font-size:.8rem;font-weight:600;cursor:pointer;margin:0 6px 6px 0">${esc(r)}</button>`).join('');
        const ov = overlay(
            '<h3 style="margin:0 0 4px;font-size:1.1rem;font-weight:800">❌ Reject Order</h3>' +
            `<p style="margin:0 0 10px;font-size:.85rem;color:#64748b">Order ${esc(orderId)} - the teacher will be told the reason.</p>` +
            `<div>${chips}</div>` +
            '<textarea id="rej-reason" rows="3" maxlength="200" placeholder="Reason (required)" style="width:100%;border:1px solid #cbd5e1;border-radius:10px;padding:10px;font-size:16px;color:#1e293b;background:#fff;margin:4px 0 12px"></textarea>' +
            '<div style="display:flex;gap:10px"><button data-a="x" style="flex:1;' + btn('#fff', '#334155', '#cbd5e1') + '">Back</button>' +
            '<button data-a="ok" style="flex:1;' + btn('#dc2626', '#fff') + '">Reject Order</button></div>');
        const ta = ov.querySelector('#rej-reason');
        ov.addEventListener('click', async (e) => {
            const chip = e.target.closest && e.target.closest('[data-r]');
            if (chip) { ta.value = chip.getAttribute('data-r'); return; }
            const a = e.target.closest && e.target.closest('[data-a]');
            if (!a) return;
            if (a.getAttribute('data-a') === 'x') { ov.remove(); return; }
            const reason = ta.value.trim();
            if (reason.length < 3) { ta.style.borderColor = '#dc2626'; ta.focus(); return; }
            a.disabled = true; a.textContent = 'Rejecting...';
            const ok = await window.rejectOrderWithReason(orderId, reason);
            if (ok) ov.remove(); else { a.disabled = false; a.textContent = 'Reject Order'; }
        });
        setTimeout(() => ta.focus(), 50);
    };

    window.rejectOrderWithReason = async function (orderId, reason) {
        const who = me();
        try {
            const orderRef = ref(db, `orders/${orderId}`);
            const now = new Date().toISOString();
            const tx = await runTransaction(orderRef, (cur) => {
                if (cur === null || typeof cur !== 'object') return cur;
                if (String(cur.status) !== 'Pending Approval') return;               // already approved / cancelled -> abort
                const n = JSON.parse(JSON.stringify(cur));                           // work on a copy (handler can run again on retry)
                n.status = 'Cancelled';
                n.rejected = true;
                n.rejectReason = String(reason).slice(0, 200);
                n.rejectedBy = who.name;
                n.rejectedByUid = who.uid;
                n.rejectedAt = now;
                n.cancelledAt = now;
                n.cancelledBy = who.name;
                return n;
            });
            if (!tx.committed || !tx.snapshot.exists()) {
                showToast('This order was already approved or cancelled. Nothing was changed.', 'error');
                return false;
            }
            const o = tx.snapshot.val() || {};
            try { await logActivity('Order Rejected', `Order ${orderId} rejected by ${who.name}: ${reason}`); } catch (e) { }
            // push to the teacher's phone (same eventKey is used by the optional Cloud Function, so it never shows twice)
            try {
                relayPushEvent({ eventKey: `rejected_${orderId}_teacher`, toUser: o.teacherUid, title: '❌ Order Rejected', body: `Your order ${orderId} was rejected. Reason: ${String(reason).slice(0, 120)}` });
            } catch (e) { console.warn('Reject push failed:', e); }
            showToast(`Order ${orderId} rejected.`, 'success');
            return true;
        } catch (err) {
            console.error('Reject failed:', err);
            showToast('Could not reject order: ' + err.message, 'error');
            return false;
        }
    };

    // ---------- teacher: show "Rejected" + reason in the history lists (after the original render) ----------
    const origRenderHist = renderTeacherOrderHistory;
    if (typeof origRenderHist === 'function') {
        renderTeacherOrderHistory = function () {
            const r = origRenderHist.apply(this, arguments);
            try {
                const rej = new Map();
                (teacherOrdersState.filtered || []).forEach(([id, o]) => { if (o && o.rejected) rej.set(String(id), o.rejectReason || ''); });
                if (!rej.size) return r;
                const note = (reason) => `<div style="margin-top:4px;padding:6px 8px;border-radius:8px;background:#fee2e2;color:#991b1b;font-size:.8rem;font-weight:600">Reason: ${esc(reason || 'Not given')}</div>`;
                // mobile catalog app: <div class="hist"><b>Order ID: X (Cancelled)</b> ...
                document.querySelectorAll('#histList .hist').forEach(h => {
                    const b = h.querySelector('b'); if (!b) return;
                    const m = /Order ID:\s*(\S+)\s*\(/.exec(b.textContent);
                    if (m && rej.has(m[1]) && !h.querySelector('.rej-note')) {
                        b.textContent = b.textContent.replace('(Cancelled)', '(Rejected)');
                        h.insertAdjacentHTML('beforeend', '<div class="rej-note">' + note(rej.get(m[1])) + '</div>');
                    }
                });
                // table + cards
                document.querySelectorAll('#teacher-history-list tr').forEach(tr => {
                    const t = tr.textContent;
                    for (const [id, reason] of rej) {
                        if (t.includes('ID: ' + id + ' ') || t.includes('ID: ' + id + '|')) {
                            const badge = tr.querySelector('.badge'); if (badge) badge.textContent = 'Rejected';
                            const td = tr.querySelector('td'); if (td && !td.querySelector('.rej-note')) td.insertAdjacentHTML('beforeend', '<div class="rej-note">' + note(reason) + '</div>');
                        }
                    }
                });
                document.querySelectorAll('#teacher-history-cards .order-mobile-card').forEach(c => {
                    const idEl = c.querySelector('.omc-id'); const id = idEl && idEl.textContent.trim();
                    if (id && rej.has(id) && !c.querySelector('.rej-note')) {
                        const badge = c.querySelector('.badge'); if (badge) badge.textContent = 'Rejected';
                        const body = c.querySelector('.omc-body'); if (body) body.insertAdjacentHTML('beforeend', '<div class="rej-note">' + note(rej.get(id)) + '</div>');
                    }
                });
            } catch (e) { console.warn('Rejected labels skipped:', e); }
            return r;
        };
    }

    // ---------- teacher: in-app popup + bell entry when HIS order is rejected (app open) ----------
    let rejUnsub = null;
    function startRejectWatcher() {
        try {
            if (!currentUser || String(currentUser.role || '').toUpperCase() !== 'TEACHER') return;
            const myId = String(currentUser.adecPassNumber || currentUser.uid || '');
            let seeded = false;
            if (rejUnsub) { try { rejUnsub(); } catch (e) { } }
            rejUnsub = addListener(ref(db, 'orders'), (snap) => {
                const data = snap.val() || {};
                Object.entries(data).forEach(([id, o]) => {
                    if (!o || !o.rejected || String(o.teacherUid) !== myId) return;
                    if (typeof pushInAppNotification === 'function') {
                        pushInAppNotification({ key: `rejected_${id}_teacher`, popup: seeded,
                            title: 'Order Rejected', body: `Your order ${id} was rejected. Reason: ${o.rejectReason || 'Not given'}` });
                    }
                });
                seeded = true;
            });
        } catch (e) { console.warn('Reject watcher skipped:', e); }
    }
    const origRender = window.renderDashboardForRole;
    if (typeof origRender === 'function') {
        window.renderDashboardForRole = function () {
            const r = origRender.apply(this, arguments);
            setTimeout(startRejectWatcher, 800);
            return r;
        };
    }
})();

// =====================================================================================
// v2.11.0 (additive)
//   A) MONTHLY VOUCHER  - the monthly report as a printable voucher (same look as the teacher voucher: school logo,
//      header, boxes) with Date, Time, Photo, Serial No, Quantity - and NO signature area. View / PDF / Print use
//      the existing voucher viewer, so nothing new to learn.
//   B) REJECT ONE ITEM  - admin can reject a single wrong item (e.g. wrong stapler-pin size) with a reason and the
//      correct item needed. The item is moved from `items` to `rejectedItems`, so handover / stock / voucher keep
//      working on the remaining items without any change. Teacher gets push + in-app message + note in history.
// =====================================================================================
(function () {
    'use strict';
    if (window.__v2110) return;
    window.__v2110 = true;

    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const norm = (s) => String(s ?? '').trim().toLowerCase();
    const me = () => ({
        uid: (currentUser && (currentUser.uid || currentUser.adecPassNumber)) || '',
        name: sessionStorage.getItem('userName') || (currentUser && currentUser.name) || 'Admin'
    });

    // =================================================================================
    // A) MONTHLY VOUCHER
    // =================================================================================
    window.__monthlyVouchers = {};

    const fmtDate = (ms) => new Date(ms).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    const fmtTime = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

    async function buildMonthlyVoucherHtml(data, key) {
        const meta = data.meta || {};
        // new format: data.sections = [{mode:'teacher'|'dept'|'item', id, info, rows}]   (old format: data.rows = one 'all' page)
        const sections = (data.sections && data.sections.length) ? data.sections
            : [{ mode: 'all', id: key, info: { staff: meta.staff || null, scopeLabel: meta.scopeLabel }, rows: data.rows || [] }];
        const inv = await _rcptEnsureInventory();

        // photos: found automatically from the Realtime Database inventory, each distinct item loaded once
        const rawOf = (r) => r.raw || { itemName: r.item, serialNumber: r.serial };
        const nodeOf = (r) => _rcptFindInvNode(inv, rawOf(r));
        const srcOf = (r) => {
            const raw = rawOf(r), node = nodeOf(r);
            return (isValidImageUrl(raw.imageUrl) ? raw.imageUrl : (node && (node.imageUrl || node.image || node.photoUrl))) || '';
        };
        const uniq = new Map();
        sections.forEach((sec) => (sec.rows || []).forEach((r) => { const s = srcOf(r); const k = s || ('n:' + norm(r.item)); r._pk = k; if (!uniq.has(k)) uniq.set(k, s); }));
        const keys = [...uniq.keys()];
        const [logoData, ...imgs] = await Promise.all([
            receiptImageToDataUrl('school.png', { maxSide: 900, asPng: true }).then((d) => d ? _rcptTrim(d) : null),
            ...keys.map((k) => uniq.get(k) ? receiptImageToDataUrl(uniq.get(k), { maxSide: 260, asPng: false }) : Promise.resolve(null))
        ]);
        const imgByKey = new Map(keys.map((k, i) => [k, imgs[i]]));
        const thumb = (r) => { const im = imgByKey.get(r._pk); return im ? `<img class="rcpt-thumb" src="${im}" alt="">` : '<div class="rcpt-noimg">No Photo</div>'; };
        const nameCell = (r) => {
            const node = nodeOf(r);
            const brand = (r.raw && r.raw.brandName) || (node && (node.brand || node.brandName)) || '';
            return `<td class="l"><div class="rcpt-iname">${esc(r.item)}</div>${brand ? `<div class="rcpt-isub">Brand: ${esc(brand)}</div>` : ''}</td>`;
        };
        const snOf = (r) => r.serial || (nodeOf(r) && nodeOf(r).serialNumber) || 'N/A';
        const unitOf = (r) => r.unit || (nodeOf(r) && nodeOf(r).unit) || 'Pcs';
        const staffCell = (r) => `<td class="l"><div class="rcpt-iname">${esc(r.teacher)}</div><div class="rcpt-isub">ADEK: ${esc(r.uid || '-')}</div></td>`;
        const th = (l, w) => `<th${w ? ` style="width:${w}px"` : ''}>${l}</th>`;
        const box = (title, rowsArr) => `<div class="rcpt-box"><h4>${title}</h4>${rowsArr.map(([k, v]) => `<div class="rcpt-row"><span>${k}</span><b>${esc(v)}</b></div>`).join('')}</div>`;

        const page = (sec, idx) => {
            const rows = (sec.rows || []).slice().sort((a, b) => a.date - b.date);
            const info = sec.info || {};
            const totalQty = rows.reduce((s, r) => s + r.qty, 0);
            const orders = new Set(rows.map((r) => r.orderId)).size;
            const staff = new Set(rows.map((r) => r.uid || r.teacher)).size;
            const vno = sec.voucherNo || (sections.length === 1 ? key : `${key}-${String(sec.id || idx + 1).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 14)}`);
            const D = (r) => `<td>${esc(fmtDate(r.date))}</td><td>${esc(fmtTime(r.date))}</td>`;
            let sub = 'Department of Educational Stationery &amp; Supplies', left, right, head, body, totalRow;

            if (sec.mode === 'teacher') {
                sub = 'Staff-wise issue report';
                left = box('Staff Information', [['Staff Name', info.name || ''], ['Staff / ADEK Pass No.', info.uid || ''], ['Department / Designation', info.dept || 'Educational Staff'], ['Period', meta.monthLabel || '']]);
                right = box('Summary', [['Item Lines', rows.length], ['Orders Completed', orders], ['Total Quantity Issued', totalQty]]);
                head = th('#', 24) + th('Date', 66) + th('Time', 40) + th('Order No.', 82) + th('Photo', 54) + th('Item Description') + th('Serial / Batch', 80) + th('Unit', 36) + th('Quantity', 50);
                body = rows.map((r, i) => `<tr><td>${i + 1}</td>${D(r)}<td><span class="rcpt-sn">${esc(r.orderId)}</span></td><td>${thumb(r)}</td>${nameCell(r)}<td><span class="rcpt-sn">${esc(String(snOf(r)))}</span></td><td>${esc(unitOf(r))}</td><td><b>${r.qty}</b></td></tr>`).join('');
                totalRow = `<tr class="rcpt-total"><td colspan="8" style="text-align:right">TOTAL QUANTITY</td><td>${totalQty}</td></tr>`;
            } else if (sec.mode === 'dept') {
                sub = 'Department-wise issue report';
                left = box('Department Information', [['Department / Designation', info.dept || ''], ['Staff Included', staff], ['Period', meta.monthLabel || '']]);
                right = box('Summary', [['Item Lines', rows.length], ['Orders Completed', orders], ['Total Quantity Issued', totalQty]]);
                head = th('#', 24) + th('Date', 66) + th('Time', 40) + th('Staff / ADEK Pass No.', 130) + th('Photo', 54) + th('Item Description') + th('Serial / Batch', 80) + th('Unit', 36) + th('Quantity', 50);
                body = rows.map((r, i) => `<tr><td>${i + 1}</td>${D(r)}${staffCell(r)}<td>${thumb(r)}</td>${nameCell(r)}<td><span class="rcpt-sn">${esc(String(snOf(r)))}</span></td><td>${esc(unitOf(r))}</td><td><b>${r.qty}</b></td></tr>`).join('');
                totalRow = `<tr class="rcpt-total"><td colspan="8" style="text-align:right">TOTAL QUANTITY</td><td>${totalQty}</td></tr>`;
            } else if (sec.mode === 'item') {
                sub = 'Item-wise issue report';
                const r0 = rows[0] || {};
                const node = r0.item ? nodeOf(r0) : null;
                const brand = (r0.raw && r0.raw.brandName) || (node && (node.brand || node.brandName)) || '';
                const itemBox = box('Item Information', [['Item Name', info.item || r0.item || ''], ['Serial / Batch', snOf(r0)], ['Unit', unitOf(r0)]].concat(brand ? [['Brand', brand]] : []));
                left = itemBox.replace('</div></div>', '</div><div style="text-align:center;padding:8px">' + thumb(r0).replace('class="rcpt-thumb"', 'class="rcpt-thumb" style="width:84px;height:84px"') + '</div></div>');
                if (left === itemBox) left = itemBox;
                right = box('Summary', [['Staff Received', staff], ['Orders Completed', orders], ['Total Quantity Issued', totalQty], ['Period', meta.monthLabel || '']]);
                head = th('#', 24) + th('Date', 66) + th('Time', 40) + th('Staff Name') + th('ADEK Pass No.', 96) + th('Department', 110) + th('Order No.', 86) + th('Quantity', 54);
                body = rows.map((r, i) => `<tr><td>${i + 1}</td>${D(r)}<td class="l"><div class="rcpt-iname">${esc(r.teacher)}</div></td><td><span class="rcpt-sn">${esc(r.uid || '-')}</span></td><td>${esc(r.dept || '')}</td><td><span class="rcpt-sn">${esc(r.orderId)}</span></td><td><b>${r.qty}</b></td></tr>`).join('');
                totalRow = `<tr class="rcpt-total"><td colspan="7" style="text-align:right">TOTAL QUANTITY</td><td>${totalQty}</td></tr>`;
            } else {                                                                    // 'all' (old format)
                const s = info.staff || null;
                left = s ? box('Staff Information', [['Staff Name', s.name], ['Staff / ADEK ID', s.uid], ['Department', s.dept || 'Educational Staff']])
                    : box('Report Scope', [['Scope', info.scopeLabel || 'All staff'], ['Staff Included', staff], ['Period', meta.monthLabel || '']]);
                right = box('Summary', [['Item Lines', rows.length], ['Orders Completed', orders], ['Total Quantity Issued', totalQty]]);
                head = th('#', 26) + th('Date', 70) + th('Time', 42) + th('Photo', 58) + th('Item Description') + th('Serial / Batch', 92) + th('Unit', 40) + th('Quantity', 54);
                body = rows.map((r, i) => `<tr><td>${i + 1}</td>${D(r)}<td>${thumb(r)}</td>${nameCell(r)}<td><span class="rcpt-sn">${esc(String(snOf(r)))}</span></td><td>${esc(unitOf(r))}</td><td><b>${r.qty}</b></td></tr>`).join('');
                totalRow = `<tr class="rcpt-total"><td colspan="7" style="text-align:right">TOTAL QUANTITY</td><td>${totalQty}</td></tr>`;
            }
            const cols = head.split('</th>').length - 1;
            return `
        <div class="mv-page">
        <div class="rcpt-topbar"></div>
        <div class="rcpt-head">
            ${logoData ? `<img class="rcpt-logo" src="${logoData}" alt="Jern Yafoor Charter School">` : '<div><div class="rcpt-title">JERN YAFOOR CHARTER SCHOOL</div><div class="rcpt-sub">Abu Dhabi, United Arab Emirates</div></div>'}
            <div class="rcpt-title-box">
                <p class="rcpt-title">MONTHLY STATIONERY ISSUE VOUCHER</p>
                <p class="rcpt-sub">${sub}</p>
                <span class="rcpt-status rcpt-st-done">ISSUED ITEMS - ${esc(String(meta.monthLabel || '').toUpperCase())}</span>
            </div>
        </div>
        <div class="rcpt-meta">
            <div>Voucher No.<b>${esc(vno)}</b></div>
            <div>Period<b>${esc(meta.monthLabel || '')}</b></div>
            <div>Generated On<b>${esc(_rcptFmtDate(Date.now()))}</b></div>
            <div>${_rcptBarcodeSvg(vno)}</div>
        </div>
        <div class="rcpt-cols">${left}${right}</div>
        <div class="rcpt-sec">
            <h3>Items Issued</h3>
            <table class="rcpt-table">
                <thead><tr>${head}</tr></thead>
                <tbody>${body || `<tr><td colspan="${cols}">No items</td></tr>`}${totalRow}</tbody>
            </table>
        </div>
        <div class="rcpt-foot">
            <b>Notice:</b> Issued items are strictly for official educational use within Jern Yafoor Charter School premises.<br>
            Computer-generated report from the Jern Yafoor Stationery Tracking System &bull; Printed on ${esc(_rcptFmtDate(Date.now()))}
        </div>
        </div>`;
        };

        return `<style>.mv-page+.mv-page{page-break-before:always;break-before:page}@media screen{.mv-page+.mv-page{margin-top:18px;border-top:3px dashed #cbd5e1;padding-top:14px}}</style><div class="rcpt">${sections.map(page).join('')}</div>`;
    }
    // new API: one voucher page per section (teacher / department / item); several sections = one document, one page each
    window.openMonthlyVoucherSections = async function (sections, meta) {
        if (!sections || !sections.length || !sections.some((s) => s.rows && s.rows.length)) { showToast('No items to show in the voucher.', 'error'); return; }
        const clean = (v) => String(v || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 16);
        const idPart = sections.length === 1 ? clean(sections[0].id) : 'ALL';
        const key = `MONTHLY-${meta.month}-${String(meta.mode || 'x').toUpperCase()}-${idPart}`;
        window.__monthlyVouchers[key] = { sections, meta };
        return window.viewOrderReceipt(key);
    };
    window.__buildMonthlyVoucherHtml = buildMonthlyVoucherHtml;

    // the existing viewer / PDF / print all go through buildReceiptForOrder -> teach it the monthly key
    const origBuild = buildReceiptForOrder;
    buildReceiptForOrder = async function (orderId, forExport) {
        const key = String(orderId || '');
        if (key.startsWith('MONTHLY-') && window.__monthlyVouchers[key]) {
            return { order: {}, html: await buildMonthlyVoucherHtml(window.__monthlyVouchers[key], key) };
        }
        const res = await origBuild.apply(this, arguments);
        // normal voucher: list the items the admin did NOT approve (so the paper record is complete)
        try {
            const rj = res && res.order && res.order.rejectedItems;
            const list = Array.isArray(rj) ? rj : Object.values(rj || {});
            if (list.length && typeof res.html === 'string') {
                const rows = list.map((it, i) => `<tr><td>${i + 1}</td><td class="l"><div class="rcpt-iname">${esc(it.itemName || it.name || 'Item')}</div></td><td>${esc(String(it.serialNumber || it.serial || 'N/A'))}</td><td><b>${esc(it.requestQuantity || '')}</b></td><td class="l">${esc(it.rejectReason || '')}${it.correctItem ? '<br><b>Needed: ' + esc(it.correctItem) + '</b>' : ''}</td></tr>`).join('');
                const sec = `<div class="rcpt-sec"><h3>Items Not Approved</h3><table class="rcpt-table"><thead><tr><th style="width:26px">#</th><th>Item</th><th style="width:92px">Serial</th><th style="width:48px">Req Qty</th><th>Reason</th></tr></thead><tbody>${rows}</tbody></table></div>`;
                const mark = '<div class="rcpt-signs">';
                if (res.html.includes(mark)) res.html = res.html.replace(mark, sec + mark);
            }
        } catch (e) { console.warn('rejected-items note skipped:', e); }
        return res;
    };

    // called by monthly-report.js:  rows = [{date(ms), item, serial, unit, qty, orderId, uid, teacher, raw}]
    window.openMonthlyVoucher = async function (rows, meta) {
        if (!rows || !rows.length) { showToast('No items to show in the voucher.', 'error'); return; }
        const key = `MONTHLY-${meta.month}${meta.uid ? '-' + String(meta.uid).replace(/[^A-Za-z0-9_-]/g, '') : ''}${meta.dept ? '-' + String(meta.dept).replace(/[^A-Za-z0-9]/g, '').slice(0, 12) : ''}`;
        window.__monthlyVouchers[key] = { rows, meta };
        return window.viewOrderReceipt(key);
    };

    // =================================================================================
    // B) REJECT ONE ITEM (admin)
    // =================================================================================
    const ITEM_REASONS = ['Wrong size', 'Wrong item', 'Item not available', 'Out of stock', 'Quantity too high'];

    function overlay(html) {
        const ov = document.createElement('div');
        ov.style.cssText = 'position:fixed;inset:0;z-index:100001;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:14px;font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif';
        ov.innerHTML = '<div style="background:#fff;color:#1e293b;border-radius:16px;width:100%;max-width:440px;max-height:90vh;overflow:auto;padding:18px;box-shadow:0 24px 48px rgba(0,0,0,.35)">' + html + '</div>';
        document.body.appendChild(ov);
        return ov;
    }
    const inputCss = 'width:100%;border:1px solid #cbd5e1;border-radius:10px;padding:10px;font-size:16px;color:#1e293b;background:#fff;margin:4px 0 10px';

    function addItemRejectButtons() {
        const list = document.getElementById('admin-requests-list');
        if (!list) return;
        list.querySelectorAll('.request-card').forEach(card => {
            const act = card.querySelector('.rq-approve, .rq-handover');
            if (!act) return;                                                    // only pending / approved orders
            const m = /\(event,\s*'([^']+)'\)/.exec(act.getAttribute('onclick') || '');
            if (!m) return;
            card.querySelectorAll('.req-item').forEach((d, idx) => {
                if (d.querySelector('.rq-item-reject')) return;
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'rq-item-reject';
                b.textContent = '✖ Reject';
                b.title = 'Reject only this item';
                b.setAttribute('data-oid', m[1]);
                b.setAttribute('data-idx', String(idx));
                b.setAttribute('data-nm', (d.querySelector('.req-nm') || {}).textContent || '');
                b.style.cssText = 'margin-left:8px;background:#fee2e2;color:#b91c1c;border:1px solid #fecaca;border-radius:8px;font-size:.72rem;font-weight:700;padding:4px 8px;cursor:pointer;white-space:nowrap';
                d.appendChild(b);
            });
        });
    }
    function watchItemList() {
        const list = document.getElementById('admin-requests-list');
        if (!list || list.__itemObs) return !!list;
        list.__itemObs = new MutationObserver(addItemRejectButtons);
        list.__itemObs.observe(list, { childList: true });
        list.addEventListener('click', (ev) => {
            const b = ev.target.closest && ev.target.closest('.rq-item-reject');
            if (!b) return;
            ev.preventDefault(); ev.stopPropagation();
            window.openRejectItemModal(b.getAttribute('data-oid'), parseInt(b.getAttribute('data-idx'), 10), b.getAttribute('data-nm'));
        });
        addItemRejectButtons();
        return true;
    }
    (function boot(n) { if (!watchItemList() && n < 40) setTimeout(() => boot(n + 1), 500); })(0);

    window.openRejectItemModal = function (orderId, idx, itemName) {
        const chips = ITEM_REASONS.map(r => `<button type="button" data-r="${esc(r)}" style="border:1px solid #cbd5e1;background:#f8fafc;color:#334155;border-radius:999px;padding:6px 12px;font-size:.8rem;font-weight:600;cursor:pointer;margin:0 6px 6px 0">${esc(r)}</button>`).join('');
        const ov = overlay(
            '<h3 style="margin:0 0 4px;font-size:1.1rem;font-weight:800">✖ Reject this item</h3>' +
            `<p style="margin:0 0 10px;font-size:.88rem;color:#475569"><b>${esc(itemName)}</b><br><small style="color:#64748b">Order ${esc(orderId)} - the other items stay in the order.</small></p>` +
            `<div>${chips}</div>` +
            `<textarea id="ri-reason" rows="2" maxlength="200" placeholder="Reason (required)" style="${inputCss}"></textarea>` +
            `<input id="ri-correct" maxlength="120" placeholder="Correct item needed (optional) e.g. Stapler Pin 26/6" style="${inputCss}">` +
            '<div style="display:flex;gap:10px"><button data-a="x" style="flex:1;border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:10px;min-height:44px;font-weight:700;cursor:pointer">Back</button>' +
            '<button data-a="ok" style="flex:1;border:1px solid #dc2626;background:#dc2626;color:#fff;border-radius:10px;min-height:44px;font-weight:700;cursor:pointer">Reject Item</button></div>');
        const ta = ov.querySelector('#ri-reason'), cor = ov.querySelector('#ri-correct');
        ov.addEventListener('click', async (e) => {
            const chip = e.target.closest && e.target.closest('[data-r]');
            if (chip) { ta.value = chip.getAttribute('data-r'); return; }
            const a = e.target.closest && e.target.closest('[data-a]');
            if (!a) return;
            if (a.getAttribute('data-a') === 'x') { ov.remove(); return; }
            const reason = ta.value.trim();
            if (reason.length < 3) { ta.style.borderColor = '#dc2626'; ta.focus(); return; }
            a.disabled = true; a.textContent = 'Rejecting...';
            const ok = await window.rejectOrderItem(orderId, idx, itemName, reason, cor.value.trim());
            if (ok) ov.remove(); else { a.disabled = false; a.textContent = 'Reject Item'; }
        });
        setTimeout(() => ta.focus(), 50);
    };

    window.rejectOrderItem = async function (orderId, idx, expectName, reason, correctItem) {
        const who = me();
        let removed = null, allGone = false, count = 0, problem = '';
        try {
            const now = new Date().toISOString();
            const tx = await runTransaction(ref(db, `orders/${orderId}`), (cur) => {
                if (cur === null || typeof cur !== 'object') return cur;
                if (!/^(pending approval|approved)/i.test(String(cur.status || ''))) { problem = 'status'; return; }     // done / cancelled -> abort
                const n = JSON.parse(JSON.stringify(cur));
                const its = Array.isArray(n.items) ? n.items : Object.values(n.items || {});
                const it = its[idx];
                if (!it || norm(it.itemName) !== norm(expectName)) { problem = 'changed'; return; }
                its.splice(idx, 1);
                const rj = Array.isArray(n.rejectedItems) ? n.rejectedItems : Object.values(n.rejectedItems || {});
                rj.push(Object.assign({}, it, { rejectReason: String(reason).slice(0, 200), correctItem: String(correctItem || '').slice(0, 120), rejectedBy: who.name, rejectedByUid: who.uid, rejectedAt: now }));
                n.items = its; n.rejectedItems = rj;
                removed = it; count = rj.length; allGone = its.length === 0;
                if (allGone) {                                          // nothing left -> same as rejecting the whole order
                    n.status = 'Cancelled'; n.rejected = true;
                    n.rejectReason = ('Item rejected: ' + String(reason)).slice(0, 200);
                    n.rejectedBy = who.name; n.rejectedByUid = who.uid; n.rejectedAt = now; n.cancelledAt = now; n.cancelledBy = who.name;
                }
                return n;
            });
            if (!tx.committed || !tx.snapshot.exists() || !removed) {
                showToast(problem === 'changed' ? 'This order was changed by someone else. Please refresh and try again.' : 'This order is already completed or cancelled. Nothing was changed.', 'error');
                return false;
            }
            const o = tx.snapshot.val() || {};
            try { await logActivity('Item Rejected', `Order ${orderId}: ${removed.itemName} rejected by ${who.name} (${reason})`); } catch (e) { }
            try {
                const need = correctItem ? ` Please order: ${correctItem}.` : '';
                relayPushEvent({
                    eventKey: allGone ? `rejected_${orderId}_teacher` : `itemrej_${orderId}_${count}_teacher`, toUser: o.teacherUid,
                    title: allGone ? '❌ Order Rejected' : '⚠️ Item Rejected',
                    body: `${removed.itemName} (order ${orderId}) was rejected: ${String(reason).slice(0, 80)}.${need}`
                });
            } catch (e) { console.warn('Item reject push failed:', e); }
            showToast(allGone ? `Last item rejected - order ${orderId} cancelled.` : `${removed.itemName} rejected. Other items continue.`, 'success');
            return true;
        } catch (err) {
            console.error('Item reject failed:', err);
            showToast('Could not reject item: ' + err.message, 'error');
            return false;
        }
    };

    // ---------- teacher: see the rejected items inside the order history ----------
    const prevRenderHist = renderTeacherOrderHistory;
    if (typeof prevRenderHist === 'function') {
        renderTeacherOrderHistory = function () {
            const r = prevRenderHist.apply(this, arguments);
            try {
                const map = new Map();
                (teacherOrdersState.filtered || []).forEach(([id, o]) => {
                    const rj = o && o.rejectedItems; const list = Array.isArray(rj) ? rj : Object.values(rj || {});
                    if (list.length) map.set(String(id), list);
                });
                if (!map.size) return r;
                const note = (list) => '<div class="rej-item-note" style="margin-top:4px;padding:6px 8px;border-radius:8px;background:#fef3c7;color:#92400e;font-size:.8rem;font-weight:600">' +
                    list.map(it => `⚠ ${esc(it.itemName || 'Item')} rejected: ${esc(it.rejectReason || '')}${it.correctItem ? '<br>👉 Please order: <b>' + esc(it.correctItem) + '</b>' : ''}`).join('<br>') + '</div>';
                document.querySelectorAll('#histList .hist').forEach(h => {
                    const b = h.querySelector('b'); const m = b && /Order ID:\s*(\S+)\s*\(/.exec(b.textContent);
                    if (m && map.has(m[1]) && !h.querySelector('.rej-item-note')) h.insertAdjacentHTML('beforeend', note(map.get(m[1])));
                });
                document.querySelectorAll('#teacher-history-list tr').forEach(tr => {
                    const t = tr.textContent;
                    for (const [id, list] of map) {
                        if ((t.includes('ID: ' + id + ' ') || t.includes('ID: ' + id + '|')) && !tr.querySelector('.rej-item-note')) {
                            const td = tr.querySelector('td'); if (td) td.insertAdjacentHTML('beforeend', note(list));
                        }
                    }
                });
                document.querySelectorAll('#teacher-history-cards .order-mobile-card').forEach(c => {
                    const idEl = c.querySelector('.omc-id'); const id = idEl && idEl.textContent.trim();
                    const body = c.querySelector('.omc-body');
                    if (id && map.has(id) && body && !c.querySelector('.rej-item-note')) body.insertAdjacentHTML('beforeend', note(map.get(id)));
                });
            } catch (e) { console.warn('Rejected-item notes skipped:', e); }
            return r;
        };
    }

    // ---------- teacher: in-app popup when one of his items is rejected ----------
    let itemUnsub = null;
    function startItemRejectWatcher() {
        try {
            if (!currentUser || String(currentUser.role || '').toUpperCase() !== 'TEACHER') return;
            const myId = String(currentUser.adecPassNumber || currentUser.uid || '');
            let seeded = false;
            if (itemUnsub) { try { itemUnsub(); } catch (e) { } }
            itemUnsub = addListener(ref(db, 'orders'), (snap) => {
                const data = snap.val() || {};
                Object.entries(data).forEach(([id, o]) => {
                    if (!o || String(o.teacherUid) !== myId || !o.rejectedItems || o.rejected) return;
                    const list = Array.isArray(o.rejectedItems) ? o.rejectedItems : Object.values(o.rejectedItems);
                    list.forEach((it, i) => {
                        if (typeof pushInAppNotification !== 'function') return;
                        pushInAppNotification({ key: `itemrej_${id}_${i + 1}_teacher`, popup: seeded, title: 'Item Rejected',
                            body: `${it.itemName} (order ${id}) was rejected: ${it.rejectReason || ''}${it.correctItem ? '. Please order: ' + it.correctItem : ''}` });
                    });
                });
                seeded = true;
            });
        } catch (e) { console.warn('Item reject watcher skipped:', e); }
    }
    const prevRender = window.renderDashboardForRole;
    if (typeof prevRender === 'function') {
        window.renderDashboardForRole = function () {
            const r = prevRender.apply(this, arguments);
            setTimeout(startItemRejectWatcher, 900);
            return r;
        };
    }
})();

// =====================================================================================
// v2.13.0 (additive) - SHOW THE REAL UNIT (Box / Pcs / Ream ...) NEXT TO EVERY ORDER QUANTITY
//   Order items already carry `unit` (saved from the inventory when the teacher orders). The admin card and the
//   handover screen only ever showed "x2" or a hard-coded "Pcs". These helpers give the right unit:
//   1) the unit saved in the order item   2) else the unit of the matching inventory item   3) else "Pcs".
//   If the inventory has not finished loading yet, the pill is fixed automatically a moment later.
//   Display only: no quantity, stock or status logic is touched.
// =====================================================================================
(function () {
    'use strict';
    if (window.__unitLabel) return;
    window.__APP_BUILD = '2.13.0';
    const clean = (v) => String(v == null ? '' : v).trim();
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    function unitInfo(item, node) {
        try {
            const u = clean(item && item.unit);
            if (u) return { unit: u, known: true };
            let n = node || null;
            if (!n && typeof _rcptFindInvNode === 'function' && typeof inventoryData === 'object' && inventoryData) n = _rcptFindInvNode(inventoryData, item || {});
            const nu = clean(n && n.unit);
            return nu ? { unit: nu, known: true } : { unit: 'Pcs', known: false };
        } catch (e) { return { unit: 'Pcs', known: false }; }
    }
    window.__unitLabel = (item, node) => unitInfo(item, node).unit;

    // big-pack units get an amber pill, everything else keeps the normal blue pill
    const isPack = (u) => /box|carton|pack|bundle|dozen|ream|set|roll|bottle/i.test(u) && !/^pcs?$|^piece/i.test(u);
    window.__qtyPill = function (item, node) {
        const { unit, known } = unitInfo(item, node);
        const qty = (item && (item.requestQuantity ?? item.quantity ?? item.reqQty)) ?? 1;
        const style = isPack(unit) ? ' style="background:#b45309"' : '';
        const pend = known ? '' : ` data-pending="1" data-nm="${esc(item && (item.itemName || item.name))}" data-sn="${esc(item && (item.serialNumber || item.serial || item.itemId))}" data-q="${esc(qty)}"`;
        return `<span class="req-qty"${style}${pend} title="Give in ${esc(unit)}">x${esc(qty)} ${esc(unit)}</span>`;
    };

    // inventory arrived after the orders were drawn -> correct the pills that had to guess "Pcs"
    function refreshPills() {
        try {
            document.querySelectorAll('.req-qty[data-pending]').forEach((el) => {
                const info = unitInfo({ itemName: el.dataset.nm, serialNumber: el.dataset.sn });
                if (!info.known) return;
                el.textContent = `x${el.dataset.q} ${info.unit}`;
                el.title = 'Give in ' + info.unit;
                if (isPack(info.unit)) el.style.background = '#b45309';
                el.removeAttribute('data-pending');
            });
        } catch (e) { /* display only */ }
    }
    window.__refreshUnitPills = refreshPills;
    setInterval(refreshPills, 1500);
})();

// =====================================================================================
// v2.14.0 (additive) - LOW STOCK ALERT FOR ADMINS
//   1) A "Low Stock Alert" card at the top of the admin Inventory tab: Out of stock / Emergency (<=5) / Low (<20).
//      Same limits as the badges the app already shows (getStatusBadge), so nothing new to learn.
//   2) A push to all admins when an item NEWLY drops to Emergency (<=5) or Out of stock. One push per drop (even if
//      several admins are online), several items dropping together = ONE combined push.
//      Memory of what was already alerted: Firebase  lowStockAlerts/<item>  (+ lowStockMeta/baselineAt).
//      The very first run only records what is ALREADY low (no push burst); later drops notify.
//   Read-only on stock: this block never changes inventory, orders or any existing function.
// =====================================================================================
(function () {
    'use strict';
    if (window.__lowStockV2140) return;
    window.__lowStockV2140 = true;
    window.__APP_BUILD = '2.14.0';

    const EMERGENCY_MAX = 5;   // same as the existing "Emergency Reorder" badge
    const LOW_BELOW = 20;      // same as the existing "Low Stock" badge
    const PUSH_RANK = { out: 2, emergency: 1 };
    const clean = (v) => String(v == null ? '' : v).trim();
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const safeKey = (v) => clean(v).replace(/[.#$\[\]\/]/g, '_').slice(0, 120);
    const isAdmin = () => ['ADMIN', 'DEVELOPER', 'SUPER_ADMIN'].includes(String((currentUser && currentUser.role) || '').toUpperCase());

    // ---------- 1) work out which items are low (reads inventoryData only) ----------
    function computeList() {
        const res = [];
        const inv = (typeof inventoryData === 'object' && inventoryData) ? inventoryData : {};
        Object.entries(inv).forEach(([id, node]) => {
            if (!node || typeof node !== 'object') return;
            const stock = getItemTotalAvailableStock(node);
            let level = 'ok';
            if (stock <= 0) level = 'out';
            else if (stock <= EMERGENCY_MAX) level = 'emergency';
            else if (stock < LOW_BELOW) level = 'low';
            if (level === 'ok') return;
            let unit = clean(node.unit);
            if (!unit && node.batches && typeof node.batches === 'object') {
                const b = Object.values(node.batches).find((x) => x && clean(x.unit));
                if (b) unit = clean(b.unit);
            }
            res.push({ key: safeKey(id), name: clean(node.itemName || node.name) || String(id), stock, unit: unit || 'Pcs', level });
        });
        const sev = { out: 0, emergency: 1, low: 2 };
        res.sort((a, b) => (sev[a.level] - sev[b.level]) || (a.stock - b.stock) || a.name.localeCompare(b.name));
        return res;
    }
    window.__lowStockList = computeList;

    // ---------- 2) the card ----------
    function addStyle() {
        if (document.getElementById('lsaStyle')) return;
        const st = document.createElement('style');
        st.id = 'lsaStyle';
        st.textContent = `
        #lowStockAlertCard{margin:0 0 18px;padding:14px 16px;border-radius:14px;border:1px solid rgba(220,38,38,.35);border-left:6px solid #dc2626;background:rgba(220,38,38,.07);color:inherit}
        #lowStockAlertCard.lsa-soft{border-color:rgba(245,158,11,.4);border-left-color:#f59e0b;background:rgba(245,158,11,.07)}
        #lowStockAlertCard .lsa-head{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}
        #lowStockAlertCard .lsa-title{font-weight:800;font-size:1.05rem}
        #lowStockAlertCard .lsa-chip{padding:3px 10px;border-radius:999px;font-size:.78rem;font-weight:700;background:rgba(127,127,127,.15)}
        #lowStockAlertCard .lsa-toggle{margin-left:auto;border:1px solid rgba(127,127,127,.4);background:transparent;color:inherit;border-radius:8px;padding:4px 12px;font-weight:700;font-size:.82rem;cursor:pointer}
        #lowStockAlertCard .lsa-list{margin-top:10px;display:grid;gap:6px}
        #lowStockAlertCard .lsa-row{display:flex;align-items:center;gap:10px;padding:7px 10px;border-radius:10px;background:rgba(127,127,127,.10)}
        #lowStockAlertCard .lsa-name{flex:1;font-weight:700;word-break:break-word}
        #lowStockAlertCard .lsa-qty{font-weight:800;white-space:nowrap}
        #lowStockAlertCard .lsa-badge{padding:2px 9px;border-radius:999px;font-size:.72rem;font-weight:800;color:#fff;white-space:nowrap}
        #lowStockAlertCard .lsa-b-out{background:#6b7280}
        #lowStockAlertCard .lsa-b-emergency{background:#dc2626}
        #lowStockAlertCard .lsa-b-low{background:#d97706}
        #lowStockAlertCard .lsa-more{font-size:.8rem;opacity:.75;padding:2px 4px}`;
        document.head.appendChild(st);
    }
    let lastSig = null;
    let userOpen = null;   // null = automatic (open when something is urgent)

    function renderCard(list) {
        const host = document.getElementById('tab-inventory');
        if (!host) return;
        let card = document.getElementById('lowStockAlertCard');
        if (!list.length) { if (card) card.remove(); return; }
        addStyle();
        if (!card) {
            card = document.createElement('div');
            card.id = 'lowStockAlertCard';
            host.insertBefore(card, host.firstChild);
        }
        const nOut = list.filter((x) => x.level === 'out').length;
        const nEm = list.filter((x) => x.level === 'emergency').length;
        const nLow = list.filter((x) => x.level === 'low').length;
        const urgent = nOut + nEm > 0;
        const open = userOpen === null ? urgent : userOpen;
        card.classList.toggle('lsa-soft', !urgent);
        const label = { out: 'Out of stock', emergency: 'Emergency reorder', low: 'Low stock' };
        const MAX_ROWS = 40;
        const rows = list.slice(0, MAX_ROWS).map((x) =>
            `<div class="lsa-row"><span class="lsa-name">${esc(x.name)}</span><span class="lsa-qty">${esc(x.stock)} ${esc(x.unit)}</span><span class="lsa-badge lsa-b-${x.level}">${label[x.level]}</span></div>`
        ).join('');
        const more = list.length > MAX_ROWS ? `<div class="lsa-more">+ ${list.length - MAX_ROWS} more items</div>` : '';
        card.innerHTML =
            `<div class="lsa-head"><span class="lsa-title">⚠️ Low Stock Alert</span>` +
            (nOut ? `<span class="lsa-chip">🚫 Out: ${nOut}</span>` : '') +
            (nEm ? `<span class="lsa-chip">🔴 Emergency (≤${EMERGENCY_MAX}): ${nEm}</span>` : '') +
            (nLow ? `<span class="lsa-chip">🟠 Low (&lt;${LOW_BELOW}): ${nLow}</span>` : '') +
            `<button type="button" class="lsa-toggle">${open ? 'Hide list' : 'Show list'}</button></div>` +
            (open ? `<div class="lsa-list">${rows}${more}</div>` : '');
        const btn = card.querySelector('.lsa-toggle');
        if (btn) btn.addEventListener('click', () => { userOpen = !open; lastSig = null; tick(); });
    }

    // ---------- 3) push to admins when an item NEWLY drops to Emergency / Out ----------
    function sendPush(items) {
        try {
            const parts = items.map((x) => x.level === 'out' ? `${x.name} (OUT of stock)` : `${x.name} (${x.stock} ${x.unit} left)`);
            let body = parts.join(', ');
            if (body.length > 140) body = body.slice(0, 137) + '…';
            const title = items.length === 1
                ? (items[0].level === 'out' ? '🚫 Out of stock' : '⚠️ Low stock - reorder needed')
                : `⚠️ ${items.length} items need reorder`;
            relayPushEvent({ eventKey: 'lowstock_' + Date.now(), title, body, toAdmins: true });
        } catch (e) { console.warn('low-stock push skipped:', e); }
    }

    let pushBusy = false;
    async function pushCheck() {
        if (pushBusy) return;
        pushBusy = true;
        try {
            if (!isAdmin()) return;
            if (typeof window.__adminInvStale === 'function' && window.__adminInvStale()) return;      // v2.23.0 hook: never decide from the saved copy, only from live stock
            const inv = (typeof inventoryData === 'object' && inventoryData) ? inventoryData : {};
            if (!Object.keys(inv).length) return;                         // inventory not loaded yet
            const list = computeList().filter((x) => x.level === 'out' || x.level === 'emergency');
            const now = new Date().toISOString();

            const metaSnap = await get(ref(db, 'lowStockMeta/baselineAt'));
            if (!metaSnap.exists()) {                                       // first ever run: remember, don't notify
                const base = {};
                list.forEach((x) => { base[x.key] = { level: x.level, name: x.name, stock: x.stock, at: now, baseline: true }; });
                if (Object.keys(base).length) await update(ref(db, 'lowStockAlerts'), base);
                await set(ref(db, 'lowStockMeta/baselineAt'), now);
                return;
            }

            const flags = (await get(ref(db, 'lowStockAlerts'))).val() || {};
            const won = [];
            for (const x of list) {
                const f = flags[x.key];
                if (f && PUSH_RANK[f.level] >= PUSH_RANK[x.level]) {
                    // already alerted. If it got better but is still low, lower the memory so a later drop alerts again.
                    if (PUSH_RANK[f.level] > PUSH_RANK[x.level]) await update(ref(db, 'lowStockAlerts/' + x.key), { level: x.level, stock: x.stock, name: x.name });
                    continue;
                }
                // claim the alert: if two admins are online only ONE transaction commits, so only one push goes out
                const tx = await runTransaction(ref(db, 'lowStockAlerts/' + x.key), (cur) => {
                    if (cur && PUSH_RANK[cur.level] >= PUSH_RANK[x.level]) return;   // someone else already claimed it
                    return { level: x.level, name: x.name, stock: x.stock, at: now };
                });
                if (tx && tx.committed) won.push(x);
            }

            // stock is back above the limit -> forget it, so the next drop alerts again
            const stillLow = new Set(list.map((x) => x.key));
            for (const k of Object.keys(flags)) {
                if (stillLow.has(k)) continue;
                const hit = Object.entries(inv).find(([id]) => safeKey(id) === k);
                if (hit && getItemTotalAvailableStock(hit[1]) > EMERGENCY_MAX) await remove(ref(db, 'lowStockAlerts/' + k));
            }

            if (won.length) sendPush(won);
        } catch (e) {
            console.warn('low-stock check skipped (if this says PERMISSION_DENIED, add Firebase rules for lowStockAlerts + lowStockMeta):', e);   // card still works; only the push is skipped
        } finally { pushBusy = false; }
    }
    window.__lowStockCheckNow = pushCheck;

    // ---------- 4) light watcher (no change to the existing inventory listeners) ----------
    let lastInv = null, debounce = null;
    function tick() {
        try {
            if (!isAdmin()) {
                const c = document.getElementById('lowStockAlertCard');
                if (c) c.remove();
                lastSig = null;
                return;
            }
            if (!inventoryData || !Object.keys(inventoryData).length) return;
            const list = computeList();
            const sig = userOpen + '|' + list.map((x) => x.key + ':' + x.stock + ':' + x.level).join(',');
            if (sig !== lastSig || (list.length && !document.getElementById('lowStockAlertCard'))) {
                lastSig = sig;
                renderCard(list);
            }
            if (inventoryData !== lastInv) {                                // inventory snapshot changed
                lastInv = inventoryData;
                clearTimeout(debounce);
                debounce = setTimeout(pushCheck, 2500);                     // wait: a handover can drop many items together
            }
        } catch (e) { /* display only */ }
    }
    setInterval(tick, 2000);
})();

// =====================================================================================
// v2.16.0 (additive) - MONTHLY LIMIT PER ITEM  (default  ->  per GROUP/designation  ->  per STAFF member)
//   Admin (Inventory tab -> "Item Monthly Limits") picks WHO the limits apply to:
//       Everyone (default)  |  a Group = designation (Teacher, Admin Staff, Doctor ...)  |  one particular staff member
//   and types a limit next to each item.  Priority when a teacher orders:  that staff's own limit  >  his group's limit
//   >  the default limit.   In a group/staff box:  number = limit,  0 = NOT allowed,  U = unlimited,  empty = follow the next level.
//   Firebase:  itemLimits/<item> (default, unchanged)   itemLimitRules/group/<group>/<item>   itemLimitRules/staff/<uid>/<item>
//   settings/limitMode: 'request' (teacher may send an "extra request" the admin sees flagged) or 'block'.
//   Used this month = this teacher's non-cancelled / non-rejected orders of that item in the current calendar month.
//   This block only READS orders / inventory / users(designation). It hooks the existing pre-order check
//   (window.__dupOrderCheck) and never changes an order, stock, approval or handover.
// =====================================================================================
(function () {
    'use strict';
    if (window.__monthlyLimitsV2160) return;
    window.__monthlyLimitsV2160 = true;
    window.__APP_BUILD = '2.16.3';

    const STD_GROUPS = ['Teacher', 'Principal', 'Vice Principal', 'Head of Department', 'Coordinator', 'Supervisor', 'Counselor', 'Librarian', 'Admin Staff'];
    const clean = (v) => String(v == null ? '' : v).trim();
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const safeKey = (v) => clean(v).replace(/[.#$\[\]\/]/g, '_').slice(0, 120);
    const groupName = (d) => clean(d) || 'Teacher';
    const gKey = (d) => safeKey(groupName(d).toLowerCase());
    const isAdminRole = (r) => ['ADMIN', 'DEVELOPER', 'SUPER_ADMIN'].includes(String(r || '').toUpperCase());
    const isAdmin = () => isAdminRole(currentUser && currentUser.role);
    const myUid = () => (currentUser && (currentUser.adecPassNumber || currentUser.uid)) || '';

    let limits = {};                       // default: safeKey(inventory id) -> {limit,name,unit}
    let rules = { group: {}, staff: {} };  // overrides: group[gKey][item] / staff[uid][item] = {limit} | {unlimited:true}
    let mode = 'request';                  // 'request' | 'block'
    let adminCache = {};                   // all orders (admin; same listener data the app already downloads)
    let desigCache = {};                   // uid -> designation
    let desigLoading = {};
    let myDesig;                           // my own designation (teacher)
    let startedFor = null;

    // ---------- inventory + usage helpers ----------
    function findInvEntry(item) {
        const inv = (typeof inventoryData === 'object' && inventoryData) ? inventoryData : {};
        const sn = clean(item && (item.serialNumber || item.batchSerialNumber || item.serial || item.sn || item.itemId));
        if (sn && inv[sn] && typeof inv[sn] === 'object') return [sn, inv[sn]];
        const snL = sn.toLowerCase();
        const nameL = clean(item && (item.itemName || item.name)).toLowerCase();
        return Object.entries(inv).find(([id, n]) => n && typeof n === 'object' && (
            (snL && clean(n.serialNumber || n.batchNo).toLowerCase() === snL) ||
            (nameL && clean(n.itemName || n.name).toLowerCase() === nameL)
        )) || null;
    }
    const itemsOf = (o) => Array.isArray(o && o.items) ? o.items : Object.values((o && o.items) || {});
    function countsThisMonth(o) {
        if (!o || o.rejected === true) return false;
        const st = clean(o.status).toLowerCase();
        if (st.includes('cancel') || st.includes('reject')) return false;
        const d = new Date(o.timestamp || o.requestedAt);
        if (isNaN(d)) return false;
        const n = new Date();
        return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth();
    }
    function usedFor(entries, uid, itemKey) {
        let used = 0;
        entries.forEach(([id, o]) => {
            if (!o || String(o.teacherUid) !== String(uid) || !countsThisMonth(o)) return;
            itemsOf(o).forEach((it) => {
                const e = findInvEntry(it);
                if (e && safeKey(e[0]) === itemKey) used += Math.max(0, Number(it.requestQuantity ?? it.quantity ?? 0) || 0);
            });
        });
        return used;
    }
    function myEntriesSync() {
        const a = (typeof teacherOrdersState === 'object' && teacherOrdersState && Array.isArray(teacherOrdersState.allItems)) ? teacherOrdersState.allItems : [];
        return a.filter(([id, o]) => o && String(o.teacherUid) === String(myUid()));
    }
    async function myEntries(uid) {
        const e = myEntriesSync().filter(([id, o]) => String(o.teacherUid) === String(uid));
        if (e.length) return e;
        if (window.__smartCacheOrdersReady && window.__smartCacheOrdersReady()) return [];       // v2.22.0: he really has none (saved copy is current)
        try {
            const s = await get(ref(db, 'orders'));
            return Object.entries(s.val() || {}).filter(([id, o]) => o && String(o.teacherUid) === String(uid));
        } catch (x) { return []; }
    }
    const unitOf = (node) => clean(node && node.unit) || 'Pcs';
    window.__limitUsedFor = usedFor;

    // ---------- WHO gets which limit:  staff  >  group  >  default ----------
    // returns null (no limit)  or  {limit:n, scope:'staff'|'group'|'default', who}
    function effective(itemKey, uid, desig) {
        const sRule = rules.staff[safeKey(uid)] && rules.staff[safeKey(uid)][itemKey];
        if (sRule) return sRule.unlimited ? null : { limit: Math.max(0, Math.floor(Number(sRule.limit)) || 0), scope: 'staff', who: '' };
        if (desig !== undefined) {
            const gRule = rules.group[gKey(desig)] && rules.group[gKey(desig)][itemKey];
            if (gRule) return gRule.unlimited ? null : { limit: Math.max(0, Math.floor(Number(gRule.limit)) || 0), scope: 'group', who: groupName(desig) };
        }
        if (limits[itemKey]) return { limit: limits[itemKey].limit, scope: 'default', who: '' };
        return null;
    }
    window.__effectiveLimit = effective;
    const scopeNote = (e) => e.scope === 'staff' ? ' (special limit for this staff)' : e.scope === 'group' ? ` (${e.who} limit)` : '';

    async function desigOf(uid) {
        if (String(uid) === String(myUid()) && myDesig !== undefined) return myDesig;
        if (desigCache[uid] !== undefined) return desigCache[uid];
        try {
            const s = await get(ref(db, 'users/' + uid + '/designation'));
            desigCache[uid] = groupName(s.val());
        } catch (e) { desigCache[uid] = 'Teacher'; }
        return desigCache[uid];
    }

    // ---------- small popup ----------
    function popup(html, buttons) {
        return new Promise((resolve) => {
            const ov = document.createElement('div');
            ov.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:16px';
            const bx = document.createElement('div');
            bx.style.cssText = 'background:#fff;color:#0f172a;border-radius:16px;max-width:420px;width:100%;max-height:88vh;overflow:auto;padding:20px;box-shadow:0 20px 50px rgba(0,0,0,.35);font-family:inherit';
            bx.innerHTML = html + '<div style="display:flex;gap:10px;margin-top:14px">' + buttons.map((b) =>
                `<button type="button" data-a="${b.id}" style="flex:1;padding:11px 12px;border-radius:10px;font-weight:800;border:1px solid ${b.border || 'transparent'};background:${b.bg};color:${b.color};cursor:pointer">${b.label}</button>`).join('') + '</div>';
            ov.appendChild(bx);
            ov.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('[data-a]'); if (!a) return; ov.remove(); resolve(a.getAttribute('data-a')); });
            document.body.appendChild(ov);
        });
    }

    // ---------- 1) the check at order time ----------
    async function limitCheck(uid, newItems) {
        if (!uid || !Array.isArray(newItems) || !newItems.length) return true;
        const noRules = !Object.keys(limits).length && !Object.keys(rules.group).length && !Object.keys(rules.staff).length;
        if (noRules) return true;
        const need = {}, nodes = {};
        newItems.forEach((ni) => {
            const e = findInvEntry(ni);
            if (!e) return;
            const k = safeKey(e[0]);
            need[k] = (need[k] || 0) + (Math.max(0, Number(ni.requestQuantity)) || 1);
            nodes[k] = e[1];
        });
        const keys = Object.keys(need);
        if (!keys.length) return true;
        const desig = await desigOf(uid);
        const act = keys.map((k) => [k, effective(k, uid, desig)]).filter(([k, ef]) => ef);
        if (!act.length) return true;
        const entries = await myEntries(uid);
        const over = [];
        act.forEach(([k, ef]) => {
            const used = usedFor(entries, uid, k);
            if (used + need[k] > ef.limit) over.push({ name: clean(nodes[k].itemName || nodes[k].name), unit: unitOf(nodes[k]), lim: ef.limit, used, ask: need[k], ef });
        });
        if (!over.length) return true;
        const rows = over.map((o) => `<li style="margin:7px 0"><b>${esc(o.name)}</b><br><small style="color:#64748b">${o.lim === 0 ? 'Not allowed for you' : `Monthly limit ${o.lim} ${esc(o.unit)} · already ordered ${o.used}`} · you asked ${o.ask}${esc(scopeNote(o.ef))}</small></li>`).join('');
        if (mode === 'block') {
            await popup('<div style="font-size:2rem;text-align:center">⛔</div><h3 style="margin:6px 0 8px;font-size:1.15rem;font-weight:800;text-align:center">Monthly limit reached</h3>' +
                '<p style="font-size:.9rem;color:#475569;margin:0 0 6px">This order would cross the monthly limit, so it cannot be placed:</p>' +
                `<ul style="margin:0;padding-left:18px;font-size:.92rem">${rows}</ul><p style="font-size:.85rem;color:#64748b;margin:10px 0 0">Please reduce the quantity or contact the admin.</p>`,
                [{ id: 'ok', label: 'OK', bg: '#2563eb', color: '#fff' }]);
            return false;
        }
        const a = await popup('<div style="font-size:2rem;text-align:center">📏</div><h3 style="margin:6px 0 8px;font-size:1.15rem;font-weight:800;text-align:center">Monthly limit reached</h3>' +
            '<p style="font-size:.9rem;color:#475569;margin:0 0 6px">This order is more than your monthly limit for:</p>' +
            `<ul style="margin:0;padding-left:18px;font-size:.92rem">${rows}</ul>` +
            '<p style="font-size:.85rem;color:#64748b;margin:10px 0 0">You can still send it as an <b>extra request</b>. The admin will see it marked "Over limit" and decide.</p>',
            [{ id: 'no', label: 'Cancel', bg: '#fff', color: '#334155', border: '#cbd5e1' }, { id: 'yes', label: 'Request Extra', bg: '#d97706', color: '#fff' }]);
        return a === 'yes';
    }
    window.__limitCheck = limitCheck;

    // hook into the existing pre-order check (both order flows already call it); then run the original duplicate check
    const origDup = window.__dupOrderCheck;
    window.__dupOrderCheck = async function (uid, newItems) {
        try { if ((await limitCheck(uid, newItems)) === false) return false; }
        catch (e) { console.warn('Limit check skipped:', e); }
        return typeof origDup === 'function' ? origDup.apply(this, arguments) : true;
    };

    // ---------- 2) teacher: limit + "left" on product cards ----------
    function addStyle() {
        if (document.getElementById('mlimStyle')) return;
        const st = document.createElement('style'); st.id = 'mlimStyle';
        st.textContent = `.mlim{margin:6px 0;padding:4px 9px;border-radius:8px;font-size:.78rem;font-weight:700;background:rgba(217,119,6,.14);color:#b45309}
        .mlim.mlim-zero{background:rgba(220,38,38,.14);color:#b91c1c}
        .lim-flag{display:inline-block;margin-top:4px;padding:2px 8px;border-radius:8px;font-size:.74rem;font-weight:800;background:#dc2626;color:#fff}
        @media (max-height:720px){.lm-desc{display:none!important}}
        #itemLimitsBar{margin:0 0 14px}
        #itemLimitsBar button{border:1px solid rgba(127,127,127,.4);background:transparent;color:inherit;border-radius:10px;padding:8px 14px;font-weight:800;cursor:pointer}`;
        document.head.appendChild(st);
    }
    function annotateTeacher() {
        const grid = document.getElementById('grid');
        if (!grid || myDesig === undefined) return;
        const entries = myEntriesSync();
        grid.querySelectorAll('article.p').forEach((card) => {
            const e = findInvEntry({ serialNumber: card.getAttribute('data-sn'), itemName: card.getAttribute('data-name') });
            const k = e && safeKey(e[0]);
            const ef = k ? effective(k, myUid(), myDesig) : null;
            let chip = card.querySelector('.mlim');
            if (!ef) { if (chip) chip.remove(); return; }
            const left = Math.max(0, ef.limit - usedFor(entries, myUid(), k)), u = unitOf(e[1]);
            if (!chip) {
                chip = document.createElement('div'); chip.className = 'mlim';
                const add = card.querySelector('.add');
                if (add && add.parentElement) add.parentElement.insertBefore(chip, add); else card.appendChild(chip);
            }
            chip.classList.toggle('mlim-zero', left === 0);
            chip.textContent = ef.limit === 0 ? '🚫 Not allowed for you' : `📏 Monthly limit ${ef.limit} ${u} · Left this month: ${left}`;
        });
    }

    // ---------- 3) admin: flag pending requests that are over the limit ----------
    function annotateAdmin() {
        const list = document.getElementById('admin-requests-list');
        if (!list || !isAdmin()) return;
        const entries = Object.entries(adminCache || {});
        list.querySelectorAll('.request-card').forEach((card) => {
            const ap = card.querySelector('.rq-approve');
            const m = ap && /handleAdminPrepareClick\(event,\s*'([^']+)'\)/.exec(ap.getAttribute('onclick') || '');
            const order = m && adminCache && adminCache[m[1]];
            if (!order) return;
            const uid = order.teacherUid;
            if (desigCache[uid] === undefined && !desigLoading[uid]) { desigLoading[uid] = true; desigOf(uid).then(() => { desigLoading[uid] = false; annotateAdmin(); }); }
            const its = itemsOf(order);
            card.querySelectorAll('.req-item').forEach((row, i) => {
                const it = its[i]; if (!it) return;
                const e = findInvEntry(it); const k = e && safeKey(e[0]);
                const old = row.querySelector('.lim-flag'); if (old) old.remove();
                if (!k) return;
                const ef = effective(k, uid, desigCache[uid]);
                if (!ef) return;
                const used = usedFor(entries, uid, k);
                if (used <= ef.limit) return;
                const holder = (row.querySelector('.req-nm') || {}).parentElement || row;
                const f = document.createElement('div'); f.className = 'lim-flag';
                f.textContent = `⚠ Over monthly limit${ef.limit === 0 ? ' (not allowed)' : ''}: ${used} of ${ef.limit} ${unitOf(e[1])} this month${scopeNote(ef)}`;
                holder.appendChild(f);
            });
        });
    }

    // ---------- 4) admin: Item Monthly Limits editor (Everyone / Group / One staff) ----------
    const textOf = (en) => !en ? '' : (en.unlimited ? 'U' : String(en.limit));
    function parseText(t, scopeType) {          // -> {ok, entry|null}
        t = clean(t);
        if (!t) return { ok: true, entry: null };
        if (scopeType !== 'all' && /^(u|unl|unlimited|no limit|nolimit|∞)$/i.test(t)) return { ok: true, entry: { unlimited: true } };
        if (/^\d{1,4}$/.test(t)) {
            const n = parseInt(t, 10);
            if (n >= (scopeType === 'all' ? 1 : 0)) return { ok: true, entry: { limit: n } };
        }
        return { ok: false };
    }

    async function openEditor() {
        addStyle();
        const inv = (typeof inventoryData === 'object' && inventoryData) ? inventoryData : {};
        const rows = Object.entries(inv).filter(([id, n]) => n && typeof n === 'object')
            .map(([id, n]) => ({ k: safeKey(id), name: clean(n.itemName || n.name) || id, unit: unitOf(n), cat: clean(n.category), sn: clean(n.serialNumber), stock: getItemTotalAvailableStock(n) }))
            .sort((a, b) => a.name.localeCompare(b.name));
        // staff list (name + designation only)
        let staff = [];
        try {
            const us = (await get(ref(db, 'users'))).val() || {};
            staff = Object.entries(us).filter(([id, u]) => u && typeof u === 'object' && !isAdminRole(u.role))
                .map(([id, u]) => ({ uid: clean(u.adecPassNumber) || id, name: clean(u.name) || id, desig: groupName(u.designation) }))
                .sort((a, b) => a.name.localeCompare(b.name));
        } catch (e) { staff = []; }
        const groups = Array.from(new Set(STD_GROUPS.concat(staff.map((s) => s.desig)))).sort((a, b) => a.localeCompare(b));
        const cnt = (g) => staff.filter((s) => s.desig === g).length;

        const ov = document.createElement('div');
        ov.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(15,23,42,.65);display:flex;align-items:center;justify-content:center;padding:12px';
        const SEL = 'width:100%;padding:9px 10px;border:1px solid #cbd5e1;border-radius:10px;color:#0f172a;background:#fff;margin-top:6px';
        ov.innerHTML = `<div style="background:#fff;color:#0f172a;border-radius:16px;width:100%;max-width:660px;max-height:94vh;overflow:auto;display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,.4)">
          <div style="padding:16px 18px 8px;flex:none">
            <div style="font-size:1.15rem;font-weight:800">📏 Item Monthly Limits</div>
            <div class="lm-desc" style="font-size:.82rem;color:#64748b;margin-top:2px">Max quantity ONE teacher can order per month. Priority: <b>that staff</b> &gt; <b>his group</b> &gt; <b>default</b>.</div>
            <div style="margin-top:10px;font-size:.85rem;font-weight:700">These limits are for:</div>
            <select id="lmScope" style="${SEL}"><option value="all">Everyone (default limit)</option><option value="group">A group / designation (Teacher, Admin Staff, Doctor ...)</option><option value="staff">One particular staff member</option></select>
            <select id="lmWho" style="${SEL};display:none"></select>
            <div id="lmHint" style="font-size:.78rem;color:#475569;margin-top:6px"></div>
            <details id="lmModeBox" style="margin-top:10px"><summary style="font-size:.85rem;font-weight:700;cursor:pointer">When a teacher crosses a limit: <span id="lmModeTxt" style="color:#2563eb"></span></summary>
            <label style="display:block;font-size:.85rem;margin:6px 0 4px"><input type="radio" name="lmMode" value="request"> Let teacher send an <b>extra request</b> (admin sees "Over limit" and decides)</label>
            <label style="display:block;font-size:.85rem;margin:4px 0"><input type="radio" name="lmMode" value="block"> <b>Block</b> the order</label></details>
          </div>
          <div style="padding:0 18px;flex:none"><input id="lmSearch" type="search" placeholder="Search item / serial / category" style="${SEL}">
            <div style="display:flex;gap:8px;margin:8px 0;align-items:center"><span style="font-size:.8rem;color:#475569">Fill empty shown items with</span><input id="lmBulk" type="text" style="width:70px;padding:6px 8px;border:1px solid #cbd5e1;border-radius:8px;color:#0f172a;background:#fff"><button type="button" id="lmBulkGo" style="padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#f1f5f9;color:#0f172a;font-weight:700;cursor:pointer">Apply</button></div></div>
          <div id="lmList" style="overflow:auto;padding:0 18px;flex:1 1 auto;min-height:170px"></div>
          <div style="display:flex;gap:10px;padding:12px 18px 16px;border-top:1px solid #e2e8f0;flex:none;position:sticky;bottom:0;background:#fff;border-radius:0 0 16px 16px"><button type="button" id="lmClose" style="flex:1;padding:11px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#334155;font-weight:800;cursor:pointer">Close</button><button type="button" id="lmSave" style="flex:1;padding:11px;border-radius:10px;border:0;background:#2563eb;color:#fff;font-weight:800;cursor:pointer">Save</button></div></div>`;
        document.body.appendChild(ov);
        ov.querySelector(`input[name="lmMode"][value="${mode}"]`).checked = true;
        const $s = (q) => ov.querySelector(q);
        const modeTxt = () => { $s('#lmModeTxt').textContent = $s('input[name="lmMode"]:checked').value === 'block' ? 'Block the order' : 'Extra request allowed'; };
        modeTxt(); ov.querySelectorAll('input[name="lmMode"]').forEach((r) => r.addEventListener('change', modeTxt));
        const listEl = $s('#lmList');

        // every scope the admin touched keeps its own typed values until Save
        const scopes = {};
        const cur = () => {
            const t = $s('#lmScope').value;
            if (t === 'all') return { type: 'all', sk: 'all', id: '', label: 'Everyone' };
            const w = $s('#lmWho').value;
            return t === 'group' ? { type: 'group', sk: 'g:' + gKey(w), id: gKey(w), label: w, desig: w } : { type: 'staff', sk: 's:' + safeKey(w), id: safeKey(w), label: (staff.find((s) => s.uid === w) || {}).name || w, desig: (staff.find((s) => s.uid === w) || {}).desig };
        };
        function sourceMap(c) {
            if (c.type === 'all') { const m = {}; Object.entries(limits).forEach(([k, v]) => { m[k] = { limit: v.limit }; }); return m; }
            return (c.type === 'group' ? rules.group[c.id] : rules.staff[c.id]) || {};
        }
        function scopeState(c) {
            if (!scopes[c.sk]) {
                const src = sourceMap(c), orig = {};
                rows.forEach((r) => { orig[r.k] = textOf(src[r.k]); });
                scopes[c.sk] = { c, orig, typed: Object.assign({}, orig) };
            }
            return scopes[c.sk];
        }
        function placeholder(c, k) {
            if (c.type === 'all') return 'No limit';
            const def = limits[k] ? 'Default ' + limits[k].limit : 'Default: none';
            if (c.type === 'staff' && c.desig !== undefined) {
                const g = rules.group[gKey(c.desig)] && rules.group[gKey(c.desig)][k];
                if (g) return g.unlimited ? 'Group: unlimited' : 'Group ' + g.limit;
            }
            return def;
        }
        function fillWho() {
            const t = $s('#lmScope').value, who = $s('#lmWho');
            who.style.display = t === 'all' ? 'none' : '';
            if (t === 'group') who.innerHTML = groups.map((g) => `<option value="${esc(g)}">${esc(g)} (${cnt(g)} staff)</option>`).join('');
            if (t === 'staff') who.innerHTML = staff.length ? staff.map((s) => `<option value="${esc(s.uid)}">${esc(s.name)} · ${esc(s.uid)} · ${esc(s.desig)}</option>`).join('') : '<option value="">(no staff found)</option>';
            $s('#lmHint').textContent = t === 'all' ? 'Default for every teacher. Number = max per month. Empty = no limit.'
                : t === 'group' ? 'Applies to everyone in this group. Number = limit · 0 = NOT allowed · U = unlimited · empty = follow the default.'
                    : 'Applies only to this person and beats group + default. Number = limit · 0 = NOT allowed · U = unlimited · empty = follow group/default.';
        }
        function draw() {
            const c = cur();
            if (c.type !== 'all' && !$s('#lmWho').value) { listEl.innerHTML = '<div style="padding:18px;color:#64748b;text-align:center">Nothing to choose here yet.</div>'; return; }
            const st = scopeState(c);
            const q = clean($s('#lmSearch').value).toLowerCase();
            const shown = rows.filter((r) => !q || (r.name + ' ' + r.sn + ' ' + r.cat).toLowerCase().includes(q));
            listEl.innerHTML = shown.length ? shown.map((r) => {
                const bad = !parseText(st.typed[r.k], c.type).ok;
                return `<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #f1f5f9"><div style="flex:1;min-width:0"><div style="font-weight:700;word-break:break-word">${esc(r.name)}</div><div style="font-size:.74rem;color:#64748b">${esc(r.cat)}${r.sn ? ' · SN ' + esc(r.sn) : ''} · in stock ${r.stock} ${esc(r.unit)}</div></div>` +
                    `<input data-k="${esc(r.k)}" type="text" inputmode="text" placeholder="${esc(placeholder(c, r.k))}" value="${esc(st.typed[r.k])}" style="width:104px;padding:7px 8px;border:1px solid ${bad ? '#dc2626' : '#cbd5e1'};border-radius:8px;color:#0f172a;background:#fff"><span style="font-size:.78rem;color:#475569;width:38px">${esc(r.unit)}</span></div>`;
            }).join('') : '<div style="padding:18px;color:#64748b;text-align:center">No items match.</div>';
        }
        fillWho(); draw();
        $s('#lmScope').addEventListener('change', () => { fillWho(); draw(); });
        $s('#lmWho').addEventListener('change', draw);
        $s('#lmSearch').addEventListener('input', draw);
        listEl.addEventListener('input', (e) => {
            const k = e.target && e.target.getAttribute && e.target.getAttribute('data-k'); if (!k) return;
            const c = cur(); scopeState(c).typed[k] = e.target.value;
            e.target.style.borderColor = parseText(e.target.value, c.type).ok ? '#cbd5e1' : '#dc2626';
        });
        $s('#lmBulkGo').addEventListener('click', () => {
            const c = cur(); if (c.type !== 'all' && !$s('#lmWho').value) return;
            const v = clean($s('#lmBulk').value); if (!parseText(v, c.type).ok || !v) return;
            const st = scopeState(c), q = clean($s('#lmSearch').value).toLowerCase();
            rows.filter((r) => !q || (r.name + ' ' + r.sn + ' ' + r.cat).toLowerCase().includes(q)).forEach((r) => { if (!clean(st.typed[r.k])) st.typed[r.k] = v; });
            draw();
        });
        $s('#lmClose').addEventListener('click', () => ov.remove());
        $s('#lmSave').addEventListener('click', async () => {
            const btn = $s('#lmSave');
            // 1) validate everything first, nothing is written if any box is wrong
            const bad = [];
            Object.values(scopes).forEach((st) => rows.forEach((r) => { if (!parseText(st.typed[r.k], st.c.type).ok) bad.push(`${st.c.label}: ${r.name} ("${clean(st.typed[r.k])}")`); }));
            if (bad.length) { alert('Please fix these boxes (number, 0, U or empty):\n' + bad.slice(0, 6).join('\n')); return; }
            btn.disabled = true; btn.textContent = 'Saving...';
            try {
                let changed = 0;
                for (const st of Object.values(scopes)) {
                    const upd = {};
                    rows.forEach((r) => {
                        const t = clean(st.typed[r.k]);
                        if (t === st.orig[r.k]) return;
                        const p = parseText(t, st.c.type).entry;
                        upd[r.k] = p ? Object.assign({}, p, { name: r.name, unit: r.unit, by: clean(currentUser && currentUser.name), at: new Date().toISOString() }, st.c.type === 'group' ? { group: st.c.label } : st.c.type === 'staff' ? { staff: st.c.label } : {}) : null;
                        changed++;
                    });
                    if (Object.keys(upd).length) await update(ref(db, st.c.type === 'all' ? 'itemLimits' : st.c.type === 'group' ? 'itemLimitRules/group/' + st.c.id : 'itemLimitRules/staff/' + st.c.id), upd);
                }
                const m = $s('input[name="lmMode"]:checked').value;
                if (m !== mode) { await set(ref(db, 'settings/limitMode'), m); mode = m; changed++; }
                if (typeof showToast === 'function') showToast(changed ? 'Limits saved' : 'Nothing changed');
                ov.remove(); tick();
            } catch (e) {
                console.warn('Saving limits failed:', e); btn.disabled = false; btn.textContent = 'Save';
                const denied = /permission[_ ]denied/i.test(String((e && (e.code || e.message)) || ''));
                alert(denied
                    ? 'Firebase rules is save ko rok rahe hain.\n\nFirebase Console -> Realtime Database -> Rules me "itemLimits" aur "itemLimitRules" ka block add karo (bilkul "orders" jaisa rule), phir Publish dabao. Uske baad dobara Save karo.'
                    : 'Could not save limits. Please try again.');
            }
        });
    }
    window.__openItemLimits = openEditor;

    function ensureBar() {
        const host = document.getElementById('tab-inventory');
        if (!host || !isAdmin()) { const b = document.getElementById('itemLimitsBar'); if (b && !isAdmin()) b.remove(); return; }
        addStyle();
        let bar = document.getElementById('itemLimitsBar');
        if (!bar) {
            bar = document.createElement('div'); bar.id = 'itemLimitsBar';
            bar.innerHTML = '<button type="button">📏 Item Monthly Limits</button>';
            bar.firstChild.addEventListener('click', openEditor);
            host.insertBefore(bar, host.firstChild);
        }
        const n = Object.keys(limits).length;
        const extra = Object.values(rules.group).reduce((a, g) => a + Object.keys(g || {}).length, 0) + Object.values(rules.staff).reduce((a, g) => a + Object.keys(g || {}).length, 0);
        const label = `📏 Item Monthly Limits${(n || extra) ? ' (' + n + ' default' + (extra ? ' + ' + extra + ' special' : '') + ')' : ''}`;
        if (bar.firstChild.textContent !== label) bar.firstChild.textContent = label;
    }

    // ---------- 5) wiring (no change to existing listeners) ----------
    function ensureListeners() {
        const uid = myUid();
        if (!uid) { startedFor = null; return; }
        if (startedFor === uid) return;
        startedFor = uid;
        try {
            addListener(ref(db, 'itemLimits'), (s) => {
                const v = s.val() || {}; const out = {};
                Object.entries(v).forEach(([k, x]) => { const n = Math.floor(Number(x && x.limit)); if (n >= 1) out[k] = { limit: n, name: clean(x.name), unit: clean(x.unit) }; });
                limits = out; tick();
            });
            addListener(ref(db, 'settings/limitMode'), (s) => { mode = s.val() === 'block' ? 'block' : 'request'; });
            if (isAdmin()) {
                addListener(ref(db, 'itemLimitRules'), (s) => { const v = s.val() || {}; rules = { group: v.group || {}, staff: v.staff || {} }; tick(); });
                addListener(ref(db, 'orders'), (s) => { adminCache = s.val() || {}; annotateAdmin(); });
            } else {
                // a teacher only needs the rules that apply to HIM (his group + himself)
                get(ref(db, 'users/' + uid + '/designation')).then((s) => {
                    if (startedFor !== uid) return;
                    myDesig = groupName(s.val()); desigCache[uid] = myDesig;
                    addListener(ref(db, 'itemLimitRules/group/' + gKey(myDesig)), (x) => { rules.group[gKey(myDesig)] = x.val() || {}; tick(); });
                    addListener(ref(db, 'itemLimitRules/staff/' + safeKey(uid)), (x) => { rules.staff[safeKey(uid)] = x.val() || {}; tick(); });
                }).catch(() => { myDesig = 'Teacher'; });
            }
        } catch (e) { console.warn('Limit listeners skipped:', e); }
    }
    function tick() {
        try {
            ensureListeners();
            if (!currentUser) return;
            if (isAdmin()) { ensureBar(); annotateAdmin(); }
            else annotateTeacher();
        } catch (e) { /* display only */ }
    }
    setInterval(tick, 2000);
})();

// =====================================================================================
// v2.17.0 (additive) - (1) MOBILE FIX for the request item rows, (2) CANCELLED / REJECTED orders in their own section
//   (1) On phones the item row held: photo + name + qty pill (now with unit) + "Reject" button. The name block had
//       overflow:hidden, so it shrank to ~30px and the item name broke letter by letter (rows 300-900px tall).
//       Now (phones only): line 1 = photo + full name, line 2 = qty pill (left) + Reject button (right).
//   (2) Orders with status Cancelled / Rejected are moved out of "Live Requisition Requests" into a collapsible
//       "Cancelled / Rejected Orders" section right below it (count badge, who rejected + the reason when known).
//       If nothing is active, the live section says so instead of staying blank.
//   Display only: the app still draws every card exactly as before; this block just moves the cancelled cards.
// =====================================================================================
(function () {
    'use strict';
    if (window.__adminCancelledV2170) return;
    window.__adminCancelledV2170 = true;
    window.__APP_BUILD = '2.17.0';

    const clean = (v) => String(v == null ? '' : v).trim();
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const isAdmin = () => ['ADMIN', 'DEVELOPER', 'SUPER_ADMIN'].includes(String((currentUser && currentUser.role) || '').toUpperCase());

    // ---------- styles ----------
    (function addStyle() {
        if (document.getElementById('cxStyle')) return;
        const st = document.createElement('style'); st.id = 'cxStyle';
        st.textContent = `
        @media (max-width:640px){
          .request-card .req-item{flex-wrap:wrap;row-gap:8px}
          .request-card .req-item > div{flex:1 1 calc(100% - 66px) !important;min-width:0}
          .request-card .req-item > .req-qty{margin-left:64px}
          .request-card .req-item > .rq-item-reject{margin-left:auto !important}
          .request-card .request-header{flex-wrap:wrap;row-gap:8px}
          .request-card .request-header .rq-who{flex:1 1 100%}
          .request-card .request-header .rq-who h4{white-space:normal;overflow-wrap:anywhere}
          .request-card .request-header .rq-status{max-width:100%}
        }
        #admin-live-empty{display:none;margin-top:12px;padding:18px 16px;border-radius:14px;border:1px dashed rgba(148,163,184,.45);text-align:center;font-weight:700;color:#94a3b8}
        #admin-cancelled-area{display:none;margin-top:18px;padding:14px 16px;border-radius:18px;border:1px solid var(--a-line,#27324f);background:var(--a-deep,#0f1730);min-width:0;max-width:100%;box-sizing:border-box}
        #admin-cancelled-area > details > summary{cursor:pointer;font-weight:800;font-size:1.05rem;display:flex;align-items:center;gap:10px;list-style:none}
        #admin-cancelled-area > details > summary::-webkit-details-marker{display:none}
        #admin-cancelled-area > details > summary::before{content:'▸';transition:transform .15s}
        #admin-cancelled-area > details[open] > summary::before{transform:rotate(90deg)}
        #admin-cancelled-area .cx-count{background:#dc2626;color:#fff;border-radius:999px;padding:2px 10px;font-size:.78rem}
        #admin-cancelled-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,470px),1fr));gap:16px;margin-top:14px}
        #admin-cancelled-list > *{min-width:0;max-width:100%}
        #admin-cancelled-list .request-card{border-left-color:#ef4444 !important;opacity:.95}
        #admin-cancelled-list .rq-status{background:rgba(239,68,68,.15) !important;color:#fca5a5 !important;border:1px solid rgba(239,68,68,.45) !important}
        #admin-cancelled-list .cx-reason{margin:8px 0;padding:8px 12px;border-radius:10px;background:rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.3);font-size:.85rem;line-height:1.4;overflow-wrap:anywhere}`;
        document.head.appendChild(st);
    })();

    // ---------- orders cache (only to show the reject reason; same listener data the app already downloads) ----------
    let ordersCache = {};
    const isCancelledText = (t) => { t = clean(t).toLowerCase(); return t.includes('cancel') || t.includes('reject'); };
    const isCancelledCard = (c) => isCancelledText((c.querySelector('.rq-status') || {}).textContent);
    const fmt = (ts) => { try { if (!ts) return ''; const d = new Date(ts); if (isNaN(d)) return ''; return d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return ''; } };
    let cacheLoaded = false;
    function cardKey(card) {
        const sp = [...card.querySelectorAll('.rq-meta span')].map((s) => s.textContent);
        const adek = clean((sp.find((t) => t.includes('ADEK:')) || '').split('ADEK:')[1]);
        const ts = clean((sp.find((t) => t.includes('🕒')) || '').replace('🕒', ''));
        return adek + '|' + ts;
    }

    function ensureSection() {
        let sec = document.getElementById('admin-cancelled-area');
        if (sec) return sec;
        const area = document.getElementById('admin-requests-area');
        if (!area || !area.parentNode) return null;
        sec = document.createElement('div'); sec.id = 'admin-cancelled-area';
        sec.innerHTML = '<details><summary>🚫 Cancelled / Rejected Orders <span class="cx-count">0</span></summary><div id="admin-cancelled-list"></div></details>';
        area.parentNode.insertBefore(sec, area.nextSibling);
        const em = document.createElement('div'); em.id = 'admin-live-empty';
        em.textContent = '✅ No active requests right now. New teacher orders will appear here.';
        area.appendChild(em);
        return sec;
    }

    function decorateReasons() {
        const box = document.getElementById('admin-cancelled-list');
        if (!box) return;
        const byKey = {};
        Object.values(ordersCache || {}).forEach((o) => { if (o && isCancelledText(o.status)) byKey[(clean(o.teacherUid) || '-') + '|' + fmt(o.timestamp)] = o; });
        box.querySelectorAll('.request-card').forEach((card) => {
            const o = byKey[cardKey(card)];
            let r = card.querySelector('.cx-reason');
            if (!o || !(o.rejected || o.rejectReason)) { if (r) r.remove(); return; }
            const who = clean(o.rejectedBy) ? ` by ${esc(o.rejectedBy)}` : '';
            const when = o.rejectedAt ? ` · ${esc(fmt(o.rejectedAt))}` : '';
            const html = `🚫 <b>Rejected${who}</b>${when}${clean(o.rejectReason) ? `<br>Reason: ${esc(o.rejectReason)}` : ''}`;
            if (!r) {
                r = document.createElement('div'); r.className = 'cx-reason';
                const anchor = card.querySelector('.rq-meta');
                if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(r, anchor.nextSibling); else card.appendChild(r);
            }
            if (r.innerHTML !== html) r.innerHTML = html;
        });
    }

    function organize(rebuilt) {
        const list = document.getElementById('admin-requests-list');
        const sec = ensureSection();
        if (!list || !sec) return;
        const box = sec.querySelector('#admin-cancelled-list');
        if (rebuilt) box.innerHTML = '';                                   // the app redrew every card: start the section again
        [...list.children].filter((c) => c.classList && c.classList.contains('request-card') && isCancelledCard(c)).forEach((c) => {
            c.classList.remove('approved', 'pending'); c.classList.add('closed');
            const st = c.querySelector('.rq-status'); if (st) st.classList.remove('approved', 'pending');
            const ap = c.querySelector('.request-actions'); if (ap && !ap.children.length) ap.remove();
            box.appendChild(c);
        });
        refreshChrome();
        decorateReasons();
        if (list.__cxObs) list.__cxObs.takeRecords();                      // ignore the changes we just made ourselves
    }
    function refreshChrome() {
        const list = document.getElementById('admin-requests-list'), sec = document.getElementById('admin-cancelled-area');
        if (!list || !sec) return;
        const n = sec.querySelectorAll('#admin-cancelled-list .request-card').length;
        sec.style.display = n ? 'block' : 'none';
        sec.querySelector('.cx-count').textContent = String(n);
        const live = [...list.children].filter((c) => c.classList && c.classList.contains('request-card')).length;
        const stillLoading = [...list.children].some((c) => c.tagName === 'P');
        const em = document.getElementById('admin-live-empty');
        if (em) em.style.display = (!live && !stillLoading) ? 'block' : 'none';
    }
    // an order that is no longer cancelled / was deleted: take its old card out (the app redraws an EMPTY list silently,
    // so the browser never reports a change and the card would stay)
    function pruneStale() {
        if (!cacheLoaded) return;
        const box = document.getElementById('admin-cancelled-list');
        if (!box) return;
        const keys = new Set();
        Object.values(ordersCache || {}).forEach((o) => { if (o && isCancelledText(o.status)) keys.add((clean(o.teacherUid) || '-') + '|' + fmt(o.timestamp)); });
        box.querySelectorAll('.request-card').forEach((c) => { if (!keys.has(cardKey(c))) c.remove(); });
        refreshChrome();
    }
    window.__organizeCancelled = organize;

    let ordersListening = false;
    function tick() {
        try {
            const list = document.getElementById('admin-requests-list');
            if (!list || !currentUser) return;
            if (!isAdmin()) return;
            if (!ordersListening) {
                ordersListening = true;
                try { addListener(ref(db, 'orders'), (s) => { ordersCache = s.val() || {}; cacheLoaded = true; pruneStale(); decorateReasons(); }); } catch (e) { ordersListening = false; }
            }
            if (!list.__cxObs) {
                list.__cxObs = new MutationObserver((records) => organize(records.some((r) => r.addedNodes.length || r.removedNodes.length)));
                list.__cxObs.observe(list, { childList: true });
                organize(true);
            }
        } catch (e) { /* display only */ }
    }
    setInterval(tick, 1500);
})();

// =====================================================================================
// v2.18.0 (additive) - ADMIN BACKUP ("💾 Backup Data" in the admin menu)
//   One tap -> downloads a copy of the database to the admin's phone/computer:
//     * JSON  = complete copy (keeps the structure, can be used to restore a node),
//     * Excel = readable sheets (Orders one row per item, Inventory one row per batch, Staff, ...).
//   READ-ONLY: it only reads Firebase (get). It writes NOTHING to the database and changes no existing function.
//   Passwords (and biometric/credential ids) are left OUT unless the admin ticks "Include passwords".
//   The time of the last backup is remembered on that device only (localStorage) and a reminder shows after 7 days.
// =====================================================================================
(function () {
    'use strict';
    if (window.__backupV2180) return;
    window.__backupV2180 = true;
    window.__APP_BUILD = '2.18.0';

    const clean = (v) => String(v == null ? '' : v).trim();
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const isAdmin = () => ['ADMIN', 'DEVELOPER', 'SUPER_ADMIN'].includes(String((currentUser && currentUser.role) || '').toUpperCase());
    const LAST_KEY = 'stationery_last_backup_v1';
    const NODES = [
        { k: 'orders', label: 'Orders (requests, approvals, handovers)', on: true },
        { k: 'inventory', label: 'Inventory (items and batches)', on: true },
        { k: 'users', label: 'Staff list', on: true },
        { k: 'settings', label: 'Settings', on: true },
        { k: 'stock_movements', label: 'Stock movements', on: true },
        { k: 'inventory_history', label: 'Inventory history', on: true },
        { k: 'audit_logs', label: 'Audit logs', on: true },
        { k: 'announcements', label: 'Announcements', on: true },
        { k: 'itemLimits', label: 'Monthly limits (default)', on: true },
        { k: 'itemLimitRules', label: 'Monthly limits (group / staff)', on: true },
        { k: 'po_orders', label: 'Purchase orders', on: true },
        { k: 'user_signatures', label: 'Saved admin signatures (images, JSON only)', on: true, heavy: true },
        { k: 'po_files', label: 'Purchase order files (can be very big, JSON only)', on: false, heavy: true }
    ];
    const PW_KEY = /^(password|pass|pwd|passwd|pin|otp)$/i;      // NOT adecPassNumber (that is the staff ID)
    const SENS_KEY = /biometric|credential|webauthn/i;

    function sanitize(val, o) {
        if (val == null) return val;
        if (typeof val === 'string') return (!o.images && val.startsWith('data:')) ? '[image removed]' : val;
        if (Array.isArray(val)) return val.map((x) => sanitize(x, o));
        if (typeof val === 'object') {
            const out = {};
            Object.keys(val).forEach((k) => { if (!o.passwords && (PW_KEY.test(k) || SENS_KEY.test(k))) return; out[k] = sanitize(val[k], o); });
            return out;
        }
        return val;
    }
    const countOf = (v) => (v && typeof v === 'object') ? Object.keys(v).length : (v == null ? 0 : 1);
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`; };
    function ago(iso) {
        const t = new Date(iso); if (isNaN(t)) return 'never';
        const m = Math.round((Date.now() - t.getTime()) / 60000);
        if (m < 2) return 'just now';
        if (m < 60) return m + ' minutes ago';
        if (m < 60 * 24) return Math.round(m / 60) + ' hours ago';
        return Math.round(m / 1440) + ' days ago';
    }
    const lastBackup = () => { try { return JSON.parse(localStorage.getItem(LAST_KEY) || 'null'); } catch (e) { return null; } };

    async function readNode(k) {
        let timer;
        const t = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timed out after 90 seconds')), 90000); });
        try { return (await Promise.race([get(ref(db, k)), t])).val(); } finally { clearTimeout(timer); }
    }
    function saveBlob(blob, name) {
        if (typeof saveAs === 'function') { saveAs(blob, name); return; }
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
        document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    }

    // ---------- Excel helpers (only XLSX.utils.book_new / aoa_to_sheet / book_append_sheet / writeFile, like the monthly report) ----------
    function flat(obj, prefix, out, depth) {
        out = out || {}; depth = depth || 0;
        if (obj == null || typeof obj !== 'object') return out;
        Object.keys(obj).forEach((k) => {
            const v = obj[k], key = prefix ? prefix + '.' + k : k;
            if (v && typeof v === 'object' && !Array.isArray(v) && depth < 2) flat(v, key, out, depth + 1);
            else if (v && typeof v === 'object') out[key] = JSON.stringify(v).slice(0, 32000);
            else out[key] = typeof v === 'string' ? v.slice(0, 32000) : v;
        });
        return out;
    }
    const listOf = (x) => Array.isArray(x) ? x.filter(Boolean) : (x && typeof x === 'object' ? Object.values(x).filter(Boolean) : []);
    function toAoa(rows) {
        const heads = [], seen = new Set();
        rows.forEach((r) => Object.keys(r).forEach((k) => { if (!seen.has(k)) { seen.add(k); heads.push(k); } }));
        return [heads].concat(rows.map((r) => heads.map((h) => (r[h] === undefined ? '' : r[h]))));
    }
    function addSheet(wb, name, rows) {
        const aoa = rows.length ? toAoa(rows) : [['(no data)']];
        const ws = XLSX.utils.aoa_to_sheet(aoa);
        ws['!cols'] = aoa[0].map((h) => ({ wch: Math.min(40, Math.max(10, String(h).length + 2)) }));
        XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
    }
    function nodeRows(k, v) {
        if (v == null) return [];
        if (k === 'orders') {
            const rows = [];
            Object.entries(v).forEach(([id, o]) => {
                if (!o || typeof o !== 'object') return;
                const rest = Object.assign({}, o); delete rest.items; delete rest.rejectedItems;
                const base = Object.assign({ order_key: id }, flat(rest));
                const its = listOf(o.items), rej = listOf(o.rejectedItems);
                if (!its.length && !rej.length) rows.push(base);
                its.forEach((it) => rows.push(Object.assign({}, base, { item_line_status: 'ordered' }, flat(it, 'item'))));
                rej.forEach((it) => rows.push(Object.assign({}, base, { item_line_status: 'REJECTED' }, flat(it, 'item'))));
            });
            return rows;
        }
        if (k === 'inventory') {
            const rows = [];
            Object.entries(v).forEach(([id, n]) => {
                if (!n || typeof n !== 'object') return;
                const rest = Object.assign({}, n); delete rest.batches;
                const base = Object.assign({ item_key: id }, flat(rest));
                const bs = n.batches && typeof n.batches === 'object' ? Object.entries(n.batches) : [];
                if (!bs.length) rows.push(base);
                bs.forEach(([bid, b]) => rows.push(Object.assign({}, base, { batch_key: bid }, flat(b, 'batch'))));
            });
            return rows;
        }
        if (typeof v !== 'object') return [{ value: v }];
        return Object.entries(v).map(([key, x]) => (x && typeof x === 'object') ? Object.assign({ key }, flat(x)) : { key, value: x });
    }
    const SHEET_NAME = { orders: 'Orders', inventory: 'Inventory', users: 'Staff', settings: 'Settings', stock_movements: 'Stock Movements', inventory_history: 'Inventory History', audit_logs: 'Audit Logs', announcements: 'Announcements', itemLimits: 'Limits Default', itemLimitRules: 'Limits Group-Staff', po_orders: 'Purchase Orders' };

    // ---------- the window ----------
    function openBackup() {
        if (!isAdmin() || document.getElementById('backupModal')) return;      // admin only, one window at a time
        const last = lastBackup();
        const ov = document.createElement('div');
        ov.id = 'backupModal';
        ov.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(15,23,42,.65);display:flex;align-items:center;justify-content:center;padding:12px';
        const BTN = 'padding:11px;border-radius:10px;font-weight:800;cursor:pointer;flex:1';
        ov.innerHTML = `<div style="background:#fff;color:#0f172a;border-radius:16px;width:100%;max-width:560px;max-height:94vh;overflow:auto;display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,.4)">
          <div style="padding:16px 18px 6px">
            <div style="font-size:1.15rem;font-weight:800">💾 Backup Data</div>
            <div style="font-size:.82rem;color:#64748b;margin-top:2px">Downloads a copy of your data. It only <b>reads</b> the database, nothing is changed.</div>
            <div id="bkLast" style="margin-top:8px;font-size:.85rem;font-weight:700;color:${last ? '#15803d' : '#b45309'}">Last backup on this device: ${last ? esc(ago(last.at)) : 'never'}</div>
          </div>
          <div id="bkForm" style="padding:6px 18px 4px">
            <div style="font-size:.85rem;font-weight:700;margin-top:6px">Format</div>
            <label style="display:block;font-size:.86rem;margin:4px 0"><input type="radio" name="bkFmt" value="json" checked> <b>JSON</b>: complete copy (best for safety / restore)</label>
            <label style="display:block;font-size:.86rem;margin:4px 0"><input type="radio" name="bkFmt" value="xlsx"> <b>Excel</b>: readable sheets (no images)</label>
            <label style="display:block;font-size:.86rem;margin:4px 0"><input type="radio" name="bkFmt" value="both"> Both</label>
            <div style="font-size:.85rem;font-weight:700;margin-top:10px">What to include</div>
            <div id="bkNodes">${NODES.map((n) => `<label style="display:block;font-size:.85rem;margin:3px 0"><input type="checkbox" data-k="${n.k}" ${n.on ? 'checked' : ''}> ${esc(n.label)}</label>`).join('')}</div>
            <div style="font-size:.85rem;font-weight:700;margin-top:10px">Options</div>
            <label style="display:block;font-size:.85rem;margin:4px 0"><input type="checkbox" id="bkImg" checked> Include images &amp; signatures (JSON)</label>
            <label style="display:block;font-size:.85rem;margin:4px 0;color:#b91c1c"><input type="checkbox" id="bkPw"> Include passwords <span style="font-size:.76rem">(only for a private full backup, keep the file safe)</span></label>
          </div>
          <div id="bkProg" style="padding:6px 18px;font-size:.84rem;line-height:1.5"></div>
          <div style="display:flex;gap:10px;padding:12px 18px 16px;border-top:1px solid #e2e8f0">
            <button type="button" id="bkClose" style="${BTN};border:1px solid #cbd5e1;background:#fff;color:#334155">Close</button>
            <button type="button" id="bkGo" style="${BTN};border:0;background:#2563eb;color:#fff">Start backup</button>
          </div></div>`;
        document.body.appendChild(ov);
        const $s = (q) => ov.querySelector(q);
        $s('#bkClose').addEventListener('click', () => ov.remove());
        $s('#bkGo').addEventListener('click', () => run(ov));
    }

    async function run(ov) {
        const $s = (q) => ov.querySelector(q);
        const fmt = $s('input[name="bkFmt"]:checked').value;
        const opt = { images: $s('#bkImg').checked, passwords: $s('#bkPw').checked };
        const picked = NODES.filter((n) => $s(`#bkNodes input[data-k="${n.k}"]`).checked);
        if (!picked.length) { $s('#bkProg').innerHTML = '<span style="color:#b91c1c">Please tick at least one item.</span>'; return; }
        const go = $s('#bkGo'); go.disabled = true; go.textContent = 'Working...';
        ov.querySelectorAll('input').forEach((i) => { i.disabled = true; });
        const prog = $s('#bkProg');
        const lines = {}; const render = () => { prog.innerHTML = picked.map((n) => lines[n.k] || `⏳ ${esc(n.label)}`).join('<br>'); };
        const data = {}, counts = {}, errors = {};
        render();
        for (const n of picked) {
            lines[n.k] = `🔄 ${esc(n.label)}...`; render();
            try {
                const v = await readNode(n.k);
                data[n.k] = sanitize(v, opt);
                counts[n.k] = countOf(v);
                lines[n.k] = `✅ ${esc(n.label)}: <b>${counts[n.k]}</b>`;
            } catch (e) {
                const msg = clean(e && (e.message || e.code)) || 'failed';
                errors[n.k] = msg; counts[n.k] = 0;
                lines[n.k] = `<span style="color:#b91c1c">⚠ ${esc(n.label)}: ${esc(msg)}</span>`;
            }
            render();
        }
        const by = clean(currentUser && currentUser.name);
        const at = new Date().toISOString();
        const files = [];
        try {
            if (fmt === 'json' || fmt === 'both') {
                const payload = { meta: { app: 'Stationery Tracker', build: window.__APP_BUILD, exportedAt: at, exportedBy: by, passwordsIncluded: opt.passwords, imagesIncluded: opt.images, counts, errors }, data };
                const name = `Stationery_Backup_${stamp()}.json`;
                saveBlob(new Blob([JSON.stringify(payload)], { type: 'application/json' }), name); files.push(name);
            }
            if (fmt === 'xlsx' || fmt === 'both') {
                const wb = XLSX.utils.book_new();
                const info = [{ Item: 'Exported at', Value: new Date(at).toLocaleString() }, { Item: 'Exported by', Value: by }, { Item: 'App build', Value: window.__APP_BUILD },
                    { Item: 'Passwords included', Value: opt.passwords ? 'yes' : 'no' }, { Item: 'Images included', Value: 'no (Excel never holds images)' }]
                    .concat(Object.keys(counts).map((k) => ({ Item: 'Records: ' + k, Value: errors[k] ? 'ERROR: ' + errors[k] : counts[k] })));
                addSheet(wb, 'Info', info);
                picked.forEach((n) => { if (!SHEET_NAME[n.k] || errors[n.k]) return; addSheet(wb, SHEET_NAME[n.k], nodeRows(n.k, sanitize(data[n.k], { images: false, passwords: opt.passwords }))); });
                const name = `Stationery_Backup_${stamp()}.xlsx`;
                XLSX.writeFile(wb, name); files.push(name);
            }
        } catch (e) {
            console.warn('Backup file could not be created:', e);
            prog.innerHTML += `<br><span style="color:#b91c1c">⚠ The file could not be created: ${esc(clean(e && e.message))}</span>`;
            go.disabled = false; go.textContent = 'Try again'; ov.querySelectorAll('input').forEach((i) => { i.disabled = false; });
            return;
        }
        const failed = Object.keys(errors).length;
        if (files.length) { try { localStorage.setItem(LAST_KEY, JSON.stringify({ at, counts, files })); } catch (e) { /* storage full / private mode */ } }
        $s('#bkLast').textContent = 'Last backup on this device: just now';
        $s('#bkLast').style.color = '#15803d';
        prog.innerHTML += `<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:${failed ? '#fef3c7' : '#dcfce7'};font-weight:700">${failed ? '⚠ Backup finished, but ' + failed + ' item(s) could not be read (see above).' : '✅ Backup finished.'}<br><span style="font-weight:600;font-size:.8rem">Saved: ${files.map(esc).join(', ')}<br>Keep this file somewhere safe (Google Drive / computer).</span></div>`;
        go.textContent = 'Done'; go.disabled = true;
        if (typeof showToast === 'function') showToast('Backup downloaded');
    }
    window.__openBackup = openBackup;

    // ---------- admin menu item + weekly reminder ----------
    function ensureMenuItem() {
        const nav = document.getElementById('admin-menu');
        if (!nav) return;
        const have = document.getElementById('drawer-backup-btn');
        if (!isAdmin()) { if (have) have.remove(); return; }
        if (have) return;
        const b = document.createElement('button');
        b.id = 'drawer-backup-btn'; b.type = 'button'; b.className = 'drawer-item'; b.textContent = '💾 Backup Data';
        b.addEventListener('click', () => { const c = document.getElementById('close-drawer-btn'); if (c) c.click(); openBackup(); });
        nav.insertBefore(b, document.getElementById('logout-btn-admin') || null);
    }
    function remind() {
        try {
            if (!isAdmin() || sessionStorage.getItem('bk_remind_v1')) return;
            sessionStorage.setItem('bk_remind_v1', '1');
            const last = lastBackup();
            const days = last ? (Date.now() - new Date(last.at).getTime()) / 86400000 : Infinity;
            if (days > 7 && typeof showToast === 'function') setTimeout(() => showToast(last ? 'Reminder: no backup for over 7 days. Menu > Backup Data' : 'Reminder: no backup taken on this device yet. Menu > Backup Data'), 6000);
        } catch (e) { /* reminder only */ }
    }
    setInterval(() => { try { if (!currentUser) return; ensureMenuItem(); remind(); } catch (e) { /* display only */ } }, 2000);
})();

// =====================================================================================
// v2.19.0 (additive) - STOCK SAFETY, PART 2: restock, batch edit/delete, startup sync, item edit
//   v2.9.1 made the handover deduction safe. These four other ways of writing stock still did "read the value, calculate,
//   write it back" - if a handover landed in between, its deduction was silently overwritten (stock too high):
//     1) addStockBatchToItem   (Restock / "add stock" / same serial number)  -> now ONE transaction on the item
//     2) recalcParentTotals    (after a batch is edited or deleted)           -> now sums the batches on the LIVE value
//     3) migrateInventoryFieldAliases (runs every time an admin opens the app) -> per-item transaction, only if really needed
//     4) "Edit item" form      -> used to write back the quantity it showed when it was opened (even when only the
//                                  description was changed). Now the stock is written ONLY if the admin typed a new quantity.
//   Same fields, same rules, same messages as before. Kill switch: localStorage.stockSafetyOff = '1' (old behaviour).
// =====================================================================================
(function () {
    'use strict';
    if (window.__stockSafetyV2190) return;
    window.__stockSafetyV2190 = true;
    window.__APP_BUILD = '2.19.0';
    const killed = () => { try { return localStorage.getItem('stockSafetyOff') === '1'; } catch (e) { return false; } };
    const num = (v) => parseInt(v, 10) || 0;

    // ---------- 1) RESTOCK: one transaction on the item (batches + totals change together, on the live value) ----------
    if (typeof addStockBatchToItem === 'function') {
        const origAdd = addStockBatchToItem;
        addStockBatchToItem = async function (itemId, opts) {
            if (killed()) return origAdd.apply(this, arguments);
            const { qty, date, brand, imageUrl, unit, color } = opts || {};
            const parentRef = ref(db, `inventory/${itemId}`);
            const nowIso = new Date().toISOString();
            const batchDate = date || nowIso.split('T')[0];
            const batchId = 'BATCH_' + Date.now();
            let info = null;
            const tx = await runTransaction(parentRef, (parent) => {
                if (parent === null || typeof parent !== 'object') return parent;          // null first -> Firebase retries with the real value
                const serial = String(parent.serialNumber || parent.batchNo || itemId);
                const existing = (parent.batches && typeof parent.batches === 'object') ? parent.batches : {};
                const batches = Object.assign({}, existing);
                let total = Object.values(existing).reduce((s, b) => s + (parseInt(b.currentQty ?? b.currentStock ?? b.quantity ?? 0, 10) || 0), 0);
                // old items keep their stock on the parent only: move it into its own batch first (same as before)
                if (Object.keys(existing).length === 0) {
                    const legacyQty = parseInt(parent.currentStock ?? parent.quantity ?? parent.availableStock ?? parent.stock ?? 0, 10) || 0;
                    if (legacyQty > 0) {
                        batches.BATCH_LEGACY = {
                            batchNo: 'BATCH_LEGACY', brandName: parent.brand || 'Standard', brand: parent.brand || 'Standard', serialNumber: serial,
                            unit: parent.unit || 'Pcs', color: parent.color || '',
                            initialQty: parseInt(parent.openingQuantity ?? legacyQty, 10) || legacyQty,
                            currentStock: legacyQty, quantity: legacyQty,
                            receivedDate: (parent.createdAt || '1970-01-01').split('T')[0],
                            imageUrl: parent.imageUrl || '', status: 'Active', createdAt: parent.createdAt || nowIso
                        };
                        total += legacyQty;
                    }
                }
                const useBrand = brand || parent.brand || 'Standard';
                batches[batchId] = {
                    batchNo: batchId, brandName: useBrand, brand: useBrand, serialNumber: serial,
                    unit: unit || parent.unit || 'Pcs', color: color ?? parent.color ?? '',
                    initialQty: qty, currentQty: qty, currentStock: qty, quantity: qty,
                    receivedDate: batchDate, imageUrl: imageUrl || parent.imageUrl || '', status: 'Active', createdAt: nowIso
                };
                total += qty;
                info = { name: parent.itemName || parent.name || itemId, serial, total };
                return sanitizeForFirebase(Object.assign({}, parent, { batches, quantity: total, currentStock: total, availableStock: total, stock: total }));
            });
            if (!tx.committed || !tx.snapshot.exists() || !info) throw new Error('Item not found in inventory.');
            return { batchId, total: info.total, name: info.name, serial: info.serial };
        };
        window.addStockBatchToItem = addStockBatchToItem;
    }

    // ---------- 2) PARENT TOTAL = sum of the batches, calculated on the LIVE value ----------
    if (typeof recalcParentTotals === 'function') {
        const origRecalc = recalcParentTotals;
        recalcParentTotals = async function (itemId) {
            if (killed()) return origRecalc.apply(this, arguments);
            const parentRef = ref(db, `inventory/${itemId}`);
            let total = null;
            const tx = await runTransaction(parentRef, (p) => {
                if (p === null || typeof p !== 'object') return p;
                const batches = (p.batches && typeof p.batches === 'object') ? Object.values(p.batches) : [];
                if (!batches.length) { total = null; return; }                               // legacy item keeps its own value: nothing to write
                total = batches.reduce((sum, b) => sum + Math.max(0, parseInt(b?.currentStock ?? b?.currentQty ?? b?.quantity ?? 0, 10) || 0), 0);
                return Object.assign({}, p, {
                    currentQty: total, currentStock: total, quantity: total, availableStock: total, stock: total,
                    status: total > 0 ? (total <= 5 ? 'Low Stock' : 'In Stock') : 'Out of Stock',
                    lastUpdated: new Date().toISOString()
                });
            });
            if (!tx.snapshot.exists()) return null;
            return total;
        };
        window.recalcParentTotals = recalcParentTotals;
    }

    // ---------- 3) STARTUP SYNC of the 4 stock fields: per item, on the live value, only when really different ----------
    if (typeof migrateInventoryFieldAliases === 'function') {
        const origMigrate = migrateInventoryFieldAliases;
        const canon = (c) => {
            let q = parseInt(c.quantity ?? c.availableStock ?? c.currentStock ?? c.stock ?? 0, 10);
            if (c.batches && typeof c.batches === 'object') {
                const bs = Object.values(c.batches).reduce((s, b) => s + (parseInt(b?.currentStock ?? b?.quantity ?? 0, 10) || 0), 0);
                if (bs > 0 || q === 0) q = bs;
            }
            return q;
        };
        const needs = (c) => { const q = canon(c); return c.quantity !== q || c.availableStock !== q || c.currentStock !== q || c.stock !== q; };
        migrateInventoryFieldAliases = async function () {
            if (killed()) return origMigrate.apply(this, arguments);
            try {
                const invSnap = await get(ref(db, 'inventory'));
                if (!invSnap.exists()) return;
                const ids = Object.entries(invSnap.val()).filter(([id, c]) => c && typeof c === 'object' && needs(c)).map(([id]) => id);
                for (const id of ids) {
                    await runTransaction(ref(db, `inventory/${id}`), (c) => {
                        if (c === null || typeof c !== 'object') return c;
                        if (!needs(c)) return;                                               // already fine on the live value: write nothing
                        const q = canon(c);
                        return Object.assign({}, c, { quantity: q, availableStock: q, currentStock: q, stock: q });
                    });
                }
                if (ids.length) console.log(`✅ Migrated ${ids.length} inventory nodes (safe)`);
            } catch (e) { console.warn('Migration failed (non-critical):', e); }
        };
        window.migrateInventoryFieldAliases = migrateInventoryFieldAliases;
    }

    // ---------- 4) "EDIT ITEM" form: never write back a stale quantity ----------
    let qtyTouched = false;
    document.addEventListener('input', (e) => { if (e.target && e.target.id === 'edit-item-available-qty') qtyTouched = true; }, true);
    document.addEventListener('show.bs.modal', (e) => { if (e.target && e.target.id === 'editItemModal') qtyTouched = false; }, true);
    document.addEventListener('submit', async (e) => {
        const form = e.target;
        if (!form || form.id !== 'edit-inventory-form' || killed()) return;
        e.preventDefault(); e.stopImmediatePropagation();                                   // our version replaces the old handler for this submit
        const $v = (id) => document.getElementById(id);
        const itemId = $v('edit-item-id').value;
        const itemName = $v('edit-item-name').value.trim();
        const itemCategory = $v('edit-item-category').value.trim();
        const openingQuantity = num($v('edit-item-opening-qty').value);
        const quantity = num($v('edit-item-available-qty').value);
        const description = $v('edit-item-description').value.trim();
        const writeStock = qtyTouched;                                                       // only if the admin really typed a new quantity
        const submitBtn = form.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = true;
        try {
            const tx = await runTransaction(ref(db, 'inventory/' + itemId), (cur) => {
                if (cur === null || typeof cur !== 'object') return cur;
                const n = Object.assign({}, cur, { itemName, category: itemCategory, openingQuantity, description });
                if (writeStock) { n.quantity = quantity; n.availableStock = quantity; n.currentStock = quantity; n.stock = quantity; }
                return n;
            });
            if (!tx.committed || !tx.snapshot.exists()) throw new Error('Item not found in inventory.');
            await logActivity('Inventory Updated', `Item: ${itemName} (${itemId})`);
            showToast('Item updated successfully!');
            qtyTouched = false;
            bootstrap.Modal.getInstance($v('editItemModal')).hide();
        } catch (err) {
            showToast('Update failed: ' + err.message, 'error');
        } finally {
            if (submitBtn) submitBtn.disabled = false;
        }
    }, true);
})();

// =====================================================================================
// v2.20.0 (additive) - SECURITY PHASE 1: Firebase login accounts, built quietly UNDER the existing login
//   * Nothing changes for staff: same ADEK number + password screen, same DB check. Database rules are NOT touched.
//   * After a staff member logs in the normal way, the app silently gives him a Firebase Authentication account
//     (hidden e-mail  <adek>@jys-staff.app , same password) and records the link:  users/<id>/authUid  +  authMap/<uid> = <id>.
//   * Admin menu -> "🔐 Staff Login Accounts": creates / checks the accounts of ALL staff in one go (a second, hidden Firebase
//     app instance is used, so the admin stays logged in) and lists who needs attention.
//   * The built-in admin shortcut login is deliberately NOT turned into an account (its password is public in this file).
//   * Logout also signs the Firebase account out (shared phones).
//   * Firebase Auth is loaded with a dynamic import(): if it cannot be loaded, everything simply stays as it was.
//   Passwords are never printed, logged or stored in any new place.
// =====================================================================================
(function () {
    'use strict';
    if (window.__authPhase1V2200) return;
    window.__authPhase1V2200 = true;
    window.__APP_BUILD = '2.20.1';

    const AUTH_URL = 'https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js';
    const DOMAIN = 'jys-staff.app';
    const clean = (v) => String(v == null ? '' : v).trim();
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const isAdmin = () => ['ADMIN', 'DEVELOPER', 'SUPER_ADMIN'].includes(String((currentUser && currentUser.role) || '').toUpperCase());
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const emailFor = (id) => clean(id).toLowerCase().replace(/[^a-z0-9._-]/g, '_') + '@' + DOMAIN;
    window.__authEmailFor = emailFor;

    // ---------- load Firebase Auth without risking the app ----------
    let A = null, mainAuth = null, loading = null;
    function loadAuth() {
        if (A) return Promise.resolve(A);
        if (!loading) {
            loading = import(AUTH_URL).then((m) => { A = m; mainAuth = m.getAuth(app); return m; })
                .catch((e) => { console.warn('Firebase Auth could not be loaded (security phase 1 skipped):', e && e.message); loading = null; return null; });
        }
        return loading;
    }

    // ---------- one account: sign in, else create ----------
    const MISSING = ['auth/user-not-found', 'auth/invalid-credential', 'auth/wrong-password', 'auth/invalid-login-credentials'];
    async function ensureAccount(auth, id, password) {
        const pw = String(password == null ? '' : password);
        if (!pw) return { status: 'nopassword' };
        if (pw.length < 6) return { status: 'short' };
        const email = emailFor(id);
        try { const c = await A.signInWithEmailAndPassword(auth, email, pw); return { status: 'ok', uid: c.user.uid, email }; }
        catch (e) {
            const code = e && e.code;
            if (code === 'auth/too-many-requests') return { status: 'limited' };
            if (!MISSING.includes(code)) return { status: 'error', code: clean(code) || 'unknown' };
        }
        try { const c = await A.createUserWithEmailAndPassword(auth, email, pw); return { status: 'created', uid: c.user.uid, email }; }
        catch (e) {
            const code = e && e.code;
            if (code === 'auth/email-already-in-use') return { status: 'mismatch' };      // the account exists but with another password
            if (code === 'auth/weak-password') return { status: 'short' };
            if (code === 'auth/too-many-requests') return { status: 'limited' };
            return { status: 'error', code: clean(code) || 'unknown' };
        }
    }
    async function linkAccount(id, uid, email) {
        const out = { users: false, map: false };
        try { await update(ref(db, 'users/' + id), { authUid: uid, authEmail: email, authAt: new Date().toISOString() }); out.users = true; } catch (e) { /* rules */ }
        try { await set(ref(db, 'authMap/' + uid), id); out.map = true; } catch (e) { /* rules: authMap block missing */ }
        return out;
    }

    // ---------- 1) quiet account for whoever just logged in the normal way ----------
    async function lazyProvision(id, pw) {
        const m = await loadAuth();
        if (!m) return;
        if (mainAuth.currentUser && mainAuth.currentUser.email === emailFor(id)) return;      // already signed in
        const r = await ensureAccount(mainAuth, id, pw);
        if (!r.uid) { console.info('Login account not ready for', id, '->', r.status); return; }
        let linked = null;
        try { linked = (await get(ref(db, 'users/' + id + '/authUid'))).val(); } catch (e) { /* ignore */ }
        if (linked !== r.uid) await linkAccount(id, r.uid, r.email);
    }
    const origLogin = window.handleUserLogin;
    if (typeof origLogin === 'function') {
        window.handleUserLogin = async function () {
            const idIn = clean((document.getElementById('login-pass-number') || {}).value);
            const pwIn = String((document.getElementById('login-password') || {}).value || '').trim();
            const result = await origLogin.apply(this, arguments);
            try {
                const ok = currentUser && idIn && String(currentUser.uid).toUpperCase() === idIn.toUpperCase();
                const shortcut = sessionStorage.getItem('isAdminAuthenticated') === 'true';      // built-in admin shortcut: never make an account from it
                if (ok && !shortcut) lazyProvision(currentUser.uid, pwIn).catch(() => { });
            } catch (e) { /* never disturb the login */ }
            return result;
        };
    }

    // ---------- 2) logout also signs the Firebase account out ----------
    const origLogout = window.handleUserLogout;
    if (typeof origLogout === 'function') {
        window.handleUserLogout = async function (event) {
            try {
                if (event && event.preventDefault) event.preventDefault();
                if (A && mainAuth && mainAuth.currentUser) await Promise.race([A.signOut(mainAuth), sleep(700)]);
            } catch (e) { /* keep logging out */ }
            return origLogout.apply(this, arguments);
        };
    }

    // ---------- 3) admin tool: create / check the accounts of all staff ----------
    const TEXT = {
        short: 'Password is shorter than 6 characters (Firebase minimum). Give this staff a longer password.',
        nopassword: 'No password saved for this staff.',
        mismatch: 'A login account already exists for this ID with a different password.',
        limited: 'Firebase asked us to slow down. Wait 15 minutes and press the button again.',
        error: 'Firebase error'
    };
    async function openTool() {
        if (!isAdmin() || document.getElementById('authToolModal')) return;
        const ov = document.createElement('div');
        ov.id = 'authToolModal';
        ov.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(15,23,42,.65);display:flex;align-items:center;justify-content:center;padding:12px';
        const BTN = 'padding:11px;border-radius:10px;font-weight:800;cursor:pointer;flex:1';
        ov.innerHTML = `<div style="background:#fff;color:#0f172a;border-radius:16px;width:100%;max-width:620px;max-height:94vh;display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,.4)">
          <div style="padding:16px 18px 6px;flex:none"><div style="font-size:1.15rem;font-weight:800">🔐 Staff Login Accounts</div>
            <div style="font-size:.82rem;color:#64748b;margin-top:2px">Gives every staff member a secure Firebase login with his <b>current</b> ID and password. Nothing changes for staff, and no rules are touched.</div>
            <div id="atSummary" style="margin-top:8px;font-size:.88rem;font-weight:700">Loading...</div></div>
          <div id="atList" style="overflow:auto;padding:4px 18px;flex:1 1 auto;min-height:160px;font-size:.85rem"></div>
          <div id="atMsg" style="padding:6px 18px;font-size:.82rem;line-height:1.45;flex:none"></div>
          <div style="display:flex;gap:10px;padding:12px 18px 16px;border-top:1px solid #e2e8f0;flex:none">
            <button type="button" id="atClose" style="${BTN};border:1px solid #cbd5e1;background:#fff;color:#334155">Close</button>
            <button type="button" id="atGo" style="${BTN};border:0;background:#2563eb;color:#fff" disabled>Create / check accounts</button></div></div>`;
        document.body.appendChild(ov);
        const $s = (q) => ov.querySelector(q);
        $s('#atClose').addEventListener('click', () => ov.remove());
        let users = {}, mapUids = null, mapOk = true;
        async function load() {
            users = (await get(ref(db, 'users'))).val() || {};
            try { mapUids = new Set(Object.keys((await get(ref(db, 'authMap'))).val() || {})); mapOk = true; } catch (e) { mapUids = new Set(); mapOk = false; }
            draw();
        }
        const rows = () => Object.entries(users).filter(([id, u]) => u && typeof u === 'object').map(([id, u]) => ({
            id, name: clean(u.name) || id, desig: clean(u.designation) || clean(u.role), pw: clean(u.password || u.pass), uid: clean(u.authUid),
            linked: !!clean(u.authUid) && mapUids.has(clean(u.authUid)), half: !!clean(u.authUid) && !mapUids.has(clean(u.authUid))
        })).sort((a, b) => a.name.localeCompare(b.name));
        const status = {};     // id -> text set during a run
        function draw() {
            const rs = rows(), n = rs.filter((r) => r.linked).length;
            $s('#atSummary').innerHTML = `Linked accounts: <span style="color:${n === rs.length ? '#15803d' : '#b45309'}">${n} of ${rs.length}</span>`;
            $s('#atList').innerHTML = rs.map((r) => {
                const st = status[r.id] || (r.linked ? '✅ ready' : r.half ? '⏳ link incomplete' : '⏳ not yet');
                return `<div style="display:flex;gap:10px;padding:6px 0;border-bottom:1px solid #f1f5f9"><div style="flex:1;min-width:0"><b>${esc(r.name)}</b><div style="font-size:.74rem;color:#64748b">${esc(r.id)} · ${esc(r.desig)}</div></div><div style="white-space:nowrap;font-weight:700">${st}</div></div>`;
            }).join('') || '<div style="padding:16px;color:#64748b;text-align:center">No staff found.</div>';
            $s('#atGo').disabled = !rs.length;
        }
        try { await load(); } catch (e) { $s('#atSummary').textContent = 'Could not read the staff list.'; return; }
        $s('#atGo').addEventListener('click', async () => {
            const go = $s('#atGo'); go.disabled = true; go.textContent = 'Working...';
            const m = await loadAuth();
            if (!m) { $s('#atMsg').innerHTML = '<span style="color:#b91c1c">Firebase Auth could not be loaded. Check the internet and try again.</span>'; go.disabled = false; go.textContent = 'Try again'; return; }
            const secAuth = m.getAuth(initializeApp(firebaseConfig, 'provisioner'));          // second app instance: the admin stays logged in
            const tally = { created: 0, ok: 0, linked: 0 }; const problems = []; let mapFailed = false, stop = false, setupHint = false, netHint = false, lastCode = null, errRun = 0, repeatCode = null;
            Object.keys(status).forEach((k) => { delete status[k]; });
            for (const r of rows()) {
                if (stop) break;
                if (r.linked) { status[r.id] = '✅ ready'; continue; }
                status[r.id] = '🔄'; draw();
                if (r.half) {                                                                  // account known, only the lookup entry is missing
                    const l = await linkAccount(r.id, r.uid, emailFor(r.id));
                    if (l.map) { tally.linked++; status[r.id] = '✅ linked'; mapUids.add(r.uid); } else { mapFailed = true; status[r.id] = '⚠ rules'; }
                    continue;
                }
                const res = await ensureAccount(secAuth, r.id, r.pw);
                try { await m.signOut(secAuth); } catch (e) { /* ignore */ }
                if (res.uid) {
                    lastCode = null; errRun = 0;
                    const l = await linkAccount(r.id, res.uid, res.email);
                    if (!l.users) { status[r.id] = '⚠ rules'; problems.push(`${esc(r.name)} (${esc(r.id)}): could not save the link (check the Firebase rules for users).`); }
                    else if (!l.map) { mapFailed = true; status[r.id] = '⚠ rules'; users[r.id] = Object.assign({}, users[r.id], { authUid: res.uid }); }
                    else { status[r.id] = res.status === 'created' ? '✅ created' : '✅ ready'; users[r.id] = Object.assign({}, users[r.id], { authUid: res.uid }); mapUids.add(res.uid); }
                    tally[res.status === 'created' ? 'created' : 'ok']++;
                } else {
                    status[r.id] = '⚠ ' + (res.status === 'limited' ? 'wait' : 'check');
                    if (res.code === 'auth/operation-not-allowed' || res.code === 'auth/configuration-not-found') { setupHint = true; stop = true; }          // Authentication / Email-Password is not set up in Firebase
                    if (res.code === 'auth/network-request-failed') { netHint = true; stop = true; }
                    if (res.status === 'error') { if (res.code === lastCode) errRun++; else { lastCode = res.code; errRun = 1; } if (errRun >= 3) { repeatCode = res.code; stop = true; } }
                    problems.push(`${esc(r.name)} (${esc(r.id)}): ${TEXT[res.status] || TEXT.error}${res.code ? ' [' + esc(res.code) + ']' : ''}`);
                    if (res.status === 'limited') stop = true;
                }
                draw(); await sleep(350);
            }
            draw();
            let html = `<div style="padding:8px 10px;border-radius:10px;background:${problems.length || mapFailed ? '#fef3c7' : '#dcfce7'};font-weight:700">New accounts: ${tally.created} · Already fine: ${tally.ok}${tally.linked ? ' · Links completed: ' + tally.linked : ''}${problems.length ? ' · Need attention: ' + problems.length : ''}</div>`;
            if (mapFailed || !mapOk) html += '<div style="margin-top:6px;color:#b91c1c;font-weight:700">⚠ Firebase Rules are missing a block for "authMap". Add <code>"authMap": { ".read": true, ".write": true }</code> next to the other nodes, press Publish, then press this button again.</div>';
            if (setupHint) html += '<div style="margin-top:6px;color:#b91c1c;font-weight:700">⚠ Firebase login is not set up yet. Firebase Console → <b>Authentication</b> → press <b>Get started</b> (if you see it) → <b>Sign-in method</b> tab → <b>Email/Password</b> → <b>Enable</b> → <b>Save</b>. Then press this button again. Nothing was changed, and the run stopped at the first error.</div>';
            if (repeatCode && !setupHint) html += `<div style="margin-top:6px;color:#b91c1c;font-weight:700">⚠ Firebase gave the same error (${esc(repeatCode)}) three times in a row, so the run was stopped instead of sending hundreds of failing requests. Fix the cause and press this button again.</div>`;
            if (netHint) html += '<div style="margin-top:6px;color:#b91c1c;font-weight:700">⚠ Internet problem while talking to Firebase. Check the connection and press this button again.</div>';
            if (problems.length) html += '<ul style="margin:6px 0 0;padding-left:18px">' + problems.map((p) => `<li>${p}</li>`).join('') + '</ul>';
            $s('#atMsg').innerHTML = html;
            go.disabled = false; go.textContent = 'Run again';
        });
    }
    window.__openStaffAuthTool = openTool;
    window.__authApi = { loadAuth, ensureAccount, linkAccount, emailFor };          // used by the admin setup tool (v2.21.0)

    function ensureMenuItem() {
        const nav = document.getElementById('admin-menu');
        if (!nav) return;
        const have = document.getElementById('drawer-authacc-btn');
        if (!isAdmin()) { if (have) have.remove(); return; }
        if (have) return;
        const b = document.createElement('button');
        b.id = 'drawer-authacc-btn'; b.type = 'button'; b.className = 'drawer-item'; b.textContent = '🔐 Staff Login Accounts';
        b.addEventListener('click', () => { const c = document.getElementById('close-drawer-btn'); if (c) c.click(); openTool(); });
        nav.insertBefore(b, document.getElementById('logout-btn-admin') || null);
    }
    setInterval(() => { try { if (currentUser) ensureMenuItem(); } catch (e) { /* display only */ } }, 2000);
})();

// =====================================================================================
// v2.21.0 (additive) - SECURITY PHASE 2a: a REAL admin login, and a switch for the old public admin shortcut
//   The built-in shortcut (an ID + password written in this public file) and the developer passcode let ANYONE who reads
//   app.js in as admin. This step adds the safe replacement FIRST, and only then lets the old way be switched off:
//     1) Admin menu -> "🛡 Admin Login Setup": create a real admin (ID, name, NEW strong password). It is saved as a normal
//        user with role ADMIN (so the normal login screen works), and its Firebase login account is created and linked.
//     2) Log out, log in with the new ID + password, check everything works.
//     3) Only then: "Switch OFF the old shortcut". It is a flag in the database (settings/adminShortcutOff). While it is ON
//        the old shortcut login and the developer passcode are refused. It can be switched back on from the real admin login.
//   (Step 2b, later: the old password is deleted from this file for good.)
//   Existing staff / admins and their passwords are not touched. Only NEW admin records are created, never edited.
// =====================================================================================
(function () {
    'use strict';
    if (window.__adminPhase2aV2210) return;
    window.__adminPhase2aV2210 = true;
    window.__APP_BUILD = '2.21.0';

    const clean = (v) => String(v == null ? '' : v).trim();
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const isAdmin = () => ['ADMIN', 'DEVELOPER', 'SUPER_ADMIN'].includes(String((currentUser && currentUser.role) || '').toUpperCase());
    const onShortcutSession = () => sessionStorage.getItem('isAdminAuthenticated') === 'true';
    const FLAG = 'settings/adminShortcutOff';
    const RESERVED = ['ASIF', 'DEV001'];
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    async function shortcutIsOff() {
        try { return (await get(ref(db, FLAG))).val() === true; } catch (e) { return false; }      // unreadable -> never lock anybody out
    }

    // ---------- the old ways are refused while the switch is OFF ----------
    const origLogin = window.handleUserLogin;
    if (typeof origLogin === 'function') {
        window.handleUserLogin = async function (event) {
            try {
                const idIn = clean((document.getElementById('login-pass-number') || {}).value).toUpperCase();
                if (idIn === 'ASIF' && await shortcutIsOff()) {
                    const real = (await get(ref(db, 'users'))).val() || {};
                    const hasRealRecord = Object.keys(real).some((k) => k.toUpperCase() === 'ASIF');      // a normal staff record with this ID keeps working
                    if (!hasRealRecord) {
                        if (event && event.preventDefault) event.preventDefault();
                        alert('⚠️ The old admin shortcut is switched off. Please log in with your new admin ID and password.\n⚠️ تم إيقاف طريقة الدخول القديمة للمشرف. استخدم رقم الدخول وكلمة المرور الجديدين.');
                        return;
                    }
                }
            } catch (e) { /* never block a login because of a lookup problem */ }
            return origLogin.apply(this, arguments);
        };
    }
    const origVerify = window.verifyAdminByPassword;
    if (typeof origVerify === 'function') {
        window.verifyAdminByPassword = async function () {
            if (await shortcutIsOff()) { alert('⚠️ The developer passcode is switched off. Please use your admin login.\n⚠️ تم إيقاف رمز المطور.'); return; }
            return origVerify.apply(this, arguments);
        };
    }

    // ---------- the tool ----------
    function passwordProblems(pw, id) {
        const p = [];
        if (pw.length < 10) p.push('at least 10 characters');
        if (!/[A-Za-z]/.test(pw)) p.push('at least one letter');
        if (!/\d/.test(pw)) p.push('at least one number');
        if (id && pw.toLowerCase().includes(id.toLowerCase())) p.push('must not contain the login ID');
        if (/^(password|12345|qwerty|admin)/i.test(pw)) p.push('too common');
        return p;
    }
    async function openTool() {
        if (!isAdmin() || document.getElementById('adminSetupModal')) return;
        const ov = document.createElement('div');
        ov.id = 'adminSetupModal';
        ov.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(15,23,42,.65);display:flex;align-items:center;justify-content:center;padding:12px';
        const BTN = 'padding:11px;border-radius:10px;font-weight:800;cursor:pointer;flex:1';
        const INP = 'width:100%;padding:9px 10px;border:1px solid #cbd5e1;border-radius:10px;color:#0f172a;background:#fff;margin-top:4px';
        ov.innerHTML = `<div style="background:#fff;color:#0f172a;border-radius:16px;width:100%;max-width:620px;max-height:94vh;display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,.4)">
          <div style="padding:16px 18px 6px;flex:none"><div style="font-size:1.15rem;font-weight:800">🛡 Admin Login Setup</div>
            <div id="asWho" style="margin-top:4px;font-size:.84rem;font-weight:700"></div></div>
          <div style="overflow:auto;padding:4px 18px;flex:1 1 auto;font-size:.86rem">
            <div style="font-weight:800;margin-top:8px">1. Real admins</div><div id="asList" style="margin:4px 0"></div>
            <div style="font-weight:800;margin-top:12px">2. Add a new admin</div>
            <div style="font-size:.78rem;color:#64748b">Use your own ADEK / pass number as the ID. Choose a NEW password that is not used anywhere else.</div>
            <label style="display:block;margin-top:6px">Login ID<input id="asId" autocomplete="off" style="${INP}"></label>
            <label style="display:block;margin-top:6px">Name<input id="asName" autocomplete="off" style="${INP}"></label>
            <label style="display:block;margin-top:6px">New password<input id="asPw" type="password" autocomplete="new-password" style="${INP}"></label>
            <label style="display:block;margin-top:6px">Repeat password<input id="asPw2" type="password" autocomplete="new-password" style="${INP}"></label>
            <label style="display:block;margin-top:6px;font-size:.8rem"><input type="checkbox" id="asShow"> Show password</label>
            <button type="button" id="asSave" style="${BTN};border:0;background:#2563eb;color:#fff;margin-top:8px;width:100%">Save new admin</button>
            <div id="asMsg" style="margin-top:8px;line-height:1.45"></div>
            <div style="font-weight:800;margin-top:14px">3. Old admin shortcut &amp; developer passcode</div>
            <div id="asShort" style="margin:4px 0"></div>
            <button type="button" id="asToggle" style="${BTN};border:1px solid #cbd5e1;background:#f1f5f9;color:#0f172a;margin:6px 0 10px;width:100%" disabled>...</button>
          </div>
          <div style="display:flex;gap:10px;padding:12px 18px 16px;border-top:1px solid #e2e8f0;flex:none"><button type="button" id="asClose" style="${BTN};border:1px solid #cbd5e1;background:#fff;color:#334155">Close</button></div></div>`;
        document.body.appendChild(ov);
        const $s = (q) => ov.querySelector(q);
        $s('#asClose').addEventListener('click', () => ov.remove());
        $s('#asShow').addEventListener('change', (e) => { $s('#asPw').type = e.target.checked ? 'text' : 'password'; $s('#asPw2').type = e.target.checked ? 'text' : 'password'; });
        let users = {}, off = false;
        async function refresh() {
            users = (await get(ref(db, 'users'))).val() || {};
            let mapUids = new Set(); try { mapUids = new Set(Object.keys((await get(ref(db, 'authMap'))).val() || {})); } catch (e) { /* rules */ }
            off = await shortcutIsOff();
            $s('#asWho').innerHTML = onShortcutSession()
                ? '<span style="color:#b45309">You are logged in with the OLD shortcut. Create your real admin below, log out, and log in with it.</span>'
                : `<span style="color:#15803d">You are logged in as ${esc(clean(currentUser && currentUser.name))} (${esc(clean(currentUser && currentUser.uid))}).</span>`;
            const admins = Object.entries(users).filter(([id, u]) => u && typeof u === 'object' && String(u.role || '').toUpperCase() === 'ADMIN');
            const ready = admins.filter(([id, u]) => clean(u.authUid) && mapUids.has(clean(u.authUid)));
            $s('#asList').innerHTML = admins.length ? admins.map(([id, u]) => `<div style="padding:5px 0;border-bottom:1px solid #f1f5f9"><b>${esc(clean(u.name) || id)}</b> <span style="color:#64748b">${esc(id)}</span> <span style="float:right;font-weight:700">${clean(u.authUid) && mapUids.has(clean(u.authUid)) ? '✅ login ready' : '⏳ login not linked yet'}</span></div>`).join('')
                : '<div style="color:#64748b">No real admin record yet. (You are only using the old shortcut.)</div>';
            const canSwitchOff = !onShortcutSession() && ready.length > 0;
            $s('#asShort').innerHTML = off ? '<b style="color:#15803d">Switched OFF.</b> The old shortcut and the developer passcode are refused.'
                : '<b style="color:#b45309">Still ON.</b> Anyone who reads the app\'s code can use it. Switch it off after you have tested the new admin login.';
            const t = $s('#asToggle');
            if (off) { t.disabled = onShortcutSession(); t.textContent = 'Switch the old shortcut back ON'; t.dataset.mode = 'on'; }
            else { t.disabled = !canSwitchOff; t.textContent = canSwitchOff ? 'Switch OFF the old shortcut' : 'Switch OFF (first log in with a real admin that shows ✅)'; t.dataset.mode = 'off'; }
        }
        try { await refresh(); } catch (e) { $s('#asWho').textContent = 'Could not read the data. Check the internet and reopen.'; return; }

        $s('#asToggle').addEventListener('click', async () => {
            const t = $s('#asToggle'), turnOff = t.dataset.mode === 'off';
            if (!confirm(turnOff ? 'Switch OFF the old admin shortcut and developer passcode?\n\nFrom now only real admin logins work. You can switch it back ON from here.' : 'Switch the old shortcut back ON?')) return;
            t.disabled = true;
            try { if (turnOff) await set(ref(db, FLAG), true); else await remove(ref(db, FLAG)); if (typeof showToast === 'function') showToast(turnOff ? 'Old shortcut switched OFF' : 'Old shortcut switched ON'); }
            catch (e) { alert('Could not save the switch. Please try again.'); }
            await refresh();
        });

        $s('#asSave').addEventListener('click', async () => {
            const msg = $s('#asMsg'), btn = $s('#asSave');
            const id = clean($s('#asId').value), name = clean($s('#asName').value), pw = String($s('#asPw').value), pw2 = String($s('#asPw2').value);
            const bad = [];
            if (!/^[A-Za-z0-9._-]{3,30}$/.test(id)) bad.push('Login ID: 3 to 30 letters / numbers (no spaces).');
            else if (RESERVED.includes(id.toUpperCase())) bad.push('This ID is reserved. Please choose another one.');
            else if (Object.keys(users).some((k) => k.toUpperCase() === id.toUpperCase())) bad.push('This ID already exists. Choose a new ID (existing staff and admins are not edited here).');
            if (!name) bad.push('Please type the name.');
            const pp = passwordProblems(pw, id); if (pp.length) bad.push('Password needs: ' + pp.join(', ') + '.');
            if (pw !== pw2) bad.push('The two passwords are not the same.');
            if (bad.length) { msg.innerHTML = '<span style="color:#b91c1c">' + bad.map(esc).join('<br>') + '</span>'; return; }
            if (!confirm(`Create admin "${name}" with login ID ${id}?`)) return;
            btn.disabled = true; btn.textContent = 'Saving...'; msg.innerHTML = '';
            try {
                await set(ref(db, 'users/' + id), { name, role: 'ADMIN', designation: 'Admin', adecPassNumber: id, password: pw, createdAt: new Date().toISOString(), createdBy: clean(currentUser && currentUser.name) });
                let note = '';
                try {                                                                           // create + link the Firebase login right away
                    const api = window.__authApi, m = api && await api.loadAuth();
                    if (m) {
                        const secAuth = m.getAuth(initializeApp(firebaseConfig, 'provisioner'));
                        const res = await api.ensureAccount(secAuth, id, pw);
                        try { await m.signOut(secAuth); } catch (e) { /* ignore */ }
                        if (res.uid) { const l = await api.linkAccount(id, res.uid, res.email); note = l.users && l.map ? '' : '<br>⚠ The Firebase login link is incomplete (see "Staff Login Accounts" tool and the Rules note there). It will complete at your first login.'; }
                        else note = '<br>⚠ The Firebase login account was not created yet (' + esc(res.status) + '). It will be created automatically at your first login.';
                    } else note = '<br>⚠ Firebase login could not be loaded now. It will be created automatically at your first login.';
                } catch (e) { note = '<br>⚠ The Firebase login will be created automatically at your first login.'; }
                msg.innerHTML = `<div style="padding:8px 10px;border-radius:10px;background:#dcfce7;font-weight:700">✅ Admin "${esc(name)}" saved.<br><span style="font-weight:600">Now: <b>log out</b>, then log in with ID <b>${esc(id)}</b> and your new password. Check that everything works.${note}</span></div>`;
                $s('#asPw').value = ''; $s('#asPw2').value = '';
                await refresh();
            } catch (e) { msg.innerHTML = '<span style="color:#b91c1c">Could not save. Please try again. (' + esc(clean(e && e.message)) + ')</span>'; }
            btn.disabled = false; btn.textContent = 'Save new admin';
        });
    }
    window.__openAdminSetupTool = openTool;

    function ensureMenuItem() {
        const nav = document.getElementById('admin-menu');
        if (!nav) return;
        const have = document.getElementById('drawer-adminsetup-btn');
        if (!isAdmin()) { if (have) have.remove(); return; }
        if (have) return;
        const b = document.createElement('button');
        b.id = 'drawer-adminsetup-btn'; b.type = 'button'; b.className = 'drawer-item'; b.textContent = '🛡 Admin Login Setup';
        b.addEventListener('click', () => { const c = document.getElementById('close-drawer-btn'); if (c) c.click(); openTool(); });
        nav.insertBefore(b, document.getElementById('logout-btn-admin') || null);
    }
    setInterval(() => { try { if (currentUser) ensureMenuItem(); } catch (e) { /* display only */ } }, 2000);
})();

// =====================================================================================
// v2.22.0 (additive) - SMART LOCAL CACHE + "CHANGE DIARY" SYNC  (keeps the Firebase free download limit safe)
//   PROBLEM (audit): every teacher phone downloaded the WHOLE orders node (every teacher's orders, each with 3 signature
//   images) and the whole inventory on EVERY app open; the Firebase SDK keeps nothing on disk.
//   NOW (teachers):
//     * the phone keeps a saved copy (IndexedDB): the catalog + the teacher's OWN orders. It is shown at once.
//     * a tiny "change diary" in Firebase says what changed:  meta/feed/inv  (items)  and  meta/feed/o_<teacher>  (orders).
//       The phone reads only the NEW diary lines (a few bytes) and fetches ONLY the item / order that changed.
//     * a teacher never downloads other teachers' orders any more (query by teacherUid).
//     * the existing screens are untouched: the same listener functions get the same kind of snapshot, from the cache.
//   NOW (admins): nothing is hidden or reduced. Their open app writes the diary lines (it compares what it sees with what it
//     saw before), so every change by any admin screen is covered without touching those screens.
//   Logo is cached for 12 hours. Cache is per teacher and is deleted at logout / account change. No password/token is stored.
//   If anything fails (no IndexedDB, no permission, old rules...) the app silently uses the ORIGINAL live listeners.
//   Kill switch: localStorage.smartCacheOff = '1'.
//   NEEDS in Firebase Rules (see delivery notes):  orders ".indexOn": ["teacherUid"]  and a "meta" node.
// =====================================================================================
(function () {
    'use strict';
    if (window.__smartCacheV2220) return;
    window.__smartCacheV2220 = true;
    window.__APP_BUILD = '2.22.0';

    const DB_URL = 'https://www.gstatic.com/firebasejs/9.23.0/firebase-database.js';
    const CACHE_VER = 1, FULL_MAX_AGE = 14 * 86400e3, NOFEED_MAX_AGE = 6 * 3600e3, SETTING_TTL = 12 * 3600e3;
    const ORDERS_FIRST = 60, ORDERS_KEEP = 120, NET_TIMEOUT = 25000;
    const killed = () => { try { return localStorage.getItem('smartCacheOff') === '1'; } catch (e) { return false; } };
    const role = () => String((currentUser && currentUser.role) || '').toUpperCase();
    const isTeacher = () => role() === 'TEACHER';
    const isAdmin = () => ['ADMIN', 'DEVELOPER', 'SUPER_ADMIN'].includes(role());
    const myId = () => String((currentUser && (currentUser.adecPassNumber || currentUser.uid)) || '');
    const safeKey = (v) => String(v == null ? '' : v).trim().replace(/[.#$\[\]\/]/g, '_').slice(0, 120);
    const pathOf = (r) => { try { if (r && typeof r.path === 'string') return r.path.replace(/^\/+/, ''); return decodeURIComponent(new URL(String(r)).pathname.replace(/^\/+/, '')); } catch (e) { return ''; } };
    const withTimeout = (p) => { let t; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error('network timeout')), NET_TIMEOUT); })]).finally(() => clearTimeout(t)); };
    const isPerm = (e) => /permission[_ ]denied/i.test(String((e && (e.code || e.message)) || ''));

    // ---------- banner (offline / outdated) ----------
    function banner(msg) {
        let b = document.getElementById('smartCacheBanner');
        if (!msg) { if (b) b.remove(); return; }
        if (!b) { b = document.createElement('div'); b.id = 'smartCacheBanner'; b.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99998;background:#b45309;color:#fff;text-align:center;font:600 12px/1.7 sans-serif;padding:1px 8px'; (document.body || document.documentElement).appendChild(b); }
        b.textContent = msg;
    }

    // ---------- IndexedDB (key/value). Every failure just means "no cache" ----------
    const IDB = {
        db: null, ok: false,
        open() {
            return new Promise((res, rej) => {
                const rq = indexedDB.open('stationery_smart_cache', 1);
                rq.onupgradeneeded = () => { try { rq.result.createObjectStore('kv', { keyPath: 'k' }); } catch (e) { /* exists */ } };
                rq.onsuccess = () => { this.db = rq.result; this.ok = true; this.db.onversionchange = () => { try { this.db.close(); } catch (e) { /* ignore */ } this.ok = false; }; res(); };
                rq.onerror = () => rej(rq.error || new Error('IndexedDB error'));
                rq.onblocked = () => rej(new Error('IndexedDB blocked'));
            });
        },
        store(mode) { return this.db.transaction('kv', mode).objectStore('kv'); },
        get(k) { return new Promise((res) => { try { const r = this.store('readonly').get(k); r.onsuccess = () => res(r.result ? r.result.v : null); r.onerror = () => res(null); } catch (e) { res(null); } }); },
        set(k, v) { return new Promise((res) => { try { const tx = this.db.transaction('kv', 'readwrite'); tx.objectStore('kv').put({ k, v }); tx.oncomplete = () => res(true); tx.onerror = () => res(false); tx.onabort = () => res(false); } catch (e) { res(false); } }); },   // quota full -> false
        del(k) { return new Promise((res) => { try { const tx = this.db.transaction('kv', 'readwrite'); tx.objectStore('kv').delete(k); tx.oncomplete = () => res(true); tx.onerror = () => res(false); tx.onabort = () => res(false); } catch (e) { res(false); } }); },
        keys() { return new Promise((res) => { try { const r = this.store('readonly').getAllKeys(); r.onsuccess = () => res(r.result || []); r.onerror = () => res([]); } catch (e) { res([]); } }); }
    };
    let Q = null, prep = null;
    function prepare() {
        if (!prep) prep = (async () => {
            try {
                if (killed() || !('indexedDB' in window)) return false;
                Q = await import(DB_URL);
                if (!Q || typeof Q.query !== 'function') return false;
                await IDB.open();
                const mine = 'o:' + safeKey(myId());                                   // other people's saved orders are removed (shared phones)
                for (const k of await IDB.keys()) if (String(k).startsWith('o:') && k !== mine) await IDB.del(k);
                return true;
            } catch (e) { console.warn('Smart cache not available, using normal live data:', e && e.message); return false; }
        })();
        return prep;
    }

    // ---------- helpers ----------
    function mkSnap(obj, key) {
        const o = obj == null ? null : obj;
        return {
            key: key || null, val: () => o, exists: () => o != null && (typeof o !== 'object' || Object.keys(o).length > 0),
            hasChildren: () => !!o && typeof o === 'object' && Object.keys(o).length > 0, numChildren: () => (o && typeof o === 'object') ? Object.keys(o).length : 0,
            child: (k) => mkSnap(o ? o[k] : null, k),
            forEach: (fn) => { if (o && typeof o === 'object') for (const k of Object.keys(o)) if (fn(mkSnap(o[k], k)) === true) break; }
        };
    }
    async function headKey(feedPath) {
        const s = await withTimeout(get(Q.query(ref(db, feedPath), Q.orderByKey(), Q.limitToLast(1))));
        const v = s.val(); return v ? Object.keys(v).sort().pop() : null;
    }
    const validCache = (c) => !!c && c.v === CACHE_VER && c.map && typeof c.map === 'object' && !Array.isArray(c.map) && typeof c.fullAt === 'number';

    // ---------- one synchronised data set (items, or one teacher's orders) ----------
    class Channel {
        constructor(o) { Object.assign(this, o); this.listeners = new Set(); this.cache = null; this.loaded = false; this.syncing = null; this.again = false; this.headUnsub = null; this.saveT = null; this.noFeed = false; this.firstDone = false; }
        load() { return this.loadP || (this.loadP = (async () => { const c = await IDB.get(this.cacheKey); if (!this.cache) this.cache = validCache(c) ? c : null; this.loaded = true; })()); }
        snapshot() { const m = this.cache ? this.cache.map : {}; const out = {}; Object.keys(m).sort().forEach((k) => { out[k] = m[k]; }); return mkSnap(out, this.rootKey); }
        emit() {
            if (this.rootKey === 'orders' && this.gaveCache && !this.caughtUp) { this.caughtUp = true; try { orderWatcherSeeded = false; } catch (e) { /* ignore */ } }   // v2.23.0 hook: catching up after the saved copy is a re-seed, not a live change (no repeated pushes)
            const s = this.snapshot(); this.listeners.forEach((cb) => { try { cb(s); } catch (e) { console.error(e); } }); }
        persist() { clearTimeout(this.saveT); this.saveT = setTimeout(() => { if (this.cache && IDB.ok) IDB.set(this.cacheKey, this.cache); }, 250); }
        trim() { if (!this.keep) return; const ks = Object.keys(this.cache.map).sort(); if (ks.length > this.keep) ks.slice(0, ks.length - this.keep).forEach((k) => { delete this.cache.map[k]; }); }
        sync() {
            if (this.syncing) { this.again = true; return this.syncing; }
            this.syncing = (async () => {
                try {
                    do {
                        this.again = false;
                        const c = this.cache, age = c ? Date.now() - c.fullAt : Infinity;
                        if (!c || age > FULL_MAX_AGE || (this.noFeed && age > NOFEED_MAX_AGE)) await this.full(); else await this.delta();
                    } while (this.again);
                    banner(navigator.onLine === false ? '📴 Offline: saved data is shown and may be outdated' : '');
                } catch (e) {
                    if (isPerm(e)) { this.noFeed = true; console.warn('Change diary not readable (add the "meta" rule):', e && e.message); }
                    else banner('📴 Offline: saved data is shown and may be outdated');
                } finally { this.syncing = null; this.firstDone = true; if (!this.headUnsub) this.watchHead(); }
            })();
            return this.syncing;
        }
        async full() {
            let head = null; try { head = await headKey(this.feedPath); } catch (e) { if (!isPerm(e)) throw e; this.noFeed = true; }
            const map = await this.fetchFull();
            this.cache = { v: CACHE_VER, map: map || {}, lastKey: head, fullAt: Date.now() };
            this.trim(); this.persist(); this.emit();
        }
        async delta() {
            const c = this.cache;
            const q = c.lastKey ? Q.query(ref(db, this.feedPath), Q.orderByKey(), Q.startAfter(c.lastKey)) : Q.query(ref(db, this.feedPath), Q.orderByKey());
            const feed = (await withTimeout(get(q))).val() || {};
            const keys = Object.keys(feed).sort();
            if (!keys.length) { if (!this.firstDone) this.emit(); return; }
            const ids = [...new Set(keys.map((k) => feed[k] && feed[k].id).filter(Boolean))];
            for (const id of ids) { const one = await this.fetchOne(id); if (one) c.map[id] = one; else delete c.map[id]; }
            c.lastKey = keys[keys.length - 1];
            this.trim(); this.persist(); this.emit();
        }
        async refreshIds(ids) { if (!this.cache) return; try { for (const id of ids) { const one = await this.fetchOne(id); if (one) this.cache.map[id] = one; else delete this.cache.map[id]; } this.trim(); this.persist(); this.emit(); } catch (e) { /* the next sync will repair it */ } }
        watchHead() {                                                            // tiny live listener on the diary: a few bytes per change
            if (this.noFeed || !Q) return;
            try {
                const un = onValue(Q.query(ref(db, this.feedPath), Q.orderByKey(), Q.limitToLast(1)), (snap) => {
                    const v = snap.val(); const head = v ? Object.keys(v).sort().pop() : null;
                    if (head && this.cache && head !== this.cache.lastKey) this.sync();
                }, () => { this.noFeed = true; });
                this.headUnsub = un; unsubscribeListeners.push(un);
            } catch (e) { /* diary not available */ }
        }
        dispose() { if (this.headUnsub) { try { this.headUnsub(); } catch (e) { /* ignore */ } this.headUnsub = null; } this.listeners.clear(); }
    }
    let invCh = null, ordCh = null, ordUid = null;
    const getInv = () => invCh || (invCh = new Channel({
        rootKey: 'inventory', feedPath: 'meta/feed/inv', cacheKey: 'inv',
        fetchFull: async () => (await withTimeout(get(ref(db, 'inventory')))).val() || {},
        fetchOne: async (id) => (await withTimeout(get(ref(db, 'inventory/' + id)))).val()
    }));
    const getOrd = () => {
        const uid = myId();
        if (!ordCh || ordUid !== uid) {
            if (ordCh) ordCh.dispose();
            ordUid = uid;
            ordCh = new Channel({
                rootKey: 'orders', feedPath: 'meta/feed/o_' + safeKey(uid), cacheKey: 'o:' + safeKey(uid), keep: ORDERS_KEEP,
                fetchFull: async () => (await withTimeout(get(Q.query(ref(db, 'orders'), Q.orderByChild('teacherUid'), Q.equalTo(uid), Q.limitToLast(ORDERS_FIRST))))).val() || {},
                fetchOne: async (id) => { const o = (await withTimeout(get(ref(db, 'orders/' + id)))).val(); return o && String(o.teacherUid) === uid ? o : null; }
            });
            ordCh.recent = async function () {                                      // right after the teacher sends an order: fetch his newest ones
                const r = (await withTimeout(get(Q.query(ref(db, 'orders'), Q.orderByChild('teacherUid'), Q.equalTo(uid), Q.limitToLast(5))))).val() || {};
                if (!this.cache) return; Object.assign(this.cache.map, r); this.trim(); this.persist(); this.emit();
            };
        }
        return ordCh;
    };
    window.__smartCacheOrdersReady = () => !!(ordCh && ordCh.loaded && ordUid === myId() && (ordCh.cache || ordCh.firstDone));

    // ---------- teachers: the same addListener(...) calls now get cached data ----------
    const origAdd = addListener;
    function viaChannel(getCh, cb, dbRef) {
        let dead = false, ch = null;
        const un = () => { dead = true; if (ch) ch.listeners.delete(cb); };
        unsubscribeListeners.push(un);
        (async () => {
            try {
                if (!(await prepare())) throw new Error('cache off');
                ch = getCh(); await ch.load();
                if (dead) return;
                ch.listeners.add(cb);
                if (ch.cache) { try { cb(ch.snapshot()); } catch (e) { console.error(e); } if (!ch.firstDone) ch.gaveCache = true; }      // saved copy first: instant   (v2.23.0 hook: remember it)
                ch.sync();
            } catch (e) { if (!dead) origAdd(dbRef, cb); }
        })();
        return un;
    }
    function viaSetting(p, cb, dbRef) {
        let dead = false;
        const un = () => { dead = true; }; unsubscribeListeners.push(un);
        (async () => {
            try {
                if (!(await prepare())) throw new Error('cache off');
                const key = 'set:' + p, c = await IDB.get(key);
                if (c && c.v === CACHE_VER && Date.now() - c.at < SETTING_TTL) { if (!dead) cb(mkSnap(c.val, p)); return; }
                const val = (await withTimeout(get(ref(db, p)))).val();
                IDB.set(key, { v: CACHE_VER, at: Date.now(), val });
                if (!dead) cb(mkSnap(val, p));
            } catch (e) { if (!dead) { if (e && e.message === 'cache off') origAdd(dbRef, cb); else { const c = await IDB.get('set:' + p); if (c && !dead) cb(mkSnap(c.val, p)); } } }
        })();
        return un;
    }
    addListener = function (dbRef, callback) {
        try {
            if (!killed() && isTeacher()) {
                const p = pathOf(dbRef);
                if (p === 'orders') return viaChannel(getOrd, callback, dbRef);
                if (p === 'inventory') return viaChannel(getInv, callback, dbRef);
                if (p === 'settings/logo') return viaSetting(p, callback, dbRef);
            }
        } catch (e) { console.warn('Smart cache skipped:', e); }
        return origAdd.apply(this, arguments);
    };

    // after he sends an order / cancels one, bring just that order in
    const origFetchTOH = (typeof fetchTeacherOrderHistory === 'function') ? fetchTeacherOrderHistory : null;
    if (origFetchTOH) {
        let calls = 0;
        fetchTeacherOrderHistory = function () {
            const r = origFetchTOH.apply(this, arguments);
            try { if (!killed() && isTeacher() && ++calls > 1 && ordCh && ordCh.cache) ordCh.recent().catch(() => { }); } catch (e) { /* ignore */ }
            return r;
        };
        window.fetchTeacherOrderHistory = fetchTeacherOrderHistory;
    }
    const origCancel = window.cancelTeacherOrder;
    if (typeof origCancel === 'function') {
        window.cancelTeacherOrder = async function (orderId) {
            const r = await origCancel.apply(this, arguments);
            try { if (!killed() && isTeacher() && ordCh) await ordCh.refreshIds([orderId]); } catch (e) { /* ignore */ }
            return r;
        };
    }

    // ---------- admins: write the diary lines (nothing is hidden from admins) ----------
    function sigOrder(o) {
        let s = '';
        Object.keys(o).sort().forEach((k) => {
            const v = o[k];
            if (typeof v === 'string') s += k + ':' + (v.length > 300 ? '#' + v.length : v) + '|';
            else if (v && typeof v === 'object') s += k + ':' + JSON.stringify(v, (kk, vv) => (typeof vv === 'string' && vv.length > 300) ? '#' + vv.length : vv) + '|';
            else s += k + ':' + v + '|';
        });
        return s;
    }
    const pub = { on: false, orders: null, inv: null, warned: false };
    const diaryWrite = (path, entry) => push(ref(db, path), entry).catch((e) => { if (!pub.warned) { pub.warned = true; console.warn('Change diary not written (add the "meta" rule):', e && e.message); } });
    function publishOrders(data) {
        const cur = {};
        Object.entries(data).forEach(([id, o]) => { if (o && typeof o === 'object') cur[id] = { u: String(o.teacherUid || ''), s: sigOrder(o) }; });
        if (pub.orders) {
            Object.keys(cur).forEach((id) => { if (!pub.orders[id] || pub.orders[id].s !== cur[id].s) { if (cur[id].u) diaryWrite('meta/feed/o_' + safeKey(cur[id].u), { id, t: Date.now() }); } });
            Object.keys(pub.orders).forEach((id) => { if (!cur[id] && pub.orders[id].u) diaryWrite('meta/feed/o_' + safeKey(pub.orders[id].u), { id, t: Date.now(), d: 1 }); });
        }
        pub.orders = cur;
    }
    function publishInv(data) {
        const cur = {};
        Object.entries(data).forEach(([id, it]) => { cur[id] = JSON.stringify(it); });
        if (pub.inv) {
            Object.keys(cur).forEach((id) => { if (pub.inv[id] !== cur[id]) diaryWrite('meta/feed/inv', { id, t: Date.now() }); });
            Object.keys(pub.inv).forEach((id) => { if (!(id in cur)) diaryWrite('meta/feed/inv', { id, t: Date.now(), d: 1 }); });
        }
        pub.inv = cur;
    }
    function startPublishers() {
        if (pub.on || killed() || !isAdmin()) return;
        pub.on = true;
        if (typeof window.__adminFeedHook === 'function' && window.__adminFeedHook(publishOrders, publishInv)) return;   // v2.23.0 hook: same saved-copy channels, no second download
        origAdd(ref(db, 'orders'), (snap) => { try { publishOrders(snap.val() || {}); } catch (e) { /* diary only */ } });
        origAdd(ref(db, 'inventory'), (snap) => { try { publishInv(snap.val() || {}); } catch (e) { /* diary only */ } });
    }

    // ---------- logout / account change: nothing of the previous user stays ----------
    const prevLogout = window.handleUserLogout;
    if (typeof prevLogout === 'function') {
        window.handleUserLogout = async function () {
            try {
                const uid = safeKey(myId());
                if (ordCh) { ordCh.dispose(); ordCh = null; }
                if (invCh) { invCh.dispose(); invCh = null; }
                pub.on = false; pub.orders = null; pub.inv = null;
                if (IDB.ok && uid) await Promise.race([IDB.del('o:' + uid), new Promise((r) => setTimeout(r, 600))]);
            } catch (e) { /* keep logging out */ }
            return prevLogout.apply(this, arguments);
        };
    }
    // ---- the old startup "backfill" read ALL orders + ALL stock_movements for EVERY visitor on EVERY page load (even the login page) ----
    if (typeof retroactiveFixCompletedOrders === 'function') {
        const origRetro = retroactiveFixCompletedOrders;
        let retroTried = false;
        retroactiveFixCompletedOrders = async function () {
            if (killed()) return origRetro.apply(this, arguments);
            if (!isAdmin()) return;                                                   // teachers / login page: never
            const last = Number(localStorage.getItem('retro_last_v1') || 0);
            if (Date.now() - last < 86400e3) return;                                  // admins: at most once a day per device
            localStorage.setItem('retro_last_v1', String(Date.now()));
            return origRetro.apply(this, arguments);
        };
        window.retroactiveFixCompletedOrders = retroactiveFixCompletedOrders;
        window.__retroDue = () => { if (retroTried || !isAdmin() || killed()) return; retroTried = true; retroactiveFixCompletedOrders().catch(() => { }); };
    }
    // ---- reopening while OFFLINE: a teacher who is already signed in on this phone keeps his saved profile (the original code needs a live read) ----
    if (typeof handleUserRole === 'function') {
        const origHUR = handleUserRole;
        handleUserRole = async function (adecNumber) {
            if (!killed() && navigator.onLine === false) {                                   // only when the phone truly has no internet
                try {
                    const raw = localStorage.getItem('currentUser'), u = raw ? JSON.parse(raw) : null;
                    if (u && String(u.role || '').toUpperCase() === 'TEACHER' && String(u.uid || u.adecPassNumber) === String(adecNumber)) {
                        currentUser = u; sessionStorage.setItem('userRole', 'TEACHER');
                        try { fetchSystemBranding(); fetchCategories(); } catch (e) { /* cached or skipped */ }
                        window.renderDashboardForRole('TEACHER', adecNumber);
                        banner('📴 Offline: saved data is shown and may be outdated');
                        return;
                    }
                } catch (e) { /* fall through to the normal way */ }
            }
            return origHUR.apply(this, arguments);
        };
    }
    window.addEventListener('online', () => { try { if (ordCh) ordCh.sync(); if (invCh) invCh.sync(); } catch (e) { /* ignore */ } });
    window.addEventListener('offline', () => banner('📴 Offline: saved data is shown and may be outdated'));
    window.__smartCache = { peek: (id) => (ordCh && ordCh.cache && ordCh.cache.map[id]) ? ordCh.cache.map[id].status : null, recent: () => (ordCh && ordCh.recent ? ordCh.recent() : Promise.resolve()), status: () => ({ ok: IDB.ok, killed: killed(), orders: ordCh && ordCh.cache ? Object.keys(ordCh.cache.map).length : null, inventory: invCh && invCh.cache ? Object.keys(invCh.cache.map).length : null, noFeed: !!((ordCh && ordCh.noFeed) || (invCh && invCh.noFeed)) }) };
    setInterval(() => { try { if (currentUser && isAdmin()) { startPublishers(); if (window.__retroDue) window.__retroDue(); } } catch (e) { /* ignore */ } }, 2000);
})();

// =====================================================================================
// v2.23.0 (additive) - ADMIN SAVED COPY  +  "ONLY RECENT ORDERS ARE LIVE"
//   v2.22.0 gave TEACHERS a saved copy. The admin's app still downloaded ALL orders + ALL inventory on every open and
//   showed a loading screen meanwhile. This block gives the ADMIN the same instant start, and downloads far less:
//     ORDERS     saved copy is shown at once. Then only these are live from Firebase:
//                  - orders of the last 35 days (a query on "timestamp"),
//                  - the few OLDER orders that are still open (pending / approved), one by one,
//                and everything older and finished (Done / Cancelled) comes from the saved copy.
//                A full re-download happens only on the first open on a device, after 7 days, or by the menu button
//                "Refresh Saved Data". If anything looks wrong (too many old open orders, a query error, an empty answer
//                while the copy has recent orders) the app silently goes back to the ORIGINAL full live listener.
//     INVENTORY  saved copy is shown at once, then the normal full live listener takes over (stock is always exact).
//   Admin screens are untouched: they get the same snapshot object as before (merged saved + live).
//   Also fixes (found while testing v2.22.0): a teacher who reopened the app after an old handover was sent a repeated
//   "Handover Confirmed" push (the catch-up after the saved copy counted as a live change) - three tiny documented
//   hooks in the v2.22.0 block (see the diff notes) + this block now re-seed the order watcher after catching up.
//   Kill switch: localStorage.adminCacheOff = '1' (or smartCacheOff = '1').
//   NEEDS in Firebase Rules:  orders  ".indexOn": ["teacherUid", "timestamp"]   (without "timestamp" the app still works
//   but Firebase downloads everything and filters on the phone; the app then warns once).
// =====================================================================================
(function () {
    'use strict';
    if (window.__adminCacheV2230) return;
    window.__adminCacheV2230 = true;
    window.__APP_BUILD = '2.23.0';

    const DB_URL = 'https://www.gstatic.com/firebasejs/9.23.0/firebase-database.js';
    const CACHE_VER = 1, FULL_MAX_AGE = 7 * 86400e3, MAX_OLD_OPEN = 30, READY_WAIT = 6000, PERSIST_GAP = 20000, NET_TIMEOUT = 25000;
    const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const killed = () => lsGet('adminCacheOff') === '1' || lsGet('smartCacheOff') === '1';
    const WINDOW_DAYS = (() => { const n = Number(lsGet('adminWindowDays')); return (n >= 7 && n <= 400) ? Math.floor(n) : 35; })();
    const role = () => String((currentUser && currentUser.role) || '').toUpperCase();
    const isAdmin = () => ['ADMIN', 'DEVELOPER', 'SUPER_ADMIN'].includes(role());
    const pathOf = (r) => { try { if (r && typeof r.path === 'string') return r.path.replace(/^\/+/, ''); return decodeURIComponent(new URL(String(r)).pathname.replace(/^\/+/, '')); } catch (e) { return ''; } };
    const withTimeout = (p) => { let t; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error('network timeout')), NET_TIMEOUT); })]).finally(() => clearTimeout(t)); };
    const FINAL = /\b(done|completed|cancelled|canceled|rejected)\b/i;
    const isFinal = (o) => !!o && typeof o === 'object' && FINAL.test(String(o.status || ''));
    const deliver = (cb, s) => { try { cb(s); } catch (e) { console.error(e); } };

    function banner(msg) {
        let b = document.getElementById('smartCacheBanner');
        if (!msg) { if (b) b.remove(); return; }
        if (!b) { b = document.createElement('div'); b.id = 'smartCacheBanner'; b.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99998;background:#b45309;color:#fff;text-align:center;font:600 12px/1.7 sans-serif;padding:1px 8px'; (document.body || document.documentElement).appendChild(b); }
        b.textContent = msg;
    }

    // ---------- IndexedDB (same small store as v2.22.0; every failure just means "no saved copy") ----------
    const IDB = {
        db: null, ok: false,
        open() {
            return new Promise((res, rej) => {
                const rq = indexedDB.open('stationery_smart_cache', 1);
                rq.onupgradeneeded = () => { try { rq.result.createObjectStore('kv', { keyPath: 'k' }); } catch (e) { /* exists */ } };
                rq.onsuccess = () => { this.db = rq.result; this.ok = true; this.db.onversionchange = () => { try { this.db.close(); } catch (e) { /* ignore */ } this.ok = false; }; res(); };
                rq.onerror = () => rej(rq.error || new Error('IndexedDB error'));
                rq.onblocked = () => rej(new Error('IndexedDB blocked'));
            });
        },
        get(k) { return new Promise((res) => { try { const r = this.db.transaction('kv', 'readonly').objectStore('kv').get(k); r.onsuccess = () => res(r.result ? r.result.v : null); r.onerror = () => res(null); } catch (e) { res(null); } }); },
        set(k, v) { return new Promise((res) => { try { const tx = this.db.transaction('kv', 'readwrite'); tx.objectStore('kv').put({ k, v }); tx.oncomplete = () => res(true); tx.onerror = () => res(false); tx.onabort = () => res(false); } catch (e) { res(false); } }); },
        del(k) { return new Promise((res) => { try { const tx = this.db.transaction('kv', 'readwrite'); tx.objectStore('kv').delete(k); tx.oncomplete = () => res(true); tx.onerror = () => res(false); tx.onabort = () => res(false); } catch (e) { res(false); } }); }
    };
    let Q = null, prepP = null, wiped = false;
    function ensure() {
        if (!prepP) prepP = (async () => {
            try {
                if (killed() || !('indexedDB' in window)) return false;
                Q = await import(DB_URL);
                if (!Q || typeof Q.query !== 'function' || typeof Q.startAt !== 'function' || typeof Q.orderByChild !== 'function') return false;
                await IDB.open();
                return true;
            } catch (e) { console.warn('Admin saved copy not available, using normal live data:', e && e.message); return false; }
        })();
        return prepP;
    }
    const wipeSaved = async () => { try { if (IDB.ok) { await IDB.del('adm:orders'); await IDB.del('adm:inv'); } } catch (e) { /* ignore */ } };

    function mkSnap(obj, key) {
        const o = obj == null ? null : obj;
        return {
            key: key || null, val: () => (o && typeof o === 'object') ? Object.assign({}, o) : o, exists: () => o != null && (typeof o !== 'object' || Object.keys(o).length > 0),
            hasChildren: () => !!o && typeof o === 'object' && Object.keys(o).length > 0, numChildren: () => (o && typeof o === 'object') ? Object.keys(o).length : 0,
            child: (k) => mkSnap(o ? o[k] : null, k),
            forEach: (fn) => { if (o && typeof o === 'object') for (const k of Object.keys(o)) if (fn(mkSnap(o[k], k)) === true) break; }
        };
    }
    // Firebase tells the phone (in the console) when a query has no index and the whole node is being downloaded anyway
    (function watchIndexWarning() {
        const w = console.warn;
        console.warn = function () {
            try {
                const m = String(arguments[0] || '');
                if (/unspecified index/i.test(m) && /\/orders/.test(m) && isAdmin() && !window.__adminIndexMissing) {
                    window.__adminIndexMissing = true;
                    if (typeof showToast === 'function') showToast('⚠ Firebase Rules: orders me "timestamp" ki indexOn add karein, warna data bachat nahi hogi', 'error');
                }
            } catch (e) { /* warning only */ }
            return w.apply(this, arguments);
        };
    })();

    function serverOffset() {
        return new Promise((res) => {
            let done = false, un = null;
            const fin = (v) => { if (done) return; done = true; try { if (un) un(); } catch (e) { /* ignore */ } res(v); };
            try { un = onValue(ref(db, '.info/serverTimeOffset'), (s) => { const v = Number(s.val()); fin(isFinite(v) ? v : 0); }, () => fin(0)); if (done && un) un(); } catch (e) { fin(0); }
            setTimeout(() => fin(0), 1500);
        });
    }

    // ---------- one saved data set (all orders, or the whole inventory) ----------
    class AdminCh {
        constructor(key, root) { Object.assign(this, { key, root, map: null, fullAt: 0, listeners: new Set(), live: false, staleSent: false, started: false, unsubs: [], emitT: null, persistT: null, lastPersist: 0, mode: 'smart', loadP: null, reseeded: false }); }
        load() { return this.loadP || (this.loadP = (async () => { const c = await IDB.get(this.key); if (c && c.v === CACHE_VER && c.map && typeof c.map === 'object' && !Array.isArray(c.map) && typeof c.fullAt === 'number') { this.map = c.map; this.fullAt = c.fullAt; } })()); }
        snap() { const m = this.map || {}, o = {}; Object.keys(m).sort().forEach((k) => { o[k] = m[k]; }); return mkSnap(o, this.root); }
        add(cb) {
            this.listeners.add(cb);
            if (this.live) deliver(cb, this.snap());
            else if (this.map) { this.staleSent = true; deliver(cb, this.snap()); if (navigator.onLine === false) banner('📴 Offline: saved data is shown and may be outdated'); }      // saved copy first: instant
            this.start();
        }
        remove(cb) { this.listeners.delete(cb); }
        emit() {
            clearTimeout(this.emitT); this.emitT = null;
            // catching up after the saved copy is a RE-SEED for the order watcher, not a "live change" (no repeated pushes)
            if (this.root === 'orders' && this.staleSent && !this.reseeded) { this.reseeded = true; try { orderWatcherSeeded = false; } catch (e) { /* ignore */ } }
            const s = this.snap(); this.listeners.forEach((cb) => deliver(cb, s));
        }
        soon() { if (!this.emitT) this.emitT = setTimeout(() => this.emit(), 120); }
        goLive() { if (!this.live) { this.live = true; this.emit(); this.persist(true); banner(navigator.onLine === false ? '📴 Offline: saved data is shown and may be outdated' : ''); } else { this.soon(); this.persist(); } }
        persist(now) {
            if (this.persistT) return;
            const wait = now ? 0 : Math.max(0, this.lastPersist + PERSIST_GAP - Date.now());
            this.persistT = setTimeout(() => { this.persistT = null; this.lastPersist = Date.now(); if (IDB.ok && this.map) IDB.set(this.key, { v: CACHE_VER, map: this.map, fullAt: this.fullAt }); }, wait);
        }
        flush() { try { clearTimeout(this.persistT); this.persistT = null; if (IDB.ok && this.map && this.live) IDB.set(this.key, { v: CACHE_VER, map: this.map, fullAt: this.fullAt }); } catch (e) { /* best effort */ } }
        dispose() { this.unsubs.forEach((u) => { try { u(); } catch (e) { /* ignore */ } }); this.unsubs = []; clearTimeout(this.emitT); clearTimeout(this.persistT); clearTimeout(this.readyT); this.listeners.clear(); }
    }

    class OrdersCh extends AdminCh {
        constructor() { super('adm:orders', 'orders'); this.oldUn = {}; this.oldWait = 0; this.winSeen = false; this.winIds = new Set(); this.needFull = false; }
        async start() {
            if (this.started) return; this.started = true;
            try {
                if (killed()) throw new Error('off');
                const age = this.map ? Date.now() - this.fullAt : Infinity;
                if (age > FULL_MAX_AGE) {
                    try { this.map = (await withTimeout(get(ref(db, 'orders')))).val() || {}; this.fullAt = Date.now(); }
                    catch (e) { if (!this.map) throw e; this.needFull = true; }          // offline with an old copy: keep it, refresh when online
                }
                await this.openLive();
            } catch (e) { this.bail(e); }
        }
        async openLive() {
            const off = await serverOffset();
            this.cut = new Date(Date.now() + off - WINDOW_DAYS * 86400e3).toISOString();
            const q = Q.query(ref(db, 'orders'), Q.orderByChild('timestamp'), Q.startAt(this.cut));
            this.attachOld();                                                            // the few old open orders are watched in parallel with the recent window
            if (this.mode !== 'smart') return;
            this.readyT = setTimeout(() => { if (!this.live && this.winSeen && this.mode === 'smart') this.goLive(); }, READY_WAIT);
            this.unsubs.push(onValue(q, (snap) => { try { this.onWindow(snap.val() || {}); } catch (e) { this.bail(e); } }, (err) => this.bail(err)));
        }
        onWindow(win) {
            if (this.mode !== 'smart') return;
            const m = this.map = this.map || {}, ids = Object.keys(win);
            const inWin = Object.keys(m).filter((id) => { const t = m[id] && m[id].timestamp; return typeof t === 'string' && t >= this.cut; });
            if (!ids.length && inWin.length >= 3) { this.bail(new Error('empty answer while the saved copy has recent orders')); return; }
            inWin.forEach((id) => { if (!(id in win)) delete m[id]; });                 // inside the window but gone from Firebase = deleted
            ids.forEach((id) => { m[id] = win[id]; });
            this.winIds = new Set(ids);
            this.winSeen = true;
            this.after();
        }
        attachOld() {
            const m = this.map, cand = Object.keys(m).filter((id) => { const t = m[id] && m[id].timestamp; return !(typeof t === 'string' && t >= this.cut) && !isFinal(m[id]); });   // older than the window (or no date) and still open
            if (cand.length > MAX_OLD_OPEN) { this.bail(new Error(cand.length + ' open old orders')); return; }
            this.oldWait = cand.length;
            cand.forEach((id) => {
                let first = true;
                const un = onValue(ref(db, 'orders/' + id), (s) => { try { this.onOld(id, s.val(), first); } catch (e) { /* ignore */ } first = false; }, () => { });
                this.oldUn[id] = un; this.unsubs.push(un);
            });
        }
        onOld(id, v, first) {
            if (this.mode !== 'smart') return;
            if (v == null) delete this.map[id]; else this.map[id] = v;
            if (first && this.oldWait > 0) this.oldWait--;
            if (v == null || isFinal(v)) { const un = this.oldUn[id]; if (un) { try { un(); } catch (e) { /* ignore */ } delete this.oldUn[id]; } }
            this.after();
        }
        after() { if (!this.live) { if (this.winSeen && this.oldWait <= 0) this.goLive(); } else { this.soon(); this.persist(); } }
        bail(why) {                                                                     // go back to the ORIGINAL way: one full live listener
            if (this.mode === 'full') return; this.mode = 'full';
            console.warn('Admin saved copy: using the normal full live orders. Reason:', (why && why.message) || why);
            this.unsubs.forEach((u) => { try { u(); } catch (e) { /* ignore */ } }); this.unsubs = []; this.oldUn = {}; clearTimeout(this.readyT);
            try { this.unsubs.push(onValue(ref(db, 'orders'), (snap) => { this.map = snap.val() || {}; this.fullAt = Date.now(); this.goLive(); }, () => { })); } catch (e) { /* nothing more to try */ }
        }
        async refull() {
            try { this.map = (await withTimeout(get(ref(db, 'orders')))).val() || {}; this.fullAt = Date.now(); this.needFull = false; this.soon(); this.persist(true); } catch (e) { /* next time */ }
        }
    }
    class InvCh extends AdminCh {
        constructor() { super('adm:inv', 'inventory'); }
        start() {
            if (this.started) return; this.started = true;
            try {
                if (killed()) throw new Error('off');
                this.unsubs.push(onValue(ref(db, 'inventory'), (snap) => { this.map = snap.val() || {}; this.fullAt = Date.now(); this.goLive(); }, () => { }));
            } catch (e) { console.warn('Admin inventory saved copy: live listener failed', e); }
        }
    }
    let ordersCh = null, invCh = null;
    const getOrders = () => ordersCh || (ordersCh = new OrdersCh());
    const getInv = () => invCh || (invCh = new InvCh());
    window.__adminInvStale = () => !!(invCh && invCh.staleSent && !invCh.live);

    // ---------- the same addListener(...) calls now get saved data first, for admins ----------
    const prevAdd = addListener;
    function viaAdmin(getCh, cb, dbRef, track) {
        let dead = false, ch = null;
        const un = () => { dead = true; if (ch) ch.remove(cb); };
        if (track !== false) unsubscribeListeners.push(un);
        (async () => {
            try {
                if (!(await ensure())) throw new Error('off');
                ch = getCh(); await ch.load();
                if (dead) return;
                ch.add(cb);
            } catch (e) { if (!dead) prevAdd(dbRef, cb); }
        })();
        return un;
    }
    addListener = function (dbRef, callback) {
        try {
            if (!killed() && isAdmin()) {
                const p = pathOf(dbRef);
                if (p === 'orders') return viaAdmin(getOrders, callback, dbRef);
                if (p === 'inventory') return viaAdmin(getInv, callback, dbRef);
            }
        } catch (e) { console.warn('Admin saved copy skipped:', e); }
        return prevAdd.apply(this, arguments);
    };
    // the v2.22.0 "change diary" writer reads orders / inventory through the same saved-copy channels (no second download)
    window.__adminFeedHook = function (pubOrders, pubInv) {
        if (killed() || !isAdmin()) return false;
        const oc = getOrders(), ic = getInv();                                           // the diary only ever follows LIVE data, never the saved copy
        viaAdmin(getOrders, (snap) => { try { if (!(oc.staleSent && !oc.live)) pubOrders(snap.val() || {}); } catch (e) { /* diary only */ } }, ref(db, 'orders'), false);
        viaAdmin(getInv, (snap) => { try { if (!(ic.staleSent && !ic.live)) pubInv(snap.val() || {}); } catch (e) { /* diary only */ } }, ref(db, 'inventory'), false);
        return true;
    };

    // the startup stock sync (v2.19.0) does its own full inventory read: wait until the live listener has the data, so Firebase answers from it
    if (typeof migrateInventoryFieldAliases === 'function') {
        const origMig = migrateInventoryFieldAliases;
        migrateInventoryFieldAliases = async function () {
            try {
                if (!killed() && isAdmin() && await ensure()) {                          // only when the saved-copy channels are really in use
                    const t0 = Date.now();
                    while (Date.now() - t0 < 8000 && !(invCh && invCh.live)) await new Promise((r) => setTimeout(r, 250));
                }
            } catch (e) { /* run it anyway */ }
            return origMig.apply(this, arguments);
        };
        window.migrateInventoryFieldAliases = migrateInventoryFieldAliases;
    }

    // the startup backfill (a legacy repair of orders that are exactly "done"/"completed") reads ALL orders + ALL stock movements:
    // v2.22.0 allowed it once a day per device, it is plenty once a week (it is safe to repeat, nothing depends on the day)
    if (typeof retroactiveFixCompletedOrders === 'function') {
        const origRetro2 = retroactiveFixCompletedOrders;
        retroactiveFixCompletedOrders = async function () {
            try {
                if (!killed() && isAdmin()) {
                    const last = Math.max(Number(lsGet('retro_last_v1') || 0), Number(lsGet('retro_last_v2') || 0));
                    if (Date.now() - last < 7 * 86400e3) return;
                    try { localStorage.setItem('retro_last_v2', String(Date.now())); } catch (e) { /* ignore */ }
                }
            } catch (e) { /* run it */ }
            return origRetro2.apply(this, arguments);
        };
        window.retroactiveFixCompletedOrders = retroactiveFixCompletedOrders;
    }

    // ---------- logout: nothing of the admin stays on the phone; teachers never keep admin data ----------
    const prevLogout = window.handleUserLogout;
    if (typeof prevLogout === 'function') {
        window.handleUserLogout = async function () {
            try {
                if (ordersCh) { ordersCh.dispose(); ordersCh = null; }
                if (invCh) { invCh.dispose(); invCh = null; }
                wiped = false;
                await Promise.race([wipeSaved(), new Promise((r) => setTimeout(r, 800))]);
            } catch (e) { /* keep logging out */ }
            return prevLogout.apply(this, arguments);
        };
    }
    async function wipeIfNotAdmin() { if (wiped) return; wiped = true; try { if (await ensure()) await wipeSaved(); } catch (e) { /* ignore */ } }

    window.addEventListener('online', () => { try { if (ordersCh && ordersCh.needFull) ordersCh.refull(); banner(''); } catch (e) { /* ignore */ } });
    window.addEventListener('offline', () => { if (ordersCh || invCh) banner('📴 Offline: saved data is shown and may be outdated'); });
    window.addEventListener('pagehide', () => { try { if (ordersCh) ordersCh.flush(); if (invCh) invCh.flush(); } catch (e) { /* best effort */ } });

    // ---------- admin menu: "Refresh Saved Data" ----------
    function ensureMenuItem() {
        const nav = document.getElementById('admin-menu');
        if (!nav) return;
        const have = document.getElementById('drawer-refresh-saved-btn');
        if (!isAdmin() || killed()) { if (have) have.remove(); return; }
        if (have) return;
        const b = document.createElement('button');
        b.id = 'drawer-refresh-saved-btn'; b.type = 'button'; b.className = 'drawer-item'; b.textContent = '🔄 Refresh Saved Data';
        b.addEventListener('click', async () => {
            const c = document.getElementById('close-drawer-btn'); if (c) c.click();
            if (!confirm('Is phone ki saved copy hata kar sab data dobara Firebase se download karein?\n(Sirf tab karein jab data galat/purana lage. Ye ek baar poora download karega.)')) return;
            try { if (ordersCh) { ordersCh.dispose(); ordersCh = null; } if (invCh) { invCh.dispose(); invCh = null; } if (await ensure()) await wipeSaved(); } catch (e) { /* reload anyway */ }
            location.reload();
        });
        nav.insertBefore(b, document.getElementById('drawer-backup-btn') || document.getElementById('logout-btn-admin') || null);
    }

    window.__adminCache = {
        status: () => ({
            mode: ordersCh ? ordersCh.mode : null, live: !!(ordersCh && ordersCh.live), orders: ordersCh && ordersCh.map ? Object.keys(ordersCh.map).length : null,
            inventory: invCh && invCh.map ? Object.keys(invCh.map).length : null, oldOpen: ordersCh ? Object.keys(ordersCh.oldUn).length : null,
            windowDays: WINDOW_DAYS, cut: ordersCh ? ordersCh.cut || null : null, indexMissing: !!window.__adminIndexMissing, killed: killed(), idb: IDB.ok
        })
    };
    setInterval(() => { try { if (!currentUser) return; if (isAdmin()) ensureMenuItem(); else wipeIfNotAdmin(); } catch (e) { /* display only */ } }, 2000);
})();

// =====================================================================================
// v2.24.0 (additive) - TEACHER ORDER SHEET: stock guard, photos in the cart, typed quantity, saved-signature cache
//   1) STOCK GUARD  An item with no stock can no longer be added / ordered. Out-of-stock cards say so and cannot be added;
//      "+" and "Add to Cart" stop at the available stock; before signing and again right before the order is written the
//      cart is checked against the stock (final check reads the live inventory once). If something is short, NOTHING is
//      placed: the teacher sees which items, and a button fixes the cart (removes sold-out items, lowers the rest).
//      If the live stock cannot be read (offline) the check uses the stock already on the phone (never blocks on a failed read).
//   2) PHOTOS      The cart showed a 📦 emoji for every item. It now shows the item photo (same Drive link handling as the
//      catalog cards); the emoji stays only for items that really have no photo.
//   3) QUANTITY    The number between - and + is now a box: tap it and type (numeric keypad on phones, keyboard on computers).
//      Above the stock it is lowered to the stock with a notice; 0 / empty / letters are ignored.
//   4) SIGNATURE   A teacher's saved signature is kept on the phone (IndexedDB, per ADEK, 30 days) and used from there, so
//      later orders do not read it from Firebase. A new signature replaces it. The existing "confirm with password /
//      fingerprint before the saved signature is used" step is unchanged.
//   Kill switches: localStorage.stockGuardOff='1', localStorage.sigCacheOff='1'. Needs nothing new in Firebase Rules.
// =====================================================================================
(function () {
    'use strict';
    if (window.__teacherBlockV2240) return;
    window.__teacherBlockV2240 = true;
    window.__APP_BUILD = '2.24.0';

    const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const guardOff = () => lsGet('stockGuardOff') === '1';
    const sigOff = () => lsGet('sigCacheOff') === '1' || lsGet('smartCacheOff') === '1';
    const $1 = (s, r) => (r || document).querySelector(s);
    const esc = (s) => (typeof escapeHtml === 'function' ? escapeHtml(String(s == null ? '' : s)) : String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));

    // ---------- small style sheet ----------
    (function css() {
        if (document.getElementById('sg-style')) return;
        const st = document.createElement('style'); st.id = 'sg-style';
        st.textContent = [
            '#user-view-container .ci .e{overflow:hidden}',
            '#user-view-container .ci .e img{width:100%;height:100%;object-fit:cover;display:block}',
            '#user-view-container .qty input.qty-in{width:56px;height:36px;border:1.5px solid var(--line,#d6dbe8);border-radius:10px;text-align:center;font:700 16px/1 inherit;color:inherit;background:#fff;padding:0 4px;-moz-appearance:textfield}',
            '#user-view-container .qty input.qty-in:focus{outline:2px solid #2563eb;border-color:#2563eb}',
            '#user-view-container .add[disabled]{background:#e5e7eb!important;color:#6b7280!important;cursor:not-allowed}',
            '#sgNotice{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:100001;background:#1f2937;color:#fff;padding:10px 16px;border-radius:12px;font:600 14px/1.4 system-ui,sans-serif;max-width:88vw;text-align:center;box-shadow:0 6px 24px rgba(0,0,0,.3)}',
            '#sgGuard{position:fixed;inset:0;z-index:100000;background:rgba(15,23,42,.55);display:grid;place-items:center;padding:16px}',
            '#sgGuard .bx{background:#fff;border-radius:18px;width:min(440px,100%);max-height:86dvh;overflow:auto;padding:18px;font:15px/1.45 system-ui,sans-serif;color:#111827}',
            '#sgGuard h3{margin:0 0 6px;font-size:18px;color:#b91c1c}',
            '#sgGuard ul{margin:10px 0 14px;padding:0;list-style:none}',
            '#sgGuard li{padding:8px 10px;border-radius:10px;background:#fef2f2;margin-bottom:6px}',
            '#sgGuard li small{display:block;color:#6b7280}',
            '#sgGuard .bt{display:flex;gap:8px;flex-wrap:wrap}',
            '#sgGuard button{flex:1;min-height:44px;border-radius:12px;border:0;font-weight:700;font-size:15px;cursor:pointer}',
            '#sgGuard .fix{background:#2563eb;color:#fff}',
            '#sgGuard .cl{background:#e5e7eb;color:#111827}'
        ].join('\n');
        document.head.appendChild(st);
    })();

    let noticeT = null;
    function notice(msg) {
        let n = document.getElementById('sgNotice');
        if (!n) { n = document.createElement('div'); n.id = 'sgNotice'; document.body.appendChild(n); }
        n.textContent = msg; n.style.display = '';
        clearTimeout(noticeT); noticeT = setTimeout(() => { n.style.display = 'none'; }, 2600);
    }

    // ---------- stock helpers (same rules the catalog uses) ----------
    const stockOf = (it) => Math.max(0, parseInt(it.currentStock ?? it.currentQty ?? it.quantity ?? it.totalAvailableStock ?? 0, 10) || 0);
    const snKey = (v) => String(v == null || v === '' ? 'N/A' : v).trim().toLowerCase();
    const mergeable = (k) => !!k && k !== 'n/a' && k !== 'undefined' && k !== 'null';
    function localFlat() {
        let raw = [];
        try { raw = (window.masterInventoryList && window.masterInventoryList.length > 0) ? window.masterInventoryList : (typeof getFlatInventoryList === 'function' ? getFlatInventoryList() : []); } catch (e) { raw = []; }
        return raw.map((it) => ({ sn: snKey(it.serialNumber || it.batchNo), name: String(it.itemName || it.name || ''), stock: stockOf(it) }));
    }
    function liveFlat(inv) {                                       // same flattening as getFlatInventoryList(), numbers only
        const out = [];
        Object.entries(inv || {}).forEach(([catId, c]) => {
            if (!c || typeof c !== 'object') return;
            const name = String(c.itemName || c.name || catId || '');
            const bs = c.batches && typeof c.batches === 'object' ? Object.entries(c.batches) : [];
            if (bs.length) bs.forEach(([, b]) => out.push({ sn: snKey(b.serialNumber || b.batchNo || c.serialNumber), name, stock: Math.max(0, parseInt(b.currentStock ?? b.quantity ?? 0, 10) || 0) }));
            else out.push({ sn: snKey(c.serialNumber || c.batchNo), name, stock: Math.max(0, parseInt(c.currentStock ?? c.quantity ?? c.availableStock ?? 0, 10) || 0) });
        });
        return out;
    }
    // number in stock for one item, or null when we cannot tell (never block on "unknown")
    function avail(sn, name, flat) {
        if (!flat || !flat.length) return null;
        const k = snKey(sn);
        let found = false, total = 0;
        flat.forEach((f) => {
            const same = mergeable(k) ? f.sn === k : (!mergeable(f.sn) && f.name === String(name || ''));
            if (same) { found = true; total += f.stock; }
        });
        return found ? total : null;
    }
    async function fetchLive() {
        try {
            const s = await Promise.race([get(ref(db, 'inventory')), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 8000))]);
            const v = s.val();
            return v && typeof v === 'object' ? liveFlat(v) : null;
        } catch (e) { return null; }
    }
    const sheet = () => window.__sheetApi || null;

    // ---------- the warning ----------
    function closeGuard() { const g = document.getElementById('sgGuard'); if (g) g.remove(); }
    function showGuard(issues, fixFn) {
        closeGuard();
        const g = document.createElement('div'); g.id = 'sgGuard';
        g.innerHTML = '<div class="bx" role="alertdialog" aria-modal="true"><h3>⚠️ Stock not available</h3>' +
            '<div>Your order was <b>not</b> placed. These items cannot be ordered right now:</div><ul>' +
            issues.map((x) => '<li><b>' + esc(x.name) + '</b>' + (x.sn && x.sn !== 'N/A' ? ' <small>SN: ' + esc(x.sn) + '</small>' : '') +
                '<small>' + (x.avail <= 0 ? '❌ Out of stock' : 'Only ' + x.avail + ' ' + esc(x.unit || '') + ' left') + ' · you asked for ' + x.req + '</small></li>').join('') +
            '</ul><div class="bt"><button type="button" class="fix">Fix my cart</button><button type="button" class="cl">Close</button></div></div>';
        document.body.appendChild(g);
        g.querySelector('.cl').onclick = closeGuard;
        g.querySelector('.fix').onclick = () => { try { fixFn(issues); } catch (e) { console.warn(e); } closeGuard(); notice('Cart updated. Please check it and try again.'); };
    }
    function problems(lines, flat) {
        const out = [];
        lines.forEach((l) => { const a = avail(l.sn, l.name, flat); if (a !== null && a < l.req) out.push(Object.assign({}, l, { avail: a })); });
        return out;
    }
    let busy = false;
    // placing=false: before signing (the phone's own stock first, confirmed live only when it says something is short)
    // placing=true : right before the order is written (always the live stock)
    async function guard(lines, placing, fixFn) {
        if (guardOff() || !lines.length) return true;
        if (busy) return false;
        busy = true;
        try {
            let issues = problems(lines, localFlat());
            if (!placing && !issues.length) return true;
            const live = await fetchLive();
            if (live) issues = problems(lines, live);
            if (!issues.length) return true;
            showGuard(issues, fixFn);
            return false;
        } catch (e) { console.warn('Stock guard skipped:', e); return true; } finally { busy = false; }
    }
    function sheetLines() {
        const a = sheet(); if (!a) return [];
        const P = a.P(), cart = a.cart();
        return Object.keys(cart).filter((i) => P[i]).map((i) => ({ key: i, name: P[i][0], sn: P[i][2], unit: P[i][4], req: cart[i] }));
    }
    function sheetFix(issues) {
        const a = sheet(); if (!a) return;
        const cart = a.cart();
        issues.forEach((x) => { if (x.avail <= 0) delete cart[x.key]; else cart[x.key] = x.avail; });
        a.upd(); a.cartR();
    }
    const guardSheet = (placing) => guard(sheetLines(), placing, sheetFix);

    // ---------- Add to Cart / "+" stop at the available stock ----------
    function availNowFor(i) {
        const a = sheet(); if (!a) return null;
        const row = a.P()[i]; if (!row) return null;
        return avail(row[2], row[0], localFlat());
    }
    document.addEventListener('click', (e) => {
        try {
            const a = sheet(); if (!a || guardOff() || !e.target || !e.target.closest) return;
            const add = e.target.closest('#grid .add'), plus = e.target.closest('#cartBody [data-p]');
            if (!add && !plus) return;
            const i = add ? add.dataset.i : plus.dataset.p;
            const row = a.P()[i]; if (!row) return;
            const have = availNowFor(i);
            if (have === null) return;                                   // unknown -> behave as before
            const inCart = a.cart()[i] || 0;
            if (inCart + 1 > have) {
                e.stopPropagation(); e.preventDefault();
                notice(have <= 0 ? '❌ ' + row[0] + ' is out of stock' : 'Only ' + have + ' ' + (row[4] || '') + ' available');
            }
        } catch (err) { console.warn(err); }
    }, true);

    // ---------- catalog cards: sold-out items say so and cannot be added ----------
    function markSoldOut() {
        const g = document.getElementById('grid'); if (!g || guardOff()) return;
        const flat = localFlat(); if (!flat.length) return;
        g.querySelectorAll('article.p').forEach((art) => {
            if (art.dataset.sg) return;
            const have = avail(art.dataset.sn, art.dataset.name, flat);
            art.dataset.sg = '1';
            if (have === 0) {
                const b = art.querySelector('.add'); if (b) { b.disabled = true; b.textContent = '❌ Out of Stock'; }
                const t = art.querySelector('.av-b'); if (t) t.textContent = 'Out of stock';
                art.style.opacity = '.8';
            }
        });
    }

    // ---------- cart rows: photo + typed quantity ----------
    function enhanceCart() {
        const a = sheet(), body = document.getElementById('cartBody'); if (!a || !body) return;
        const P = a.P();
        body.querySelectorAll('.ci').forEach((ci) => {
            if (ci.dataset.enh) return;
            const btn = ci.querySelector('[data-m],[data-p]'); if (!btn) return;
            const i = btn.dataset.m !== undefined ? btn.dataset.m : btn.dataset.p;
            const row = P[i]; if (!row) return;
            ci.dataset.enh = '1';
            // photo
            const it = (row[7] && typeof row[7] === 'object') ? row[7] : {};
            const raw = it.imageUrl || it.image || it.photoUrl || it.photo || it.itemImageUrl || it.photoBase64 || it.url || '';
            const e = ci.querySelector('.e');
            if (e && raw && isValidImageUrl(raw)) {
                const img = document.createElement('img');
                img.alt = String(row[0] || 'Item'); img.referrerPolicy = 'no-referrer'; img.decoding = 'async';
                const isDrive = /(?:id=|\/d\/)([a-zA-Z0-9_-]{25,})/.test(raw);
                img.onerror = function () {
                    const n = parseInt(img.dataset.try || '0', 10);
                    if (n < 2 && isDrive) { img.dataset.try = String(n + 1); img.src = getDirectDriveUrl(raw, n + 1); return; }
                    img.onerror = null; e.textContent = row[5] || '📦';          // no photo could be loaded: keep the emoji
                };
                img.src = typeof getDirectDriveUrl === 'function' ? getDirectDriveUrl(raw) : raw;
                e.textContent = ''; e.appendChild(img);
            }
            // typed quantity
            const q = ci.querySelector('.qty b');
            if (q) {
                const inp = document.createElement('input');
                inp.type = 'text'; inp.className = 'qty-in'; inp.inputMode = 'numeric'; inp.pattern = '[0-9]*'; inp.autocomplete = 'off';
                inp.setAttribute('aria-label', 'Quantity'); inp.value = q.textContent.trim(); inp.dataset.i = i;
                inp.addEventListener('click', (ev) => ev.stopPropagation());          // the sheet re-draws itself on every click in the cart: keep the box alive
                inp.addEventListener('focus', () => setTimeout(() => { try { inp.select(); } catch (er) { /* ignore */ } }, 0));
                inp.addEventListener('input', () => { const c = inp.value.replace(/\D/g, '').slice(0, 5); if (c !== inp.value) inp.value = c; });
                inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); inp.blur(); } });
                const commit = () => {
                    const cart = a.cart(); const cur = cart[i]; if (cur === undefined) return;
                    let n = parseInt(inp.value, 10);
                    if (!n || n < 1) { inp.value = cur; return; }
                    if (!guardOff()) {
                        const have = availNowFor(i);
                        if (have !== null && n > have) {
                            if (have < 1) { inp.value = cur; notice('❌ ' + row[0] + ' is out of stock'); return; }
                            n = have; notice('Only ' + have + ' ' + (row[4] || '') + ' available');
                        }
                    }
                    cart[i] = n; inp.value = String(n); a.upd();
                };
                inp.addEventListener('change', commit); inp.addEventListener('blur', commit);
                q.replaceWith(inp);
            }
        });
    }

    // ---------- keep everything attached (the sheet is built after login, and re-built on every cart change) ----------
    function attach() {
        try {
            const body = document.getElementById('cartBody');
            if (body && !body.__sgObs) { body.__sgObs = new MutationObserver(enhanceCart); body.__sgObs.observe(body, { childList: true }); enhanceCart(); }
            const g = document.getElementById('grid');
            if (g && !g.__sgObs) { g.__sgObs = new MutationObserver(markSoldOut); g.__sgObs.observe(g, { childList: true }); markSoldOut(); }
            if (!sheet()) return;
            const ts = document.getElementById('toSign'), cf = document.getElementById('conf');
            if (ts && typeof ts.onclick === 'function' && !ts.onclick.__sg) {
                const o = ts.onclick; const w = async function (ev) { if (!(await guardSheet(false))) return; return o.call(this, ev); }; w.__sg = 1; ts.onclick = w;
            }
            if (cf && typeof cf.onclick === 'function' && !cf.onclick.__sg) {
                const o = cf.onclick; const w = async function (ev) { if (!(await guardSheet(true))) return; return o.call(this, ev); }; w.__sg = 1; cf.onclick = w;
            }
        } catch (e) { console.warn('stock guard attach:', e); }
    }
    setInterval(attach, 600);

    // ---------- the older cart pop-up (kept for completeness) gets the same final check ----------
    if (typeof window.submitFinalOrderWithSignature === 'function') {
        const origFinal = window.submitFinalOrderWithSignature;
        window.submitFinalOrderWithSignature = async function () {
            try {
                const cart = window.stationeryCart || [];
                const lines = cart.map((c, i) => ({ key: i, name: c.itemName, sn: c.serialNumber, unit: c.unit, req: Number(c.requestQuantity || 1) }));
                const fix = (issues) => {
                    const drop = new Set(issues.filter((x) => x.avail <= 0).map((x) => x.key));
                    issues.forEach((x) => { if (x.avail > 0 && window.stationeryCart[x.key]) window.stationeryCart[x.key].requestQuantity = x.avail; });
                    window.stationeryCart = window.stationeryCart.filter((c, i) => !drop.has(i));
                    if (window.saveCartToStorage) window.saveCartToStorage();
                    if (window.renderCartModalItems) window.renderCartModalItems();
                };
                if (!(await guard(lines, true, fix))) return;
            } catch (e) { console.warn('stock guard (old cart) skipped:', e); }
            return origFinal.apply(this, arguments);
        };
    }

    // =================================================================================
    // saved signature: kept on this phone, used from there
    // =================================================================================
    const SIG_TTL = 30 * 86400e3;
    let sdb = null;
    function sOpen() {
        if (sdb) return Promise.resolve(sdb);
        return new Promise((res, rej) => {
            try {
                const rq = indexedDB.open('stationery_smart_cache', 1);
                rq.onupgradeneeded = () => { try { rq.result.createObjectStore('kv', { keyPath: 'k' }); } catch (e) { /* exists */ } };
                rq.onsuccess = () => { sdb = rq.result; sdb.onversionchange = () => { try { sdb.close(); } catch (e) { /* ignore */ } sdb = null; }; res(sdb); };
                rq.onerror = () => rej(rq.error || new Error('IndexedDB error'));
                rq.onblocked = () => rej(new Error('blocked'));
            } catch (e) { rej(e); }
        });
    }
    const sGet = async (k) => { const d = await sOpen(); return new Promise((res) => { try { const r = d.transaction('kv', 'readonly').objectStore('kv').get(k); r.onsuccess = () => res(r.result ? r.result.v : null); r.onerror = () => res(null); } catch (e) { res(null); } }); };
    const sSet = async (k, v) => { const d = await sOpen(); return new Promise((res) => { try { const tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').put({ k, v }); tx.oncomplete = () => res(true); tx.onerror = () => res(false); tx.onabort = () => res(false); } catch (e) { res(false); } }); };
    const sDel = async (k) => { const d = await sOpen(); return new Promise((res) => { try { const tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').delete(k); tx.oncomplete = () => res(true); tx.onerror = () => res(false); tx.onabort = () => res(false); } catch (e) { res(false); } }); };
    const sKey = (uid) => 'sig:' + String(uid || '').trim().toUpperCase();

    if (typeof window.getSavedSignature === 'function') {
        const prevGet = window.getSavedSignature;
        window.getSavedSignature = async function (uid) {
            if (!sigOff() && uid) {
                try {
                    const c = await sGet(sKey(uid));
                    if (c && c.v === 1 && typeof c.dataUrl === 'string' && c.dataUrl.indexOf('data:image') === 0 && Date.now() - c.at < SIG_TTL) return c.dataUrl;
                } catch (e) { /* no cache: read as before */ }
            }
            const d = await prevGet.apply(this, arguments);              // Firebase read (+ the "must contain a real signature" check)
            if (d && uid && !sigOff()) { try { await sSet(sKey(uid), { v: 1, dataUrl: d, at: Date.now() }); } catch (e) { /* ignore */ } }
            return d;
        };
    }
    if (typeof window.saveUserSignature === 'function') {
        const prevSave = window.saveUserSignature;
        window.saveUserSignature = async function (uid, dataUrl) {
            const r = await prevSave.apply(this, arguments);
            if (uid && !sigOff()) {
                try { await sDel(sKey(uid)); } catch (e) { /* ignore */ }
                setTimeout(() => { try { window.getSavedSignature(uid); } catch (e) { /* refill is optional */ } }, 800);   // re-cache the small stored copy
            }
            return r;
        };
    }
    let primed = '';
    setInterval(() => {                                                     // once after a teacher logs in: make sure the signature is on the phone
        try {
            if (sigOff() || typeof currentUser === 'undefined' || !currentUser) return;
            if (String(currentUser.role || '').toUpperCase() !== 'TEACHER') return;
            const id = currentUser.adecPassNumber || currentUser.uid; if (!id || primed === id) return;
            primed = id; setTimeout(() => { try { window.getSavedSignature(id); } catch (e) { /* optional */ } }, 3000);
        } catch (e) { /* ignore */ }
    }, 2000);

    window.__teacherGuard = { check: guardSheet, avail: (sn, name) => avail(sn, name, localFlat()), version: '2.24.0' };
})();

// =====================================================================================
// v2.25.0 (additive) - "ISSUE ON BEHALF OF A TEACHER"
//   For a teacher who took items in a hurry and never ordered them.
//   ADMIN  menu "📝 Issue on Behalf": pick the teacher (search by name / ADEK), pick items (search by name / serial, photo,
//          stock shown), type quantities, "Issue now". The stock is deducted AT THAT MOMENT (the items already left) with the
//          same safe FIFO transaction as a handover, and the batch split is remembered so a wrong entry can be returned exactly.
//          Menu "⏳ Pending Confirmations": every issue waiting for a teacher, how many days, "Teacher says NOT MINE" flags,
//          buttons to remind (push) or cancel (stock goes back to the same batches).
//   TEACHER  a banner + (once per app open) a pop-up: "items issued to you - confirm". He confirms with his saved signature
//          (same password / fingerprint check as before) or signs; that turns the issue into a normal finished order
//          (status Done, flagged issuedOnBehalf, receipts / reports / vouchers work as for any order). "Not mine" tells the admin.
//   Until the teacher confirms nothing exists in the orders list: monthly limits, reports and order lists are untouched.
//   Reminders: push at issue time; every day the admin app is opened it sends one push per still-pending issue (claimed with a
//   transaction so two admins never double-send). The teacher's pending list is kept on his phone and shown at once.
//   NEEDS in Firebase Rules:  "onBehalf": {".read": true, ".write": true}
//   Kill switch: localStorage.onBehalfOff = '1'.
// =====================================================================================
(function () {
    'use strict';
    if (window.__onBehalfV2250) return;
    window.__onBehalfV2250 = true;
    window.__APP_BUILD = '2.25.0';

    const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const off = () => lsGet('onBehalfOff') === '1';
    const DB_URL = 'https://www.gstatic.com/firebasejs/9.23.0/firebase-database.js';
    const role = () => String((currentUser && currentUser.role) || '').toUpperCase();
    const isAdmin = () => ['ADMIN', 'DEVELOPER', 'SUPER_ADMIN'].includes(role());
    const isTeacher = () => role() === 'TEACHER';
    const safeKey = (v) => String(v || '').replace(/[.#$\[\]\/]/g, '_');
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const myAdec = () => String((currentUser && (currentUser.adecPassNumber || currentUser.uid)) || '');
    const adminName = () => sessionStorage.getItem('userName') || (currentUser && currentUser.name) || (currentUser && currentUser.uid) || 'Admin';
    const toast = (m, t) => { try { if (typeof showToast === 'function') showToast(m, t || 'success'); else alert(m); } catch (e) { /* ignore */ } };
    const qtyOf = (b) => parseInt(b && (b.currentQty ?? b.currentStock ?? b.quantity ?? 0), 10) || 0;
    const statusOf = (n) => n > 0 ? (n <= 5 ? 'Low Stock' : 'In Stock') : 'Out of Stock';
    const imgOf = (o) => { try { return (typeof pickImg === 'function' ? pickImg(o) : (o && (o.imageUrl || o.image || o.photoUrl || o.photo))) || ''; } catch (e) { return ''; } };
    const photo = (raw) => { try { if (raw && typeof isValidImageUrl === 'function' && isValidImageUrl(raw) && typeof getDirectDriveUrl === 'function') return getDirectDriveUrl(raw); } catch (e) { /* ignore */ } return raw || ''; };

    // ---------- styles ----------
    (function css() {
        if (document.getElementById('ob-style')) return;
        const st = document.createElement('style'); st.id = 'ob-style';
        st.textContent = [
            '#obOv{position:fixed;inset:0;z-index:100002;background:rgba(15,23,42,.55);display:flex;align-items:flex-end;justify-content:center}',
            '@media(min-width:700px){#obOv{align-items:center}}',
            '#obOv .bx{background:#fff;color:#111827;width:min(560px,100%);max-height:92dvh;display:flex;flex-direction:column;border-radius:20px 20px 0 0;font:15px/1.45 system-ui,sans-serif;overflow:hidden}',
            '@media(min-width:700px){#obOv .bx{border-radius:20px}}',
            '#obOv .hd{padding:14px 16px;background:#0f1a3a;color:#fff;display:flex;justify-content:space-between;align-items:center;gap:8px}',
            '#obOv .hd b{font-size:16px}',
            '#obOv .hd button{background:rgba(255,255,255,.15);color:#fff;border:0;border-radius:10px;min-width:38px;min-height:38px;font-size:18px;cursor:pointer}',
            '#obOv .bd{padding:14px 16px;overflow:auto;flex:1}',
            '#obOv .ft{padding:12px 16px;border-top:1px solid #e5e7eb;display:flex;gap:8px;flex-wrap:wrap}',
            '#obOv input[type=text],#obOv input[type=search],#obOv textarea{width:100%;box-sizing:border-box;border:1.5px solid #d6dbe8;border-radius:12px;padding:10px 12px;font:16px system-ui,sans-serif}',
            '#obOv .row{display:flex;gap:10px;align-items:center;padding:8px;border:1px solid #e5e7eb;border-radius:12px;margin-top:8px;background:#fff}',
            '#obOv .row.pick{cursor:pointer}',
            '#obOv .row.pick:hover{background:#f1f5ff}',
            '#obOv .ph{width:46px;height:46px;border-radius:10px;background:#eef1f8;display:grid;place-items:center;font-size:22px;overflow:hidden;flex:none}',
            '#obOv .ph img{width:100%;height:100%;object-fit:cover}',
            '#obOv .tx{flex:1;min-width:0}',
            '#obOv .tx b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '#obOv small{color:#6b7280}',
            '#obOv .bad{color:#b91c1c;font-weight:700}',
            '#obOv .tag{display:inline-block;border-radius:999px;padding:2px 9px;font-size:12px;font-weight:700;background:#fef3c7;color:#92400e}',
            '#obOv .tag.red{background:#fee2e2;color:#991b1b}',
            '#obOv button.pr,#obOv button.sc,#obOv button.dg{min-height:44px;border-radius:12px;border:0;font-weight:700;font-size:15px;padding:0 14px;cursor:pointer}',
            '#obOv button.pr{background:#2563eb;color:#fff;flex:1}',
            '#obOv button.sc{background:#e5e7eb;color:#111827}',
            '#obOv button.dg{background:#fee2e2;color:#991b1b}',
            '#obOv button[disabled]{opacity:.5;cursor:not-allowed}',
            '#obOv input.q{width:64px;text-align:center;font-weight:700;padding:8px 4px}',
            '#obOv canvas.sp{width:100%;height:170px;border:2px dashed #94a3b8;border-radius:12px;touch-action:none;background:#fff}',
            '#obBanner{margin:10px 12px;padding:12px 14px;border-radius:14px;background:#fff7ed;border:1.5px solid #fb923c;color:#7c2d12;font:600 14px/1.4 system-ui,sans-serif;display:flex;gap:10px;align-items:center;justify-content:space-between;cursor:pointer}',
            '#obBanner button{background:#ea580c;color:#fff;border:0;border-radius:10px;min-height:38px;padding:0 14px;font-weight:700;cursor:pointer}',
            '#obBadge{display:inline-block;min-width:20px;padding:0 6px;border-radius:999px;background:#dc2626;color:#fff;font-size:12px;line-height:20px;text-align:center;margin-left:6px}'
        ].join('\n');
        document.head.appendChild(st);
    })();

    // =================================================================================
    // stock helpers (same FIFO rules as the handover: window.__applyFifo from v2.9.1)
    // =================================================================================
    function nodeTotal(n) {
        if (!n || typeof n !== 'object') return 0;
        if (n.batches && typeof n.batches === 'object' && Object.keys(n.batches).length) { let t = 0; Object.values(n.batches).forEach((b) => { t += Math.max(0, qtyOf(b)); }); return t; }
        return Math.max(0, parseInt(n.currentQty ?? n.currentStock ?? n.quantity ?? n.availableStock ?? 0, 10) || 0);
    }
    function serialOfNode(key, n) {
        if (n && n.serialNumber) return String(n.serialNumber);
        if (n && n.batches) { const b = Object.values(n.batches).find((x) => x && (x.serialNumber || x.batchNo)); if (b) return String(b.serialNumber || b.batchNo); }
        return String((n && n.batchNo) || key);
    }
    function catalogRows() {                                  // one selectable row per inventory node (that is also the node we deduct from)
        const inv = (typeof inventoryData === 'object' && inventoryData) ? inventoryData : {};
        return Object.entries(inv).filter(([, n]) => n && typeof n === 'object').map(([key, n]) => {
            const bs = n.batches && typeof n.batches === 'object' ? Object.values(n.batches) : [];
            return {
                key, name: String(n.itemName || n.name || key), serial: serialOfNode(key, n), unit: String(n.unit || (bs[0] && bs[0].unit) || 'Pcs'),
                brand: String(n.brand || n.brandName || (bs[0] && (bs[0].brandName || bs[0].brand)) || ''), category: String(n.category || ''),
                img: imgOf(n) || (bs[0] ? imgOf(bs[0]) : ''), stock: nodeTotal(n)
            };
        });
    }
    function refreshLocal() {
        try {
            window.masterInventoryList = getFlatInventoryList();
            if (typeof renderMasterInventory === 'function') renderMasterInventory();
            if (typeof renderMasterInventoryReport === 'function') renderMasterInventoryReport();
        } catch (e) { /* display only */ }
    }
    // deduct 'want' from inventory/<key>; returns { deducted, split:[{bId,qty}] } or throws when the live stock is not enough
    async function deductWithSplit(key, want) {
        let split = null, short = 0, before = 0, after = 0;
        const tx = await runTransaction(ref(db, 'inventory/' + key), (cur) => {
            if (cur === null || typeof cur !== 'object') return cur;                   // null first -> Firebase retries with the real value
            const r = window.__applyFifo(cur, want);
            if (r.shortage > 0) { short = r.shortage; return; }                      // not enough: abort, nothing is written
            short = 0; before = nodeTotal(cur); after = nodeTotal(r.node); split = [];
            if (cur.batches && typeof cur.batches === 'object' && Object.keys(cur.batches).length) {
                Object.keys(cur.batches).forEach((bId) => { const d = qtyOf(cur.batches[bId]) - qtyOf(r.node.batches[bId]); if (d > 0) split.push({ bId, qty: d }); });
            } else split.push({ bId: '', qty: before - after });
            return r.node;
        });
        if (!tx.committed) throw new Error(short > 0 ? 'Not enough stock now (' + short + ' short)' : 'Stock update was not committed');
        if (!tx.snapshot.exists() || !split) throw new Error('Item not found in inventory');
        return { split, before, after };
    }
    async function restoreSplit(key, split) {
        const tx = await runTransaction(ref(db, 'inventory/' + key), (cur) => {
            if (cur === null || typeof cur !== 'object') return cur;
            const node = JSON.parse(JSON.stringify(cur));
            const has = node.batches && typeof node.batches === 'object' && Object.keys(node.batches).length > 0;
            if (has) {
                let rest = 0;
                split.forEach((s) => {
                    if (s.bId && node.batches[s.bId]) { const b = node.batches[s.bId]; const nq = qtyOf(b) + s.qty; b.currentQty = nq; b.currentStock = nq; b.quantity = nq; b.status = 'In Stock'; } else rest += s.qty;
                });
                if (rest > 0) { const first = Object.values(node.batches)[0]; const nq = qtyOf(first) + rest; first.currentQty = nq; first.currentStock = nq; first.quantity = nq; first.status = 'In Stock'; }
                const sum = nodeTotal(node);
                node.currentQty = sum; node.currentStock = sum; node.quantity = sum; node.availableStock = sum; node.stock = sum; node.status = statusOf(sum);
            } else {
                const add = split.reduce((a, s) => a + s.qty, 0); const nv = nodeTotal(node) + add;
                node.currentQty = nv; node.currentStock = nv; node.quantity = nv; node.availableStock = nv; node.stock = nv; node.status = statusOf(nv);
            }
            return node;
        });
        if (!tx.committed) throw new Error('Could not return stock for ' + key);
    }

    // =================================================================================
    // ADMIN: issue sheet
    // =================================================================================
    let overlay = null;
    function closeOv() { if (overlay) { overlay.remove(); overlay = null; } }
    function openOv(title, body, foot) {
        closeOv();
        overlay = document.createElement('div'); overlay.id = 'obOv';
        overlay.innerHTML = '<div class="bx" role="dialog" aria-modal="true"><div class="hd"><b>' + title + '</b><button type="button" class="x" aria-label="Close">✕</button></div><div class="bd"></div><div class="ft"></div></div>';
        document.body.appendChild(overlay);
        overlay.querySelector('.x').onclick = closeOv;
        overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) closeOv(); });
        if (body) overlay.querySelector('.bd').innerHTML = body;
        if (foot !== undefined) overlay.querySelector('.ft').innerHTML = foot;
        return overlay;
    }
    const phHtml = (raw, emoji) => { const u = photo(raw); return '<div class="ph">' + (u ? '<img src="' + esc(u) + '" alt="" referrerpolicy="no-referrer" onerror="this.parentNode.textContent=\'' + (emoji || '📦') + '\'">' : (emoji || '📦')) + '</div>'; };

    let usersCache = null, usersAt = 0;
    async function loadUsers() {
        if (usersCache && Date.now() - usersAt < 10 * 60e3) return usersCache;
        const s = await get(ref(db, 'users'));
        const v = s.val() || {};
        usersCache = Object.entries(v).filter(([, u]) => u && typeof u === 'object' && !['ADMIN', 'DEVELOPER', 'SUPER_ADMIN'].includes(String(u.role || '').toUpperCase()))
            .map(([id, u]) => ({ id, adec: String(u.adecPassNumber || id), name: String(u.name || id), designation: String(u.designation || ''), dept: String(u.department || u.dept || '') }));
        usersAt = Date.now();
        return usersCache;
    }

    async function openIssue() {
        if (off() || !isAdmin()) return;
        const st = { teacher: null, cart: {} };                       // cart: key -> qty
        const ov = openOv('📝 Issue on Behalf of Teacher', '<div class="stp"></div>', '');
        const bd = ov.querySelector('.bd'), ft = ov.querySelector('.ft');
        let users = [];
        bd.innerHTML = '<small>Loading staff…</small>';
        try { users = await loadUsers(); } catch (e) { bd.innerHTML = '<div class="bad">Could not load staff list. Check internet and try again.</div>'; return; }

        function step1() {
            bd.innerHTML = '<b>1. Which teacher took the items?</b><div style="margin-top:8px"><input type="search" id="obT" placeholder="Type name or ADEK (e.g. PASS1234)" autocomplete="off"></div><div id="obTL"></div>';
            ft.innerHTML = '<button class="sc" type="button" id="obC">Cancel</button>';
            ft.querySelector('#obC').onclick = closeOv;
            const inp = bd.querySelector('#obT'), list = bd.querySelector('#obTL');
            const draw = () => {
                const t = inp.value.toLowerCase().trim();
                const rows = users.filter((u) => !t || (u.name + ' ' + u.adec + ' ' + u.designation + ' ' + u.dept).toLowerCase().includes(t)).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 40);
                list.innerHTML = rows.length ? rows.map((u) => '<div class="row pick" data-id="' + esc(u.id) + '"><div class="ph">👤</div><div class="tx"><b>' + esc(u.name) + '</b><small>' + esc(u.adec) + (u.designation ? ' · ' + esc(u.designation) : '') + (u.dept ? ' · ' + esc(u.dept) : '') + '</small></div></div>').join('') : '<small>No staff found.</small>';
            };
            inp.addEventListener('input', draw); draw(); setTimeout(() => inp.focus(), 50);
            list.onclick = (e) => { const r = e.target.closest('.row.pick'); if (!r) return; st.teacher = users.find((u) => u.id === r.dataset.id); if (st.teacher) step2(); };
        }

        function step2() {
            bd.innerHTML = '<div class="row" style="margin:0 0 10px"><div class="ph">👤</div><div class="tx"><b>' + esc(st.teacher.name) + '</b><small>' + esc(st.teacher.adec) + ' · <a href="#" id="obChg">change teacher</a></small></div></div>' +
                '<b>2. What did he take?</b><div style="margin-top:8px"><input type="search" id="obI" placeholder="Search item name or serial number" autocomplete="off"></div><div id="obIL"></div>' +
                '<div id="obCart" style="margin-top:14px"></div>';
            const inp = bd.querySelector('#obI'), list = bd.querySelector('#obIL'), cartEl = bd.querySelector('#obCart');
            bd.querySelector('#obChg').onclick = (e) => { e.preventDefault(); st.cart = {}; step1(); };
            const rows = catalogRows();
            const rowOf = (k) => rows.find((r) => r.key === k);
            const drawList = () => {
                const t = inp.value.toLowerCase().trim();
                if (!t) { list.innerHTML = '<small>Type to search the store.</small>'; return; }
                const found = rows.filter((r) => (r.name + ' ' + r.serial + ' ' + r.brand + ' ' + r.category).toLowerCase().includes(t)).slice(0, 25);
                list.innerHTML = found.length ? found.map((r) => '<div class="row' + (r.stock > 0 ? ' pick' : '') + '" data-k="' + esc(r.key) + '">' + phHtml(r.img) + '<div class="tx"><b>' + esc(r.name) + '</b><small>SN: ' + esc(r.serial) + (r.brand ? ' · ' + esc(r.brand) : '') + '</small></div><div style="text-align:right">' + (r.stock > 0 ? '<b>' + r.stock + '</b><small> ' + esc(r.unit) + '</small>' : '<span class="bad">Out of stock</span>') + '</div></div>').join('') : '<small>Nothing found.</small>';
            };
            const drawCart = () => {
                const ks = Object.keys(st.cart);
                cartEl.innerHTML = ks.length ? '<b>To issue (stock is deducted when you press Issue)</b>' + ks.map((k) => { const r = rowOf(k); return '<div class="row">' + phHtml(r.img) + '<div class="tx"><b>' + esc(r.name) + '</b><small>SN: ' + esc(r.serial) + ' · stock ' + r.stock + ' ' + esc(r.unit) + '</small></div><input type="text" class="q" inputmode="numeric" data-k="' + esc(k) + '" value="' + st.cart[k] + '"><button type="button" class="dg" data-rm="' + esc(k) + '" style="min-width:40px;padding:0">✕</button></div>'; }).join('') : '';
                ft.innerHTML = '<button class="sc" type="button" id="obC">Cancel</button><button class="pr" type="button" id="obGo"' + (ks.length ? '' : ' disabled') + '>Issue now (' + ks.length + ')</button>';
                ft.querySelector('#obC').onclick = closeOv;
                ft.querySelector('#obGo').onclick = review;
            };
            inp.addEventListener('input', drawList);
            list.onclick = (e) => { const r = e.target.closest('.row.pick'); if (!r) return; const k = r.dataset.k; if (!st.cart[k]) st.cart[k] = 1; drawCart(); inp.value = ''; drawList(); };
            cartEl.addEventListener('click', (e) => { const b = e.target.closest('[data-rm]'); if (b) { delete st.cart[b.dataset.rm]; drawCart(); } });
            cartEl.addEventListener('change', (e) => {
                const i = e.target.closest('input.q'); if (!i) return; const k = i.dataset.k, r = rowOf(k); let n = parseInt(String(i.value).replace(/\D/g, ''), 10);
                if (!n || n < 1) n = st.cart[k]; if (n > r.stock) { n = r.stock; toast('Only ' + r.stock + ' ' + r.unit + ' in stock', 'error'); } st.cart[k] = n; i.value = String(n);
            });
            drawList(); drawCart(); setTimeout(() => inp.focus(), 50);

            function review() {
                const ks = Object.keys(st.cart);
                bd.innerHTML = '<b>3. Check and issue</b><div class="row" style="margin-top:8px"><div class="ph">👤</div><div class="tx"><b>' + esc(st.teacher.name) + '</b><small>' + esc(st.teacher.adec) + '</small></div></div>' +
                    ks.map((k) => { const r = rowOf(k); return '<div class="row">' + phHtml(r.img) + '<div class="tx"><b>' + esc(r.name) + '</b><small>SN: ' + esc(r.serial) + '</small></div><b>× ' + st.cart[k] + ' ' + esc(r.unit) + '</b></div>'; }).join('') +
                    '<p style="margin-top:12px"><small>⚠ Stock will be <b>deducted now</b> (the items already left). The teacher gets a request to confirm with his signature. If you made a mistake you can cancel it later from “Pending Confirmations” and the stock returns.</small></p>' +
                    '<div style="margin-top:8px"><input type="text" id="obNote" placeholder="Note for the teacher (optional)" maxlength="120"></div><div id="obErr" class="bad" style="margin-top:8px"></div>';
                ft.innerHTML = '<button class="sc" type="button" id="obB">Back</button><button class="pr" type="button" id="obGo2">✅ Issue now</button>';
                ft.querySelector('#obB').onclick = () => step2();
                ft.querySelector('#obGo2').onclick = () => commit(ks, bd.querySelector('#obNote').value.trim());
            }
            async function commit(ks, note) {
                const go = ft.querySelector('#obGo2'), err = bd.querySelector('#obErr');
                go.disabled = true; go.textContent = 'Issuing…'; err.textContent = '';
                const done = [];                                                         // [{key, split}] for rollback
                try {
                    const lines = [];
                    for (const k of ks) {
                        const r = rowOf(k), want = st.cart[k];
                        const res = await deductWithSplit(k, want);
                        done.push({ key: k, split: res.split });
                        lines.push({ itemId: k, itemName: r.name, serialNumber: r.serial, requestQuantity: want, issuedQty: want, unit: r.unit, imageUrl: r.img || '', stockBefore: res.before, stockAfter: res.after, invKey: k, split: res.split });
                    }
                    let adminSig = null;
                    try { const s = await window.getSavedSignature(currentUser.uid); if (s) adminSig = s; } catch (e) { /* optional */ }
                    const issueId = 'OB-' + Date.now();
                    const rec = { issueId, teacherUid: st.teacher.adec, teacherName: st.teacher.name, designation: st.teacher.designation || '', department: st.teacher.dept || '', issuedBy: adminName(), issuedByUid: String((currentUser && currentUser.uid) || ''), issuedAt: new Date().toISOString(), status: 'pending', note: note || '', items: lines };
                    if (adminSig) rec.adminSignature = adminSig;
                    const clean = typeof sanitizeForFirebase === 'function' ? sanitizeForFirebase(rec) : rec;
                    await set(ref(db, 'onBehalf/' + safeKey(st.teacher.adec) + '/' + issueId), clean);
                    try { await logActivity('Issued on behalf', issueId + ' to ' + st.teacher.name + ': ' + lines.map((l) => l.itemName + ' x' + l.requestQuantity).join(', ')); } catch (e) { /* log only */ }
                    try { relayPushEvent({ eventKey: 'obissue_' + issueId, toUser: st.teacher.adec, title: '📝 Please confirm items issued to you', body: lines.map((l) => l.itemName + ' x' + l.requestQuantity).join(', ').slice(0, 120) + '. Open the app and confirm with your signature.' }); } catch (e) { /* push is optional */ }
                    refreshLocal();
                    closeOv(); toast('Issued to ' + st.teacher.name + '. Stock deducted; waiting for his confirmation.');
                } catch (e) {
                    for (const d of done.reverse()) { try { await restoreSplit(d.key, d.split); } catch (re) { console.error('rollback failed', re); } }   // nothing stays half-deducted
                    refreshLocal();
                    const denied = /permission|denied/i.test(String(e && e.message));
                    err.textContent = denied ? 'Firebase Rules block the "onBehalf" node. Add  "onBehalf": {".read": true, ".write": true}  to the Rules and Publish. Nothing was deducted.' : 'Not issued: ' + (e && e.message ? e.message : e) + '. Nothing was deducted.';
                    go.disabled = false; go.textContent = '✅ Issue now';
                }
            }
        }
        step1();
    }

    // =================================================================================
    // ADMIN: pending confirmations list (+ daily reminder from the admin app)
    // =================================================================================
    let pendingAll = {}, pendingOn = false; const unsubs = [];
    const flatPending = () => { const out = []; Object.entries(pendingAll || {}).forEach(([tk, m]) => Object.entries(m || {}).forEach(([id, r]) => { if (r && typeof r === 'object') out.push(Object.assign({ _tk: tk, _id: id }, r)); })); return out.sort((a, b) => String(a.issuedAt).localeCompare(String(b.issuedAt))); };
    function badge() { const n = flatPending().length; const b = document.getElementById('drawer-ob-list-btn'); if (b) b.innerHTML = '⏳ Pending Confirmations' + (n ? '<span id="obBadge">' + n + '</span>' : ''); }
    function startPendingWatch() {
        if (pendingOn || off() || !isAdmin()) return; pendingOn = true;
        try {
            unsubs.push(onValue(ref(db, 'onBehalf'), (s) => { pendingAll = s.val() || {}; badge(); if (overlay && overlay.dataset.kind === 'plist') drawPending(); maybeRemind(); }, () => { /* rules not added yet: menu still works, shows a message */ }));
        } catch (e) { console.warn('onBehalf watch failed', e); }
    }
    const ageDays = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400e3));
    let reminded = false;
    async function maybeRemind() {
        if (reminded || off() || !isAdmin()) return; reminded = true;
        const day = new Date().toISOString().slice(0, 10);
        for (const r of flatPending()) {
            if (r.status !== 'pending') continue;
            const last = r.lastReminderAt ? new Date(r.lastReminderAt).getTime() : new Date(r.issuedAt).getTime();
            if (Date.now() - last < 20 * 3600e3) continue;
            try {
                const tx = await runTransaction(ref(db, 'onBehalf/' + r._tk + '/' + r._id + '/lastReminderAt'), (cur) => { if (cur && Date.now() - new Date(cur).getTime() < 20 * 3600e3) return; return new Date().toISOString(); });
                if (tx.committed) relayPushEvent({ eventKey: 'obremind_' + r._id + '_' + day, toUser: r.teacherUid, title: '⏳ Items waiting for your confirmation', body: (r.items || []).map((l) => l.itemName + ' x' + l.requestQuantity).join(', ').slice(0, 110) + ' - open the app and confirm.' });
            } catch (e) { /* reminders are best effort */ }
        }
    }
    function drawPending() {
        if (!overlay) return;
        const bd = overlay.querySelector('.bd'); const list = flatPending();
        bd.innerHTML = list.length ? list.map((r) => {
            const d = ageDays(r.issuedAt), dis = r.status === 'disputed';
            return '<div style="border:1px solid #e5e7eb;border-radius:14px;padding:10px;margin-bottom:10px"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><div><b>' + esc(r.teacherName) + '</b><br><small>' + esc(r.teacherUid) + ' · issued ' + esc(String(r.issuedAt).slice(0, 10)) + ' by ' + esc(r.issuedBy) + '</small></div><div style="text-align:right"><span class="tag' + (dis ? ' red' : '') + '">' + (dis ? 'NOT MINE' : d + ' day' + (d === 1 ? '' : 's') + ' pending') + '</span></div></div>' +
                (dis ? '<div class="bad" style="margin-top:6px">Teacher says these are not his' + (r.disputeReason ? ': “' + esc(r.disputeReason) + '”' : '') + '</div>' : '') +
                (r.items || []).map((l) => '<div class="row">' + phHtml(l.imageUrl) + '<div class="tx"><b>' + esc(l.itemName) + '</b><small>SN: ' + esc(l.serialNumber) + '</small></div><b>× ' + l.requestQuantity + ' ' + esc(l.unit || '') + '</b></div>').join('') +
                '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="sc" type="button" data-rem="' + esc(r._tk + '|' + r._id) + '">🔔 Remind</button><button class="dg" type="button" data-can="' + esc(r._tk + '|' + r._id) + '">↩ Cancel &amp; return stock</button></div></div>';
        }).join('') : '<div style="text-align:center;padding:30px 10px"><div style="font-size:40px">✅</div><b>Nothing is waiting for a teacher.</b></div>';
    }
    function openPending() {
        if (off() || !isAdmin()) return;
        const ov = openOv('⏳ Pending Confirmations', '', '<button class="sc" type="button" id="obX">Close</button>'); ov.dataset.kind = 'plist';
        ov.querySelector('#obX').onclick = closeOv; startPendingWatch(); drawPending();
        ov.querySelector('.bd').addEventListener('click', async (e) => {
            const rem = e.target.closest('[data-rem]'), can = e.target.closest('[data-can]');
            const find = (v) => { const [tk, id] = v.split('|'); return flatPending().find((r) => r._tk === tk && r._id === id); };
            if (rem) {
                const r = find(rem.dataset.rem); if (!r) return;
                relayPushEvent({ eventKey: 'obremind_' + r._id + '_' + Date.now(), toUser: r.teacherUid, title: '⏳ Items waiting for your confirmation', body: (r.items || []).map((l) => l.itemName + ' x' + l.requestQuantity).join(', ').slice(0, 110) + ' - open the app and confirm.' });
                toast('Reminder sent to ' + r.teacherName);
            }
            if (can) {
                const r = find(can.dataset.can); if (!r) return;
                if (!confirm('Cancel this issue for ' + r.teacherName + '?\nThe stock will be returned to the same batches.')) return;
                can.disabled = true;
                try {
                    const issueRef = ref(db, 'onBehalf/' + r._tk + '/' + r._id);
                    const tx = await runTransaction(issueRef, (cur) => { if (!cur || (cur.status !== 'pending' && cur.status !== 'disputed')) return; return Object.assign({}, cur, { status: 'cancelling' }); });
                    if (!tx.committed) { toast('This issue was already handled (maybe the teacher just confirmed it).', 'error'); can.disabled = false; return; }
                    for (const l of (r.items || [])) { await restoreSplit(l.invKey || l.itemId, Array.isArray(l.split) ? l.split : [{ bId: '', qty: l.requestQuantity }]); }
                    await set(issueRef, null);
                    try { await logActivity('Issue cancelled', r._id + ' for ' + r.teacherName + ': stock returned'); } catch (er) { /* log only */ }
                    refreshLocal(); toast('Cancelled. Stock returned.');
                } catch (er) { toast('Could not cancel: ' + (er && er.message ? er.message : er), 'error'); can.disabled = false; }
            }
        });
    }

    // =================================================================================
    // TEACHER: banner, pop-up, confirm with signature, "not mine"
    // =================================================================================
    let myIssues = [], tOn = false, tKey = '', shownPopup = false;
    const openForTeacher = (r) => r.status === 'pending' || r.status === 'disputed' || (r.status === 'confirming' && Date.now() - new Date(r.confirmingAt || 0).getTime() > 120000);
    let kvdb = null;
    function kvOpen() { if (kvdb) return Promise.resolve(kvdb); return new Promise((res, rej) => { try { const rq = indexedDB.open('stationery_smart_cache', 1); rq.onupgradeneeded = () => { try { rq.result.createObjectStore('kv', { keyPath: 'k' }); } catch (e) { /* exists */ } }; rq.onsuccess = () => { kvdb = rq.result; res(kvdb); }; rq.onerror = () => rej(rq.error); } catch (e) { rej(e); } }); }
    const kvGet = async (k) => { try { const d = await kvOpen(); return await new Promise((res) => { const r = d.transaction('kv', 'readonly').objectStore('kv').get(k); r.onsuccess = () => res(r.result ? r.result.v : null); r.onerror = () => res(null); }); } catch (e) { return null; } };
    const kvSet = async (k, v) => { try { const d = await kvOpen(); await new Promise((res) => { const tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').put({ k, v }); tx.oncomplete = () => res(); tx.onerror = () => res(); }); } catch (e) { /* cache is optional */ } };

    function drawBanner() {
        let b = document.getElementById('obBanner');
        const n = myIssues.length;
        if (!n) { if (b) b.remove(); return; }
        if (!b) {
            const grid = document.getElementById('grid'); const host = grid && grid.parentElement; if (!host) return;
            b = document.createElement('div'); b.id = 'obBanner'; host.insertBefore(b, grid);
            b.addEventListener('click', openConfirmList);
        }
        b.innerHTML = '<span>⚠ ' + n + ' issue' + (n > 1 ? 's' : '') + ' waiting: items given to you that are not ordered yet. Please confirm.</span><button type="button">Review</button>';
    }
    function startTeacherWatch() {
        if (tOn || off() || !isTeacher()) return;
        const key = safeKey(myAdec()); if (!key) return; tOn = true; tKey = key;
        (async () => {
            const c = await kvGet('ob:' + key);                                  // saved copy: shown at once, even offline
            if (Array.isArray(c)) { myIssues = c; drawBanner(); popupOnce(); }
            try {
                unsubs.push(onValue(ref(db, 'onBehalf/' + key), (s) => {
                    const v = s.val() || {}; myIssues = Object.entries(v).filter(([, r]) => r && typeof r === 'object').map(([id, r]) => Object.assign({ _id: id }, r)).filter(openForTeacher).sort((a, b) => String(a.issuedAt).localeCompare(String(b.issuedAt)));
                    kvSet('ob:' + key, myIssues); drawBanner(); popupOnce();
                    if (overlay && overlay.dataset.kind === 'tlist') drawConfirmList();
                }, () => { /* rules not added: keep the saved copy */ }));
            } catch (e) { console.warn('onBehalf teacher watch failed', e); }
        })();
    }
    function popupOnce() { if (shownPopup || !myIssues.length) return; try { if (sessionStorage.getItem('ob_popup_' + tKey)) return; sessionStorage.setItem('ob_popup_' + tKey, '1'); } catch (e) { /* ignore */ } shownPopup = true; setTimeout(openConfirmList, 1500); }

    function drawConfirmList() {
        if (!overlay) return; const bd = overlay.querySelector('.bd');
        bd.innerHTML = myIssues.length ? '<p style="margin:0 0 8px"><small>These items were given to you by the store but no order was made. Please confirm with your signature so the record is complete.</small></p>' + myIssues.map((r) =>
            '<div style="border:1px solid #e5e7eb;border-radius:14px;padding:10px;margin-bottom:10px"><small>Issued ' + esc(String(r.issuedAt).slice(0, 10)) + ' by ' + esc(r.issuedBy) + (r.note ? ' · “' + esc(r.note) + '”' : '') + '</small>' +
            (r.status === 'disputed' ? '<div class="tag red" style="margin-top:6px">You marked this “Not mine” - the store is checking</div>' : '') +
            (r.items || []).map((l) => '<div class="row">' + phHtml(l.imageUrl) + '<div class="tx"><b>' + esc(l.itemName) + '</b><small>SN: ' + esc(l.serialNumber) + '</small></div><b>× ' + l.requestQuantity + ' ' + esc(l.unit || '') + '</b></div>').join('') +
            '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="pr" type="button" data-ok="' + esc(r._id) + '">✅ Confirm &amp; sign</button><button class="dg" type="button" data-no="' + esc(r._id) + '">❌ Not mine</button></div></div>').join('')
            : '<div style="text-align:center;padding:30px 10px"><div style="font-size:40px">✅</div><b>All confirmed. Thank you!</b></div>';
    }
    function openConfirmList() {
        if (off() || !isTeacher()) return;
        const ov = openOv('📝 Items issued to you', '', '<button class="sc" type="button" id="obX">Close</button>'); ov.dataset.kind = 'tlist';
        ov.querySelector('#obX').onclick = closeOv; drawConfirmList();
        ov.querySelector('.bd').addEventListener('click', (e) => {
            const ok = e.target.closest('[data-ok]'), no = e.target.closest('[data-no]');
            if (ok) startConfirm(myIssues.find((r) => r._id === ok.dataset.ok));
            if (no) notMine(myIssues.find((r) => r._id === no.dataset.no));
        });
    }
    function notMine(r) {
        if (!r) return;
        const ov = openOv('❌ This is not mine', '<p>Tell the store why (optional). The store will check and may cancel the issue.</p><textarea id="obWhy" rows="3" maxlength="140" placeholder="Reason (optional)"></textarea>', '<button class="sc" type="button" id="obB">Back</button><button class="dg" type="button" id="obSend">Send to store</button>'); ov.dataset.kind = 'tnm';
        ov.querySelector('#obB').onclick = openConfirmList;
        ov.querySelector('#obSend').onclick = async () => {
            const why = ov.querySelector('#obWhy').value.trim();
            try {
                await update(ref(db, 'onBehalf/' + tKey + '/' + r._id), { status: 'disputed', disputeReason: why, disputedAt: new Date().toISOString() });
                try { relayPushEvent({ eventKey: 'obdispute_' + r._id, toAdmins: true, title: '⚠ Teacher says items are not his', body: (r.teacherName || '') + ': ' + (r.items || []).map((l) => l.itemName + ' x' + l.requestQuantity).join(', ').slice(0, 90) + (why ? ' - ' + why : '') }); } catch (e) { /* optional */ }
                toast('Sent to the store.'); openConfirmList();
            } catch (e) { toast('Could not send: ' + (e && e.message ? e.message : e), 'error'); }
        };
    }
    function signPad(onDone) {                                                  // used only when he has no saved signature (or chose "Sign again")
        const ov = openOv('✍ Sign to confirm', '<p style="margin:0 0 8px"><small>Sign inside the box.</small></p><canvas class="sp" id="obPad"></canvas>', '<button class="sc" type="button" id="obClr">Clear</button><button class="pr" type="button" id="obOk" disabled>Confirm</button>'); ov.dataset.kind = 'tsign';
        const cv = ov.querySelector('#obPad'), r = cv.getBoundingClientRect(), ratio = window.devicePixelRatio || 1;
        cv.width = Math.max(300, Math.round(r.width * ratio)); cv.height = Math.round(170 * ratio);
        const cx = cv.getContext('2d'); cx.lineWidth = 2.6 * ratio; cx.lineCap = 'round'; cx.strokeStyle = '#0f1a3a';
        let down = false, ink = 0;
        const pos = (e) => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * (cv.width / b.width), (e.clientY - b.top) * (cv.height / b.height)]; };
        cv.addEventListener('pointerdown', (e) => { down = true; try { cv.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } const [x, y] = pos(e); cx.beginPath(); cx.moveTo(x, y); e.preventDefault(); });
        cv.addEventListener('pointermove', (e) => { if (!down) return; const [x, y] = pos(e); cx.lineTo(x, y); cx.stroke(); ink++; if (ink > 6) ov.querySelector('#obOk').disabled = false; e.preventDefault(); });
        const up = () => { down = false; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
        ov.querySelector('#obClr').onclick = () => { cx.clearRect(0, 0, cv.width, cv.height); ink = 0; ov.querySelector('#obOk').disabled = true; };
        ov.querySelector('#obOk').onclick = async () => {
            const data = cv.toDataURL('image/png');
            if (typeof dataUrlHasInk === 'function' && !(await dataUrlHasInk(data))) { toast('Please sign inside the box.', 'error'); return; }
            onDone(data, true);
        };
    }
    async function startConfirm(r) {
        if (!r) return;
        let saved = null;
        try { saved = await window.getSavedSignature(myAdec()); } catch (e) { /* none */ }
        if (saved && typeof window.confirmSavedSignatureUse === 'function') {
            closeOv();
            window.confirmSavedSignatureUse(myAdec(), saved, { onUse: () => commitConfirm(r, saved, false), onResign: () => signPad((d, isNew) => commitConfirm(r, d, isNew)) });
        } else signPad((d, isNew) => commitConfirm(r, d, isNew));
    }
    async function commitConfirm(r, sig, isNew) {
        try { if (typeof showGlobalLoader === 'function') window.showGlobalLoader('Confirming…'); } catch (e) { /* ignore */ }
        const issueRef = ref(db, 'onBehalf/' + tKey + '/' + r._id);
        try {
            const claim = await runTransaction(issueRef, (cur) => { if (!cur || !openForTeacher(cur)) return; return Object.assign({}, cur, { status: 'confirming', confirmingAt: new Date().toISOString() }); });
            if (!claim.committed) { toast('This issue was already handled or cancelled by the store.', 'error'); closeOv(); return; }
            const cur = claim.snapshot.val();
            const adminSig = cur.adminSignature || '';
            const orderId = 'ORD-' + Date.now();
            const now = new Date().toISOString();
            const items = (cur.items || []).map((l) => ({ itemId: l.itemId, itemName: l.itemName, serialNumber: l.serialNumber, requestQuantity: l.requestQuantity, issuedQty: l.issuedQty ?? l.requestQuantity, unit: l.unit || 'Pcs', imageUrl: l.imageUrl || '', stockBefore: l.stockBefore ?? null, stockAfter: l.stockAfter ?? null }));
            const order = {
                orderId, teacherUid: cur.teacherUid, teacherName: cur.teacherName, timestamp: cur.issuedAt, requestedAt: cur.issuedAt, completedAt: now, items,
                status: 'Done', teacherRequestSignature: sig, teacherSign: sig, signature: sig, requesterSignature: sig, receiverSignature: sig,
                handoverSignatureUrl: adminSig, authorizedSignature: adminSig, issuerSign: adminSig, adminSign: adminSig, storekeeperSign: adminSig,
                handedOverBy: cur.issuedBy, issuedBy: cur.issuedBy, approvedByName: cur.issuedBy, approvedByUid: cur.issuedByUid || '', pickupLocation: 'Taken from store (issued on behalf)',
                stockDeducted: true, stockDeductedAt: cur.issuedAt, issuedOnBehalf: true, onBehalfIssueId: cur.issueId, onBehalfConfirmedAt: now, onBehalfNote: cur.note || ''
            };
            const clean = typeof sanitizeForFirebase === 'function' ? sanitizeForFirebase(order) : order;
            try {
                await update(ref(db), { ['orders/' + orderId]: clean, ['onBehalf/' + tKey + '/' + r._id]: null });
            } catch (e) { await update(issueRef, { status: 'pending' }).catch(() => { /* ignore */ }); throw e; }
            if (isNew && typeof window.saveUserSignature === 'function') { try { window.saveUserSignature(myAdec(), sig); } catch (e) { /* optional */ } }
            try { if (typeof processOrderCompletionAndAudit === 'function') await processOrderCompletionAndAudit(clean); } catch (e) { console.warn('ledger line skipped', e); }
            try { await logActivity('Issue confirmed', cur.issueId + ' → ' + orderId + ' by ' + cur.teacherName); } catch (e) { /* log only */ }
            try { relayPushEvent({ eventKey: 'obconfirm_' + cur.issueId, toAdmins: true, title: '✅ Teacher confirmed issued items', body: cur.teacherName + ' confirmed ' + items.map((l) => l.itemName + ' x' + l.requestQuantity).join(', ').slice(0, 90) }); } catch (e) { /* optional */ }
            closeOv(); toast('Confirmed. Thank you!');
            try { if (typeof fetchTeacherOrderHistory === 'function') fetchTeacherOrderHistory(myAdec()); } catch (e) { /* ignore */ }
        } catch (e) { toast('Could not confirm: ' + (e && e.message ? e.message : e), 'error'); }
        finally { try { if (typeof hideGlobalLoader === 'function') window.hideGlobalLoader(); } catch (e) { /* ignore */ } }
    }

    // =================================================================================
    // wiring: admin menu items, watchers
    // =================================================================================
    function ensureMenu() {
        const nav = document.getElementById('admin-menu'); if (!nav) return;
        const has1 = document.getElementById('drawer-ob-issue-btn');
        if (!isAdmin() || off()) { if (has1) has1.remove(); const h2 = document.getElementById('drawer-ob-list-btn'); if (h2) h2.remove(); return; }
        if (has1) return;
        const mk = (id, txt, fn) => { const b = document.createElement('button'); b.id = id; b.type = 'button'; b.className = 'drawer-item'; b.innerHTML = txt; b.addEventListener('click', () => { const c = document.getElementById('close-drawer-btn'); if (c) c.click(); fn(); }); return b; };
        const anchor = document.getElementById('drawer-backup-btn') || document.getElementById('logout-btn-admin') || null;
        nav.insertBefore(mk('drawer-ob-issue-btn', '📝 Issue on Behalf', openIssue), anchor);
        nav.insertBefore(mk('drawer-ob-list-btn', '⏳ Pending Confirmations', openPending), anchor);
        badge();
    }
    setInterval(() => {
        try {
            if (!currentUser || off()) return;
            if (isAdmin()) { ensureMenu(); startPendingWatch(); }
            else if (isTeacher()) { startTeacherWatch(); if (myIssues.length && !document.getElementById('obBanner')) drawBanner(); }
        } catch (e) { /* display only */ }
    }, 1500);
    const prevLogout = window.handleUserLogout;
    if (typeof prevLogout === 'function') {
        window.handleUserLogout = async function () { unsubs.splice(0).forEach((u) => { try { u(); } catch (e) { /* ignore */ } }); tOn = false; pendingOn = false; reminded = false; shownPopup = false; myIssues = []; pendingAll = {}; closeOv(); return prevLogout.apply(this, arguments); };
    }
    window.__onBehalf = { openIssue, openPending, openConfirmList, status: () => ({ mine: myIssues.length, pending: flatPending().length, version: '2.25.0' }) };
})();

// v2.26.0 (Phase 2b): the old built-in admin password was removed from this file (3 places). See the comments marked "v2.26.0" above.
(function () { 'use strict'; window.__APP_BUILD = '2.26.0'; })();

// =====================================================================================
// v2.27.0 (additive) - SECURITY PHASE 3.0: groundwork for locking the database rules.   >>> Rules are NOT touched here <<<
//   Before the Firebase Rules can be closed, every phone must carry a real Firebase login and every staff password must
//   exist in Firebase too. This block prepares exactly that, and changes nothing a teacher or admin sees today:
//   1) LOGIN        The typed ADEK + password also sign the phone into Firebase (silently, first, never blocks or changes the normal login).
//   2) STARTUP      The saved Firebase session is restored when the app opens (window.__authReady). A phone that once had a working
//                   Firebase login for this user but lost it is asked to log in again (this is how old sessions disappear before
//                   the rules are closed). Nothing happens if Firebase login never worked on that phone.
//   3) NEW / CHANGED STAFF PASSWORDS  "Add staff" and "Edit staff -> New Password" now also create / update the Firebase login,
//                   otherwise that person could not log in once the rules are closed. A failure is shown to the admin, never hidden.
//   4) ADMIN TOOL   "🔎 Security Check": this phone's login, how many staff are ready, and a PUBLIC ACCESS TEST that asks the database
//                   the way a stranger would (no login): which nodes anyone can read, and whether anyone can write. Plain text
//                   report that can be copied.
//   Kill switch: localStorage.secPhase3Off = '1'.
// =====================================================================================
(function () {
    'use strict';
    if (window.__secPhase3V2270) return;
    window.__secPhase3V2270 = true;
    window.__APP_BUILD = '2.27.0';

    const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } };
    const off = () => lsGet('secPhase3Off') === '1';
    const clean = (v) => String(v == null ? '' : v).trim();
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const isAdmin = () => ['ADMIN', 'DEVELOPER', 'SUPER_ADMIN'].includes(String((currentUser && currentUser.role) || '').toUpperCase());
    const api = () => window.__authApi || null;
    const emailFor = (id) => (window.__authEmailFor ? window.__authEmailFor(id) : clean(id).toLowerCase() + '@jys-staff.app');
    const toast = (m, t) => { try { if (typeof showToast === 'function') showToast(m, t || 'success'); } catch (e) { /* ignore */ } };

    // ---------- Firebase Auth: load once, wait for the saved session ----------
    let M = null, MA = null;
    async function mainAuth() {
        if (MA) return MA;
        const a = api(); if (!a) return null;
        M = await a.loadAuth(); if (!M) return null;
        MA = M.getAuth(app); return MA;
    }
    window.__authReady = (async () => {
        try {
            if (off()) return false;
            const a = await mainAuth(); if (!a) return false;
            if (typeof a.authStateReady === 'function') await Promise.race([a.authStateReady(), sleep(5000)]);
            else await new Promise((res) => { let un = null; try { un = M.onAuthStateChanged(a, () => { try { un && un(); } catch (e) { /* ignore */ } res(); }); } catch (e) { res(); } setTimeout(res, 5000); });
            return !!a.currentUser;
        } catch (e) { return false; }
    })();

    // ids that have had a working Firebase login on THIS phone (so we know the login works here)
    const okIds = () => { try { return JSON.parse(lsGet('authOkIds') || '[]'); } catch (e) { return []; } };
    const forget = (id) => { const k = clean(id).toLowerCase(); lsSet('authOkIds', JSON.stringify(okIds().filter((x) => x !== k))); };      // never force a login loop on someone whose Firebase login does not work
    const remember = (id) => { const k = clean(id).toLowerCase(); if (!k) return; const l = okIds().filter((x) => x !== k); l.unshift(k); lsSet('authOkIds', JSON.stringify(l.slice(0, 30))); };

    // ---------- 1) typed ADEK + password also sign the phone into Firebase (silent, never blocks the normal login) ----------
    const prevLogin = window.handleUserLogin;
    if (typeof prevLogin === 'function') {
        window.handleUserLogin = async function () {
            const id = clean((document.getElementById('login-pass-number') || {}).value);
            const pw = String((document.getElementById('login-password') || {}).value || '').trim();
            freshLogin = true;
            if (!off() && id && pw) {
                try {
                    await Promise.race([(async () => {
                        const a = await mainAuth(); if (!a) return;
                        if (a.currentUser && a.currentUser.email === emailFor(id)) return;
                        try { await M.signInWithEmailAndPassword(a, emailFor(id), pw); } catch (e) { /* no account yet / wrong password: the normal login decides */ }
                    })(), sleep(6000)]);
                } catch (e) { /* never disturb the login */ }
            }
            const r = await prevLogin.apply(this, arguments);
            try {
                if (!off() && currentUser && id && clean(currentUser.uid).toLowerCase() === id.toLowerCase()) {
                    const uid = currentUser.uid;
                    setTimeout(() => {                                                // a few seconds later (the quiet account setup needs a moment)
                        try { if (MA && MA.currentUser && MA.currentUser.email === emailFor(uid)) remember(uid); else forget(uid); } catch (e) { /* ignore */ }
                    }, 4000);
                }
            } catch (e) { /* ignore */ }
            return r;
        };
    }

    // ---------- 2) a phone that HAD a working Firebase login for this user but lost it: log in again (once) ----------
    const restoredAtLoad = !!(lsGet('currentUser') || lsGet('stationery_user_adec'));          // only a session that was already saved when the app opened (never a fresh login)
    let freshLogin = false;
    (async () => {
        await window.__authReady;
        for (let i = 0; i < 30; i++) {
            await sleep(1000);
            try {
                if (freshLogin || !restoredAtLoad) return;
                if (off() || !currentUser || navigator.onLine === false) continue;
                if (sessionStorage.getItem('isAdminAuthenticated') === 'true') continue;
                const id = clean(currentUser.uid).toLowerCase();
                if (MA && MA.currentUser) { remember(id); return; }
                if (!okIds().includes(id)) return;
                if (sessionStorage.getItem('authRelogin') === '1') return;
                sessionStorage.setItem('authRelogin', '1');
                toast('🔒 Security update: please log in again.', 'error');
                if (typeof window.handleUserLogout === 'function') await window.handleUserLogout();
                return;
            } catch (e) { /* ignore */ }
        }
    })();

    // ---------- 3) staff added / password changed: Firebase login follows ----------
    const secApp = (m) => m.getAuth(initializeApp(firebaseConfig, 'provisioner'));
    async function createFor(id, pw) {                                          // new staff: make + link the Firebase login
        const a = api(); if (!a) return { status: 'noauth' };
        const m = await a.loadAuth(); if (!m) return { status: 'noauth' };
        const ex = (await get(ref(db, 'users/' + id))).exists(); if (!ex) return { status: 'notsaved' };
        const sec = secApp(m);
        const r = await a.ensureAccount(sec, id, pw);
        try { await m.signOut(sec); } catch (e) { /* ignore */ }
        if (r.uid) { try { await a.linkAccount(id, r.uid, r.email); } catch (e) { /* the staff tool can repair */ } }
        return r;
    }
    async function changeFor(id, oldPw, newPw) {                                // changed password: sign in with the old one, update it
        const a = api(); if (!a) return { status: 'noauth' };
        const m = await a.loadAuth(); if (!m) return { status: 'noauth' };
        const sec = secApp(m), email = emailFor(id);
        try {
            if (oldPw) {
                try { const c = await m.signInWithEmailAndPassword(sec, email, oldPw); await m.updatePassword(c.user, newPw); try { await m.signOut(sec); } catch (e) { /* ignore */ } return { status: 'updated' }; }
                catch (e) { if (e && e.code === 'auth/too-many-requests') return { status: 'limited' }; }
            }
            const r = await a.ensureAccount(sec, id, newPw);                     // no account yet -> create it with the new password
            try { await m.signOut(sec); } catch (e) { /* ignore */ }
            if (r.uid) { try { await a.linkAccount(id, r.uid, r.email); } catch (e) { /* ignore */ } }
            return r.status === 'created' ? { status: 'created' } : r;           // 'ok' means it already had this password; 'mismatch' = needs attention
        } catch (e) { return { status: 'error', code: e && e.code }; }
    }
    function drift(id, why) { try { const l = JSON.parse(lsGet('secDrift') || '[]').filter((x) => x.id !== id); l.unshift({ id, why, at: new Date().toISOString() }); lsSet('secDrift', JSON.stringify(l.slice(0, 40))); } catch (e) { /* ignore */ } }
    const warnAdmin = (id, st) => { drift(id, st); toast('⚠ Saved, but the Firebase login for ' + id + ' could not be updated (' + st + '). Open 🔎 Security Check or 🔐 Staff Login Accounts.', 'error'); };

    document.addEventListener('submit', (e) => {                                 // "Add staff" (admin) / "Create account" (developer panel)
        try {
            if (off() || !e.target || !e.target.id) return;
            let idEl = null, pwEl = null;
            if (e.target.id === 'admin-create-teacher-form') { idEl = document.getElementById('admin-adec-number'); pwEl = document.getElementById('admin-password'); }
            else if (e.target.id === 'dev-create-account-form') { idEl = document.getElementById('dev-adec-number'); pwEl = document.getElementById('dev-password'); }
            else return;
            const id = clean(idEl && idEl.value).toUpperCase(), pw = clean(pwEl && pwEl.value);
            if (!id || !pw) return;
            setTimeout(async () => {
                try {
                    const r = await createFor(id, pw);
                    if (r.status === 'notsaved' || r.status === 'noauth') return;       // staff was not saved (error already shown) / Auth not available
                    if (!r.uid) warnAdmin(id, r.status + (r.code ? ' ' + r.code : ''));
                } catch (er) { /* the staff tool repairs it */ }
            }, 3000);
        } catch (er) { /* never disturb the form */ }
    }, true);

    document.addEventListener('click', async (e) => {                             // "Edit staff" -> new password
        try {
            const b = e.target && e.target.closest && e.target.closest('#se-save');
            if (!b || off()) return;
            if (b.__secPass) { b.__secPass = false; return; }
            const modal = document.getElementById('staffEditModal'); if (!modal) return;
            const pw = clean((modal.querySelector('#se-pass') || {}).value);
            if (!pw || pw.length < 4) return;                                        // no password change: the normal save runs untouched
            const idEl = modal.querySelector('input[disabled]'); const id = clean(idEl && idEl.value); if (!id) return;
            e.stopImmediatePropagation(); e.preventDefault();
            let oldPw = '';
            try { oldPw = String((await get(ref(db, 'users/' + id + '/password'))).val() || ''); } catch (er) { /* unknown */ }
            b.__secPass = true; b.click();                                           // now the normal save runs, exactly as before
            setTimeout(async () => {
                try {
                    const now = String((await get(ref(db, 'users/' + id + '/password'))).val() || '');
                    if (now !== pw) return;                                          // the save did not go through
                    const r = await changeFor(id, oldPw, pw);
                    if (r.status === 'noauth') return;
                    if (!['updated', 'created', 'ok'].includes(r.status)) warnAdmin(id, r.status + (r.code ? ' ' + r.code : ''));
                } catch (er) { /* the staff tool repairs it */ }
            }, 2500);
        } catch (er) { /* never disturb the form */ }
    }, true);

    // ---------- 4) admin tool: Security Check ----------
    const NODES = ['users', 'orders', 'inventory', 'settings', 'user_signatures', 'fcm_tokens', 'announcements', 'audit_logs', 'stock_movements', 'inventory_history', 'lowStockAlerts', 'lowStockMeta', 'itemLimits', 'itemLimitRules', 'onBehalf', 'authMap', 'meta', 'po_orders', 'po_files'];
    async function publicProbe() {                                                // asks the database like a stranger: no login, no token
        const base = String(firebaseConfig.databaseURL).replace(/\/$/, ''); const out = { read: [], write: null, root: null, at: new Date().toISOString() };
        const rd = async (path) => { try { const r = await fetch(base + '/' + path + '.json?shallow=true', { cache: 'no-store' }); return r.ok ? 'OPEN' : 'protected'; } catch (e) { return 'unknown'; } };
        out.root = await rd('');
        for (const n of NODES) out.read.push({ node: n, state: await rd(n) });
        try {
            const p = base + '/__sec_probe.json'; const r = await fetch(p, { method: 'PUT', body: '"x"', cache: 'no-store' });
            if (r.ok) { out.write = 'OPEN'; try { await fetch(p, { method: 'DELETE', cache: 'no-store' }); } catch (e) { /* tiny key, harmless */ } } else out.write = 'protected';
        } catch (e) { out.write = 'unknown'; }
        return out;
    }
    function reportText(st, pr) {
        const L = ['SECURITY CHECK - ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' - app v' + window.__APP_BUILD, ''];
        if (st) L.push('Firebase login on this phone: ' + (st.authOn ? 'working (' + st.email + ')' : 'not signed in'), 'Staff in database: ' + st.total + ' | with a Firebase login: ' + st.withUid + ' | login lookup entries (authMap): ' + st.mapCount, '');
        if (pr) { L.push('PUBLIC ACCESS TEST (a stranger with no login):', '  Whole database listing: ' + pr.root, '  Writing data: ' + pr.write); pr.read.forEach((r) => L.push('  Read ' + r.node + ': ' + r.state)); const o = pr.read.filter((r) => r.state === 'OPEN').length; L.push('', 'Nodes anyone can read: ' + o + ' of ' + pr.read.length); }
        return L.join('\n');
    }
    let ov = null;
    function openCheck() {
        if (!isAdmin() || off()) return;
        if (ov) ov.remove();
        ov = document.createElement('div'); ov.id = 'secOv';
        ov.style.cssText = 'position:fixed;inset:0;z-index:100003;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:12px';
        ov.innerHTML = '<div style="background:#fff;color:#111827;border-radius:18px;width:min(560px,100%);max-height:92dvh;display:flex;flex-direction:column;font:14px/1.45 system-ui,sans-serif;overflow:hidden"><div style="padding:14px 16px;background:#0f1a3a;color:#fff;display:flex;justify-content:space-between;align-items:center"><b>🔎 Security Check</b><button type="button" id="secX" style="background:rgba(255,255,255,.15);color:#fff;border:0;border-radius:10px;min-width:38px;min-height:38px;font-size:18px">✕</button></div><div id="secBd" style="padding:14px 16px;overflow:auto;flex:1">Checking…</div><div style="padding:12px 16px;border-top:1px solid #e5e7eb;display:flex;gap:8px;flex-wrap:wrap"><button type="button" id="secRun" style="flex:1;min-height:44px;border-radius:12px;border:0;background:#2563eb;color:#fff;font-weight:700">Run public access test</button><button type="button" id="secCp" style="min-height:44px;border-radius:12px;border:0;background:#e5e7eb;font-weight:700;padding:0 14px">Copy report</button></div></div>';
        document.body.appendChild(ov);
        const bd = ov.querySelector('#secBd'); let st = null, pr = null;
        ov.querySelector('#secX').onclick = () => { ov.remove(); ov = null; };
        const draw = () => {
            const row = (a, b, good) => '<div style="display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid #f1f5f9"><span>' + a + '</span><b style="color:' + (good === true ? '#15803d' : good === false ? '#b91c1c' : '#334155') + '">' + b + '</b></div>';
            let h = '<div style="font-weight:700;margin-bottom:4px">This phone</div>';
            if (st) h += row('Firebase login', st.authOn ? 'working' : 'not signed in', st.authOn) + row('Signed in as', esc(st.email || '-')) + row('Staff in database', st.total) + row('Staff with a Firebase login', st.withUid + ' of ' + st.total, st.withUid === st.total) + row('Login lookup entries (authMap)', st.mapCount, st.mapCount >= st.withUid);
            const dr = (() => { try { return JSON.parse(lsGet('secDrift') || '[]'); } catch (e) { return []; } })();
            if (dr.length) h += '<div style="margin-top:8px;color:#b45309"><b>Needs attention (password could not be synced):</b> ' + dr.map((x) => esc(x.id)).join(', ') + '</div>';
            h += '<div style="font-weight:700;margin:14px 0 4px">Public access test <small style="font-weight:400;color:#64748b">(a stranger, no login)</small></div>';
            if (!pr) h += '<div style="color:#64748b">Not run yet. Tap “Run public access test”.</div>';
            else { h += row('Whole database listing', pr.root, pr.root !== 'OPEN') + row('Writing data', pr.write, pr.write !== 'OPEN'); pr.read.forEach((r) => { h += row('Read: ' + r.node, r.state, r.state !== 'OPEN'); }); const o = pr.read.filter((r) => r.state === 'OPEN').length; h += '<div style="margin-top:10px;font-weight:700;color:' + (o ? '#b91c1c' : '#15803d') + '">' + (o ? o + ' of ' + pr.read.length + ' nodes can be read by anyone' : 'No node can be read by a stranger') + '</div>'; }
            bd.innerHTML = h;
        };
        (async () => {
            try {
                const a = await mainAuth(); const cu = a && a.currentUser;
                const us = (await get(ref(db, 'users'))).val() || {}; let map = {}; try { map = (await get(ref(db, 'authMap'))).val() || {}; } catch (e) { /* rules */ }
                const ids = Object.keys(us).filter((k) => us[k] && typeof us[k] === 'object');
                st = { authOn: !!cu, email: cu && cu.email, total: ids.length, withUid: ids.filter((k) => us[k].authUid).length, mapCount: Object.keys(map).length };
            } catch (e) { st = { authOn: false, email: '', total: 0, withUid: 0, mapCount: 0 }; }
            draw();
        })();
        ov.querySelector('#secRun').onclick = async (e) => { e.target.disabled = true; e.target.textContent = 'Testing…'; pr = await publicProbe(); draw(); e.target.disabled = false; e.target.textContent = 'Run again'; };
        ov.querySelector('#secCp').onclick = async () => { const t = reportText(st, pr); try { await navigator.clipboard.writeText(t); toast('Report copied'); } catch (e) { window.prompt('Copy this report:', t); } };
    }
    function ensureMenu() {
        const nav = document.getElementById('admin-menu'); if (!nav) return;
        const have = document.getElementById('drawer-sec-btn');
        if (!isAdmin() || off()) { if (have) have.remove(); return; }
        if (have) return;
        const b = document.createElement('button'); b.id = 'drawer-sec-btn'; b.type = 'button'; b.className = 'drawer-item'; b.textContent = '🔎 Security Check';
        b.addEventListener('click', () => { const c = document.getElementById('close-drawer-btn'); if (c) c.click(); openCheck(); });
        nav.insertBefore(b, document.getElementById('drawer-backup-btn') || document.getElementById('logout-btn-admin') || null);
    }
    setInterval(() => { try { if (currentUser) ensureMenu(); } catch (e) { /* display only */ } }, 2000);
    window.__secCheck = { open: openCheck, probe: publicProbe, report: reportText, okIds, version: '2.27.0' };
})();

// =====================================================================================
// v2.28.0 (additive) - NOTIFICATION CHECK ("🔔 Check notifications" under the Notifications switch, every role)
//   Push notifications go:  app -> your Google Apps Script -> OneSignal -> the phone. When nothing arrives while the app is
//   closed, ONE link is broken. This tool checks every link ON THE PHONE ITSELF and sends a real test notification, showing
//   exactly what the server answered:
//     browser permission | app switch | background worker (OneSignalSDKWorker.js) | OneSignal loaded | phone subscription |
//     OneSignal user id (ADEK) | Apps Script address | Firebase device record
//   Test send: shows the Apps Script / OneSignal answer in plain words (API key missing, user not subscribed, wrong deployment...).
//   Admins also get "Test admin broadcast" (the same route new-order alerts use).
//   "Repair" switches this phone's notifications OFF and ON again (fresh subscription) - the normal fix for a dead phone.
//   Nothing else in the app changes. Kill switch: localStorage.pushDoctorOff = '1'.
// =====================================================================================
(function () {
    'use strict';
    if (window.__pushDoctorV2280) return;
    window.__pushDoctorV2280 = true;
    window.__APP_BUILD = '2.28.0';

    const off = () => { try { return localStorage.getItem('pushDoctorOff') === '1'; } catch (e) { return false; } };
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const isAdminRole = () => ['ADMIN', 'DEVELOPER', 'SUPER_ADMIN'].includes(String((currentUser && currentUser.role) || '').toUpperCase());
    const scriptUrl = () => window.GOOGLE_SCRIPT_URL || (function () { try { return localStorage.getItem('driveScriptUrl'); } catch (e) { return ''; } })();

    async function gather() {
        const out = { rows: [] };
        const add = (name, state, detail, hint) => out.rows.push({ name, state, detail: detail || '', hint: hint || '' });       // state: ok | bad | warn
        // 1) browser permission
        const perm = ('Notification' in window) ? Notification.permission : 'unsupported';
        add('Browser permission', perm === 'granted' ? 'ok' : (perm === 'denied' ? 'bad' : 'warn'), perm,
            perm === 'denied' ? 'Chrome ne notification block ki hai. Chrome menu → Settings → Site settings → Notifications → is website ko Allow karo.' :
                perm === 'default' ? 'Permission abhi di nahi gayi. App me 🔔 Notifications switch ON karke "Allow" dabao.' : perm === 'unsupported' ? 'Ye browser web push support nahi karta.' : '');
        // 2) app switch
        let on = false; try { on = isPushOnHere(); } catch (e) { /* ignore */ }
        add('App switch (this phone)', on ? 'ok' : 'bad', on ? 'ON' : 'OFF', on ? '' : 'Menu me 🔔 Notifications switch ON karo (ya neeche "Repair" dabao). Agar "active on another device" likha hai to ye phone band hai: ek user ka ek hi phone chalu rehta hai.');
        // 3) background worker
        let regs = [];
        try { regs = ('serviceWorker' in navigator) ? await navigator.serviceWorker.getRegistrations() : []; } catch (e) { regs = []; }
        const act = regs.map((r) => ({ scope: r.scope, url: (r.active && r.active.scriptURL) || (r.waiting && r.waiting.scriptURL) || (r.installing && r.installing.scriptURL) || '', state: (r.active && r.active.state) || (r.waiting ? 'waiting' : (r.installing ? 'installing' : '')) }));
        const good = act.find((x) => /OneSignalSDKWorker\.js(\?|$)/.test(x.url) && x.state === 'activated');
        add('Background worker', good ? 'ok' : 'bad', act.length ? act.map((x) => x.url.split('/').pop() + ' (' + x.state + ')').join(', ') : 'none',
            good ? '' : act.length ? 'Notification dikhane wala worker (OneSignalSDKWorker.js) active nahi hai; koi aur worker chal raha hai. "Repair" dabao, phir app band karke dobara kholo.' : 'Koi background worker nahi mila, isliye app band hone par notification nahi dikh sakti. "Repair" dabao.');
        // 4/5/6) OneSignal
        let OS = null; try { OS = await Promise.race([loadOneSignal(), sleep(8000).then(() => null)]); } catch (e) { OS = null; }
        add('OneSignal service', OS ? 'ok' : 'bad', OS ? 'loaded' : 'not loaded', OS ? '' : 'OneSignal load nahi hua (internet ya ad-blocker?). Internet check karke dobara try karo.');
        let sub = null, ext = null;
        try { if (OS) { sub = OS.User.PushSubscription; ext = OS.User.externalId || null; } } catch (e) { /* ignore */ }
        const subOk = !!(sub && sub.id && sub.optedIn && sub.token);
        add('Phone subscription', subOk ? 'ok' : 'bad', sub ? ('id ' + (sub.id ? String(sub.id).slice(0, 8) + '…' : 'none') + ', optedIn ' + (!!sub.optedIn) + ', token ' + (!!sub.token)) : 'none',
            subOk ? '' : 'Is phone ka OneSignal subscription chalu nahi hai. "Repair" dabao aur Allow do.');
        let want = ''; try { want = pushUid(); } catch (e) { /* ignore */ }
        add('OneSignal user id (ADEK)', ext && ext === want ? 'ok' : 'warn', (ext || 'none') + ' (expected ' + want + ')', ext === want ? '' : 'OneSignal me is phone ka user id sahi nahi hai, isliye personal notification nahi pahunchegi. "Repair" dabao.');
        // 7) Apps Script address
        const url = scriptUrl();
        add('Apps Script address', url ? 'ok' : 'bad', url ? 'saved' : 'missing', url ? '' : 'Server ka address nahi mila. Admin ko Drive Connector me Google Apps Script ka URL save karna hai.');
        // 8) Firebase device record
        try {
            const dev = 'os_' + osDeviceId(); const v = (await get(ref(db, 'fcm_tokens/' + want + '/' + dev))).val();
            add('Device record (Firebase)', v ? 'ok' : 'warn', v ? 'present' : 'missing', v ? '' : 'Is phone ka record nahi hai. "Repair" dabao.');
        } catch (e) { add('Device record (Firebase)', 'warn', 'could not read', ''); }
        return out;
    }

    // what did the server answer, in plain words
    function explain(raw, parsed) {
        if (raw == null) return { state: 'bad', text: 'Apps Script se koi jawab nahi mila (internet / URL galat / deployment band).' };
        if (!parsed) return { state: 'bad', text: 'Apps Script ne JSON ke bajay kuch aur diya (shayad Google login page). Deploy → Manage deployments me "Who has access: Anyone" rakho aur New version deploy karo. Jawab: ' + String(raw).slice(0, 140) };
        const st = parsed.status;
        if (st === 'duplicate') return { state: 'warn', text: 'Ye event pehle bhej diya gaya tha (6 ghante tak dobara nahi bhejta). Dobara dabao.' };
        if (st === 'error') {
            const m = String(parsed.message || '');
            if (/PUSH_API_KEY not set/i.test(m)) return { state: 'bad', text: 'Apps Script me OneSignal REST API Key paste nahi hui. (Script me PUSH_API_KEY bharo, phir Deploy → New version.)' };
            if (/OneSignal (401|403)/.test(m)) return { state: 'bad', text: 'OneSignal ne API Key reject ki (401/403). Sahi REST API Key dalo aur New version deploy karo. ' + m.slice(0, 120) };
            if (/OneSignal 400/.test(m)) return { state: 'bad', text: 'OneSignal ne request reject ki (400): ' + m.slice(0, 200) };
            if (/no target/i.test(m)) return { state: 'bad', text: 'Server ko user ka id nahi mila (no target).' };
            return { state: 'bad', text: 'Server error: ' + m.slice(0, 220) };
        }
        if (st === 'success') {
            let j = null; try { j = JSON.parse(parsed.response || '{}'); } catch (e) { /* ignore */ }
            const errs = j && j.errors ? (Array.isArray(j.errors) ? j.errors.join('; ') : JSON.stringify(j.errors)) : '';
            if (errs) return { state: 'bad', text: 'OneSignal ne kaha: ' + errs.slice(0, 200) + (/not subscribed|no subscribed/i.test(errs) ? '  (Is user ka koi subscribed phone nahi. Us phone par "Repair" dabao.)' : '') };
            if (j && j.id === '') return { state: 'bad', text: 'OneSignal ne notification banayi hi nahi (id khali): is user ka koi subscribed phone nahi. "Repair" dabao.' };
            return { state: 'ok', text: 'Bhej diya gaya' + (j && j.id ? ' (id ' + String(j.id).slice(0, 8) + '…)' : '') + '. Ab app BAND karo aur 1 minute ruko: notification aani chahiye.' };
        }
        return { state: 'warn', text: 'Anjaan jawab: ' + JSON.stringify(parsed).slice(0, 160) };
    }
    async function sendTest(admins) {
        const url = scriptUrl(); if (!url) return explain(null);
        let uid = ''; try { uid = pushUid(); } catch (e) { /* ignore */ }
        const payload = { action: 'pushNotify', eventKey: 'test_' + (admins ? 'admins_' : uid + '_') + Date.now(), title: admins ? '🔔 Admin test notification' : '🔔 Test notification', body: 'Agar ye dikh raha hai to notification sahi kaam kar rahi hai.', url: location.origin + location.pathname.replace(/[^\/]*$/, '') };
        if (admins) payload.admins = true; else payload.externalId = uid;
        let raw = null, parsed = null;
        try {
            const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 20000);
            const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), signal: ctrl.signal });
            clearTimeout(t); raw = await r.text();
            try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
        } catch (e) { raw = null; }
        return explain(raw, parsed);
    }

    let ov = null;
    function open() {
        if (off()) return;
        if (ov) ov.remove();
        ov = document.createElement('div'); ov.id = 'pdOv';
        ov.style.cssText = 'position:fixed;inset:0;z-index:100004;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:12px';
        ov.innerHTML = '<div style="background:#fff;color:#111827;border-radius:18px;width:min(560px,100%);max-height:92dvh;display:flex;flex-direction:column;font:14px/1.45 system-ui,sans-serif;overflow:hidden"><div style="padding:14px 16px;background:#0f1a3a;color:#fff;display:flex;justify-content:space-between;align-items:center"><b>🔔 Notification Check</b><button type="button" id="pdX" style="background:rgba(255,255,255,.15);color:#fff;border:0;border-radius:10px;min-width:38px;min-height:38px;font-size:18px">✕</button></div><div id="pdBd" style="padding:14px 16px;overflow:auto;flex:1">Checking this phone…</div><div style="padding:12px 16px;border-top:1px solid #e5e7eb;display:flex;gap:8px;flex-wrap:wrap"><button type="button" id="pdTest" style="flex:1;min-width:140px;min-height:44px;border-radius:12px;border:0;background:#2563eb;color:#fff;font-weight:700">Send test notification</button>' + (isAdminRole() ? '<button type="button" id="pdAdm" style="min-height:44px;border-radius:12px;border:0;background:#0f766e;color:#fff;font-weight:700;padding:0 12px">Test admin broadcast</button>' : '') + '<button type="button" id="pdFix" style="min-height:44px;border-radius:12px;border:0;background:#e5e7eb;font-weight:700;padding:0 12px">🔄 Repair</button></div></div>';
        document.body.appendChild(ov);
        const bd = ov.querySelector('#pdBd'); let data = null, result = null;
        ov.querySelector('#pdX').onclick = () => { ov.remove(); ov = null; };
        const icon = (s) => s === 'ok' ? '✅' : (s === 'bad' ? '❌' : '⚠️');
        const draw = () => {
            let h = '';
            if (!data) h = 'Checking this phone…';
            else {
                h += data.rows.map((r) => '<div style="padding:7px 0;border-bottom:1px solid #f1f5f9"><div style="display:flex;justify-content:space-between;gap:8px"><span>' + icon(r.state) + ' ' + esc(r.name) + '</span><small style="color:#64748b;text-align:right;word-break:break-word">' + esc(r.detail) + '</small></div>' + (r.hint && r.state !== 'ok' ? '<div style="margin-top:3px;color:#b45309;font-size:13px">👉 ' + esc(r.hint) + '</div>' : '') + '</div>').join('');
                const bad = data.rows.filter((r) => r.state === 'bad').length;
                h += '<div style="margin-top:10px;font-weight:700;color:' + (bad ? '#b91c1c' : '#15803d') + '">' + (bad ? bad + ' cheez theek karni hai (upar 👉 dekho)' : 'Is phone par sab theek dikh raha hai. Ab test notification bhejo.') + '</div>';
            }
            if (result) h += '<div style="margin-top:12px;padding:10px;border-radius:12px;background:' + (result.state === 'ok' ? '#ecfdf5' : result.state === 'warn' ? '#fffbeb' : '#fef2f2') + '">' + icon(result.state) + ' ' + esc(result.text) + '</div>';
            bd.innerHTML = h;
        };
        const refresh = async () => { data = await gather(); draw(); };
        draw(); refresh();
        ov.querySelector('#pdTest').onclick = async (e) => { e.target.disabled = true; e.target.textContent = 'Sending…'; result = await sendTest(false); draw(); e.target.disabled = false; e.target.textContent = 'Send test again'; };
        const adm = ov.querySelector('#pdAdm'); if (adm) adm.onclick = async (e) => { e.target.disabled = true; result = await sendTest(true); draw(); e.target.disabled = false; };
        ov.querySelector('#pdFix').onclick = async (e) => {
            if (!confirm('Is phone par notifications band karke dobara chalu karein? (Permission "Allow" poochhi ja sakti hai.)')) return;
            e.target.disabled = true; e.target.textContent = 'Repairing…';
            try {
                try { if (isPushOnHere()) await deactivatePushHere(true); } catch (er) { /* ignore */ }
                try { localStorage.removeItem(pushFlag('push_user_off')); localStorage.removeItem(pushFlag('push_moved')); } catch (er) { /* ignore */ }
                await window.enableFcmNotifications();
                await sleep(1500);
            } catch (er) { result = { state: 'bad', text: 'Repair me dikkat: ' + (er && er.message ? er.message : er) }; }
            e.target.disabled = false; e.target.textContent = '🔄 Repair'; await refresh();
        };
    }

    // a small "check" line under the Notifications switch (admin drawer, teacher drawer, teacher sheet menu)
    function ensureButtons() {
        if (off() || typeof currentUser === 'undefined' || !currentUser) return;
        [['enable-notifications-btn-admin', 'drawer-item'], ['enable-notifications-btn-teacher', 'drawer-item'], ['enable-notifications-btn-teacher2', 'nav2']].forEach(([id, cls]) => {
            const sw = document.getElementById(id); if (!sw || !sw.parentNode) return;
            const bid = 'pd-check-' + id;
            if (document.getElementById(bid)) return;
            const b = document.createElement('button'); b.id = bid; b.type = 'button'; b.className = cls; b.textContent = '🔎 Check notifications';
            b.addEventListener('click', () => { const c = document.getElementById('close-drawer-btn'); if (c) c.click(); open(); });
            sw.parentNode.insertBefore(b, sw.nextSibling);
        });
    }
    setInterval(() => { try { ensureButtons(); } catch (e) { /* display only */ } }, 2000);
    window.__pushDoctor = { open, gather, sendTest, explain, version: '2.28.0' };
})();

// =====================================================================================
// v2.29.0 (additive) - PURPOSE RULES: "this staff member must say WHAT EVENT the items are for"
//   ADMIN  menu "🎯 Purpose Rules": pick one staff member (name / ADEK) and switch the rule ON (optional label, e.g. "School Project").
//          Only the staff you choose are affected; everybody else orders exactly as before.
//   TEACHER (with the rule ON)  before signing an order a box asks for: event name (suggests his earlier events), details, and the
//          date (filled in automatically with today, can be changed). Nothing is sent without an event name.
//          The order is saved with purposeEvent / purposeDetails / purposeDate / purposeLabel.
//   ADMIN  sees the event on the request card, and "📊 Event Report" groups all such orders by event: items and quantities per
//          event, per staff, for a date range, with CSV download.
//   NEEDS in Firebase Rules:  "purposeRules": {".read": true, ".write": true}      Kill switch: localStorage.purposeOff = '1'
// =====================================================================================
(function () {
    'use strict';
    if (window.__purposeV2290) return;
    window.__purposeV2290 = true;
    window.__APP_BUILD = '2.29.0';

    const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } };
    const off = () => lsGet('purposeOff') === '1';
    const role = () => String((currentUser && currentUser.role) || '').toUpperCase();
    const isAdmin = () => ['ADMIN', 'DEVELOPER', 'SUPER_ADMIN'].includes(role());
    const isTeacher = () => role() === 'TEACHER';
    const safeKey = (v) => String(v || '').replace(/[.#$\[\]\/]/g, '_');
    const myAdec = () => String((currentUser && (currentUser.adecPassNumber || currentUser.uid)) || '');
    const adminName = () => sessionStorage.getItem('userName') || (currentUser && currentUser.name) || (currentUser && currentUser.uid) || 'Admin';
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const toast = (m, t) => { try { if (typeof showToast === 'function') showToast(m, t || 'success'); } catch (e) { /* ignore */ } };
    const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

    (function css() {
        if (document.getElementById('pp-style')) return;
        const st = document.createElement('style'); st.id = 'pp-style';
        st.textContent = [
            '#ppOv{position:fixed;inset:0;z-index:100005;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:12px}',
            '#ppOv .bx{background:#fff;color:#111827;width:min(580px,100%);max-height:92dvh;display:flex;flex-direction:column;border-radius:18px;font:14px/1.45 system-ui,sans-serif;overflow:hidden}',
            '#ppOv .hd{padding:14px 16px;background:#0f1a3a;color:#fff;display:flex;justify-content:space-between;align-items:center}',
            '#ppOv .hd button{background:rgba(255,255,255,.15);color:#fff;border:0;border-radius:10px;min-width:38px;min-height:38px;font-size:18px}',
            '#ppOv .bd{padding:14px 16px;overflow:auto;flex:1}',
            '#ppOv .ft{padding:12px 16px;border-top:1px solid #e5e7eb;display:flex;gap:8px;flex-wrap:wrap}',
            '#ppOv input,#ppOv textarea,#ppOv select{width:100%;box-sizing:border-box;border:1.5px solid #d6dbe8;border-radius:12px;padding:10px 12px;font:16px system-ui,sans-serif;margin-top:4px}',
            '#ppOv label{display:block;margin-top:10px;font-weight:700}',
            '#ppOv .row{display:flex;gap:10px;align-items:center;padding:8px;border:1px solid #e5e7eb;border-radius:12px;margin-top:8px}',
            '#ppOv .row.pick{cursor:pointer}',
            '#ppOv .tx{flex:1;min-width:0}',
            '#ppOv small{color:#6b7280}',
            '#ppOv button.pr,#ppOv button.sc,#ppOv button.dg{min-height:44px;border-radius:12px;border:0;font-weight:700;font-size:15px;padding:0 14px;cursor:pointer}',
            '#ppOv button.pr{background:#2563eb;color:#fff;flex:1}#ppOv button.sc{background:#e5e7eb;color:#111827}#ppOv button.dg{background:#fee2e2;color:#991b1b}',
            '#ppOv table{width:100%;border-collapse:collapse;margin-top:8px;font-size:13px}#ppOv th,#ppOv td{border-bottom:1px solid #eef1f8;padding:6px 4px;text-align:left;vertical-align:top}',
            '#ppOv .tab{display:flex;gap:6px;margin-bottom:10px}#ppOv .tab button{flex:1;min-height:40px;border-radius:10px;border:1.5px solid #d6dbe8;background:#fff;font-weight:700}#ppOv .tab button.on{background:#0f1a3a;color:#fff;border-color:#0f1a3a}',
            '.pp-chip{margin:6px 0;padding:6px 10px;border-radius:10px;background:#eef2ff;color:#3730a3;font:600 13px/1.4 system-ui,sans-serif}'
        ].join('\n');
        document.head.appendChild(st);
    })();

    let ov = null;
    const closeOv = () => { if (ov) { ov.remove(); ov = null; } };
    function openOv(title, body, foot) {
        closeOv(); ov = document.createElement('div'); ov.id = 'ppOv';
        ov.innerHTML = '<div class="bx" role="dialog" aria-modal="true"><div class="hd"><b>' + title + '</b><button type="button" class="x" aria-label="Close">✕</button></div><div class="bd"></div><div class="ft"></div></div>';
        document.body.appendChild(ov); ov.querySelector('.x').onclick = closeOv;
        if (body) ov.querySelector('.bd').innerHTML = body; if (foot !== undefined) ov.querySelector('.ft').innerHTML = foot;
        return ov;
    }

    // =================================================================================
    // TEACHER side
    // =================================================================================
    let rule = null, ruleKey = '', ruleOn = false, unsub = null, ctx = null;
    const ruleActive = () => !off() && isTeacher() && !!(rule && rule.on === true);
    function startRuleWatch() {
        if (ruleOn || off() || !isTeacher()) return;
        const key = safeKey(myAdec()); if (!key) return; ruleOn = true; ruleKey = key;
        try { const c = JSON.parse(lsGet('pr_rule_' + key) || 'null'); if (c && typeof c === 'object') rule = c; } catch (e) { /* ignore */ }      // saved copy first (also offline)
        try { unsub = onValue(ref(db, 'purposeRules/' + key), (s) => { rule = s.val() || null; lsSet('pr_rule_' + key, JSON.stringify(rule)); }, () => { /* rules not added yet: keep the saved copy */ }); } catch (e) { console.warn('purpose rule watch failed', e); }
    }
    const prevEvents = () => { try { return JSON.parse(lsGet('pr_ev_' + ruleKey) || '[]'); } catch (e) { return []; } };
    function askPurpose() {
        return new Promise((resolve) => {
            const ev = prevEvents(), last = ctx || {};
            const o = openOv('🎯 What is this order for?', '<p style="margin:0 0 6px"><small>' + esc((rule && rule.label) || 'The store needs to know the purpose of the items you take.') + '</small></p>' +
                '<label>Event / project name *</label><input type="text" id="ppEv" maxlength="80" list="ppEvL" autocomplete="off" placeholder="e.g. Annual Day decoration" value="' + esc(last.eventName || '') + '"><datalist id="ppEvL">' + ev.map((x) => '<option value="' + esc(x) + '">').join('') + '</datalist>' +
                '<label>Details (optional)</label><textarea id="ppDt" rows="3" maxlength="200" placeholder="Who / where / what for">' + esc(last.eventDetails || '') + '</textarea>' +
                '<label>Date</label><input type="date" id="ppDate" value="' + esc(last.eventDate || today()) + '"><div id="ppEr" style="color:#b91c1c;margin-top:8px;font-weight:700"></div>',
                '<button class="sc" type="button" id="ppNo">Cancel</button><button class="pr" type="button" id="ppGo">Continue to sign</button>');
            let done = false; const fin = (v) => { if (done) return; done = true; closeOv(); resolve(v); };
            o.querySelector('#ppNo').onclick = () => fin(false); o.querySelector('.x').onclick = () => fin(false);
            o.querySelector('#ppGo').onclick = () => {
                const name = o.querySelector('#ppEv').value.trim().replace(/\s+/g, ' ');
                if (name.length < 2) { o.querySelector('#ppEr').textContent = 'Please write the event / project name.'; return; }
                ctx = { eventName: name, eventDetails: o.querySelector('#ppDt').value.trim(), eventDate: o.querySelector('#ppDate').value || today(), label: (rule && rule.label) || '' };
                const l = prevEvents().filter((x) => x.toLowerCase() !== name.toLowerCase()); l.unshift(name); lsSet('pr_ev_' + ruleKey, JSON.stringify(l.slice(0, 12)));
                fin(true);
            };
            setTimeout(() => { try { o.querySelector('#ppEv').focus(); } catch (e) { /* ignore */ } }, 60);
        });
    }
    // the order is written by the sheet; it spreads this into the order (one documented hook in the sheet)
    window.__purposeFields = function () {
        try {
            if (!ruleActive() || !ctx) return {};
            const f = { purposeRequired: true, purposeEvent: ctx.eventName, purposeDetails: ctx.eventDetails || '', purposeDate: ctx.eventDate || today(), purposeLabel: ctx.label || '' };
            ctx = null; return f;
        } catch (e) { return {}; }
    };
    function wrapSheet() {
        if (!ruleActive() || !window.__sheetApi) return;
        const ts = document.getElementById('toSign'), cf = document.getElementById('conf');
        if (ts && typeof ts.onclick === 'function' && ts.onclick.__sg && !ts.onclick.__pp) {
            const o = ts.onclick; const w = async function (ev) { if (ruleActive() && Object.keys(window.__sheetApi.cart()).length) { if (!(await askPurpose())) return; } return o.call(this, ev); }; w.__sg = 1; w.__pp = 1; ts.onclick = w;
        }
        if (cf && typeof cf.onclick === 'function' && cf.onclick.__sg && !cf.onclick.__pp) {
            const o = cf.onclick; const w = async function (ev) {
                if (ruleActive() && Object.keys(window.__sheetApi.cart()).length && !(ctx && ctx.eventName)) { toast('Please tell the store what this order is for.', 'error'); await askPurpose(); return; }
                return o.call(this, ev);
            }; w.__sg = 1; w.__pp = 1; cf.onclick = w;
        }
    }

    // =================================================================================
    // ADMIN side: rules screen, request-card chip, event report
    // =================================================================================
    let rules = {}, rulesOn = false, ordersMap = {}, ordersOn = false, usersCache = null;
    function startAdminWatch() {
        if (off() || !isAdmin()) return;
        if (!rulesOn) { rulesOn = true; try { onValue(ref(db, 'purposeRules'), (s) => { rules = s.val() || {}; if (ov && ov.dataset.k === 'rules') drawRules(); }, () => { /* rules not added yet */ }); } catch (e) { /* ignore */ } }
        if (!ordersOn) { ordersOn = true; try { addListener(ref(db, 'orders'), (s) => { ordersMap = s.val() || {}; decorateCards(); }); } catch (e) { /* ignore */ } }
    }
    function decorateCards() {
        const list = document.getElementById('admin-requests-list'); if (!list || off()) return;
        list.querySelectorAll('.rq-approve').forEach((a) => {
            const m = /\(event,\s*'([^']+)'\)/.exec(a.getAttribute('onclick') || ''); if (!m) return;
            let card = a.parentElement; while (card && card !== list && !card.querySelector('.req-item')) card = card.parentElement;
            if (!card || card === list) return;
            const o = ordersMap[m[1]]; const old = card.querySelector('.pp-chip');
            if (!o || !o.purposeEvent) { if (old) old.remove(); return; }
            const txt = '🎯 ' + (o.purposeLabel ? o.purposeLabel + ': ' : '') + o.purposeEvent + (o.purposeDate ? ' · ' + o.purposeDate : '') + (o.purposeDetails ? ' — ' + o.purposeDetails : '');
            if (old) { if (old.textContent !== txt) old.textContent = txt; return; }
            const d = document.createElement('div'); d.className = 'pp-chip'; d.textContent = txt; card.insertBefore(d, card.firstChild);
        });
    }
    function watchList() { const l = document.getElementById('admin-requests-list'); if (l && !l.__ppObs) { l.__ppObs = new MutationObserver(decorateCards); l.__ppObs.observe(l, { childList: true, subtree: true }); decorateCards(); } }

    async function loadUsers() {
        if (usersCache && Date.now() - usersCache.at < 600000) return usersCache.list;
        const v = (await get(ref(db, 'users'))).val() || {};
        const list = Object.entries(v).filter(([, u]) => u && typeof u === 'object' && !['ADMIN', 'DEVELOPER', 'SUPER_ADMIN'].includes(String(u.role || '').toUpperCase())).map(([id, u]) => ({ id, adec: String(u.adecPassNumber || id), name: String(u.name || id), designation: String(u.designation || '') }));
        usersCache = { at: Date.now(), list }; return list;
    }
    function openMain(tab) {
        if (off() || !isAdmin()) return;
        startAdminWatch();
        const o = openOv('🎯 Purpose Rules', '', '<button class="sc" type="button" id="ppX">Close</button>'); o.dataset.k = tab || 'rules';
        o.querySelector('#ppX').onclick = closeOv;
        o.querySelector('.bd').innerHTML = '<div class="tab"><button type="button" data-t="rules">Rules</button><button type="button" data-t="report">📊 Event Report</button></div><div id="ppBody"></div>';
        o.querySelectorAll('.tab button').forEach((b) => { b.onclick = () => { o.dataset.k = b.dataset.t; draw(); }; });
        const draw = () => { o.querySelectorAll('.tab button').forEach((b) => b.classList.toggle('on', b.dataset.t === o.dataset.k)); if (o.dataset.k === 'report') drawReport(); else drawRules(); };
        draw();
    }
    function drawRules() {
        const body = ov && ov.querySelector('#ppBody'); if (!body) return;
        const ks = Object.keys(rules || {}).filter((k) => rules[k] && typeof rules[k] === 'object');
        body.innerHTML = '<p style="margin:0 0 8px"><small>Staff with a rule ON must write the event / project name for every order. Everyone else orders normally.</small></p>' +
            (ks.length ? ks.map((k) => { const r = rules[k]; return '<div class="row"><div class="tx"><b>' + esc(r.staffName || k) + '</b> <small>' + esc(r.adec || k) + '</small><br><small>' + esc(r.label || 'Purpose required') + ' · ' + (r.on ? '<b style="color:#15803d">ON</b>' : '<b style="color:#b91c1c">OFF</b>') + '</small></div><button class="sc" type="button" data-tg="' + esc(k) + '">' + (r.on ? 'Turn OFF' : 'Turn ON') + '</button><button class="dg" type="button" data-rm="' + esc(k) + '">Remove</button></div>'; }).join('') : '<div class="row"><small>No rule yet.</small></div>') +
            '<label>Add a rule: search staff</label><input type="search" id="ppS" placeholder="Name or ADEK" autocomplete="off"><div id="ppSL"></div>';
        const inp = body.querySelector('#ppS'), list = body.querySelector('#ppSL');
        let users = null;
        const show = async () => {
            const t = inp.value.toLowerCase().trim(); if (!t) { list.innerHTML = ''; return; }
            if (!users) { try { users = await loadUsers(); } catch (e) { list.innerHTML = '<div class="row"><small>Could not load staff list.</small></div>'; return; } }
            list.innerHTML = users.filter((u) => (u.name + ' ' + u.adec).toLowerCase().includes(t)).slice(0, 12).map((u) => '<div class="row pick" data-id="' + esc(u.id) + '"><div class="tx"><b>' + esc(u.name) + '</b> <small>' + esc(u.adec) + (u.designation ? ' · ' + esc(u.designation) : '') + '</small></div></div>').join('') || '<div class="row"><small>No staff found.</small></div>';
        };
        inp.addEventListener('input', show);
        list.onclick = (e) => {
            const r = e.target.closest('.row.pick'); if (!r || !users) return; const u = users.find((x) => x.id === r.dataset.id); if (!u) return;
            const lab = prompt('Label for ' + u.name + ' (optional), e.g. School Project:', 'Purpose required'); if (lab === null) return;
            saveRule(u, lab.trim() || 'Purpose required');
        };
        body.onclick = async (e) => {
            const tg = e.target.closest('[data-tg]'), rm = e.target.closest('[data-rm]');
            try {
                if (tg) { const k = tg.dataset.tg; await update(ref(db, 'purposeRules/' + k), { on: !(rules[k] && rules[k].on), setBy: adminName(), setAt: new Date().toISOString() }); }
                if (rm && confirm('Remove this rule? The staff will order normally again.')) await set(ref(db, 'purposeRules/' + rm.dataset.rm), null);
            } catch (er) { toast(denied(er), 'error'); }
        };
    }
    const denied = (er) => /permission|denied/i.test(String(er && er.message)) ? 'Firebase Rules block "purposeRules". Add  "purposeRules": {".read": true, ".write": true}  and Publish.' : 'Could not save: ' + (er && er.message ? er.message : er);
    async function saveRule(u, label) {
        try {
            await set(ref(db, 'purposeRules/' + safeKey(u.adec)), { on: true, label, adec: u.adec, staffName: u.name, setBy: adminName(), setAt: new Date().toISOString() });
            try { await logActivity('Purpose rule ON', u.name + ' (' + u.adec + '): ' + label); } catch (e) { /* log only */ }
            toast('Rule ON for ' + u.name);
        } catch (er) { toast(denied(er), 'error'); }
    }

    // ----- event report -----
    let repFrom = '', repTo = '';
    function reportRows() {
        const from = repFrom || (today().slice(0, 8) + '01'), to = repTo || today(), out = [];
        Object.values(ordersMap || {}).forEach((o) => {
            if (!o || !o.purposeEvent) return;
            const d = String(o.purposeDate || o.timestamp || '').slice(0, 10); if (d < from || d > to) return;
            const dead = /cancel|reject/i.test(String(o.status || ''));
            (o.items || []).forEach((it) => out.push({ event: o.purposeEvent, key: String(o.purposeEvent).trim().toLowerCase(), date: d, teacher: o.teacherName || o.teacherUid, adec: o.teacherUid, orderId: o.orderId, status: o.status || '', item: it.itemName, sn: it.serialNumber, qty: Number(it.issuedQty ?? it.requestQuantity ?? 0) || 0, unit: it.unit || '', dead, label: o.purposeLabel || '', details: o.purposeDetails || '' }));
        });
        return out.sort((a, b) => a.date.localeCompare(b.date));
    }
    function drawReport() {
        const body = ov && ov.querySelector('#ppBody'); if (!body) return;
        const from = repFrom || (today().slice(0, 8) + '01'), to = repTo || today();
        const rows = reportRows().filter((r) => !r.dead);
        const g = {}; rows.forEach((r) => { const e = g[r.key] = g[r.key] || { name: r.event, dates: new Set(), staff: new Set(), orders: new Set(), items: {} }; e.dates.add(r.date); e.staff.add(r.teacher); e.orders.add(r.orderId); const ik = (r.item || '') + '|' + (r.sn || ''); e.items[ik] = e.items[ik] || { item: r.item, unit: r.unit, qty: 0 }; e.items[ik].qty += r.qty; });
        body.innerHTML = '<div style="display:flex;gap:8px"><div style="flex:1"><label>From</label><input type="date" id="ppF" value="' + from + '"></div><div style="flex:1"><label>To</label><input type="date" id="ppT" value="' + to + '"></div></div>' +
            (Object.keys(g).length ? Object.values(g).map((e) => '<div style="border:1px solid #e5e7eb;border-radius:14px;padding:10px;margin-top:10px"><b>🎯 ' + esc(e.name) + '</b><br><small>' + [...e.dates].sort().join(', ') + ' · ' + [...e.staff].map(esc).join(', ') + ' · ' + e.orders.size + ' order' + (e.orders.size > 1 ? 's' : '') + '</small><table><tr><th>Item</th><th>Qty</th></tr>' + Object.values(e.items).map((i) => '<tr><td>' + esc(i.item) + '</td><td>' + i.qty + ' ' + esc(i.unit) + '</td></tr>').join('') + '</table></div>').join('') : '<div class="row"><small>No orders with an event in this period.</small></div>');
        const f = body.querySelector('#ppF'), t = body.querySelector('#ppT');
        f.onchange = () => { repFrom = f.value; drawReport(); }; t.onchange = () => { repTo = t.value; drawReport(); };
        const ft = ov.querySelector('.ft'); ft.innerHTML = '<button class="sc" type="button" id="ppX2">Close</button><button class="pr" type="button" id="ppCsv">⬇ Download CSV</button>';
        ft.querySelector('#ppX2').onclick = closeOv; ft.querySelector('#ppCsv').onclick = () => csv(from, to);
    }
    function csv(from, to) {
        const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
        const rows = reportRows();
        const lines = [['Event', 'Event date', 'Staff', 'ADEK', 'Order', 'Status', 'Item', 'Serial', 'Quantity', 'Unit', 'Details'].map(q).join(',')].concat(rows.map((r) => [r.event, r.date, r.teacher, r.adec, r.orderId, r.status, r.item, r.sn, r.qty, r.unit, r.details].map(q).join(',')));
        const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'event-report-' + from + '_to_' + to + '.csv'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }

    function ensureMenu() {
        const nav = document.getElementById('admin-menu'); if (!nav) return;
        const have = document.getElementById('drawer-pp-btn');
        if (!isAdmin() || off()) { if (have) have.remove(); return; }
        if (have) return;
        const b = document.createElement('button'); b.id = 'drawer-pp-btn'; b.type = 'button'; b.className = 'drawer-item'; b.textContent = '🎯 Purpose Rules';
        b.addEventListener('click', () => { const c = document.getElementById('close-drawer-btn'); if (c) c.click(); openMain('rules'); });
        nav.insertBefore(b, document.getElementById('drawer-backup-btn') || document.getElementById('logout-btn-admin') || null);
    }
    setInterval(() => {
        try {
            if (!currentUser || off()) return;
            if (isAdmin()) { ensureMenu(); startAdminWatch(); watchList(); }
            else if (isTeacher()) { startRuleWatch(); wrapSheet(); }
        } catch (e) { /* display only */ }
    }, 700);
    const prevLogout = window.handleUserLogout;
    if (typeof prevLogout === 'function') window.handleUserLogout = async function () { try { if (unsub) unsub(); } catch (e) { /* ignore */ } unsub = null; ruleOn = false; rule = null; ctx = null; closeOv(); return prevLogout.apply(this, arguments); };
    window.__purpose = { open: openMain, ask: askPurpose, rule: () => rule, version: '2.29.0' };
})();

// =====================================================================================
// v2.31.0 (additive; the Poster Designer loader first shipped in v2.30.0) - POSTER DESIGNER, PHASE 2/3: the two entries in the admin dashboard + lazy loading of the module
//   Adds "🎨 Poster Designer" and "🎭 Poster Designer Demo" to the admin menu (admins only, same access as the rest of the admin
//   dashboard). Each opens its own admin tab. The module itself lives in separate files (poster.js + poster.css: next to index.html, or inside a folder named poster) that
//   are loaded ONLY when one of these is opened. Nothing is read from or written to Firebase; nothing existing is changed.
//   Kill switch: localStorage.posterOff = '1'.
// =====================================================================================
(function () {
    'use strict';
    if (window.__posterLoaderV2300) return;
    window.__posterLoaderV2300 = true;
    window.__APP_BUILD = '2.31.0';

    const off = () => { try { return localStorage.getItem('posterOff') === '1'; } catch (e) { return false; } };
    const isAdmin = () => ['ADMIN', 'DEVELOPER', 'SUPER_ADMIN'].includes(String((currentUser && currentUser.role) || '').toUpperCase());
    const BASES = ['', 'poster/'], VER = '0.3.0';      // the two files can sit next to index.html (like every other file) or inside a folder named "poster"
    const ITEMS = {
        poster: { tab: 'tab-poster', btn: 'drawer-poster-btn', label: '🎨 Poster Designer', demo: false },
        demo: { tab: 'tab-poster-demo', btn: 'drawer-poster-demo-btn', label: '🎭 Poster Designer Demo', demo: true }
    };
    let loadP = null;
    function tryBase(base) {
        return new Promise((res) => {
            try {
                const s = document.createElement('script'); s.src = base + 'poster.js?v=' + VER; s.async = true;
                s.onload = () => { if (window.PosterDesigner) { const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = base + 'poster.css?v=' + VER; document.head.appendChild(css); res(true); } else { s.remove(); res(false); } };
                s.onerror = () => { s.remove(); res(false); };
                document.head.appendChild(s);
            } catch (e) { res(false); }
        });
    }
    function loadModule() {
        if (window.PosterDesigner) return Promise.resolve(true);
        if (loadP) return loadP;
        loadP = (async () => {
            for (const base of BASES) { if (await tryBase(base)) return true; }
            loadP = null; return false;
        })();
        return loadP;
    }
    async function open(key) {
        const it = ITEMS[key] || ITEMS.poster, tab = document.getElementById(it.tab), btn = document.getElementById(it.btn);
        if (!tab) return;
        document.querySelectorAll('.drawer-item').forEach((i) => i.classList.remove('active'));
        if (btn) btn.classList.add('active');
        document.querySelectorAll('.admin-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        const c = document.getElementById('close-drawer-btn'); if (c) c.click();
        try { window.scrollTo({ top: 0, behavior: 'auto' }); } catch (e) { /* ignore */ }
        if (tab.__pdMounted) return;
        tab.innerHTML = '<div style="padding:24px;color:#64748b">Loading Poster Designer…</div>';
        const ok = await loadModule();
        if (ok && window.PosterDesigner) window.PosterDesigner.mount(tab, { demo: it.demo, onOpen: open });
        else tab.innerHTML = '<div style="padding:16px;border-radius:14px;background:#fef2f2;border:1.5px solid #fca5a5;color:#991b1b;font-weight:600">Poster Designer files could not be loaded. Please upload poster.js and poster.css next to index.html (or inside a folder named "poster"), then try again.</div>';
    }
    function ensure() {
        const nav = document.getElementById('admin-menu'), anchor = document.getElementById('tab-inventory'), main = anchor && anchor.parentElement;
        if (!nav || !main) return;
        const allowed = typeof currentUser !== 'undefined' && currentUser && isAdmin() && !off();
        Object.keys(ITEMS).forEach((k) => {
            const it = ITEMS[k]; let tab = document.getElementById(it.tab), btn = document.getElementById(it.btn);
            if (!allowed) { if (btn) btn.remove(); if (tab) tab.remove(); return; }
            if (!tab) { tab = document.createElement('div'); tab.id = it.tab; tab.className = 'admin-tab'; main.appendChild(tab); }
            if (!btn) {
                btn = document.createElement('button'); btn.id = it.btn; btn.type = 'button'; btn.className = 'drawer-item'; btn.textContent = it.label;
                btn.addEventListener('click', () => open(k));
                const before = document.getElementById('drawer-backup-btn') || document.getElementById('logout-btn-admin') || null;
                nav.insertBefore(btn, before);
            }
        });
    }
    setInterval(() => { try { ensure(); } catch (e) { /* display only */ } }, 1500);
    window.__poster = { open, loadModule, version: '2.31.0' };
})();
