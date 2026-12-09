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
            points.push([
                radius * Math.cos(u),
                radius * Math.sin(u),
                tube * Math.sin(v) + 0.14 * Math.sin(3 * u)
            ]);
        }
    }

    let playing = !preference.matches;
    let visible = true;
    let frame = 0;
    let previous = 0;
    let phase = 0;
    let tilt = 0;
    let width, height;

    function draw(time) {
        frame = 0;
        if (previous && playing) phase += Math.min(time - previous, 50) * 0.00015;
        previous = time;
        context.clearRect(0, 0, width, height);
        const scale = Math.min(width, height) * 0.44;
        const angle = phase + 0.3;
        const ca = Math.cos(angle), sa = Math.sin(angle);
        const ct = Math.cos(0.94 + tilt), st = Math.sin(0.94 + tilt);
        for (const [x, y, z] of points) {
            const a = x * ca - y * sa;
            const b = x * sa + y * ca;
            const vertical = b * ct - z * st;
            const depth = b * st + z * ct;
            const px = width / 2 + (a * 0.89 + vertical * 0.45) * scale;
            const py = height / 2 + (vertical * 0.89 - a * 0.45) * scale;
            const size = Math.max(0.9, scale * 0.009) * (1.3 + depth * 0.6);
            context.fillStyle = depth > 0.25 ? "#ffb17a" : "#fc785a";
            context.globalAlpha = 0.58 + depth * 0.36;
            context.fillRect(px, py, size, size);
        }
        if (playing && visible && !document.hidden) frame = requestAnimationFrame(draw);
    }

    // Restart from the current orientation after resize, pause, or visibility changes.
    function refresh() {
        cancelAnimationFrame(frame);
        previous = 0;
        draw(performance.now());
        button.textContent = playing ? "Pause motion" : "Play motion";
    }

    new ResizeObserver(() => {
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
    canvas.addEventListener("pointermove", event => {
        if (playing) tilt = (event.offsetX / width - 0.5) * 0.45;
    });
    button.addEventListener("click", () => {
        playing = !playing;
        refresh();
    });
    preference.addEventListener("change", () => {
        playing = !preference.matches;
        refresh();
    });
    button.hidden = false;
})();
