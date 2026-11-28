import { animate, inView, stagger } from 'https://cdn.jsdelivr.net/npm/motion@12.23.24/+esm';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const header = document.getElementById('site-header');

function updateHeader() {
  header?.classList.toggle('is-compact', window.scrollY > 12);
}
updateHeader();
window.addEventListener('scroll', updateHeader, { passive: true });

if (!reduceMotion) {
  document.documentElement.classList.add('motion-ready');

  inView('[data-reveal]', (element) => {
    animate(element, { opacity: 1, y: 0 }, {
      duration: 0.6,
      easing: 'ease-out',
    });
    return () => {};
  });

  inView('[data-stagger]', (grid) => {
    animate([...grid.children], { opacity: 1, y: 0 }, {
      duration: 0.6,
      delay: stagger(0.1),
      easing: 'ease-out',
    });
    return () => {};
  });
}
