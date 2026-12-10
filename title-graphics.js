"use strict";

const svgNS = "http://www.w3.org/2000/svg";
const bannerBackground = [24, 48, 71];
const motionClamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const motionLerp = (from, to, fraction) => from + (to - from) * fraction;
const motionEase = (time, from, to) => {
    const value = motionClamp((time - from) / (to - from));
    return value * value * (3 - 2 * value);
};

function svgElement(tag, attrs = {}, parent) {
    const element = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
    if (parent) parent.append(element);
    return element;
}

function titleStrokes(shapes, parent) {
    return shapes.flatMap((shape) => shape.segments.map(([start, length, offset, rate, alpha]) => {
        const element = svgElement("path", {
            d: shape.d, stroke: shape.stroke, "stroke-width": shape.width, "stroke-opacity": alpha,
            fill: "none", pathLength: 100, "stroke-linecap": "round"
        }, parent);
        return { element, start, length, offset, rate };
    }));
}

function drawStrokes(strokes, time, factor = 1) {
    for (const { element, start, length, offset, rate } of strokes) {
        const span = length * factor;
        element.style.visibility = span > 0.01 ? "" : "hidden";
        if (span <= 0.01) continue;
        element.style.strokeDasharray = span.toFixed(3) + " " + (100 - span).toFixed(3);
        element.style.strokeDashoffset = (-((offset + rate * time + start * factor) % 100)).toFixed(3);
    }
}

function titleGroup(svg, id) {
    const root = svgElement("g", { id }, svg);
    return root;
}

function titleText(root, x, y, className) {
    return svgElement("text", { x, y, class: className, "xml:space": "preserve" }, root);
}

