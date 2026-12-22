/* Coordinated tow v8.1: player-controlled carrier, two constrained drive units. */
(function(root){
'use strict';
const CFG=Object.freeze({cartSpeed:2.35,cartAccel:8.5,cartTurn:5.2,bodySpeed:1.9,bodyAccel:5.5,bodyTurn:1.45,bodySideSlip:0.12,anchorSide:0.58,cartLead:1.55,cartMin:1.15,cartMax:3.25,cartCone:0.62,softZone:0.78,limitAccel:5.5,mouseDeadZone:0.12});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const len=(x,z)=>Math.hypot(x,z);
const norm=(x,z)=>{const n=len(x,z);return n>1e-8?{x:x/n,z:z/n}:{x:0,z:-1}};
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const approach=(a,b,max)=>a+clamp(b-a,-max,max);
function createState(){return{body:{x:0,z:0,yaw:0,vx:0,vz:0},carts:[{x:-.58,z:-1.55,vx:0,vz:0,yaw:0},{x:.58,z:-1.55,vx:0,vz:0,yaw:0}],time:0};}
function step(s,input,dt){
 dt=clamp(Number(dt)||0,0,1/60);if(!dt)return s;
 const b=s.body,forward={x:-Math.sin(b.yaw),z:-Math.cos(b.yaw)},right={x:Math.cos(b.yaw),z:-Math.sin(b.yaw)};
 const left=input&&input.left||{},mouse=input&&input.mouse;
 // S is deliberately not a reverse gear. Only the forward component of WASD
 // is accepted; A/D remain steering inputs.
 const leftX=Number(left.x)||0,leftForward=Math.max(0,-(Number(left.z)||0));
 const leftWorld={x:leftX*right.x+leftForward*forward.x,z:leftX*right.z+leftForward*forward.z};
 let cmds=[{x:leftWorld.x*CFG.cartSpeed,z:leftWorld.z*CFG.cartSpeed}, {x:0,z:0}];
 if(mouse&&Number.isFinite(mouse.x)&&Number.isFinite(mouse.z)){
  const dx=mouse.x-s.carts[1].x,dz=mouse.z-s.carts[1].z,d=len(dx,dz);
  // Forward-only drive: a target behind the carrier is clamped to the forward
  // steering cone; the right cart never receives a reverse command.
  const raw=norm(dx,dz),forwardDot=raw.x*forward.x+raw.z*forward.z;
  const sideDot=raw.x*right.x+raw.z*right.z;
  const angle=clamp(Math.atan2(sideDot,forwardDot),-CFG.cartCone,CFG.cartCone);
  const drive={x:forward.x*Math.cos(angle)+right.x*Math.sin(angle),z:forward.z*Math.cos(angle)+right.z*Math.sin(angle)};
  const power=clamp((d-CFG.mouseDeadZone)/0.65,0,1);
  cmds[1]={x:drive.x*CFG.cartSpeed*power,z:drive.z*CFG.cartSpeed*power};
 }
 // Cart units turn and accelerate toward their own command; positions are real state.
 for(let i=0;i<2;i++){
  const c=s.carts,cart=c[i],cmd=cmds[i],desiredSpeed=len(cmd.x,cmd.z),desired=desiredSpeed>.02?Math.atan2(-cmd.x,-cmd.z):cart.yaw;
  cart.yaw=approach(cart.yaw,desired,CFG.cartTurn*dt);
  const heading={x:-Math.sin(cart.yaw),z:-Math.cos(cart.yaw)};
  const speedNow=cart.vx*heading.x+cart.vz*heading.z;
  const speedTarget=desiredSpeed*Math.max(0,Math.cos(wrap(desired-cart.yaw)));
  const speed=approach(speedNow,speedTarget,CFG.cartAccel*dt);
  cart.vx=heading.x*speed;cart.vz=heading.z*speed;
 }
 // Body controller: the carrier is not a free rigid box. The paired drive units
 // provide a shared motion command; differential direction steers the carrier.
 const avgX=(s.carts[0].vx+s.carts[1].vx)*.5,avgZ=(s.carts[0].vz+s.carts[1].vz)*.5;
 const avgSpeed=len(avgX,avgZ),desiredYaw=avgSpeed>.08?Math.atan2(-avgX,-avgZ):b.yaw;
 b.yaw=approach(b.yaw,desiredYaw,CFG.bodyTurn*dt);
 const bodyForward={x:-Math.sin(b.yaw),z:-Math.cos(b.yaw)};
 const commandedSpeed=clamp(avgX*bodyForward.x+avgZ*bodyForward.z,0,CFG.bodySpeed);
 const targetVX=bodyForward.x*commandedSpeed,targetVZ=bodyForward.z*commandedSpeed;
 b.vx=approach(b.vx,targetVX,CFG.bodyAccel*dt);b.vz=approach(b.vz,targetVZ,CFG.bodyAccel*dt);
 // Strong lateral stabilization: no sideways ice-skating chassis.
 const lateral=b.vx*(-bodyForward.z)+b.vz*bodyForward.x;
 b.vx-=(-bodyForward.z)*lateral*(1-Math.exp(-12*dt));
 b.vz-=bodyForward.x*lateral*(1-Math.exp(-12*dt));
 b.x+=b.vx*dt;b.z+=b.vz*dt;
 // Softly keep carts in the carrier's forward field and tether envelope.
 for(let i=0;i<2;i++){
  const c=s.carts[i],side=i===0?-1:1,ax=b.x+right.x*side*CFG.anchorSide,az=b.z+right.z*side*CFG.anchorSide;
  const dx=c.x-ax,dz=c.z-az,along=dx*forward.x+dz*forward.z,across=dx*right.x+dz*right.z;
  const d=len(dx,dz),angle=Math.atan2(across,Math.max(.001,along));
  let steerX=0,steerZ=0;
  const excess=Math.max(0,d-CFG.cartMax*CFG.softZone);
  if(excess>0){const n=norm(dx,dz);steerX-=n.x*excess*CFG.limitAccel;steerZ-=n.z*excess*CFG.limitAccel;}
  const angleExcess=Math.max(0,Math.abs(angle)-CFG.cartCone*.82);
  if(angleExcess>0){const sign=Math.sign(angle),targetAngle=sign*CFG.cartCone*.82;const desiredX=forward.x*Math.cos(targetAngle)+right.x*Math.sin(targetAngle),desiredZ=forward.z*Math.cos(targetAngle)+right.z*Math.sin(targetAngle);steerX+=(desiredX*len(c.vx,c.vz)-c.vx)*angleExcess*CFG.limitAccel;steerZ+=(desiredZ*len(c.vx,c.vz)-c.vz)*angleExcess*CFG.limitAccel;}
  c.vx+=steerX*dt;c.vz+=steerZ*dt;
  c.x+=c.vx*dt;c.z+=c.vz*dt;
  const finalD=len(c.x-ax,c.z-az);
  if(finalD>CFG.cartMax){const n=norm(c.x-ax,c.z-az);c.x=ax+n.x*CFG.cartMax;c.z=az+n.z*CFG.cartMax;const outward=c.vx*n.x+c.vz*n.z;if(outward>0){c.vx-=n.x*outward;c.vz-=n.z*outward;}}
 }
 s.time+=dt;return s;
}
root.BarrelRobotTowV8=Object.freeze({CFG,createState,step});
})(globalThis);
