"use strict";

function sampleKeys(keys, frame) {
    if (frame <= keys[0][0]) return keys[0].slice(1);
    const last = keys.length - 1;
    if (frame >= keys[last][0]) return keys[last].slice(1);
    let lower = 0;
    let upper = last;
    while (upper - lower > 1) {
        const middle = Math.floor((lower + upper) / 2);
        if (keys[middle][0] <= frame) lower = middle;
        else upper = middle;
    }
    const a = keys[lower], b = keys[upper];
    const fraction = (frame - a[0]) / (b[0] - a[0]);
    return a.slice(1).map((value, i) => motionLerp(value, b[i + 1], fraction));
}

const aeLightProfile = [
    [-1.94, 0], [-1.65, 0.052], [-1.4, 0.119], [-1.14, 0.218], [-0.88, 0.355],
    [-0.62, 0.502], [-0.37, 0.68], [-0.17, 0.844], [0, 1],
    [0.17, 0.844], [0.37, 0.68], [0.62, 0.502], [0.88, 0.355], [1.14, 0.218],
    [1.4, 0.119], [1.65, 0.052], [1.94, 0]
];

function sourceLight(parent, id, base = null, lightColor = [1, 1, 1]) {
    const gradient = svgElement("linearGradient", { id, gradientUnits: "userSpaceOnUse" }, parent);
    const stops = aeLightProfile.map(([position]) =>
        svgElement("stop", { offset: (position + 1.94) / 3.88 }, gradient));
    const color = "rgb(" + lightColor.map((value) => Math.round(value * 255)).join(",") + ")";
    let previousAmount;

    return (x, y, width, intensity, direction = -18) => {
        if (intensity <= 0 && previousAmount === 0) return;
        if (intensity > 0) {
            const radians = direction * Math.PI / 180;
            const dx = Math.cos(radians) * width * 1.94;
            const dy = Math.sin(radians) * width * 1.94;
            for (const [name, value] of Object.entries({ x1: x - dx, x2: x + dx, y1: y - dy, y2: y + dy })) {
                gradient.setAttribute(name, value);
            }
        }
        if (previousAmount === intensity) return;
        for (const [i, [, power]] of aeLightProfile.entries()) {
            const amount = intensity * power / 100;
            if (base) {
                const rgb = base.map((value, c) => Math.min(255, Math.round(value + amount * lightColor[c] * 255)));
                stops[i].setAttribute("stop-color", "rgb(" + rgb.join(",") + ")");
            } else {
                stops[i].setAttribute("stop-color", color);
                stops[i].setAttribute("stop-opacity", amount.toFixed(4));
            }
        }
        previousAmount = intensity;
    };
}

