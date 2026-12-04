// A low-poly Formula Student style car built from simple shapes.
// About 2.9 m long and 1.4 m wide, pointing along +z, wheels on the ground (y = 0).

import { THREE } from './base.js';

export function buildCar({ body = 0x5b9bff, dark = 0x0f1a2e, trim = 0xe7edf6 } = {}) {
  const car = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: body, roughness: 0.45, metalness: 0.25, flatShading: true });
  const darkMat = new THREE.MeshStandardMaterial({ color: dark, roughness: 0.8, flatShading: true });
  const trimMat = new THREE.MeshStandardMaterial({ color: trim, roughness: 0.6, flatShading: true });

  // Monocoque: a tapered box, narrow at the nose.
  const tub = new THREE.BoxGeometry(0.62, 0.38, 2.1, 1, 1, 2);
  const positions = tub.attributes.position;
  for (let i = 0; i < positions.count; i += 1) {
    const z = positions.getZ(i);
    if (z > 0.5) {
      positions.setX(i, positions.getX(i) * 0.55);
      positions.setY(i, positions.getY(i) * 0.7 - 0.04);
    }
  }
  tub.computeVertexNormals();
  const chassis = new THREE.Mesh(tub, bodyMat);
  chassis.position.set(0, 0.32, 0.15);
  car.add(chassis);

  // Side pods.
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.9), bodyMat);
    pod.position.set(side * 0.42, 0.27, -0.1);
    car.add(pod);
  }

  // Cockpit opening, driver's helmet and roll hoop.
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.6), darkMat);
  cockpit.position.set(0, 0.52, 0.05);
  car.add(cockpit);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), trimMat);
  helmet.position.set(0, 0.62, -0.08);
  car.add(helmet);
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 12, Math.PI), darkMat);
  hoop.position.set(0, 0.55, -0.32);
  car.add(hoop);

  // Wings.
  const frontWing = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.04, 0.32), darkMat);
  frontWing.position.set(0, 0.12, 1.32);
  car.add(frontWing);
  const rearWing = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.05, 0.3), bodyMat);
  rearWing.position.set(0, 0.95, -1.05);
  car.add(rearWing);
  for (const side of [-1, 1]) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.55, 0.42), darkMat);
    plate.position.set(side * 0.53, 0.72, -1.05);
    car.add(plate);
  }

  // Wheels.
  const wheels = [];
  const wheelGeometry = new THREE.CylinderGeometry(0.23, 0.23, 0.2, 14);
  wheelGeometry.rotateZ(Math.PI / 2);
  for (const [x, z] of [
    [-0.62, 0.85],
    [0.62, 0.85],
    [-0.62, -0.75],
    [0.62, -0.75],
  ]) {
    const wheel = new THREE.Mesh(wheelGeometry, darkMat);
    wheel.position.set(x, 0.23, z);
    car.add(wheel);
    wheels.push(wheel);
  }

  // LiDAR on the main hoop.
  const lidar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 12), trimMat);
  lidar.position.set(0, 0.86, -0.32);
  car.add(lidar);

  car.userData.wheels = wheels;
  return car;
}

/** Simple traffic cone, about 0.33 m tall. */
export function buildCone(color) {
  const cone = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.6, flatShading: true });
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.33, 10), material);
  body.position.y = 0.17;
  cone.add(body);
  const stripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.058, 0.075, 0.05, 10),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }),
  );
  stripe.position.y = 0.19;
  cone.add(stripe);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.025, 0.27), material);
  base.position.y = 0.012;
  cone.add(base);
  return cone;
}
