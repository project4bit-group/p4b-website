(() => {
	const links = [...document.querySelectorAll('.main-menu .menu-link')];
	const themeSwitch = document.querySelector('.theme-switch[data-theme]');

	function updateCurrentLink(currentHash) {
		for (const link of links) {
			if (link.dataset.page === currentHash) {
				link.setAttribute('aria-current', 'location');
			} else {
				link.removeAttribute('aria-current');
			}
		}
	}

	function updateThemeSwitch(theme) {
		if (!themeSwitch || !['light', 'dark'].includes(theme)) return;
		document.documentElement.dataset.theme = theme;
		themeSwitch.dataset.theme = theme;
		const nextTheme = theme === 'light' ? 'dark' : 'light';
		const label = `Passa al tema ${nextTheme === 'dark' ? 'scuro' : 'chiaro'}`;
		themeSwitch.setAttribute('aria-checked', String(theme === 'dark'));
		themeSwitch.setAttribute('aria-label', label);
		themeSwitch.title = label;
	}

	for (const link of document.querySelectorAll('.main-menu [data-page], .site-logo[data-page]')) {
		link.addEventListener('click', (event) => {
			if (window.parent === window || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
			event.preventDefault();
			window.parent.postMessage({
				type: 'portfolio:navigate',
				page: link.dataset.page
			}, '*');
		});
	}

	if (themeSwitch) themeSwitch.addEventListener('click', () => {
		const theme = themeSwitch.dataset.theme === 'light' ? 'dark' : 'light';
		updateThemeSwitch(theme);
		if (window.parent === window) {
			document.documentElement.dataset.theme = theme;
			return;
		}
		window.parent.postMessage({ type: 'portfolio:theme-change', theme }, '*');
	});

	window.addEventListener('message', (event) => {
		if (event.source === window.parent && event.data?.type === 'portfolio:current-page') {
			updateCurrentLink(event.data.page);
		}
		if (event.source === window.parent && event.data?.type === 'portfolio:theme-current') {
			updateThemeSwitch(event.data.theme);
		}
	});

	updateCurrentLink('#home');
	updateThemeSwitch('light');

	if (window.parent !== window) window.parent.postMessage({
		type: 'portfolio:navbar-ready'
	}, '*');
})();
