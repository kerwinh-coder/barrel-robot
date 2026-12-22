/* Coordinated tow v0.2: two powered carts, one inertial camera carrier. */
(function (root) {
  'use strict';
  const CONFIG = Object.freeze({
    bodyMass: 9, bodyInertia: 4.8, cartMass: 0.9,
    cartDriveForce: 15, cartDamping: 1.8, maxCartSpeed: 3.4,
    bodyLinearDamping: 2.4, bodyAngularDamping: 3.2,
    pipeSlack: 2.15, pipeStiffness: 28, pipeDamping: 5.5, maxPipeTension: 38,
    pairSlack: 2.05, pairStiffness: 7, pairDamping: 2.2, maxPairForce: 9,
    anchorSide: 0.58
  });
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const hypot = (x, z) => Math.hypot(x, z);
  const unit = (x, z) => { const n = hypot(x, z); return n > 1e-9 ? { x: x / n, z: z / n } : { x: 0, z: 0 }; };
  const cart = (x, z) => ({ x, z, vx: 0, vz: 0, yaw: 0, tension: 0 });
  function createState() {
    return { body: { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, omega: 0 }, carts: [cart(-0.72, -2.2), cart(0.72, -2.2)], time: 0 };
  }
  function step(state, input, dt) {
    dt = clamp(Number(dt) || 0, 0, 1 / 120);
    if (!dt) return state;
    const b = state.body, cmds = [input && input.left || {}, input && input.right || {}];
    let bodyFx = -CONFIG.bodyLinearDamping * b.vx;
    let bodyFz = -CONFIG.bodyLinearDamping * b.vz;
    let torque = -CONFIG.bodyAngularDamping * b.omega;
    const carts = state.carts, anchors = [];
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const ox = Math.cos(b.yaw) * side * CONFIG.anchorSide;
      const oz = -Math.sin(b.yaw) * side * CONFIG.anchorSide;
      anchors.push({ x: b.x + ox, z: b.z + oz, vx: b.vx + b.omega * oz, vz: b.vz - b.omega * ox, ox, oz });
    }
    // Single-ended tethers: slack lines do nothing; taut lines pull, never push.
    for (let i = 0; i < 2; i++) {
      const c = carts[i], a = anchors[i], dx = c.x - a.x, dz = c.z - a.z;
      const d = hypot(dx, dz), n = unit(dx, dz);
      const outward = (c.vx - a.vx) * n.x + (c.vz - a.vz) * n.z;
      const tension = clamp(CONFIG.pipeStiffness * Math.max(0, d - CONFIG.pipeSlack) + CONFIG.pipeDamping * Math.max(0, outward), 0, CONFIG.maxPipeTension);
      c.tension = tension;
      const fx = n.x * tension, fz = n.z * tension;
      bodyFx += fx; bodyFz += fz; torque += a.oz * fx - a.ox * fz;
      const raw = cmds[i], ux = clamp(Number(raw.x) || 0, -1, 1), uz = clamp(Number(raw.z) || 0, -1, 1);
      const mag = Math.min(1, hypot(ux, uz)), dir = unit(ux, uz);
      const motorX = dir.x * CONFIG.cartDriveForce * mag, motorZ = dir.z * CONFIG.cartDriveForce * mag;
      c.vx += (motorX - fx - CONFIG.cartDamping * c.vx) / CONFIG.cartMass * dt;
      c.vz += (motorZ - fz - CONFIG.cartDamping * c.vz) / CONFIG.cartMass * dt;
    }
    // A soft cross-link prevents the two powered units from spreading into unrelated trajectories.
    const dx = carts[1].x - carts[0].x, dz = carts[1].z - carts[0].z, span = hypot(dx, dz), n = unit(dx, dz);
    const separating = (carts[1].vx - carts[0].vx) * n.x + (carts[1].vz - carts[0].vz) * n.z;
    const pairForce = clamp(CONFIG.pairStiffness * Math.max(0, span - CONFIG.pairSlack) + CONFIG.pairDamping * Math.max(0, separating), 0, CONFIG.maxPairForce);
    carts[0].vx += n.x * pairForce / CONFIG.cartMass * dt;
    carts[0].vz += n.z * pairForce / CONFIG.cartMass * dt;
    carts[1].vx -= n.x * pairForce / CONFIG.cartMass * dt;
    carts[1].vz -= n.z * pairForce / CONFIG.cartMass * dt;
    for (const c of carts) {
      const speed = hypot(c.vx, c.vz);
      if (speed > CONFIG.maxCartSpeed) { c.vx *= CONFIG.maxCartSpeed / speed; c.vz *= CONFIG.maxCartSpeed / speed; }
      c.x += c.vx * dt; c.z += c.vz * dt;
      if (speed > 0.06) c.yaw = Math.atan2(-c.vx, -c.vz);
    }
    b.vx += bodyFx / CONFIG.bodyMass * dt; b.vz += bodyFz / CONFIG.bodyMass * dt;
    b.omega += torque / CONFIG.bodyInertia * dt;
    b.x += b.vx * dt; b.z += b.vz * dt; b.yaw += b.omega * dt;
    state.time += dt;
    return state;
  }
  root.BarrelRobotTowV8 = Object.freeze({ CONFIG, createState, step });
})(globalThis);
