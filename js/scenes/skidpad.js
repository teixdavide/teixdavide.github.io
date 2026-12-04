// Thesis scene: a car lapping the Formula Student skidpad (a figure of eight),
// with arrows on the rear wheels showing torque vectoring: the outer wheel of
// each turn gets more torque than the inner one. An illustration, not the simulation.

import { THREE, mountScene, onDrag, fitDistance, cssColor } from './base.js';
import { buildCar, buildCone } from './car.js';

// Skidpad layout: inner circles 15.25 m across, outer 21.25 m, centres 18.25 m apart.
const R = 9.125; // driving line radius
const INNER = 15.25 / 2;
const OUTER = 21.25 / 2;
const LAP = 5.2; // seconds per circle

function pathPoint(s, target) {
  // s in [0, 2): first the +x circle (turning left), then the -x circle (turning right).
  const onRight = s < 1;
  const angle = (onRight ? s : s - 1) * Math.PI * 2;
  if (onRight) {
    target.set(R - R * Math.cos(angle), 0, R * Math.sin(angle));
  } else {
    target.set(-R + R * Math.cos(angle), 0, R * Math.sin(angle));
  }
  return onRight;
}

function torqueArrow(color) {
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ color });
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 1), material);
  shaft.position.z = 0.5;
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.3, 10), material);
  head.rotation.x = Math.PI / 2;
  head.position.z = 1.1;
  group.add(shaft, head);
  group.userData = { shaft, head };
  return group;
}

function setArrowLength(arrow, length) {
  arrow.userData.shaft.scale.z = length;
  arrow.userData.shaft.position.z = length / 2;
  arrow.userData.head.position.z = length + 0.12;
}

export default function start(host) {
  mountScene(host, ({ scene, camera, renderer, isSmallScreen, invalidate }) => {
    const yellow = cssColor('--cone-yellow', '#f2c14e');
    const blue = cssColor('--cone-blue', '#3d7bd9');
    const orange = cssColor('--cone-orange', '#f28c38');
    const accent = cssColor('--accent', '#5b9bff');

    scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x0a1324, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(-6, 14, 8);
    scene.add(sun);

    const world = new THREE.Group();
    scene.add(world);

    // Asphalt: one ring per circle.
    const asphalt = new THREE.MeshBasicMaterial({ color: 0x16274a, side: THREE.DoubleSide });
    for (const cx of [R, -R]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(INNER - 0.4, OUTER + 0.4, 96), asphalt);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(cx, -0.01, 0);
      world.add(ring);
    }
    const grid = new THREE.GridHelper(60, 30, 0x1d3157, 0x14223f);
    grid.position.y = -0.02;
    world.add(grid);

    // Cones: blue on the car's left, yellow on its right. The car laps the +x circle turning
    // left, so its inner cones are blue; on the -x circle it turns right and the inner cones are yellow.
    const coneScale = 3.2; // drawn larger than life so they read at this distance
    const placeCircle = (cx, radius, count, color) => {
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2;
        const x = cx + Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        if (Math.abs(x) < 1.6 && Math.abs(z) < 2.2) continue; // keep the crossing clear
        const cone = buildCone(color);
        cone.scale.setScalar(coneScale);
        cone.position.set(x, 0, z);
        world.add(cone);
      }
    };
    placeCircle(R, INNER, 16, blue);
    placeCircle(R, OUTER, 13, yellow);
    placeCircle(-R, INNER, 16, yellow);
    placeCircle(-R, OUTER, 13, blue);
    for (const [x, z] of [
      [-1.5, -2.6],
      [1.5, -2.6],
      [-1.5, 2.6],
      [1.5, 2.6],
    ]) {
      const cone = buildCone(orange);
      cone.scale.setScalar(coneScale * 1.3);
      cone.position.set(x, 0, z);
      world.add(cone);
    }

    // The car, drawn twice life size to stay readable.
    const car = buildCar({ body: accent.getHex() });
    car.scale.setScalar(2);
    world.add(car);

    const leftArrow = torqueArrow(yellow);
    const rightArrow = torqueArrow(yellow);
    leftArrow.position.set(-0.62, 0.05, -0.75);
    rightArrow.position.set(0.62, 0.05, -0.75);
    car.add(leftArrow, rightArrow);

    // Fading trail behind the car.
    const trailLength = isSmallScreen ? 90 : 160;
    const trailPositions = new Float32Array(trailLength * 3);
    const trailColors = new Float32Array(trailLength * 3);
    const trailGeometry = new THREE.BufferGeometry();
    trailGeometry.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    trailGeometry.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
    const background = new THREE.Color(0x101c33);
    for (let i = 0; i < trailLength; i += 1) {
      const c = background.clone().lerp(accent, 1 - i / trailLength);
      trailColors.set([c.r, c.g, c.b], i * 3);
    }
    const trail = new THREE.Line(trailGeometry, new THREE.LineBasicMaterial({ vertexColors: true }));
    trail.position.y = 0.05;
    trail.frustumCulled = false;
    world.add(trail);

    let yaw = 0.0;
    let pitch = 0.82;
    onDrag(renderer.domElement, (dx, dy) => {
      yaw -= dx * 0.006;
      pitch = THREE.MathUtils.clamp(pitch + dy * 0.004, 0.35, 1.35);
      invalidate();
    });

    let distance = 40;
    const here = new THREE.Vector3();
    const ahead = new THREE.Vector3();
    const sample = new THREE.Vector3();

    return {
      stillTime: LAP * 0.3,
      resize() {
        distance = fitDistance(camera, OUTER * 2 + 1.5, OUTER + 2) * 0.88;
      },
      update(time) {
        const s = (time / LAP) % 2;
        const onRight = pathPoint(s, here);
        pathPoint((s + 0.01) % 2, ahead);
        car.position.copy(here);
        car.rotation.y = Math.atan2(ahead.x - here.x, ahead.z - here.z);
        car.rotation.z = onRight ? -0.05 : 0.05; // a little body roll into the turn

        // The car's right is local -x, so leftArrow (x = -0.62) is the right rear wheel: the outer
        // wheel, with more torque, while turning left on the +x circle, and vice versa.
        setArrowLength(leftArrow, onRight ? 1.25 : 0.55);
        setArrowLength(rightArrow, onRight ? 0.55 : 1.25);

        for (let i = 0; i < trailLength; i += 1) {
          pathPoint((((s - i * 0.004) % 2) + 2) % 2, sample);
          trailPositions.set([sample.x, 0, sample.z], i * 3);
        }
        trailGeometry.attributes.position.needsUpdate = true;

        const angle = yaw + time * 0.05;
        camera.position.set(
          Math.sin(angle) * distance * Math.cos(pitch),
          distance * Math.sin(pitch),
          Math.cos(angle) * distance * Math.cos(pitch),
        );
        camera.lookAt(0, 0, 0);
      },
    };
  });
}
