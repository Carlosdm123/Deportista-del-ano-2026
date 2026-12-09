"use strict";

function makeBrandStage(layer, names, lights = {}) {
    const svg = svgElement("svg", { class: "full-stage", viewBox: "0 0 1920 1080", "aria-hidden": "true" }, layer);
    svgElement("defs", {}, svg);
    return { svg, sprites: names.map((name) => motionGroup(svg, name, lights[name])) };
}

function flyOpacity(time, enter, full, leave, end) {
    return motionEase(time, enter, full) * (1 - motionEase(time, leave, end));
}

function addFlyShadow(svg, id, names, stdDeviation, offset, artworkTransform = null) {
    const filter = svgElement("filter", {
        id, filterUnits: "userSpaceOnUse", x: 1600, y: 10, width: 320, height: 185,
        "color-interpolation-filters": "sRGB"
    }, svg.querySelector("defs"));
    svgElement("feDropShadow", {
        dx: offset, dy: offset, stdDeviation, "flood-color": "#000", "flood-opacity": 72 / 255
    }, filter);
    const artwork = names.map((name) => svg.querySelector('[data-artwork="' + name + '"]'));
    const wrapper = svgElement("g", { filter: `url(#${id})` });
    svg.insertBefore(wrapper, artwork[0]);
    const content = artworkTransform ? svgElement("g", { transform: artworkTransform }, wrapper) : wrapper;
    content.append(...artwork);
}

function makeFlyGraphics(layer) {
    const dots = Array.from({ length: 7 }, (_, i) => "fly-comp-dot-" + (6 - i));
    // Keep each mark's internal choreography while giving neighbouring marks
    // their own entrance and exit. The outlines bridge the short interval.
    const marks = [
        // The white circle and EE share the same center. Keep the circle
        // underneath the logo during both handoffs, then let it contract.
        { names: ["fly-white-close-native"], timing: [29.04, 29.18, 29.82, 30] },
        { names: ["fly-white-open"], timing: [0, 0.15, 0.62, 0.82] },
        { names: ["fly-ee-full"], timing: [0.39, 0.73, 29.16, 29.48] },
        { names: ["fly-dda-first"], timing: [30.07, 30.66, 48.84, 49.55] },
        { names: ["fly-dda-second"], timing: [70.06, 70.67, 88.84, 89.55] },
        { names: [...dots, "fly-comp-name"], timing: [110.17, 110.87, 128.97, 129.69] },
        { names: ["fly-colombia-bottom"], timing: [90.11, 90.61, 109.15, 109.87] },
        { names: ["fly-colombia-top"], timing: [90.04, 90.52, 109.15, 109.87] },
        { names: ["fly-dda-words-bottom"], timing: [50.13, 50.64, 69.26, 69.82] },
        { names: ["fly-dda-words-top"], timing: [50.05, 50.56, 69.33, 69.9] }
    ];
    const { svg, sprites } = makeBrandStage(layer, marks.flatMap(({ names }) => names));
    addFlyShadow(svg, "fly-compensar-shadow", [...dots, "fly-comp-name"], 1, 0.7);
    // Scale both lines around the center of their combined artwork.
    addFlyShadow(svg, "fly-dda-type-shadow", ["fly-dda-words-bottom", "fly-dda-words-top"], 1.5, 1.06,
        "translate(1777.5 97.5) scale(1.05) translate(-1777.5 -97.5)");
    const before = svg.querySelector('[data-artwork="fly-colombia-bottom"]');
    const accents = [
        ["30", 30.02, 30.27, 31.15, 31.78],
        ["49", 48.95, 49.15, 49.53, 49.87],
        ["50", 50, 50.28, 51.41, 52.05],
        ["70", 69.91, 70.17, 71, 71.48],
        ["89", 88.95, 89.15, 89.53, 89.87],
        ["90", 90, 90.28, 91.41, 92.05]
    ].map(([phase, ...timing]) => ({ paint: motionContour(svg, "fly-outline-" + phase, before), timing }));
    return (time) => {
        const current = time % 130;
        let sprite = 0;
        for (const { names, timing } of marks) {
            const alpha = flyOpacity(current, ...timing);
            for (let i = 0; i < names.length; i++) sprites[sprite++](current, alpha);
        }
        for (const { paint, timing } of accents) paint(current, 0.72 * flyOpacity(current, ...timing));
    };
}

function frameLogoLights(names, duration, angle, intensity) {
    const tracks = names.map((name) => ddaTiming.assets[name]);
    const [start, end] = [Math.min(...tracks.map(({ from }) => from)), Math.max(...tracks.map(({ to }) => to))];
    const left = Math.min(...tracks.map(({ box }) => box[0]));
    const right = Math.max(...tracks.map(({ box }) => box[0] + box[2]));
    const top = Math.min(...tracks.map(({ box }) => box[1]));
    const bottom = Math.max(...tracks.map(({ box }) => box[1] + box[3]));
    const y = (top + bottom) / 2;
    const width = motionClamp((right - left) * 0.105, 15, 29);
    const padding = 2 * width + (bottom - top) / 2 * Math.abs(Math.tan(angle * Math.PI / 180));
    const frames = duration * 30;
    const edge = Math.round(frames * 0.14);
    const xAt = (frame) => motionLerp(left - padding, right + padding, frame / frames);
    const poses = [0, edge, frames - edge, frames].map((frame) =>
        [frame, xAt(frame), y, width, frame === 0 || frame === frames ? 0 : intensity]);

    // The pieces of each logo share one sweep, centered on its time on screen.
    return Object.fromEntries(names.map((name, i) => [name, {
        from: ((start + end) / 2 - tracks[i].from) * 30 - frames / 2,
        color: tracks[i].light?.color ?? [1, 0.98, 0.92],
        contrast: tracks[i].light?.contrast ?? (name.startsWith("frame-ceremony-") ? 0.34 : 0),
        angle,
        poses
    }]));
}

