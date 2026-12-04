// Intro scene: one planet per project card, orbiting a small star.
// The planets are built from the cards on projects.html, so adding a card there
// (with an id, data-planet="#hexcolour" and data-short="Label") adds a planet.
// Clicking a planet opens its card on the Projects page.

import { THREE, mountScene, onDrag, cssColor } from './base.js';

function bandedTexture(color, seed) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const base = new THREE.Color(color);
  let random = seed * 9301 + 49297;
  const rand = () => {
    random = (random * 9301 + 49297) % 233280;
    return random / 233280;
  };
  for (let y = 0; y < canvas.height; y += 1) {
    const band = Math.sin(y * 0.11 + seed) * 0.08 + Math.sin(y * 0.37 + seed * 2) * 0.05 + (rand() - 0.5) * 0.04;
    const shade = base.clone().offsetHSL(0, 0, band);
    ctx.fillStyle = `#${shade.getHexString()}`;
    ctx.fillRect(0, y, canvas.width, 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.25, 'rgba(160,200,255,0.55)');
  gradient.addColorStop(1, 'rgba(91,155,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Project cards: from this page if it has them, otherwise read from projects.html.
async function projectCards() {
  const here = [...document.querySelectorAll('.project-card[data-planet]')];
  if (here.length) return here;
  const response = await fetch('projects.html');
  if (!response.ok) throw new Error(`projects.html: ${response.status}`);
  const page = new DOMParser().parseFromString(await response.text(), 'text/html');
  return [...page.querySelectorAll('.project-card[data-planet]')];
}

export default async function start(host) {
  const cards = await projectCards();
  const labelLayer = host.querySelector('.planet-labels');

  mountScene(host, ({ scene, camera, renderer, isSmallScreen, invalidate }) => {
    const accent = cssColor('--accent', '#5b9bff');

    scene.add(new THREE.AmbientLight(0x8fa6cc, 0.35));
    const sunLight = new THREE.PointLight(0xffffff, 60, 0, 1.6);
    scene.add(sunLight);

    const system = new THREE.Group();
    system.rotation.x = 0.42;
    scene.add(system);

    // The star.
    const star = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 32, 32),
      new THREE.MeshBasicMaterial({ color: 0xdbe8ff }),
    );
    system.add(star);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture(), color: accent, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    glow.scale.setScalar(5.5);
    system.add(glow);

    // Background stars.
    const starCount = isSmallScreen ? 450 : 1400;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      const direction = new THREE.Vector3().randomDirection().multiplyScalar(40 + Math.random() * 60);
      positions.set([direction.x, direction.y, direction.z], i * 3);
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const field = new THREE.Points(
      starGeometry,
      new THREE.PointsMaterial({ color: 0xc8d6f0, size: 0.18, sizeAttenuation: true, transparent: true, opacity: 0.75 }),
    );
    scene.add(field);

    // One planet per project card.
    const segments = isSmallScreen ? 24 : 40;
    const planets = cards.map((card, index) => {
      const color = card.dataset.planet || '#5b9bff';

      const radius = 2.3 + index * 1.0;
      const size = 0.32 + ((index * 37) % 5) * 0.07;
      const speed = 0.55 / Math.pow(radius, 1.1);
      const phase = (index / Math.max(1, cards.length)) * Math.PI * 2 + index * 0.7;

      const orbit = new THREE.Mesh(
        new THREE.RingGeometry(radius - 0.006, radius + 0.006, 160),
        new THREE.MeshBasicMaterial({ color: 0x2b4470, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }),
      );
      orbit.rotation.x = -Math.PI / 2;
      system.add(orbit);

      const pivot = new THREE.Group();
      system.add(pivot);

      const planet = new THREE.Mesh(
        new THREE.SphereGeometry(size, segments, segments),
        new THREE.MeshStandardMaterial({ map: bandedTexture(color, index + 1), roughness: 0.85, metalness: 0.05 }),
      );
      planet.position.x = radius;
      planet.rotation.z = 0.3;
      planet.userData = { card, index };
      pivot.add(planet);

      if (index % 3 === 1) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(size * 1.45, size * 2.05, 48),
          new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.45 }),
        );
        ring.rotation.x = -Math.PI / 2 + 0.35;
        planet.add(ring);
      }

      let label = null;
      if (labelLayer) {
        label = document.createElement('a');
        label.className = 'planet-label';
        label.href = `projects.html#${card.id}`;
        label.tabIndex = -1; // mouse shortcut only; the Projects page is in the menu
        label.textContent = card.dataset.short || card.querySelector('h2, h3')?.textContent || '';
        label.addEventListener('click', (event) => {
          event.preventDefault();
          document.dispatchEvent(new CustomEvent('planet:select', { detail: { id: card.id } }));
        });
        labelLayer.append(label);
      }

      return { planet, pivot, speed, phase, label, id: card.id };
    });

    // Interaction: drag to turn the system, hover to name a planet, click to jump to its card.
    let spin = 0;
    let tilt = 0;
    const wasDrag = onDrag(renderer.domElement, (dx, dy) => {
      spin += dx * 0.005;
      tilt = THREE.MathUtils.clamp(tilt + dy * 0.003, -0.35, 0.5);
      invalidate();
    });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let hovered = null;
    const pick = (event) => {
      const box = renderer.domElement.getBoundingClientRect();
      pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(planets.map((p) => p.planet), false)[0];
      return hit ? planets.find((p) => p.planet === hit.object) : null;
    };
    renderer.domElement.addEventListener('pointermove', (event) => {
      const found = pick(event);
      if (found === hovered) return;
      hovered?.label?.classList.remove('is-hover');
      hovered = found;
      hovered?.label?.classList.add('is-hover');
      renderer.domElement.style.cursor = hovered ? 'pointer' : '';
    });
    renderer.domElement.addEventListener('click', (event) => {
      if (wasDrag()) return;
      const found = pick(event);
      if (found) {
        document.dispatchEvent(new CustomEvent('planet:select', { detail: { id: found.id } }));
      }
    });

    camera.position.set(0, 2.2, 17);
    camera.lookAt(0, 0, 0);

    const projected = new THREE.Vector3();

    return {
      stillTime: 6,
      resize(width, height) {
        // On wide screens the system is centred in the space right of the intro text,
        // and the camera backs off until the outer orbit fits that space.
        if (width > 900) {
          const textRight = Math.max(
            0,
            ...[...document.querySelectorAll('.hero__content > *')].map((element) => element.getBoundingClientRect().right),
          );
          const left = Math.min(textRight + 40, width * 0.6);
          const centreX = (left + width) / 2;
          const fullWidth = centreX * 2;
          camera.aspect = fullWidth / height;
          camera.setViewOffset(fullWidth, height, 0, 0, width, height);
          const freeHalf = Math.max(140, (width - left) / 2 - 24);
          const outer = 2.3 + (planets.length - 1) * 1.0 + 0.9;
          const pixelsPerUnitAtOne = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
          camera.position.z = Math.max(17, (outer * pixelsPerUnitAtOne) / freeHalf);
        } else {
          camera.clearViewOffset();
          camera.aspect = width / height;
          camera.position.z = width < 500 ? 24 : 19;
        }
      },
      update(time) {
        system.rotation.y = spin + time * 0.03;
        system.rotation.x = 0.42 + tilt;
        field.rotation.y = time * 0.004;

        camera.updateMatrixWorld(); // labels below need this frame's camera
        const box = renderer.domElement.getBoundingClientRect();
        for (const p of planets) {
          p.pivot.rotation.y = p.phase + time * p.speed;
          p.planet.rotation.y = time * 0.4;
          if (p.label) {
            p.planet.getWorldPosition(projected);
            projected.project(camera);
            const visible = projected.z < 1;
            p.label.style.display = visible ? '' : 'none';
            if (visible) {
              const half = p.label.offsetWidth / 2;
              const x = ((projected.x + 1) / 2) * box.width;
              p.label.style.left = `${THREE.MathUtils.clamp(x, half + 4, box.width - half - 4)}px`;
              p.label.style.top = `${((1 - projected.y) / 2) * box.height}px`;
            }
          }
        }
      },
    };
  });
}
