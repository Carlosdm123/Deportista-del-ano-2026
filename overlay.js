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
let countdownBlink = null;
const countdownBlinkPeriod = 1000;
const countdownBlinkCycles = 3;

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
let frameSession = null;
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
    if (remaining > 0) {
        countdownTimer = setTimeout(drawClockText, remaining % 1000 || 1000);
        return;
    }

    const expiredFor = -remaining;
    if (expiredFor >= countdownBlinkPeriod * countdownBlinkCycles) {
        clockArtwork.classList.remove("active");
        return;
    }
    countdownBlink = clockDigits.animate([
        { opacity: 1, offset: 0 },
        { opacity: 1, offset: 0.45 },
        { opacity: 0.15, offset: 0.55 },
        { opacity: 0.15, offset: 0.85 },
        { opacity: 1, offset: 1 }
    ], { duration: countdownBlinkPeriod, iterations: countdownBlinkCycles });
    countdownBlink.currentTime = expiredFor;
    countdownBlink.onfinish = () => clockArtwork.classList.remove("active");
}

function resetCountdownAnimation() {
    clearTimeout(countdownTimer);
    if (countdownBlink) {
        countdownBlink.onfinish = null;
        countdownBlink.cancel();
        countdownBlink = null;
    }
}

function paintFrame(now) {
    if (frameStart === null) return;
    drawFrame(Math.max(0, (now - frameStart) / 1000));
}

