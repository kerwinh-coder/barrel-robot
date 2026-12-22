'use strict';
const assert=require('node:assert/strict');
require('../../src/movement/coordinated-tow-v8.js');
const P=globalThis.BarrelRobotTowV8;
function run(s,input,seconds){for(let t=0;t<seconds;t+=1/120)P.step(s,input,1/120);return s}
{
 const s=P.createState();run(s,{left:{x:0,z:-1},mouse:{x:0,z:-4}},2);
 assert.ok(s.body.z<-.5,'both drive units move the controlled carrier forward');
 assert.ok(s.carts[0].z<-1.5&&s.carts[1].z<-1.5,'both cart positions integrate');
}
{
 const s=P.createState();run(s,{left:{x:0,z:-1},mouse:{x:3,z:-3}},1.5);
 assert.ok(Math.abs(s.body.yaw)>.03,'mouse-directed right cart influences carrier heading');
}
{
 const s=P.createState();const before=s.body.z;run(s,{left:{x:0,z:0},mouse:null},1.5);
 assert.ok(Math.abs(s.body.z-before)<.01,'carrier does not drift when drive units are idle');
}
{
 const s=P.createState();run(s,{left:{x:0,z:-1},mouse:{x:0,z:-4}},1.2);
 const c=s.carts[1],b=s.body,dx=c.x-b.x,dz=c.z-b.z;
 assert.ok(Math.hypot(dx,dz)<=P.CFG.cartMax+.001,'tether range remains bounded');
}
{
 const s=P.createState();run(s,{left:{x:1,z:0},mouse:{x:-2,z:-2}},1.8);
 assert.ok([s.body.x,s.body.z,s.body.yaw,s.body.vx,s.body.vz,...s.carts.flatMap(c=>[c.x,c.z,c.vx,c.vz])].every(Number.isFinite),'conflicting controls remain stable');
}
{
 const s=P.createState();run(s,{left:{x:0,z:1},mouse:null},1.5);
 const f={x:-Math.sin(s.body.yaw),z:-Math.cos(s.body.yaw)};
 assert.ok(s.body.vx*f.x+s.body.vz*f.z>=-0.001,'S does not reverse the carrier');
 assert.ok(Math.hypot(s.body.x,s.body.z)<0.02,'S alone does not move the carrier backward');
}
{
 const s=P.createState();run(s,{left:{x:0,z:0},mouse:{x:0,z:5}},2);
 const f={x:-Math.sin(s.body.yaw),z:-Math.cos(s.body.yaw)};
 for(const c of s.carts) assert.ok(c.vx*f.x+c.vz*f.z>=-0.08,'rear mouse target never commands reverse cart travel');
 assert.ok(s.body.vx*f.x+s.body.vz*f.z>=-0.001,'carrier remains forward-only');
}
console.log('coordinated-tow-v8.2: all tests passed');
