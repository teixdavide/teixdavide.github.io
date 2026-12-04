// Behaviour shared by every page. Everything here is an enhancement:
// each page reads fine without JavaScript.

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

document.documentElement.classList.add('js'); // also set in each page's <head>

/* ---------- menu button on small screens ---------- */

function menu() {
  const toggle = document.querySelector('.nav-toggle');
  const nav = document.getElementById(toggle?.getAttribute('aria-controls') || '');
  if (!toggle || !nav) return;

  const setOpen = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
  };
  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && nav.classList.contains('is-open')) {
      setOpen(false);
      toggle.focus();
    }
  });
  document.addEventListener('click', (event) => {
    if (nav.classList.contains('is-open') && !nav.contains(event.target) && !toggle.contains(event.target)) {
      setOpen(false);
    }
  });
}

/* ---------- typed headline on the home page (echoes the terminal gif on GitHub) ---------- */

function typeHeadline() {
  const target = document.querySelector('[data-typed]');
  if (!target) return;
  const text = target.textContent.replace(/\s+/g, ' ').trim();
  if (reducedMotion) return;

  // Keep the final height while typing so the buttons below don't move.
  target.style.minHeight = `${target.offsetHeight}px`;
  target.textContent = '';
  const full = document.createElement('span');
  full.className = 'sr-only';
  full.textContent = text; // what screen readers get
  const output = document.createElement('span');
  output.setAttribute('aria-hidden', 'true');
  const cursor = document.createElement('span');
  cursor.className = 'typed-cursor';
  cursor.setAttribute('aria-hidden', 'true');
  target.append(full, output, cursor);

  let index = 0;
  const step = () => {
    index += 1;
    output.textContent = text.slice(0, index);
    if (index < text.length) {
      const pause = /[.·,]/.test(text[index - 1]) ? 260 : 28 + Math.random() * 40;
      setTimeout(step, pause);
    } else {
      target.style.minHeight = '';
    }
  };
  setTimeout(step, 500);
}

/* ---------- content fades in as it scrolls into view ---------- */

function revealOnScroll() {
  const items = document.querySelectorAll('.reveal');
  if (reducedMotion || !('IntersectionObserver' in window)) {
    items.forEach((item) => item.classList.add('is-visible'));
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      }
    },
    { rootMargin: '0px 0px -8% 0px' },
  );
  items.forEach((item) => observer.observe(item));
}

/* ---------- project cards tilt toward the cursor ---------- */

function tiltCards() {
  if (reducedMotion || !finePointer) return;
  for (const card of document.querySelectorAll('.project-card')) {
    card.addEventListener('pointermove', (event) => {
      const box = card.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width - 0.5;
      const y = (event.clientY - box.top) / box.height - 0.5;
      card.style.setProperty('--tilt-x', `${(-y * 6).toFixed(2)}deg`);
      card.style.setProperty('--tilt-y', `${(x * 8).toFixed(2)}deg`);
    });
    card.addEventListener('pointerleave', () => {
      card.style.removeProperty('--tilt-x');
      card.style.removeProperty('--tilt-y');
    });
  }
}

/* ---------- experience timeline draws itself while scrolling ---------- */

function drawTimeline() {
  const timeline = document.querySelector('.timeline');
  if (!timeline) return;
  const items = [...timeline.querySelectorAll('.timeline__item')];

  if (reducedMotion) {
    items.forEach((item) => item.classList.add('is-reached'));
    return;
  }

  let queued = false;
  const update = () => {
    queued = false;
    const box = timeline.getBoundingClientRect();
    const line = window.innerHeight * 0.65;
    const progress = Math.min(1, Math.max(0, (line - box.top) / box.height));
    timeline.style.setProperty('--progress', progress.toFixed(3));
    for (const item of items) {
      item.classList.toggle('is-reached', item.getBoundingClientRect().top + 14 < line);
    }
  };
  const queue = () => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(update);
    }
  };
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  update();
}

/* ---------- header gets a border once the page scrolls ---------- */

function headerState() {
  const header = document.querySelector('.site-header');
  if (!header) return;
  const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 10);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

/* ---------- 3D scenes: loaded only when they come close to the screen ---------- */