function hasFontWeight(family, weight) {
    return Array.from(document.fonts).some((face) => face.family.replace(/["']/g, "") === family &&
        face.weight === String(weight) && face.status === "loaded");
}

function fittedText(element, text, maximum, width = null) {
    element.textContent = text;
    element.removeAttribute("textLength");
    const fitted = Math.min(maximum, width ?? element.getComputedTextLength());
    if (fitted > 0) {
        element.setAttribute("textLength", fitted);
        element.setAttribute("lengthAdjust", "spacingAndGlyphs");
    }
    return fitted;
}

function sourceFontMetrics(text, face, size, factor = 1) {
    const metrics = ddaTiming.fontMetrics[face];
    return Array.from(text, (char) => metrics[char] ?? 0.51).reduce((sum, width) => sum + width, 0) * size * factor;
}

function setSemiboldFallback(element, web, local) {
    const availableOnWeb = hasFontWeight(web, 600);
    const availableLocally = hasFontWeight(local, 600);
    const exact = availableOnWeb || availableLocally;
    element.style.fontFamily = availableLocally && !availableOnWeb ? local : "";
    element.classList.toggle("semibold-proxy", !exact && hasFontWeight(web, 400));
    return exact;
}

const textMeasure = document.createElement("canvas").getContext("2d");

function roleInk(textElement, content, widthLimit, x, baseline, estimatedWidth = null, alignRight = false) {
    textElement.textContent = content;
    textElement.removeAttribute("textLength");
    const style = getComputedStyle(textElement);
    textMeasure.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const ink = textMeasure.measureText(content);
    const inkWidth = ink.actualBoundingBoxLeft + ink.actualBoundingBoxRight;
    const rawWidth = estimatedWidth ?? inkWidth;
    const scale = rawWidth > 0 ? Math.min(1, widthLimit / rawWidth) : 1;
    const width = rawWidth * scale;
    if (alignRight) x -= width;
    if (estimatedWidth !== null && estimatedWidth > 0) {
        textElement.setAttribute("textLength", estimatedWidth);
        textElement.setAttribute("lengthAdjust", "spacingAndGlyphs");
    }
    textElement.setAttribute("x", x + ink.actualBoundingBoxLeft);
    textElement.setAttribute("y", baseline);
    textElement.setAttribute("transform", `translate(${x} ${baseline}) scale(${scale}) translate(${-x} ${-baseline})`);
    return { width, scale, top: baseline - ink.actualBoundingBoxAscent * scale, bottom: baseline + ink.actualBoundingBoxDescent * scale };
}

function makeRoleGraphics(svg) {
    const stageWidth = svg.viewBox.baseVal.width;
    const defs = svgElement("defs", {}, svg);
    const surnameLight = sourceLight(defs, "surname-light", [17, 27, 41]);
    const roleLight = sourceLight(defs, "role-light", [17, 27, 41]);
    const lines = titleGroup(svg, "role-lines");
    const yellowShapes = ddaGeometry.roleShapes.filter(({ stroke }) => stroke === "#ffc700");
    const upperShapes = ddaGeometry.roleShapes.filter(({ stroke }) => stroke !== "#ffc700");
    const strokes = titleStrokes(upperShapes, lines);
    const lowerLine = titleGroup(lines, "role-line-yellow");
    const lowerStrokes = titleStrokes(yellowShapes, lowerLine);
    strokes.push(...lowerStrokes);
    const lowerLineTop = lowerLine.getBBox().y;
    const name = titleGroup(svg, "role-name");
    const nameText = titleText(name, 150, 626.65, "role-name-text");
    nameText.setAttribute("stroke", `rgb(${bannerBackground.join(", ")})`);
    nameText.setAttribute("stroke-width", "3.5");
    nameText.setAttribute("stroke-linejoin", "round");
    nameText.setAttribute("paint-order", "stroke");
    const surname = titleGroup(svg, "role-surname");
    const surnameBox = svgElement("rect", { x: 150, y: 648, height: 49.5, fill: "#fff" }, surname);
    const surnameText = titleText(surname, 160, 692.27, "role-surname-text");
    surnameText.setAttribute("fill", "url(#surname-light)");
    const role = titleGroup(svg, "role-description");
    const roleBox = svgElement("rect", { x: 150, y: 723.63, height: 52, fill: "url(#role-light)" }, role);
    const roleText = titleText(role, 160, 761.43, "role-description-text");

    let surnameWidth = 0;
    let roleWidth = 0;
    let surnameCenter = 674.12;
    let roleCenter = 749.63;
    let words = [];
    let description = "";
    let alignRight = false;

    function setText(data) {
        alignRight = data.alignRight === true;
        words = String(data.name ?? "").trim().toLocaleUpperCase("es-CO").split(/\s+/);
        description = String(data.role ?? "").replace(/\p{L}/u, (letter) => letter.toLocaleUpperCase("es-CO"));
        fit();
    }

    function fit() {
        const exactBold = hasFontWeight("lft-etica-condensed", 700) || hasFontWeight("DDACondensed", 700);
        const exactRole = setSemiboldFallback(roleText, "lft-etica-condensed", "DDACondensed");
        const family = "LFTEticaCondensed-Bold";
        const nameEdge = alignRight ? stageWidth - 150 : 150;
        const textEdge = alignRight ? stageWidth - 160 : 160;
        const last = words.slice(1).join(" ");
        const familyInk = roleInk(surnameText, last, 650, textEdge, 692.274,
            exactBold ? null : sourceFontMetrics(last, family, 50, 0.985), alignRight);
        surnameWidth = familyInk.width;
        const surnameTop = familyInk.top - 4.5 * familyInk.scale;
        const surnameBottom = familyInk.bottom + 7.5 * familyInk.scale;
        surnameCenter = (familyInk.top + familyInk.bottom) / 2;
        surnameBox.setAttribute("x", textEdge - (alignRight ? surnameWidth : 0) - 10 * familyInk.scale);
        surnameBox.setAttribute("y", surnameTop);
        surnameBox.setAttribute("width", surnameWidth ? surnameWidth + 20 * familyInk.scale : 0);
        surnameBox.setAttribute("height", surnameBottom - surnameTop);
        const first = words[0] || "";
        const givenInk = roleInk(nameText, first, Math.max(100, Math.min(650, surnameWidth + 146.648)), nameEdge, 626.655,
            exactBold ? null : sourceFontMetrics(first, family, 79.03, 0.975), alignRight);
        const roleTop = surnameBottom + Math.max(0, surnameTop - givenInk.bottom);
        const estimatedRole = exactRole ? null : sourceFontMetrics(description, "LFTEticaCondensed-SemiBold", 33, 0.80);
        const roleLayout = roleInk(roleText, description, 650, textEdge, 0, estimatedRole, alignRight);
        const roleBaseline = roleTop + 37.8 * roleLayout.scale;
        roleInk(roleText, description, 650, textEdge, roleBaseline, estimatedRole, alignRight);
        roleWidth = roleLayout.width;
        roleBox.setAttribute("x", textEdge - (alignRight ? roleWidth : 0) - 10 * roleLayout.scale);
        roleBox.setAttribute("y", roleTop);
        roleBox.setAttribute("width", roleWidth ? roleWidth + 20 * roleLayout.scale : 0);
        roleBox.setAttribute("height", 52 * roleLayout.scale);
        roleCenter = roleTop + 26 * roleLayout.scale;
        const roleBottom = roleTop + 52 * roleLayout.scale;
        const center = (givenInk.top + roleBottom) / 2;
        const lineOffset = center - 671.974;
        lines.setAttribute("transform", alignRight
            ? `translate(${stageWidth} ${lineOffset}) scale(-1 1)`
            : `translate(0 ${lineOffset})`);
        // Keep the yellow trail below the role box so its moving segment stays visible.
        const lowerOffset = Math.max(0, roleBottom + 6 - lowerLineTop - lineOffset);
        lowerLine.setAttribute("transform", `translate(0 ${lowerOffset})`);
    }

    function draw(time) {
        for (const [item, group, text] of [["Nombre", name, nameText], ["Apellido", surname, surnameText], ["Rol", role, roleText]]) {
            const [x, y, alpha, blur] = sampleKeys(ddaTiming.role[item], time * 30);
            group.setAttribute("transform", `translate(${alignRight ? -x : x} ${y})`);
            group.setAttribute("opacity", alpha.toFixed(3));
            text.style.filter = blur > 0.03 ? `blur(${blur.toFixed(2)}px)` : "";
        }
        const [, , lineAlpha, , lineSpan] = sampleKeys(ddaTiming.role["Líneas de color"], time * 30);
        lines.setAttribute("opacity", time >= 0.2669 ? lineAlpha.toFixed(3) : "0");
        drawStrokes(strokes, time, time >= 0.2669 ? lineSpan : 0);

        const pass = time < 10.6106106 * 2 / 3 ? 1.1 : 10.6106106 * 2 / 3;
        const power = 48 * motionEase(time, pass, pass + 0.12) * (1 - motionEase(time, pass + 1.03, pass + 1.15));
        const right = Math.max(160 + surnameWidth, 170 + roleWidth);
        const width = right - 150;
        const padding = Math.max(50, width * 0.22);
        const x = motionLerp(150 - padding, right + padding, motionClamp((time - pass) / 1.15));
        const lightWidth = Math.max(35, width * 0.18);
        const lightX = alignRight ? stageWidth - x : x;
        const direction = alignRight ? 198 : -18;
        surnameLight(lightX, surnameCenter, lightWidth, power, direction);
        roleLight(lightX, roleCenter, lightWidth, power, direction);
    }

    return { setText, fit, draw };
}

function balancedBannerLines(text, measure) {
    const explicit = text.split(/\r?\n/).filter(Boolean);
    if (explicit.length === 2) return explicit;
    const words = text.trim().split(/\s+/);
    if (words.length < 2) return [text];
    let best = words.length;
    let difference = Infinity;
    for (let i = 1; i < words.length; i++) {
        const a = measure(words.slice(0, i).join(" "));
        const b = measure(words.slice(i).join(" "));
        if (Math.abs(a - b) < difference) {
            difference = Math.abs(a - b);
            best = i;
        }
    }
    return [words.slice(0, best).join(" "), words.slice(best).join(" ")];
}

function makeBannerGraphics(svg) {
    const defs = svgElement("defs", {}, svg);
    const feather = svgElement("filter", { id: "banner-mask-edge", filterUnits: "userSpaceOnUse", x: 0, y: 750, width: 1920, height: 240 }, defs);
    svgElement("feGaussianBlur", { stdDeviation: "0 2.5" }, feather);
    function maskRect(id) {
        const mask = svgElement("mask", { id, maskUnits: "userSpaceOnUse", x: 0, y: 0, width: 1920, height: 1080 }, defs);
        return svgElement("rect", { fill: "white", filter: "url(#banner-mask-edge)" }, mask);
    }
    const cropRect = maskRect("banner-crop");
    const textCropRect = maskRect("banner-text-crop");
    const pulse = sourceLight(defs, "banner-light", bannerBackground);
    const textPulse = sourceLight(defs, "banner-text-light", [255, 255, 255]);
    const visual = svgElement("g", { mask: "url(#banner-crop)" }, svg);
    const plate = svgElement("rect", { fill: "url(#banner-light)" }, visual);
    const marks = titleGroup(visual, "banner-lines");
    const marksByMode = {};
    for (const [mode, shapes] of Object.entries(ddaGeometry.bannerShapes)) {
        const layer = svgElement("g", {}, marks);
        marksByMode[mode] = { layer, strokes: titleStrokes(shapes, layer) };
    }
    const text = svgElement("g", { mask: "url(#banner-text-crop)", fill: "url(#banner-text-light)" }, visual);
    const rows = [titleText(text, 0, 0, "banner-text"), titleText(text, 0, 0, "banner-text")];
    const outline = svgElement("rect", {
        fill: "none", stroke: "#fff", "stroke-opacity": 0.24, "stroke-width": 0.6
    }, visual);
    const edge = titleGroup(visual, "banner-edge");
    const edgeStops = ddaTiming.bannerBorder.map(([strokeWidth, alpha, start, length, offset, rate]) => {
        const rect = svgElement("rect", {
            fill: "none", stroke: "#fff", "stroke-opacity": alpha, "stroke-width": strokeWidth, pathLength: 100
        }, edge);
        rect.style.strokeDasharray = length + " " + (100 - length);
        return { rect, start, offset, rate };
    });

    const cx = 967.09;
    const cy = 869.88;
    let value = "";
    let mode = "single";
    let width = 0;
    let height = 0;
    let left = 0;
    let top = 0;
    let textMaskHeight = 0;

    function bounds(element, x, y, width, height) {
        for (const [key, value] of Object.entries({ x, y, width, height })) element.setAttribute(key, value);
    }

    function setText(data) {
        value = String(data.text ?? "").trim().toLocaleUpperCase("es-CO");
        mode = data.mode === "two" ? "two" : "single";
        fit();
    }

    function fit() {
        const twoLines = mode === "two";
        const size = twoLines ? 49.86 : 55.26;
        const exact = setSemiboldFallback(rows[0], "lft-etica-compressed", "DDACompressed");
        setSemiboldFallback(rows[1], "lft-etica-compressed", "DDACompressed");
        const face = "LFTEticaCompressed-SemiBold";
        const estimate = (string) => sourceFontMetrics(string, face, size);
        const measure = (word) => {
            if (!exact) return estimate(word);
            rows[0].textContent = word;
            rows[0].removeAttribute("textLength");
            rows[0].setAttribute("font-size", size);
            return rows[0].getComputedTextLength();
        };
        const fragments = twoLines ? balancedBannerLines(value, measure) : [value.replace(/\s+/g, " ")];
        const widths = rows.map((row, i) => {
            const line = fragments[i] || "";
            row.setAttribute("font-size", size);
            return fittedText(row, line, 1360, exact ? null : estimate(line));
        });
        width = Math.max(240, Math.max(...widths) + 110);
        height = twoLines ? 148.66 : 111.63;
        left = cx - width / 2;
        top = cy - height / 2;
        bounds(plate, left, top, width, height);
        bounds(outline, left, top, width, height);
        for (const { rect } of edgeStops) bounds(rect, left, top, width, height);
        for (const [variant, data] of Object.entries(marksByMode)) {
            data.layer.style.display = variant === mode ? "" : "none";
            data.layer.setAttribute("transform", `translate(${left + width} ${cy})`);
        }

        rows.forEach((row, i) => {
            row.setAttribute("x", twoLines ? left + 55 : cx - widths[i] / 2);
            row.setAttribute("y", cy + 53.13 * i);
        });
        const boxes = rows.filter((row) => row.textContent).map((row) => row.getBBox());
        const glyphTop = Math.min(...boxes.map((box) => box.y), cy);
        const glyphBottom = Math.max(...boxes.map((box) => box.y + box.height), cy);
        const shift = cy - (glyphTop + glyphBottom) / 2;
        textMaskHeight = glyphBottom - glyphTop + 55;
        for (const row of rows) row.setAttribute("y", Number(row.getAttribute("y")) + shift);
    }

    function draw(time, exiting) {
        const actual = exiting ? time : Math.min(time, 10);
        const [halfHeight, textReveal, opacity] = sampleKeys(ddaTiming.banner[mode], actual * 30);
        bounds(cropRect, left - 2, cy - halfHeight, width + 4, halfHeight * 2);
        bounds(textCropRect, left, cy - textMaskHeight * textReveal / 2, width, textMaskHeight * textReveal);
        visual.setAttribute("opacity", opacity);

        const cue = exiting ? 18.15 : time < 10 ? 1.25 : 10 + Math.floor((time - 10) / 10) * 10;
        const duration = exiting ? 1.05 : 1.5;
        const shine = motionEase(time, cue, cue + 0.15) * (1 - motionEase(time, cue + duration - 0.15, cue + duration));
        const position = left - 60 + (width + 120) * motionClamp((time - cue) / duration);
        pulse(position, cy, 95, 22 * shine);
        textPulse(position, cy, 80, 40 * shine);
        drawStrokes(marksByMode[mode].strokes, time);
        marks.setAttribute("opacity", motionEase(time, 0.35, 1.05));
        const edgeAlpha = time < 1.6
            ? motionEase(time, 0, 0.2) * (1 - motionEase(time, 1.2, 1.6))
            : exiting ? motionLerp(0.12, 1, motionEase(time, 18.85, 19.2)) : 0.12;
        edge.setAttribute("opacity", edgeAlpha);
        for (const { rect, start, offset, rate } of edgeStops) {
            rect.style.strokeDashoffset = -((time * rate + start + offset) % 100);
        }
    }
    return { setText, fit, draw };
}
