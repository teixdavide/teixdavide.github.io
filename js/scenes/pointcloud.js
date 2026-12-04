// Autonomous Systems scene: a simulated LiDAR scan of a cone-lined track,
// replaying the steps of the perception pipeline:
//   1 raw scan  ->  2 ground removal  ->  3 clustering  ->  4 cones classified
// The points come from casting rays of a 32-beam spinning LiDAR against the
// ground and the cones, so the rings and cone slices look like real data.

import { THREE, mountScene, onDrag, cssColor } from './base.js';
import { buildCar } from './car.js';

const SENSOR_HEIGHT = 0.86;
const CONE_HEIGHT = 0.33;
const CONE_RADIUS = 0.12;
const CYCLE = 14; // seconds for one pass through the pipeline

function trackCones() {
  // A gentle S-bend ahead of the car: blue cones on the left, yellow on the right.
  const cones = [];
  const halfWidth = 1.6;
  for (let s = 2.5; s <= 26; s += 3) {
    const x = Math.sin(s * 0.11) * 3.2;
    const dxds = Math.cos(s * 0.11) * 0.352;
    const length = Math.hypot(dxds, 1);
    const nx = 1 / length;
    const nz = -dxds / length;
    cones.push({ x: x + nx * halfWidth, z: s + nz * halfWidth, kind: 'blue' });
    cones.push({ x: x - nx * halfWidth, z: s - nz * halfWidth, kind: 'yellow' });
  }
  return cones;
}

function scan(cones, azimuthSteps) {
  const positions = [];
  const azimuths = [];
  const kinds = [];
  const coneIndex = [];

  const beams = 32;
  for (let b = 0; b < beams; b += 1) {
    // Vertical field of view from -16 to +5 degrees; only downward beams hit anything here.
    const elevation = THREE.MathUtils.degToRad(-16 + (21 * b) / (beams - 1));
    const slope = Math.tan(elevation);
    for (let a = 0; a < azimuthSteps; a += 1) {
      const azimuth = (a / azimuthSteps) * Math.PI * 2;
      const ux = Math.sin(azimuth);
      const uz = Math.cos(azimuth);

      // Nearest cone hit along this ray, if any.
      let best = Infinity;
      let bestCone = -1;
      for (let c = 0; c < cones.length; c += 1) {
        const cone = cones[c];
        const along = cone.x * ux + cone.z * uz;
        if (along <= 0 || along > 28) continue;
        const across = Math.abs(cone.x * uz - cone.z * ux);
        const height = SENSOR_HEIGHT + along * slope;
        if (height < 0 || height > CONE_HEIGHT) continue;
        const radiusHere = CONE_RADIUS * (1 - height / CONE_HEIGHT) + 0.02;
        if (across > radiusHere) continue;
        const hit = along - Math.sqrt(Math.max(0, radiusHere * radiusHere - across * across));
        if (hit < best) {
          best = hit;
          bestCone = c;
        }
      }

      if (bestCone >= 0) {
        const height = SENSOR_HEIGHT + best * slope;
        positions.push(ux * best, height, uz * best);
        kinds.push(1);
        coneIndex.push(bestCone);
        azimuths.push(azimuth);
        continue;
      }

      if (slope < 0) {
        const range = SENSOR_HEIGHT / -slope;
        if (range < 1.4 || range > 30) continue;
        const noise = (Math.random() - 0.5) * 0.03;
        positions.push(ux * range, noise, uz * range);
        kinds.push(0);
        coneIndex.push(-1);
        azimuths.push(azimuth);
      }
    }
  }
  return { positions, azimuths, kinds, coneIndex };
}

