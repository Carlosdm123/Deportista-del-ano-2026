"use strict";

const stage = document.getElementById("stage");
const frame = document.getElementById("frame");
const { frameFadeMs, clockSlideMs } = DDA;
frame.style.setProperty("--frame-fade", frameFadeMs + "ms");
const clockPlate = document.getElementById("clockPlate");
const clockArtwork = document.getElementById("clockArtwork");
clockArtwork.style.setProperty("--clock-slide", clockSlideMs + "ms");
const clockDigits = document.getElementById("clockDigits");
const frameClock = document.getElementById("frameClock");
const mosca = document.getElementById("mosca");
const titleLayers = {
    role: document.getElementById("role"),
    banner: document.getElementById("banner")
};
const titleGraphics = {
    role: makeRoleGraphics(titleLayers.role.querySelector("svg")),
    banner: makeBannerGraphics(titleLayers.banner.querySelector("svg"))
};
const drawFly = makeFlyGraphics(mosca);
const drawFrame = makeFrameGraphics(frame);

let activeTitle = null;
let nextTitle = null;
let frameEndsAt = null;
let countdownTimer = null;

const [plateX, plateY, plateWidth, plateHeight] = clockMotion.plate.box;
const plateExtension = 120;
const clockCenterX = 1567;
const clockCenterY = plateY + plateHeight / 2;
const clockDigitScale = 1.13;
Object.assign(clockPlate.style, { left: (plateX - plateExtension) + "px", top: plateY + "px" });
clockPlate.width = plateWidth + plateExtension;
clockPlate.height = plateHeight;

function drawClockDigits(value) {
    const { size, kerning, glyphs } = clockMotion.number.atlas;
    const run = Array.from(value, (char, index) => {
        const previous = value[index - 1] || "";
        return { glyph: glyphs[char], spacing: kerning[previous + char] || 0 };
    });
    const advance = run.reduce((sum, { glyph, spacing }) => sum + glyph[5] + spacing, 0);
    const top = Math.min(...run.map(({ glyph }) => glyph[4]));
    const bottom = Math.max(...run.map(({ glyph }) => glyph[4] + glyph[2]));
    const centerY = (top + bottom) / 2;
    clockDigits.setAttribute("transform",
        `translate(${clockCenterX} ${clockCenterY}) scale(${clockDigitScale}) translate(0 ${-centerY})`);
    let x = -advance / 2;
    clockDigits.replaceChildren();
    for (const { glyph, spacing } of run) {
        const [atlasX, width, height, left, top, glyphAdvance] = glyph;
        x += spacing;
        const slot = svgElement("svg", { x: x + left, y: top, width, height, viewBox: `${atlasX} 0 ${width} ${height}` }, clockDigits);
        svgElement("image", { href: "assets/motion/clock-digits.webp", x: 0, y: 0, width: size[0], height: size[1] }, slot);
        x += glyphAdvance;
    }
}
let frameStart = null;
let frameFadeTimer = null;
let frameExitTimer = null;
let clockResumeTimer = null;
let moscaStart = null;
let motionTimer = null;

function fitStage() {
    const scale = Math.min(innerWidth / 1920, innerHeight / 1080);
    const x = (innerWidth - 1920 * scale) / 2;
    const y = (innerHeight - 1080 * scale) / 2;
    stage.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
}

window.addEventListener("resize", fitStage);
fitStage();

function drawClockText() {
    const remaining = frameEndsAt - Date.now();
    const value = formatFrameCountdown(remaining);
    if (frameClock.dataset.drawn !== value) {
        frameClock.value = value;
        frameClock.dataset.drawn = value;
        drawClockDigits(value);
    }
    if (remaining > 0) countdownTimer = setTimeout(drawClockText, remaining % 1000 || 1000);
}

function paintFrame(now) {
    if (frameStart === null) return;
    drawFrame(Math.max(0, (now - frameStart) / 1000));
}

function showFrame(data) {
    if (data.action === "on" && Number.isFinite(data.endsAt)) {
        clearTimeout(frameExitTimer);
        clearTimeout(frameFadeTimer);
        clearTimeout(clockResumeTimer);
        frameExitTimer = frameFadeTimer = null;

        const now = Date.now();
        frameStart = data.startedAt || data.sentAt || now;
        paintFrame(now);
        frame.classList.add("active");

        const revealClock = () => {
            clockResumeTimer = null;
            clearTimeout(countdownTimer);
            frameEndsAt = data.endsAt;
            drawClockText();
            clockArtwork.classList.add("active");
        };
        const wait = (data.countdownStartsAt ?? now) - now;
        if (wait > 0) {
            clockArtwork.classList.remove("active");
            clockResumeTimer = setTimeout(revealClock, wait);
        } else {
            revealClock();
        }
    } else if (frame.classList.contains("active") && frameExitTimer === null) {
        clearTimeout(clockResumeTimer);
        clockResumeTimer = null;
        clockArtwork.classList.remove("active");
        frameExitTimer = setTimeout(() => {
            frameExitTimer = null;
            frame.classList.remove("active");
            frameFadeTimer = setTimeout(() => {
                frameFadeTimer = null;
                frameStart = null;
                clearTimeout(countdownTimer);
                scheduleMotion();
            }, frameFadeMs);
        }, clockSlideMs);
    }
    scheduleMotion();
}

function clearTitle() {
    if (!activeTitle) return;
    titleLayers[activeTitle.kind].classList.remove("active");
    activeTitle = null;
}

function hideTitle(kind) {
    if (!activeTitle || (kind && activeTitle.kind !== kind)) return;
    activeTitle.exitsAt ??= Date.now();
    scheduleMotion();
}