function showFrame(data, restoredSentAt) {
    if (data.action === "on" && Number.isFinite(data.endsAt)) {
        clearTimeout(frameExitTimer);
        clearTimeout(frameFadeTimer);
        clearTimeout(clockResumeTimer);
        resetCountdownAnimation();
        frameExitTimer = frameFadeTimer = null;

        const now = Date.now();
        const animationNow = performance.now();
        if (frameStart === null || frameSession !== data.startedAt) {
            frameSession = data.startedAt;
            const elapsedBeforePublish = Math.max(0, (data.sentAt - data.startedAt) || 0);
            frameStart = restoredSentAt === null ? animationNow : restoredSentAt - elapsedBeforePublish;
        }
        paintFrame(animationNow);
        frame.classList.add("active");

        const revealClock = () => {
            clockResumeTimer = null;
            frameEndsAt = data.endsAt;
            clockArtwork.classList.add("active");
            drawClockText();
        };
        const wait = (data.countdownStartsAt ?? now) - now;
        if (frameCountdownDeadline(data) === 0) {
            clockArtwork.classList.remove("active");
        } else if (wait > 0) {
            clockArtwork.classList.remove("active");
            clockResumeTimer = setTimeout(revealClock, wait);
        } else {
            revealClock();
        }
    } else if (frame.classList.contains("active") && frameExitTimer === null) {
        clearTimeout(clockResumeTimer);
        clockResumeTimer = null;
        resetCountdownAnimation();
        clockArtwork.classList.remove("active");
        frameExitTimer = setTimeout(() => {
            frameExitTimer = null;
            frame.classList.remove("active");
            frameFadeTimer = setTimeout(() => {
                frameFadeTimer = null;
                frameStart = null;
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
    activeTitle.exitsAt ??= performance.now();
    scheduleMotion();
}

const titleExitMs = { role: 610, banner: 1900 };

function startTitle(data, duration, restoredStart) {
    nextTitle = null;
    clearTitle();
    if (data.kind === "role" && restoredStart !== null &&
        performance.now() >= restoredStart + duration + titleExitMs.role) return;
    titleLayers[data.kind].classList.add("active");
    titleGraphics[data.kind].setText(data);
    const now = performance.now();
    const startsAt = restoredStart ?? now;
    activeTitle = {
        kind: data.kind, startsAt, endsAt: startsAt + duration, sentAt: data.sentAt, exitsAt: null
    };
    paintTitle(now);
    scheduleMotion();
}

function showTitle(data, restoredSentAt) {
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
    const lead = Math.max(0, (data.startsAt - data.sentAt) || 0);
    const duration = data.endsAt > data.startsAt ? data.endsAt - data.startsAt : DDA.roleDuration;
    const now = performance.now();
    const restoredStart = restoredSentAt === null ? null : restoredSentAt + lead;
    let delay = restoredStart === null ? 0 : restoredStart - now;
    if (activeTitle) {
        hideTitle();
        const exitRemaining = titleExitMs[activeTitle.kind] - (now - activeTitle.exitsAt);
        delay = Math.max(delay, exitRemaining, restoredStart === null ? lead : 0);
    }
    if (delay > 0) {
        nextTitle = { kind: data.kind, timer: setTimeout(() => startTitle(data, duration, restoredStart), delay) };
        return;
    }
    startTitle(data, duration, restoredStart);
}

function paintTitle(now) {
    const state = activeTitle;
    if (!state) return;
    if (state.kind === "role" && now >= state.endsAt) state.exitsAt ??= state.endsAt;
    const exitDuration = titleExitMs[state.kind];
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
    const now = performance.now();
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

function receive(layer, data, restoredSentAt = null) {
    if (!data || typeof data !== "object") return;
    const enabled = graphicIntent(layer, data);
    if (enabled !== null) {
        clearTimeout(pendingGraphics.get(layer));
        pendingGraphics.delete(layer);
        const now = Date.now();
        const deadline = frameCountdownDeadline(data);
        const blockedUntil = graphicInterlock.blockedUntil(layer, now, deadline);
        if (enabled && blockedUntil > now) {
            // A command may arrive before the other layer has finished its exit.
            if (Number.isFinite(blockedUntil)) {
                pendingGraphics.set(layer, setTimeout(() => receive(layer, data, restoredSentAt), blockedUntil - now));
            }
            return;
        }
        graphicInterlock.update(layer, enabled, now, deadline);
    }
    switch (layer) {
        case "titles":
            showTitle(data, restoredSentAt);
            break;
        case "frame":
            showFrame(data, restoredSentAt);
            break;
        case "mosca":
            moscaStart = enabled ? (restoredSentAt ?? performance.now()) : null;
            if (enabled) drawFly(Math.max(0, (performance.now() - moscaStart) / 1000));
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
const localTimeOrigin = Date.now() - performance.now();
stage.classList.toggle("with-test-background", params.get("fondo") === "prueba");
if (params.get("preview") === "1") {
    window.addEventListener("message", ({ origin, source, data }) => {
        if (origin === location.origin && source === parent && data?.source === "dda-control") {
            if (data.layer === "test-background") {
                stage.classList.toggle("with-test-background", data.data?.enabled === true);
            } else {
                const sentAt = data.data?.sentAt;
                const restoredSentAt = sentAt < localTimeOrigin ? sentAt - localTimeOrigin : null;
                receive(data.layer, data.data, restoredSentAt);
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
            subscribeToGraphics(ably);
        };
        document.head.appendChild(script);
    }
}

function subscribeToGraphics(ably) {
    // Translate Ably's timestamps to the browser's animation clock for restored graphics.
    let serverTimeOrigin = localTimeOrigin;
    const requestedAt = performance.now();
    const fallback = setTimeout(subscribe, 1500);
    let subscribed = false;
    ably.time((error, serverTime) => {
        if (!error && Number.isFinite(serverTime)) {
            serverTimeOrigin = serverTime - (requestedAt + performance.now()) / 2;
        }
        clearTimeout(fallback);
        subscribe();
    });

    function subscribe() {
        if (subscribed) return;
        subscribed = true;
        for (const layer of DDA.graphicLayers) {
            const channel = ably.channels.get(DDA.channels[layer], { params: { rewind: "1" } });
            channel.subscribe(({ data, timestamp }) => {
                const restoredSentAt = timestamp < serverTimeOrigin ? timestamp - serverTimeOrigin : null;
                receive(layer, data, restoredSentAt);
            }, (error) => {
                if (error) console.error("No se pudo conectar la capa del overlay:", layer, error.code);
            });
        }
    }
}