export default function start(host) {
  const steps = [...host.parentElement.querySelectorAll('[data-pipeline-step]')];

  mountScene(host, ({ scene, camera, renderer, isSmallScreen, reducedMotion, invalidate }) => {
    const yellow = cssColor('--cone-yellow', '#f2c14e');
    const blue = cssColor('--cone-blue', '#3d7bd9');

    scene.add(new THREE.AmbientLight(0xbfd0ff, 0.9));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(4, 8, -3);
    scene.add(sun);

    const world = new THREE.Group();
    scene.add(world);

    const car = buildCar({ body: 0x5b9bff });
    car.position.y = -SENSOR_HEIGHT; // the LiDAR sits at the origin
    world.add(car);

    const cones = trackCones();
    const data = scan(cones, isSmallScreen ? 520 : 1100);
    const count = data.kinds.length;

    const geometry = new THREE.BufferGeometry();
    const position = new Float32Array(data.positions);
    for (let i = 1; i < position.length; i += 3) position[i] -= SENSOR_HEIGHT;
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('azimuth', new THREE.BufferAttribute(new Float32Array(data.azimuths), 1));
    geometry.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(data.kinds), 1));
    const classColor = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const cone = cones[data.coneIndex[i]];
      const color = cone ? (cone.kind === 'blue' ? blue : yellow) : new THREE.Color(0xffffff);
      classColor.set([color.r, color.g, color.b], i * 3);
    }
    geometry.setAttribute('classColor', new THREE.BufferAttribute(classColor, 3));

    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uSweep: { value: 0 },
        uGroundFade: { value: 0 },
        uCluster: { value: 0 },
        uClassify: { value: 0 },
        uSize: { value: (isSmallScreen ? 2.4 : 2.8) * renderer.getPixelRatio() },
      },
      vertexShader: /* glsl */ `
        attribute float azimuth;
        attribute float kind;
        attribute vec3 classColor;
        uniform float uSweep;
        uniform float uGroundFade;
        uniform float uCluster;
        uniform float uClassify;
        uniform float uSize;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          // Points glow right after the spinning beam passes them.
          float behind = mod(uSweep - azimuth, 6.28318);
          float pulse = exp(-behind * 1.6);

          float range = length(position.xz);
          vec3 raw = mix(vec3(0.55, 0.65, 0.82), vec3(0.85, 0.9, 1.0), pulse);
          vec3 color = raw;
          float alpha = mix(0.35, 1.0, pulse) * smoothstep(31.0, 12.0, range);

          if (kind < 0.5) {
            alpha *= mix(1.0, 0.12, uGroundFade);
          } else {
            color = mix(color, vec3(1.0), uCluster * 0.6);
            color = mix(color, classColor, uClassify);
            alpha = max(alpha, uCluster);
          }

          vColor = color;
          vAlpha = alpha;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = uSize * (kind > 0.5 ? 1.5 : 1.0) * (8.0 / -mvPosition.z + 0.35);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          if (dot(c, c) > 0.25) discard;
          gl_FragColor = vec4(vColor, vAlpha);
        }
      `,
    });
    world.add(new THREE.Points(geometry, material));

    // Detection markers: a ring at each detected cone centre, shown in the last step.
    const markers = new THREE.Group();
    const ringGeometry = new THREE.RingGeometry(0.22, 0.27, 24);
    ringGeometry.rotateX(-Math.PI / 2);
    const detected = new Set(data.coneIndex.filter((index) => index >= 0));
    for (const index of detected) {
      const cone = cones[index];
      const ring = new THREE.Mesh(
        ringGeometry,
        new THREE.MeshBasicMaterial({
          color: cone.kind === 'blue' ? blue : yellow,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
        }),
      );
      ring.position.set(cone.x, 0.02 - SENSOR_HEIGHT, cone.z);
      markers.add(ring);
    }
    world.add(markers);

    // Camera orbits the car; drag to look around.
    let yaw = 0.2;
    let pitch = 0.72;
    onDrag(renderer.domElement, (dx, dy) => {
      yaw -= dx * 0.006;
      pitch = THREE.MathUtils.clamp(pitch + dy * 0.004, 0.18, 1.1);
      invalidate();
    });
    const target = new THREE.Vector3(0, -SENSOR_HEIGHT, 6.5);

    const smooth = (edge0, edge1, x) => THREE.MathUtils.smoothstep(x, edge0, edge1);
    let activeStep = -1;

    return {
      stillTime: CYCLE - 1.5,
      update(time) {
        const t = time % CYCLE;
        material.uniforms.uSweep.value = time * 2.2;
        material.uniforms.uGroundFade.value = smooth(3.5, 4.5, t) * (1 - smooth(13.2, 14, t));
        material.uniforms.uCluster.value = smooth(7, 8, t) * (1 - smooth(13.2, 14, t));
        material.uniforms.uClassify.value = smooth(10.5, 11.5, t) * (1 - smooth(13.2, 14, t));
        const markerOpacity = material.uniforms.uClassify.value * 0.95;
        for (const ring of markers.children) ring.material.opacity = markerOpacity;

        const step = t < 3.5 ? 0 : t < 7 ? 1 : t < 10.5 ? 2 : 3;
        if (step !== activeStep) {
          activeStep = step;
          steps.forEach((element, index) => element.classList.toggle('is-current', index === step));
        }

        const distance = 19;
        const angle = yaw + (reducedMotion ? 0 : Math.sin(time * 0.15) * 0.25);
        camera.position.set(
          target.x + Math.sin(angle + Math.PI) * distance * Math.cos(pitch),
          target.y + distance * Math.sin(pitch),
          target.z + Math.cos(angle + Math.PI) * distance * Math.cos(pitch),
        );
        camera.lookAt(target);
      },
    };
  });
}
