/* A corrugated torus, sampled once and projected into canvas coordinates. */
(() => {
    const canvas = document.querySelector("canvas");
    const context = canvas.getContext("2d");
    if (!context) return;

    const button = document.querySelector("#motion");
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const points = [];
    const tau = Math.PI * 2;
    for (let ring = 0; ring < 144; ring++) {
        const u = ring * tau / 144;
        for (let bead = 0; bead < 34; bead++) {
            const v = bead * tau / 34;
            const tube = 0.32 + 0.09 * Math.cos(3 * v + 5 * u);
            const radius = 0.71 + tube * Math.cos(v);
            points.push({
                x: radius * Math.cos(u),
                y: radius * Math.sin(u),
                z: tube * Math.sin(v) + 0.14 * Math.sin(3 * u),
                dx: 0, dy: 0, vx: 0, vy: 0
            });
        }
    }

    let playing = !preference.matches;
    let visible = true;
    let frame = 0;
    let previous = 0;
    let phase = 0;
    let tilt = 0;
    let width = 0, height = 0;
    let pointer = null;
    let releaseTimer;

    function releasePointer() {
        clearTimeout(releaseTimer);
        pointer = null;
    }

    // Read the active palette only when it changes, including while paused.
    let near, far;
    function updatePalette() {
        const style = getComputedStyle(document.documentElement);
        near = style.getPropertyValue("--accent").trim();
        far = style.getPropertyValue("--ink").trim();
    }
    updatePalette();
    document.addEventListener("themechange", () => {
        updatePalette();
        refresh();
    });

    function draw(time) {
        frame = 0;
        const dt = previous && playing ? Math.max(0, Math.min(time - previous, 50)) / 1000 : 0;
        phase += dt * 0.15;
        const targetTilt = pointer ? (pointer.x / width - 0.5) * 0.1 : 0;
        tilt += (targetTilt - tilt) * (1 - Math.exp(-5 * dt));
        previous = time;
        context.clearRect(0, 0, width, height);
        const scale = Math.min(width, height) * 0.44;
        const angle = phase + 0.3;
        const ca = Math.cos(angle), sa = Math.sin(angle);
        const ct = Math.cos(0.94 + tilt), st = Math.sin(0.94 + tilt);
        const reach = Math.min(115, scale * 0.47);
        const stiffness = 22;
        const decay = Math.exp(-stiffness * dt);
        for (const point of points) {
            const { x, y, z } = point;
            const a = x * ca - y * sa;
            const b = x * sa + y * ca;
            const vertical = b * ct - z * st;
            const depth = b * st + z * ct;
            const px = width / 2 + (a * 0.89 + vertical * 0.45) * scale;
            const py = height / 2 + (vertical * 0.89 - a * 0.45) * scale;

            // A soft radial push with a tangential component curls the nearby bits.
            let targetX = 0, targetY = 0;
            if (pointer) {
                const rx = px - pointer.x;
                const ry = py - pointer.y;
                const distance2 = rx * rx + ry * ry;
                if (distance2 < reach * reach) {
                    const falloff = 1 - distance2 / (reach * reach);
                    const push = falloff * falloff * (0.39 + 0.11 * depth);
                    targetX = (rx - 0.48 * ry) * push;
                    targetY = (ry + 0.48 * rx) * push;
                }
            }

            // Integrate a critically damped spring relative to the moving projection.
            if (dt && (targetX || targetY || point.dx || point.dy)) {
                const ex = point.dx - targetX;
                const ey = point.dy - targetY;
                const ax = (point.vx + stiffness * ex) * dt;
                const ay = (point.vy + stiffness * ey) * dt;
                point.dx = targetX + (ex + ax) * decay;
                point.dy = targetY + (ey + ay) * decay;
                point.vx = (point.vx - stiffness * ax) * decay;
                point.vy = (point.vy - stiffness * ay) * decay;
                if (!targetX && !targetY && Math.abs(point.dx) + Math.abs(point.dy) < 0.01) {
                    point.dx = point.dy = point.vx = point.vy = 0;
                }
            }
            const lift = Math.min(1, (Math.abs(point.dx) + Math.abs(point.dy)) / 32);
            const size = Math.max(0.9, scale * 0.009) * (1.3 + depth * 0.6 + lift * 0.48);
            context.fillStyle = depth > 0.25 ? near : far;
            context.globalAlpha = Math.min(1, 0.58 + depth * 0.36 + lift * 0.22);
            context.fillRect(px + point.dx, py + point.dy, size, size);
        }
        if (playing && visible && !document.hidden) frame = requestAnimationFrame(draw);
    }

    // Restart from the current orientation after resize, pause, or visibility changes.
    function refresh() {
        cancelAnimationFrame(frame);
        if (!playing || !visible || document.hidden) releasePointer();
        previous = 0;
        draw(performance.now());
        button.textContent = playing ? "Pause motion" : "Play motion";
    }

    new ResizeObserver(() => {
        releasePointer();
        ({ width, height } = canvas.getBoundingClientRect());
        const ratio = Math.min(devicePixelRatio, 2);
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        refresh();
    }).observe(canvas);

    new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        refresh();
    }).observe(canvas);
    document.addEventListener("visibilitychange", refresh);

    // Let quick taps affect several frames, even after the finger lifts.
    function trackPointer(event) {
        if (!playing || !event.isPrimary || !width || !height) return;
        clearTimeout(releaseTimer);
        pointer = { x: event.offsetX, y: event.offsetY, id: event.pointerId };
    }

    canvas.addEventListener("pointerdown", trackPointer);
    canvas.addEventListener("pointermove", trackPointer);
    canvas.addEventListener("pointerup", event => {
        if (event.pointerType === "touch" && event.pointerId === pointer?.id) {
            releaseTimer = setTimeout(releasePointer, 140);
        }
    });
    canvas.addEventListener("pointerleave", event => {
        if (event.pointerType !== "touch" && event.pointerId === pointer?.id) releasePointer();
    });
    canvas.addEventListener("pointercancel", event => {
        if (event.pointerId === pointer?.id) releasePointer();
    });
    window.addEventListener("blur", releasePointer);
    button.addEventListener("click", () => {
        playing = !playing;
        refresh();
    });
    preference.addEventListener("change", () => {
        playing = !preference.matches;
        refresh();
    });
    button.textContent = playing ? "Pause motion" : "Play motion";
    button.hidden = false;
})();