function motionGroup(svg, key, light = ddaTiming.assets[key].light) {
    const track = ddaTiming.assets[key];
    const defs = svg.querySelector("defs");
    const [x, y, width, height] = track.box;
    const href = "assets/motion/keyframes/" + track.url;
    const group = svgElement("g", { "data-artwork": key, display: "none" }, svg);
    let shadowImage;
    if (track.shadow) {
        const [x, y, width, height] = track.shadow.box;
        shadowImage = svgElement("image", { href: "assets/motion/keyframes/" + track.shadow.url, x, y, width, height }, group);
    }
    const image = svgElement("image", { href, x, y, width, height }, group);
    let clip;
    if (track.clip) {
        const path = svgElement("clipPath", { id: key + "-clip" }, defs);
        clip = svgElement("polygon", {}, path);
        group.setAttribute("clip-path", `url(#${key}-clip)`);
    }

    let lamp, imageMask, maskSource, lampRect, shade, shadeRect;
    if (light) {
        const bounds = { x, y, width, height };
        imageMask = svgElement("mask", { id: key + "-alpha", maskUnits: "userSpaceOnUse", ...bounds }, defs);
        imageMask.style.maskType = "alpha";
        maskSource = svgElement("image", { href, x, y, width, height }, imageMask);
        lamp = sourceLight(defs, key + "-light", null, light.color);
        if (light.contrast) {
            // The additive highlight alone is invisible on white lettering.
            shade = sourceLight(defs, key + "-light-shade", null, [0.12, 0.18, 0.24]);
            shadeRect = svgElement("rect", {
                ...bounds, fill: `url(#${key}-light-shade)`,
                mask: `url(#${key}-alpha)`, display: "none"
            }, group);
        }
        lampRect = svgElement("rect", {
            ...bounds, fill: `url(#${key}-light)`,
            mask: `url(#${key}-alpha)`, display: "none"
        }, group);
        group.style.isolation = "isolate";
        lampRect.style.mixBlendMode = "plus-lighter";
    }

    let visible = false;
    let previousMatrix = "";
    let previousOpacity = -1;

    function hide() {
        if (visible) group.setAttribute("display", "none");
        visible = false;
    }

    return (time, strength = 1) => {
        if (strength <= 0 || time < track.from || time >= track.to) {
            hide();
            return;
        }
        const localFrame = (time - track.from) * 30;
        const pose = sampleKeys(track.poses, localFrame);
        const alpha = (pose[6] * strength).toFixed(4);
        if (alpha < 0.001 || Math.abs(pose[0]) + Math.abs(pose[1]) < 0.0001) {
            hide();
            return;
        }
        const matrix = `matrix(${pose.slice(0, 6).map((value) => value.toFixed(4)).join(" ")})`;
        if (matrix !== previousMatrix) {
            image.setAttribute("transform", matrix);
            if (shadowImage) shadowImage.setAttribute("transform", matrix);
            if (maskSource) {
                maskSource.setAttribute("transform", matrix);
                const [a, b, c, d, tx, ty] = pose;
                const bounds = {
                    x: a * x + c * y + tx + Math.min(0, a * width) + Math.min(0, c * height),
                    y: b * x + d * y + ty + Math.min(0, b * width) + Math.min(0, d * height),
                    width: Math.abs(a * width) + Math.abs(c * height),
                    height: Math.abs(b * width) + Math.abs(d * height)
                };
                for (const node of [imageMask, lampRect, shadeRect]) {
                    if (node) for (const [key, value] of Object.entries(bounds)) node.setAttribute(key, value);
                }
            }
            previousMatrix = matrix;
        }
        if (alpha !== previousOpacity) {
            group.setAttribute("opacity", alpha);
            previousOpacity = alpha;
        }
        if (!visible) group.removeAttribute("display");
        visible = true;

        if (clip) {
            const points = sampleKeys(track.clip, localFrame);
            let path = "";
            for (let i = 0; i < points.length; i += 2) path += points[i] + "," + points[i + 1] + " ";
            clip.setAttribute("points", path);
        }
        if (lamp) {
            const lightFrame = localFrame - light.from;
            const poses = light.poses;
            if (lightFrame < 0 || lightFrame >= poses[poses.length - 1][0]) {
                lampRect.setAttribute("display", "none");
                shadeRect?.setAttribute("display", "none");
                return;
            }
            const [x, y, width, intensity] = sampleKeys(poses, lightFrame);
            if (intensity > 0.01) {
                lampRect.removeAttribute("display");
                lamp(x, y, width, intensity, light.angle);
                if (shade) {
                    shadeRect.removeAttribute("display");
                    shade(x - 1.65 * width, y, width * 0.68, intensity * light.contrast, light.angle);
                }
            } else {
                lampRect.setAttribute("display", "none");
                shadeRect?.setAttribute("display", "none");
            }
        }
    };
}

function motionContour(svg, name, before = null) {
    const track = ddaTiming.outlines[name];
    const group = svgElement("g", { "data-contour": name, display: "none" }, svg);
    if (before) svg.insertBefore(group, before);
    const strokes = titleStrokes(track.shapes, group);
    let visible = false;
    return (time, strength = 1, span = 1) => {
        if (strength <= 0 || time < track.from || time >= track.to) {
            if (visible) group.setAttribute("display", "none");
            visible = false;
            return;
        }
        const pose = sampleKeys(track.poses, (time - track.from) * 30);
        if (!visible) group.removeAttribute("display");
        visible = true;
        group.setAttribute("opacity", (pose[6] * strength).toFixed(4));
        group.setAttribute("transform", "matrix(" + pose.slice(0, 6).join(" ") + ")");
        drawStrokes(strokes, time, span);
    };
}
