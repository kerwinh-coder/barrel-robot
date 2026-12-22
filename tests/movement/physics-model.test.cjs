'use strict';
const assert = require('node:assert/strict');
require('../../src/movement/physics-model.js');
const P = globalThis.BarrelRobotPhysics;
function run(state,input,seconds){for(let t=0;t<seconds;t+=1/120)P.step(state,input,1/120);return state;}
const zero={x:0,z:0}, forward={x:0,z:-1}, backward={x:0,z:1};
{
 const s=P.createState();run(s,{left:forward,right:forward},1.5);
 assert.ok(s.body.z < -0.15,'同向牵引应带动主体向前');
}
{
 const s=P.createState();run(s,{left:forward,right:zero},1.5);
 assert.ok(Math.hypot(s.body.vx,s.body.vz)>0.02,'单侧牵引应能带动主体');
 assert.ok(Math.abs(s.body.omega)>0.001,'单侧牵引应产生偏航力矩');
}
{
 const s=P.createState();run(s,{left:forward,right:backward},1.2);
 assert.ok(Number.isFinite(s.body.x+s.body.z+s.body.yaw),'反向输入不应产生数值异常');
}
{
 const s=P.createState();P.step(s,{left:zero,right:zero},1/120);
 assert.equal(s.carts[0].tension,0,'管道处于松弛长度内时不应施力');
}
{
 const s=P.createState();s.carts[0].z=-5;P.step(s,{left:zero,right:zero},1/120);
 assert.ok(s.carts[0].tension>0,'管道超过松弛长度后应产生张力');
}
{
 const s=P.createState();run(s,{left:forward,right:forward},1.2);
 const speedBefore=Math.hypot(s.body.vx,s.body.vz);
 run(s,{left:zero,right:zero},2.5);
 const speedAfter=Math.hypot(s.body.vx,s.body.vz);
 assert.ok(speedAfter<speedBefore,'停止驱动后主体应受阻尼减速');
}
console.log('physics-model: all tests passed');