function startTitle(data) {
    nextTitle = null;
    const startsAt = data.startsAt || data.sentAt || Date.now();
    const endsAt = data.endsAt ?? startsAt + DDA.roleDuration;
    if (data.kind === "role" && Date.now() >= endsAt + 610) {
        clearTitle();
        return;
    }
    clearTitle();
    titleLayers[data.kind].classList.add("active");
    titleGraphics[data.kind].setText(data);
    activeTitle = {
        kind: data.kind, startsAt, endsAt, sentAt: data.sentAt, exitsAt: null
    };
    scheduleMotion();
}

function showTitle(data) {
    if (data.action !== "show") {
        if (!data.kind || nextTitle?.kind === data.kind) {
            clearTimeout(nextTitle?.timer);
            nextTitle = null;
        }
        hideTitle(data.kind);
        return;
    }
    if (data.kind !== "role" && data.kind !== "banner") return;
    if (data.kind === "role" ? !data.name : !data.text) return;
    if (activeTitle?.kind === data.kind && activeTitle.sentAt === data.sentAt) return;
    clearTimeout(nextTitle?.timer);
    const delay = Number(data.startsAt) - Date.now();
    if (delay > 0) {
        hideTitle();
        nextTitle = { kind: data.kind, timer: setTimeout(() => startTitle(data), delay) };
        return;
    }
    startTitle(data);
}

function paintTitle(now) {
    const state = activeTitle;
    if (!state) return;
    if (state.kind === "role" && now >= state.endsAt) state.exitsAt ??= state.endsAt;
    const exitDuration = state.kind === "role" ? 610 : 1900;
    if (state.exitsAt !== null && now - state.exitsAt >= exitDuration) {
        clearTitle();
        return;
    }
    const wallTime = Math.max(0, (now - state.startsAt) / 1000);
    const time = state.exitsAt === null ? wallTime :
        (state.kind === "role" ? 10 : 18.13) + (now - state.exitsAt) / 1000;
    titleGraphics[state.kind].draw(time, state.exitsAt !== null);
}

function scheduleMotion() {
    const active = activeTitle || moscaStart !== null || frameStart !== null;
    if (!active) {
        clearTimeout(motionTimer);
        motionTimer = null;
    } else if (motionTimer === null) {
        motionTimer = setTimeout(drawMotion, 1000 / 30);
    }
}

function drawMotion() {
    motionTimer = null;
    const now = Date.now();
    paintTitle(now);
    if (moscaStart !== null) drawFly(Math.max(0, (now - moscaStart) / 1000));
    paintFrame(now);
    scheduleMotion();
}

Promise.allSettled([
    document.fonts.load('700 50px "lft-etica-condensed"'),
    document.fonts.load('600 33px "lft-etica-condensed"'),
    document.fonts.load('600 55px "lft-etica-compressed"'),
    document.fonts.load("700 50px DDACondensed"),
    document.fonts.load("600 33px DDACondensed"),
    document.fonts.load("600 55px DDACompressed"),
    document.fonts.load('400 33px "lft-etica-condensed"'),
    document.fonts.load('400 55px "lft-etica-compressed"'),
    document.fonts.load('600 50px "LFT Etica"')
]).then(() => {
    if (activeTitle) titleGraphics[activeTitle.kind].fit();
});

const graphicInterlock = makeGraphicInterlock();
const pendingGraphics = new Map();

function receive(layer, data) {
    if (!data || typeof data !== "object") return;
    const enabled = graphicIntent(layer, data);
    if (enabled !== null) {
        clearTimeout(pendingGraphics.get(layer));
        pendingGraphics.delete(layer);
        const now = Date.now();
        const blockedUntil = graphicInterlock.blockedUntil(layer);
        if (enabled && blockedUntil > now) {
            // A command may arrive before the other layer has finished its exit.
            if (Number.isFinite(blockedUntil)) {
                pendingGraphics.set(layer, setTimeout(() => receive(layer, data), blockedUntil - now));
            }
            return;
        }
        graphicInterlock.update(layer, enabled, now);
    }
    switch (layer) {
        case "titles":
            showTitle(data);
            break;
        case "frame":
            showFrame(data);
            break;
        case "mosca":
            moscaStart = enabled ? (data.sentAt || Date.now()) : null;
            mosca.classList.toggle("active", moscaStart !== null);
            scheduleMotion();
            break;
        case "ticker":
            if (enabled) showTicker(data.notes);
            else hideTicker();
            break;
    }
}
const params = new URLSearchParams(location.search);
stage.classList.toggle("with-test-background", params.get("fondo") === "prueba");
if (params.get("preview") === "1") {
    window.addEventListener("message", ({ origin, source, data }) => {
        if (origin === location.origin && source === parent && data?.source === "dda-control") {
            if (data.layer === "test-background") {
                stage.classList.toggle("with-test-background", data.data?.enabled === true);
            } else {
                receive(data.layer, data.data);
            }
        }
    });
} else {
    const access = new URLSearchParams(location.hash.slice(1));
    const key = access.get("key");
    const token = access.get("token");
    if (key || token) {
        const script = document.createElement("script");
        script.src = "https://cdn.ably.com/lib/ably.min-1.js";
        script.onload = () => {
            const ably = new Ably.Realtime(key ? { key } : { token });
            for (const layer of DDA.graphicLayers) {
                const channel = ably.channels.get(DDA.channels[layer], { params: { rewind: "1" } });
                channel.subscribe(({ data }) => receive(layer, data), (error) => {
                    if (error) console.error("No se pudo conectar la capa del overlay:", layer, error.code);
                });
            }
        };
        document.head.appendChild(script);
    }
}
