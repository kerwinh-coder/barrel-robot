/* 双车牵引实验：纯平面动力学，不依赖 DOM / Three.js。 */
(function (root) {
  'use strict';

  const CONFIG = Object.freeze({
    bodyMass: 8, bodyInertia: 3.8, cartMass: 0.75,
    cartMaxForce: 12, cartDamping: 1.2,
    bodyLinearDamping: 2.1, bodyAngularDamping: 2.8,
    pipeSlack: 2.35, pipeStiffness: 24, pipeDamping: 4.2,
    maxPipeTension: 34, maxCartSpeed: 3.8
  });

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const length = (x, z) => Math.hypot(x, z);
  const normalize = (x, z) => {
    const n = length(x, z);
    return n > 1e-8 ? { x: x / n, z: z / n } : { x: 0, z: 0 };
  };
  const makeCart = (x, z) => ({ x, z, vx: 0, vz: 0, yaw: 0, tension: 0 });

  function createState() {
    return {
      body: { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, omega: 0 },
      carts: [makeCart(-0.72, -2.2), makeCart(0.72, -2.2)],
      time: 0
    };
  }

  function step(state, input, dt) {
    dt = clamp(dt, 0, 1 / 30);
    const b = state.body;
    const desired = input || {};
    const commands = [desired.left || { x: 0, z: 0 }, desired.right || { x: 0, z: 0 }];
    const sides = [-0.52, 0.52];
    let fxBody = -CONFIG.bodyLinearDamping * b.vx;
    let fzBody = -CONFIG.bodyLinearDamping * b.vz;
    let torque = -CONFIG.bodyAngularDamping * b.omega;

    for (let i = 0; i < 2; i++) {
      const c = state.carts[i];
      const side = sides[i];
      const rx = Math.cos(b.yaw) * side;
      const rz = -Math.sin(b.yaw) * side;
      const ax = b.x + rx, az = b.z + rz;
      const avx = b.omega * rz, avz = -b.omega * rx;
      const dx = c.x - ax, dz = c.z - az;
      const dist = length(dx, dz);
      const dir = normalize(dx, dz);
      const extension = Math.max(0, dist - CONFIG.pipeSlack);
      const relativeOutSpeed = (c.vx - avx) * dir.x + (c.vz - avz) * dir.z;
      const tension = clamp(
        CONFIG.pipeStiffness * extension + CONFIG.pipeDamping * Math.max(0, relativeOutSpeed),
        0, CONFIG.maxPipeTension
      );
      c.tension = tension;

      const tx = dir.x * tension, tz = dir.z * tension;
      fxBody += tx;
      fzBody += tz;
      torque += rz * tx - rx * tz;

      const rawX = commands[i].x || 0, rawZ = commands[i].z || 0;
      const commandStrength = clamp(length(rawX, rawZ), 0, 1);
      const cmd = normalize(rawX, rawZ);
      const motorX = cmd.x * CONFIG.cartMaxForce * commandStrength;
      const motorZ = cmd.z * CONFIG.cartMaxForce * commandStrength;
      const cartFx = motorX - tx - CONFIG.cartDamping * c.vx;
      const cartFz = motorZ - tz - CONFIG.cartDamping * c.vz;
      c.vx += cartFx / CONFIG.cartMass * dt;
      c.vz += cartFz / CONFIG.cartMass * dt;
      const speed = length(c.vx, c.vz);
      if (speed > CONFIG.maxCartSpeed) {
        c.vx *= CONFIG.maxCartSpeed / speed;
        c.vz *= CONFIG.maxCartSpeed / speed;
      }
      if (speed > 0.08) c.yaw = Math.atan2(-c.vx, -c.vz);
    }

    b.vx += fxBody / CONFIG.bodyMass * dt;
    b.vz += fzBody / CONFIG.bodyMass * dt;
    b.omega += torque / CONFIG.bodyInertia * dt;
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    b.yaw += b.omega * dt;
    state.time += dt;
    return state;
  }

  root.BarrelRobotPhysics = Object.freeze({ CONFIG, createState, step });
})(globalThis);
