// Impostazioni condivise dai componenti della pagina.
window.PortfolioSettings = Object.freeze({
  reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)')
});

// Carica le immagini e i link dal file HTML dedicato, quando è presente.
const projectSource = document.querySelector('.project-source');
if (projectSource) {
  window.PortfolioProjectsReady = new Promise((resolve, reject) => {
    const receiveProjects = (event) => {
      if (event.source !== projectSource.contentWindow ||
          event.data?.type !== 'portfolio:projects-data' ||
          !Array.isArray(event.data.projects)) return;
      const projects = event.data.projects.filter((project) =>
        typeof project.href === 'string' &&
        typeof project.src === 'string' &&
        typeof project.label === 'string'
      );
      if (!projects.length) return;
      projectSource.contentWindow.postMessage({ type: 'portfolio:projects-ack' }, '*');
      window.removeEventListener('message', receiveProjects);
      resolve(projects);
    };

    window.addEventListener('message', receiveProjects);
    projectSource.addEventListener('error', () => reject(new Error('Impossibile caricare projects.html')), { once: true });
  });
}

const allowedPages = new Set(['#home', '#about', '#contact', '#projects']);
const allowedThemes = new Set(['light', 'dark']);
const navbarFrame = document.querySelector('.navbar-frame');
let currentTheme = 'light';

try {
  const savedTheme = window.localStorage.getItem('portfolio-theme');
  if (allowedThemes.has(savedTheme)) currentTheme = savedTheme;
} catch {
  // La pagina può essere aperta da file://, dove localStorage può non essere disponibile.
}

document.documentElement.dataset.theme = currentTheme;

function syncNavbar() {
  if (!navbarFrame) return;
  navbarFrame.contentWindow?.postMessage({
    type: 'portfolio:current-page',
    page: allowedPages.has(window.location.hash) ? window.location.hash : '#home'
  }, '*');
  navbarFrame.contentWindow?.postMessage({ type: 'portfolio:theme-current', theme: currentTheme }, '*');
}

function applyTheme(theme) {
  if (!allowedThemes.has(theme)) return;
  currentTheme = theme;
  document.documentElement.dataset.theme = theme;
  try {
    window.localStorage.setItem('portfolio-theme', theme);
  } catch {
    // Il tema resta applicato alla pagina corrente anche senza storage.
  }
  window.dispatchEvent(new CustomEvent('portfolio:theme-change', { detail: { theme } }));
  navbarFrame?.contentWindow?.postMessage({ type: 'portfolio:theme-current', theme }, '*');
}

if (navbarFrame) {
  window.addEventListener('message', (event) => {
    if (event.source !== navbarFrame.contentWindow || !event.data) return;
    if (event.data.type === 'portfolio:navbar-ready') syncNavbar();
    if (event.data.type === 'portfolio:navigate' && allowedPages.has(event.data.page)) {
      window.location.hash = event.data.page;
      syncNavbar();
    }
    if (event.data.type === 'portfolio:theme-change') applyTheme(event.data.theme);
  });

  navbarFrame.addEventListener('load', syncNavbar);
  window.addEventListener('hashchange', syncNavbar);
  syncNavbar();
}