function frameSideReflections(svg, frameSource) {
    const defs = svg.querySelector("defs");
    const height = svg.viewBox.baseVal.height;
    const gradient = svgElement("radialGradient", { id: "frame-side-reflection" }, defs);
    for (const [offset, opacity] of [[0, 1], [0.16, 0.94], [0.32, 0.75], [0.48, 0.49], [0.64, 0.23], [0.80, 0.065], [0.92, 0.012], [1, 0]]) {
        svgElement("stop", { offset, "stop-color": "#fff", "stop-opacity": opacity }, gradient);
    }

    const reflections = svgElement("g", { display: "none" }, svg);
    const ellipse = { cy: 0, rx: 61.6, ry: 210, fill: "url(#frame-side-reflection)" };
    const [left, right] = [24, 1896].map((cx) => {
        // Use the frame's alpha so its transparent opening stays clear.
        const id = "frame-reflection-mask-" + cx;
        const x = Math.max(0, cx - ellipse.rx);
        const width = Math.min(1920, cx + ellipse.rx) - x;
        const mask = svgElement("mask", {
            id, maskUnits: "userSpaceOnUse", x, y: 0, width, height
        }, defs);
        mask.style.maskType = "alpha";
        svgElement("image", { href: frameSource, width: 1920, height }, mask);
        return svgElement("ellipse", { ...ellipse, cx, mask: `url(#${id})` }, reflections);
    });
    const firstPass = 14.2;
    const period = 15;
    const duration = 2.1;
    let visible = false;

    return (time) => {
        const phase = (time - firstPass) % period;
        if (time < firstPass || phase <= 0 || phase >= duration) {
            if (visible) reflections.setAttribute("display", "none");
            visible = false;
            return;
        }

        const progress = phase / duration;
        const down = motionLerp(-90, height + 90, progress);
        const fadeIn = motionEase(progress, 0, 0.1);
        const fadeOut = 1 - motionEase(down, height * 0.8, height);
        left.setAttribute("cy", (height - down).toFixed(2));
        right.setAttribute("cy", down.toFixed(2));
        reflections.setAttribute("opacity", (0.12 * fadeIn * fadeOut).toFixed(4));
        if (!visible) reflections.removeAttribute("display");
        visible = true;
    };
}

function makeFrameGraphics(layer) {
    const dots = Array.from({ length: 7 }, (_, i) => "frame-comp-dot-" + (6 - i));
    const ceremony = ["frame-ceremony-bottom", "frame-ceremony-top"];
    const dda = ["frame-dda-logo", "frame-dda-text"];
    const colombia = ["frame-colombia-bottom", "frame-colombia-top"];
    const sponsors = ["frame-ee-name", "frame-ee-line", ...dots, "frame-comp-name"];
    const lights = {
        ...frameLogoLights(ceremony, 1.8, -25, 62),
        ...frameLogoLights(dda, 2, -30, 54),
        ...frameLogoLights(colombia, 1.6, -22, 64),
        ...frameLogoLights(sponsors, 2.4, -18, 62)
    };
    const { svg, sprites } = makeBrandStage(layer, [
        "frame-ceremony-left", "frame-ceremony-right", ...ceremony, ...dda, ...colombia, ...sponsors
    ], lights);
    const entrances = [[dda, 0.95], [colombia, 0.85]].map(([names, duration]) => {
        const artwork = names.map((name) => svg.querySelector(`[data-artwork="${name}"]`));
        const group = svgElement("g");
        svg.insertBefore(group, artwork[0]);
        group.append(...artwork);
        const start = ddaTiming.assets[names[0]].from;
        return { group, start, duration };
    });
    const contours = svgElement("g");
    entrances[1].group.prepend(contours);
    const enter = motionContour(contours, "frame-contours-enter");
    const exit = motionContour(contours, "frame-contours-exit");
    const colombiaText = ddaTiming.assets["frame-colombia-top"];
    const entrance = ddaTiming.outlines["frame-contours-enter"];
    const departure = ddaTiming.outlines["frame-contours-exit"];
    const exitStart = colombiaText.to - 2;
    const contourFade = 0.9;
    const paintReflections = frameSideReflections(svg, layer.querySelector(".frameBase").getAttribute("src"));
    return (time) => {
        const current = time % 90;
        for (const paint of sprites) paint(current);
        for (const { group, start, duration } of entrances) {
            group.setAttribute("opacity", motionEase(current, start, start + duration).toFixed(4));
        }

        const [,,,, x, y, opacity] = sampleKeys(colombiaText.poses, (current - colombiaText.from) * 30);
        if (current >= colombiaText.from && current < colombiaText.to) {
            contours.setAttribute("transform", `translate(${x} ${y})`);
        }
        const entranceTail = 1 - motionEase(current, entrance.to - contourFade, entrance.to);
        enter(current, opacity * entranceTail, entranceTail);

        const exitProgress = (current - exitStart) / (colombiaText.to - exitStart);
        const departureTail = 1 - motionEase(current, colombiaText.to - contourFade, colombiaText.to);
        exit(motionLerp(departure.from, departure.to, exitProgress), opacity * departureTail, departureTail);

        paintReflections(time);
    };
}
