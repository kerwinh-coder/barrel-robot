/* Pure movement math shared by the prototype and Node tests.
 * Keep this file free of DOM and Three.js dependencies.
 */
(function (root) {
  'use strict';

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function clampPointToLeash(px, pz, body, limits) {
    const forwardX = -Math.sin(body.yaw);
    const forwardZ = -Math.cos(body.yaw);
    const rightX = Math.cos(body.yaw);
    const rightZ = -Math.sin(body.yaw);
    const dx = px - body.x;
    const dz = pz - body.z;

    let forward = dx * forwardX + dz * forwardZ;
    let lateral = dx * rightX + dz * rightZ;
    let distance = Math.hypot(forward, lateral);

    if (distance < 0.001) {
      forward = 1;
      lateral = 0;
      distance = 1;
    }

    const angle = clamp(
      Math.atan2(lateral, forward),
      -limits.halfAngle,
      limits.halfAngle
    );
    const radius = clamp(distance, limits.minDistance, limits.maxDistance);
    const nextForward = Math.cos(angle) * radius;
    const nextLateral = Math.sin(angle) * radius;

    return {
      x: body.x + forwardX * nextForward + rightX * nextLateral,
      z: body.z + forwardZ * nextForward + rightZ * nextLateral
    };
  }

  function headingFromVelocity(vx, vz, threshold = 0.2) {
    if (Math.hypot(vx, vz) <= threshold) return null;
    return Math.atan2(-vx, -vz);
  }

  root.BarrelRobotMovement = Object.freeze({
    clampPointToLeash,
    headingFromVelocity
  });
})(globalThis);
