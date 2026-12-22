'use strict';
const assert = require('node:assert/strict');
require('../../src/movement/movement-math.js');
const movement = globalThis.BarrelRobotMovement;

const limits = { minDistance: 1.9, maxDistance: 3.9, halfAngle: 0.52 };
const body = { x: 0, z: 0, yaw: 0 };

function localCoordinates(point) {
  // yaw=0: forward is negative Z; right is positive X.
  return { forward: -point.z, lateral: point.x };
}

for (const target of [
  { x: 0, z: -8 },
  { x: 8, z: -1 },
  { x: -8, z: -1 },
  { x: 0, z: 8 },
  { x: 0, z: 0 }
]) {
  const point = movement.clampPointToLeash(target.x, target.z, body, limits);
  const local = localCoordinates(point);
  const distance = Math.hypot(local.forward, local.lateral);
  const angle = Math.atan2(local.lateral, local.forward);
  assert.ok(distance >= limits.minDistance - 1e-9);
  assert.ok(distance <= limits.maxDistance + 1e-9);
  assert.ok(Math.abs(angle) <= limits.halfAngle + 1e-9);
}

assert.equal(movement.headingFromVelocity(0, 0), null);
assert.ok(Math.abs(movement.headingFromVelocity(0, -1)) < 1e-9);
assert.ok(Math.abs(movement.headingFromVelocity(1, 0) + Math.PI / 2) < 1e-9);

console.log('movement-math: all tests passed');
