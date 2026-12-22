'use strict';
const assert = require('node:assert/strict');
require('../../src/movement/coordinated-tow-v8.js');
const P = globalThis.BarrelRobotTowV8;
const zero = {x:0,z:0}, forward = {x:0,z:-1}, back = {x:0,z:1};
function run(s, input, seconds) { for(let t=0;t<seconds;t+=1/120) P.step(s,input,1/120); return s; }
{
 const s=P.createState(), before=s.carts.map(c=>c.z);
 run(s,{left:forward,right:forward},1.4);
 assert.ok(s.carts.every((c,i)=>c.z<before[i]-0.2),'powered carts must integrate their own positions');
 assert.ok(s.body.z<0,'matched forward drive must tow the carrier forward');
}
{
 const s=P.createState(); run(s,{left:forward,right:zero},1.5);
 assert.ok(Math.hypot(s.body.vx,s.body.vz)>0.02,'one taut line can tow the carrier');
 assert.ok(Math.abs(s.body.omega)>0.001,'off-centre towing produces yaw');
}
{
 const s=P.createState(); P.step(s,{left:zero,right:zero},1/120);
 assert.equal(s.carts[0].tension,0,'slack tether has no force');
}
{
 const s=P.createState(); s.carts[0].z=-5; P.step(s,{left:zero,right:zero},1/120);
 assert.ok(s.carts[0].tension>0,'extended tether pulls');
}
{
 const s=P.createState(); run(s,{left:forward,right:back},1.2);
 assert.ok([s.body.x,s.body.z,s.body.yaw,...s.carts.flatMap(c=>[c.x,c.z])].every(Number.isFinite),'conflicting commands remain numerically stable');
}
{
 const s=P.createState(); run(s,{left:forward,right:forward},1.2);
 const span0=Math.hypot(s.carts[1].x-s.carts[0].x,s.carts[1].z-s.carts[0].z);
 run(s,{left:{x:1,z:0},right:{x:-1,z:0}},1.5);
 const span1=Math.hypot(s.carts[1].x-s.carts[0].x,s.carts[1].z-s.carts[0].z);
 assert.ok(span1<8,'soft cross-link prevents unbounded separation');
 assert.ok(Number.isFinite(span0));
}
console.log('coordinated-tow-v8: all tests passed');