function loadScenes() {
  const scenes = {
    planets: () => import('./scenes/planets.js'),
    pointcloud: () => import('./scenes/pointcloud.js'),
    skidpad: () => import('./scenes/skidpad.js'),
  };

  const start = (host) => {
    const load = scenes[host.dataset.scene];
    if (!load) return;
    load()
      .then((module) => module.default(host))
      .catch((error) => console.warn(`3D scene "${host.dataset.scene}" not started:`, error));
  };

  const hosts = document.querySelectorAll('[data-scene]');
  if (!('IntersectionObserver' in window)) {
    hosts.forEach(start);
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          observer.unobserve(entry.target);
          start(entry.target);
        }
      }
    },
    { rootMargin: '400px 0px' },
  );
  hosts.forEach((host) => observer.observe(host));
}

/* ---------- planets open their project card ---------- */

function highlightCard(card) {
  card.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
  card.classList.add('is-highlighted');
  setTimeout(() => card.classList.remove('is-highlighted'), 2200);
  card.querySelector('a')?.focus({ preventScroll: true });
}

document.addEventListener('planet:select', (event) => {
  const { id } = event.detail;
  const card = document.getElementById(id);
  if (card) highlightCard(card);
  else window.location.href = `projects.html#${encodeURIComponent(id)}`;
});

function highlightFromHash() {
  const id = decodeURIComponent(window.location.hash.slice(1));
  if (!id) return;
  const card = document.getElementById(id);
  if (card && card.classList.contains('project-card')) {
    card.classList.add('is-visible');
    setTimeout(() => highlightCard(card), 150);
  }
}

/* ---------- About page: a few keys play themselves on the piano card ---------- */

function pianoKeys() {
  const keys = document.querySelector('.keys');
  if (!keys) return;
  const layout = 'wbwbwwbwbwbwwbwbww'; // two octaves and a bit, white and black keys
  for (const kind of layout) {
    const key = document.createElement('span');
    if (kind === 'b') key.className = 'is-black';
    keys.append(key);
  }
  if (reducedMotion) return;

  // Opening right-hand notes of a simple C major exercise, as key indices.
  const sequence = [0, 2, 4, 5, 7, 5, 4, 2, 0, 4, 7, 12, 7, 4, 0];
  const all = [...keys.children];
  let index = 0;
  let timer = null;
  const play = () => {
    all.forEach((key) => key.classList.remove('is-pressed'));
    all[sequence[index] % all.length]?.classList.add('is-pressed');
    index = (index + 1) % sequence.length;
  };
  new IntersectionObserver((entries) => {
    const visible = entries.some((entry) => entry.isIntersecting);
    if (visible && !timer) timer = setInterval(play, 420);
    if (!visible && timer) {
      clearInterval(timer);
      timer = null;
    }
  }).observe(keys);
}

/* ---------- About page: pick a book off the shelf ---------- */

function bookshelf() {
  const books = [...document.querySelectorAll('.shelf .book')];
  if (!books.length) return;
  const show = (chosen) => {
    for (const book of books) {
      const open = book === chosen;
      book.setAttribute('aria-expanded', String(open));
      const info = document.getElementById(book.getAttribute('aria-controls'));
      if (info) info.hidden = !open;
    }
  };
  books.forEach((book) => book.addEventListener('click', () => show(book)));
  show(books[0]);
}

/* ---------- Formula Student page: pick a module of the system diagram ---------- */

function moduleTabs() {
  for (const group of document.querySelectorAll('[data-tabs]')) {
    const buttons = [...group.querySelectorAll('button[aria-controls]')];
    const show = (chosen) => {
      for (const button of buttons) {
        const open = button === chosen;
        button.setAttribute('aria-expanded', String(open));
        const panel = document.getElementById(button.getAttribute('aria-controls'));
        if (panel) panel.hidden = !open;
      }
    };
    buttons.forEach((button) => button.addEventListener('click', () => show(button)));
    if (buttons.length) show(buttons[0]);
  }
}

const year = document.querySelector('[data-year]');
if (year) year.textContent = String(new Date().getFullYear());

menu();
typeHeadline();
revealOnScroll();
tiltCards();
drawTimeline();
headerState();
loadScenes();
highlightFromHash();
pianoKeys();
bookshelf();
moduleTabs();
