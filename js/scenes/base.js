// Shared plumbing for the three 3D scenes.
// A scene module only describes what is in the scene and how it moves;
// everything about canvases, resizing, pausing and fallbacks lives here.

import * as THREE from '../../vendor/three.min.js';

export { THREE };

export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isSmallScreen = window.matchMedia('(max-width: 720px)').matches;

function webglAvailable() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * Mount a scene inside `host` (an element with class "scene").
 *
 * `setup(ctx)` builds the scene and returns:
 *   update(time, delta)  called every frame (time and delta in seconds)
 *   resize(width, height, aspect)  optional, called when the host changes size
 *   stillTime  optional, the moment drawn when motion is reduced
 *
 * If WebGL is missing the host keeps showing its static fallback picture.
 * With "reduce motion" switched on, one still frame is drawn and nothing animates.
 */
export function mountScene(host, setup) {
  if (!webglAvailable()) return null;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSmallScreen,
      alpha: true,
      powerPreference: 'low-power',
    });
  } catch {
    return null;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSmallScreen ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.setAttribute('aria-hidden', 'true');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);

  let needsFrame = true;
  const invalidate = () => {
    needsFrame = true;
  };

  const api = setup({ THREE, scene, camera, renderer, host, invalidate, reducedMotion, isSmallScreen });

  host.prepend(renderer.domElement);
  host.classList.add('scene--live');

  const resize = () => {
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    api.resize?.(width, height, camera.aspect);
    camera.updateProjectionMatrix();
    invalidate();
  };
  new ResizeObserver(resize).observe(host);
  resize();

  // Only spend frames on a scene that is actually on screen.
  let onScreen = false;
  new IntersectionObserver(
    (entries) => {
      onScreen = entries.some((entry) => entry.isIntersecting);
      if (onScreen) invalidate();
    },
    { rootMargin: '100px' },
  ).observe(host);

  let last = performance.now();
  let time = 0;

  const frame = () => {
    requestAnimationFrame(frame);
    const now = performance.now();
    const delta = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (!onScreen || document.hidden) return;

    if (reducedMotion) {
      // Still picture: redraw only when something asked for it (resize, drag).
      if (!needsFrame) return;
      api.update(api.stillTime ?? 4, 0);
    } else {
      time += delta;
      api.update(time, delta);
    }
    needsFrame = false;
    renderer.render(scene, camera);
  };
  requestAnimationFrame(frame);

  return { scene, camera, renderer, invalidate };
}

/**
 * Report horizontal and vertical drag distances on `element`.
 * Vertical touch gestures are left alone so the page still scrolls on phones.
 * Returns a function that tells whether the last pointer gesture was a drag
 * (so a click handler can ignore it).
 */
export function onDrag(element, handler) {
  let active = false;
  let moved = 0;
  let lastX = 0;
  let lastY = 0;

  element.addEventListener('pointerdown', (event) => {
    active = true;
    moved = 0;
    lastX = event.clientX;
    lastY = event.clientY;
  });
  window.addEventListener('pointermove', (event) => {
    if (!active) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    handler(dx, dy);
  });
  const stop = () => {
    active = false;
  };
  window.addEventListener('pointerup', stop);
  window.addEventListener('pointercancel', stop);

  return () => moved > 6;
}

/** Camera distance at which a box of the given half-sizes fits the view. */
export function fitDistance(camera, halfWidth, halfHeight) {
  const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
  const forHeight = halfHeight / Math.tan(halfFov);
  const forWidth = halfWidth / (Math.tan(halfFov) * camera.aspect);
  return Math.max(forHeight, forWidth);
}

/** Read a CSS custom property from the page as a THREE.Color. */
export function cssColor(name, fallback) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return new THREE.Color(value || fallback);
}
