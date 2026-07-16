function setNavState(navToggle, siteNav, open) {
  if (!navToggle || !siteNav) return;
  navToggle.setAttribute('aria-expanded', String(open));
  siteNav.classList.toggle('is-open', open);
}

function initNavigation() {
  const navToggle = document.querySelector('.nav-toggle');
  const siteNav = document.querySelector('.site-nav');
  const navLinks = document.querySelectorAll('.site-nav a');

  if (!navToggle || !siteNav) return;

  navToggle.addEventListener('click', () => {
    const isOpen = navToggle.getAttribute('aria-expanded') === 'true';
    setNavState(navToggle, siteNav, !isOpen);
  });

  navLinks.forEach((link) => {
    link.addEventListener('click', () => setNavState(navToggle, siteNav, false));
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 760) {
      setNavState(navToggle, siteNav, false);
    }
  });
}

function initGame() {
  const root = document.querySelector('[data-snake-root]');
  if (root && window.CloverSnakeGame) {
    window.CloverSnakeGame.init(root);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initNavigation();
  initGame();
});
