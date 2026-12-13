// Restore the chosen theme before the first paint. New visitors see Light.
(() => {
    const root = document.documentElement;
    const color = document.querySelector('meta[name="theme-color"]');
    const key = "project4bit.theme";

    function apply(dark) {
        root.dataset.theme = dark ? "dark" : "light";
        color.content = dark ? "#0B1B40" : "#F5F2EB";
    }

    let dark = false;
    try {
        dark = localStorage.getItem(key) === "dark";
    } catch {
        // Storage can be disabled or unavailable for local pages.
    }
    apply(dark);

    document.addEventListener("DOMContentLoaded", () => {
        const toggle = document.querySelector("#theme");
        toggle.hidden = false;
        toggle.setAttribute("aria-pressed", String(dark));
        toggle.addEventListener("click", () => {
            dark = !dark;
            apply(dark);
            toggle.setAttribute("aria-pressed", String(dark));
            document.dispatchEvent(new Event("themechange"));
            try {
                localStorage.setItem(key, root.dataset.theme);
            } catch {
                // Keep the selection for this page only.
            }
        });
    });
})();
