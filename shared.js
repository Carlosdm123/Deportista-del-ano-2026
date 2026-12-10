"use strict";

const FRAME_FADE_MS = 550;
const CLOCK_SLIDE_MS = 1100;

const DDA = Object.freeze({
    channels: Object.freeze({
        titles: "dda-2026-titulos",
        mosca: "dda-2026-mosca",
        frame: "dda-2026-marco",
        ticker: "dda-2026-ticker",
        security: "dda-2026-seguridad",
        validation: "dda-2026-validacion"
    }),
    graphicLayers: Object.freeze(["titles", "mosca", "frame", "ticker"]),
    roleDuration: 10000,
    frameFadeMs: FRAME_FADE_MS,
    clockSlideMs: CLOCK_SLIDE_MS,
    clockRestartMs: 5000,
    graphicExitMs: Object.freeze({ frame: CLOCK_SLIDE_MS + FRAME_FADE_MS, mosca: 260, ticker: 650 })
});

function graphicIntent(layer, data) {
    switch (layer) {
        case "frame": return data.action === "on" && Number.isFinite(data.endsAt);
        case "mosca": return data.action === "on";
        case "ticker":
            return data.action === "show" && Array.isArray(data.notes) &&
                data.notes.some((note) => String(note).trim());
        default: return null;
    }
}

function makeGraphicInterlock() {
    const visibleUntil = { frame: 0, mosca: 0, ticker: 0 };
    let frameDeadline = 0;
    return {
        blockedUntil(layer, now, endsAt = Infinity) {
            if (layer === "frame") {
                return Math.max(visibleUntil.mosca, endsAt > now ? visibleUntil.ticker : 0);
            }
            if (layer === "mosca") return visibleUntil.frame;
            if (layer === "ticker") return Math.min(visibleUntil.frame, frameDeadline);
            return 0;
        },
        update(layer, enabled, now, endsAt = Infinity) {
            if (layer === "frame" && enabled) frameDeadline = endsAt;
            if (enabled) visibleUntil[layer] = Infinity;
            else if (visibleUntil[layer] === Infinity) visibleUntil[layer] = now + DDA.graphicExitMs[layer];
        }
    };
}

function frameCountdownDeadline(data) {
    return data.endsAt === data.countdownStartsAt ? 0 : data.endsAt;
}

function formatFrameCountdown(remaining) {
    const seconds = Math.max(0, Math.ceil(remaining / 1000));
    const minutesText = String(Math.floor(seconds / 60)).padStart(2, "0");
    const secondsText = String(seconds % 60).padStart(2, "0");
    return minutesText + ":" + secondsText;
}
