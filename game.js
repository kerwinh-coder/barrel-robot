/* 桶形机器人 3D · 双传感器恐怖玩法原型
 * 依赖 vendor/three.min.js (r128)
 */
(() => {
  'use strict';

  // ============================================================
  //  基础工具
  // ============================================================
  const glCanvas = document.getElementById('gl');
  const hudCanvas = document.getElementById('hud');
  const hctx = hudCanvas.getContext('2d');
  let W = 1, H = 1, PR = 1, HDPR = 1;

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
  const angleLerp = (a, b, t) => {
    const d = (((b - a + Math.PI) % TAU) + TAU) % TAU - Math.PI;
    return a + d * t;
  };
  const clock = () => performance.now() / 1000;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ============================================================
  //  数值（节奏偏慢，给玩家留出看传感器和思考的时间）
  // ============================================================
  const CART_SPEED = 1.9;        // 小车最高速度 m/s
  const BODY_SPEED = 1.8;        // 桶身被拖动的最高速度
  const PIPE_MAX = 3.9;          // 牵引绳最大长度（小车离桶身最远）
  const LEASH_MIN = 1.9;         // 牵引绳最小长度
  const CONE = 0.52;             // 小车相对桶身正前方的最大偏角（约 30°）——永远留在视野里
  const LEAD = 2.3;              // 桶身保持在两车中点正前方多远
  const TURN_RATE = 1.7;         // 桶身转向跟随速度
  const BACK_SPEED = 1.1;        // S 倒车速度
  const PICKUP = 1.3;            // 电池拾取半径
  const FLASH_TIME = 0.9;        // 强光持续时间
  const FLASH_CD = 2.2;          // 强光冷却

  // ---- 怪物参数（三只怪分别针对这个操作模式的三个软肋）----
  // 聆听者：从背后沿你走过的路线跟来（针对“看不见身后 / 只能回头”）
  const LISTENER_FOLLOW = 1.05;   // 你在移动时它的速度
  const LISTENER_STILL = 0.5;     // 你停下时它的速度
  const LISTENER_FLEE_T = 7.0;    // 被回头看到后逃跑时间
  const LISTENER_FLEE_SPEED = 2.6;
  const LISTENER_SCARE_DIST = 12; // 回头时它在这个距离内才会被吓退
  const LISTENER_KILL_DIST = 1.05;
  // 墙角爬影：躲在角落，钳住靠太近的小车（针对“拿小车去探角落 + 强光”）
  const CRAWLER_TRIGGER = 2.1;    // 小车进入巢穴这个距离会被钳住
  const CRAWLER_BODY_KILL = 1.6;  // 本体直接贴到巢穴会被拖走
  const CRAWLER_HIDE_T = 6.0;     // 被强光照到后躲回角落的时间
  const FLASH_RANGE = 6.5;        // 强光作用距离
  const FLASH_CONE = 0.6;         // 强光半角（弧度，约 34°）
  // 庞然巨物：看不见，靠电量感应（针对“两个传感器一起开”）
  const LEVI_START = { x: 8.5, z: -6.5 };
  const LEVI_KILL_DIST = 2.4;

  // ============================================================
  //  地图（米）
  // ============================================================
  const START = { x: -11.5, z: 8.5, yaw: 0 };
  const EXIT = { x: 11.5, z: -10.55 };

  const OUTER = [
    { x: 0, z: -11, w: 30.4, d: 0.4 },
    { x: 0, z: 11, w: 30.4, d: 0.4 },
    { x: -15, z: 0, w: 0.4, d: 22.4 },
    { x: 15, z: 0, w: 0.4, d: 22.4 }
  ];

  const SHELVES = [
    { x: -5.0, z: -5.7, w: 8.0, d: 0.6, h: 2.6 },
    { x: -9.5, z: -1.0, w: 0.6, d: 5.2, h: 2.6 },
    { x: 2.0, z: -6.5, w: 9.0, d: 0.6, h: 2.6 },
    { x: 7.5, z: -2.0, w: 0.6, d: 5.5, h: 2.6 },
    { x: 11.0, z: 4.0, w: 5.0, d: 0.6, h: 2.6 },
    { x: -4.0, z: 3.0, w: 7.0, d: 0.6, h: 2.6 },
    { x: -10.0, z: 6.5, w: 0.6, d: 4.0, h: 2.6 },
    { x: 3.0, z: 6.5, w: 0.6, d: 4.2, h: 2.6 },
    { x: 9.0, z: 8.5, w: 6.0, d: 0.6, h: 2.6 }
  ];

  const CRATES = [
    { x: -12.4, z: 4.3, s: 1.0 },
    { x: 5.0, z: 0.9, s: 1.0 },
    { x: 10.0, z: -4.4, s: 1.0 },
    { x: -6.6, z: 9.4, s: 1.0 }
  ];

  const LAMPS = [
    { x: -11.5, z: -2.5, dist: 9.5, intensity: 1.5, flicker: 0.12, phase: 0.3 },
    { x: -4.0, z: 6.6, dist: 9.0, intensity: 1.3, flicker: 0.32, phase: 1.9 },
    { x: 4.5, z: -2.0, dist: 10.5, intensity: 1.6, flicker: 0.45, phase: 2.7 },
    { x: 11.0, z: 6.8, dist: 9.0, intensity: 1.2, flicker: 0.15, phase: 4.1 },
    { x: 12.2, z: -9.4, dist: 8.0, intensity: 1.0, flicker: 0.25, phase: 5.3 },
    { x: -1.4, z: -9.6, dist: 8.0, intensity: 1.0, flicker: 0.35, phase: 0.9 }
  ];

  const BATTERY_SPOTS = [
    { x: -12.6, z: -8.8 },   // 西北角：爬影看守
    { x: 0.6, z: -9.4 },     // 北侧走廊
    { x: 12.6, z: -9.0 },    // 出口旁
    { x: 12.6, z: 0.6 },     // 东侧：爬影看守
    { x: -13.2, z: 9.5 },    // 起点旁（教学）
    { x: -0.5, z: 9.4 },     // 南侧
    { x: 12.6, z: 9.5 }      // 东南角：爬影看守
  ];

  // 墙角爬影的巢穴（都在角落 / 货架端头，且都守着一块电池）
  const LAIRS = [
    { x: -14.0, z: -9.6 },
    { x: 13.9, z: 1.4 },
    { x: 13.9, z: 9.9 }
  ];

  // 碰撞盒（外墙 + 货架 + 箱子）
  const OBSTACLES = [];
  for (const w of OUTER) OBSTACLES.push({ x: w.x, z: w.z, w: w.w, d: w.d });
  for (const s of SHELVES) OBSTACLES.push({ x: s.x, z: s.z, w: s.w, d: s.d });
  for (const c of CRATES) OBSTACLES.push({ x: c.x, z: c.z, w: c.s, d: c.s });

  function collide(o, r) {
    for (const b of OBSTACLES) {
      const px = clamp(o.x, b.x - b.w / 2, b.x + b.w / 2);
      const pz = clamp(o.z, b.z - b.d / 2, b.z + b.d / 2);
      const dx = o.x - px, dz = o.z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-6) {
        const d = Math.sqrt(d2);
        o.x = px + (dx / d) * r;
        o.z = pz + (dz / d) * r;
      } else {
        const l = o.x - (b.x - b.w / 2), rr = (b.x + b.w / 2) - o.x;
        const t = o.z - (b.z - b.d / 2), bb = (b.z + b.d / 2) - o.z;
        const m = Math.min(l, rr, t, bb);
        if (m === l) o.x = b.x - b.w / 2 - r;
        else if (m === rr) o.x = b.x + b.w / 2 + r;
        else if (m === t) o.z = b.z - b.d / 2 - r;
        else o.z = b.z + b.d / 2 + r;
      }
    }
  }

  // ============================================================
  //  渲染器 / 场景 / 相机
  // ============================================================
  const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x010208, 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x010208);
  scene.fog = new THREE.FogExp2(0x010208, 0.05);

  const playerCam = new THREE.PerspectiveCamera(72, 1, 0.05, 60);
  playerCam.rotation.order = 'YXZ';

  const thermalCam = new THREE.PerspectiveCamera(62, 1, 0.05, 30);
  thermalCam.rotation.order = 'YXZ';
  thermalCam.layers.enable(1);
  const nightCam = new THREE.PerspectiveCamera(62, 1, 0.05, 30);
  nightCam.rotation.order = 'YXZ';
  nightCam.layers.enable(1);

  const RT_SIZE = 640;
  const rtThermal = new THREE.WebGLRenderTarget(RT_SIZE, RT_SIZE, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat });
  const rtNight = new THREE.WebGLRenderTarget(RT_SIZE, RT_SIZE, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat });

  // 环境光（极暗，只让轮廓勉强可见）
  const ambient = new THREE.AmbientLight(0x26304a, 0.32);
  scene.add(ambient);

  // ============================================================
  //  热成像材质登记
  // ============================================================
  const thermalList = [];
  function reg(mesh, thermalColor) {
    mesh.userData._normal = mesh.material;
    mesh.userData._thermal = new THREE.MeshBasicMaterial({ color: thermalColor, fog: false });
    thermalList.push(mesh);
    return mesh;
  }

  function boxMesh(w, h, d, x, y, z, color, thermalColor) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
    m.position.set(x, y, z);
    scene.add(m);
    reg(m, thermalColor);
    return m;
  }

  // ============================================================
  //  场景搭建
  // ============================================================
  function makeFloorTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#24262e';
    x.fillRect(0, 0, 256, 256);
    const rnd = mulberry32(7);
    for (let i = 0; i < 1400; i++) {
      x.fillStyle = 'rgba(255,255,255,' + (rnd() * 0.035) + ')';
      x.fillRect(rnd() * 256, rnd() * 256, 2, 2);
    }
    for (let i = 0; i < 400; i++) {
      x.fillStyle = 'rgba(0,0,0,' + (rnd() * 0.12) + ')';
      x.fillRect(rnd() * 256, rnd() * 256, 3, 3);
    }
    x.strokeStyle = 'rgba(0,0,0,0.6)';
    x.lineWidth = 3;
    x.strokeRect(0, 0, 256, 256);
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(128, 0); x.lineTo(128, 256);
    x.moveTo(0, 128); x.lineTo(256, 128);
    x.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(15, 11);
    tex.anisotropy = 4;
    return tex;
  }

  function makeTextTexture(text, color) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 96;
    const x = c.getContext('2d');
    x.clearRect(0, 0, 256, 96);
    x.font = 'bold 64px Consolas, monospace';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = color;
    x.fillText(text, 128, 52);
    return new THREE.CanvasTexture(c);
  }

  function buildWorld() {
    // 地板
    const floorMat = new THREE.MeshLambertMaterial({ map: makeFloorTexture(), color: 0xbfc4d2 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 22), floorMat);
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    reg(floor, 0x06070f);

    // 外墙
    for (const w of OUTER) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w.w, 4, w.d), new THREE.MeshLambertMaterial({ color: 0x272b36 }));
      m.position.set(w.x, 2, w.z);
      scene.add(m);
      reg(m, 0x0b0d1a);
    }

    // 货架
    for (const s of SHELVES) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), new THREE.MeshLambertMaterial({ color: 0x2b303c }));
      m.position.set(s.x, s.h / 2, s.z);
      scene.add(m);
      reg(m, 0x10121f);
      // 顶部横梁与面向通道一侧的钢制货架骨架。
      const beam = new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.06, 0.1, s.d + 0.06), new THREE.MeshLambertMaterial({ color: 0x3b4150 }));
      beam.position.set(s.x, s.h + 0.05, s.z);
      scene.add(beam);
      reg(beam, 0x11131d);

      const horizontal = s.w > s.d;
      const len = horizontal ? s.w : s.d;
      const faceRot = horizontal ? 0 : Math.PI / 2;
      const faceX = horizontal ? s.x : s.x + (s.x < 0 ? 1 : -1) * (s.w / 2 + 0.035);
      const faceZ = horizontal ? s.z + (s.z < 0 ? 1 : -1) * (s.d / 2 + 0.035) : s.z;
      const detail = (w, h, d, x, y, z, color, heat) => {
        const part = boxMesh(w, h, d, x, y, z, color, heat);
        part.rotation.y = faceRot;
        return part;
      };
      // 三根立柱、层间横梁和编号牌，让货架从整块灰色墙体变成可读的工业设备。
      for (const along of [-len / 2 + 0.12, 0, len / 2 - 0.12]) {
        const px = horizontal ? s.x + along : faceX;
        const pz = horizontal ? faceZ : s.z + along;
        detail(0.085, s.h + 0.04, 0.085, px, s.h / 2, pz, 0x151c28, 0x080b12);
        detail(0.13, 0.11, 0.12, px, 0.08, pz, 0x596477, 0x181c26);
      }
      for (const y of [0.18, s.h * 0.52, s.h - 0.12]) {
        detail(len + 0.08, 0.065, 0.075, horizontal ? s.x : faceX, y,
          horizontal ? faceZ : s.z, 0x596477, 0x181c26);
      }
      // 货架编号牌与状态灯（不参与交互，仅强化空间识别）。
      const labelX = horizontal ? s.x : faceX;
      const labelZ = horizontal ? faceZ : s.z;
      detail(0.58, 0.22, 0.045, labelX, s.h - 0.34, labelZ, 0x111925, 0x05080e);
      detail(0.12, 0.035, 0.018, labelX - 0.19, s.h - 0.34, labelZ + (horizontal ? 0.03 : 0), 0xd08a3a, 0xffa34a);
      // 货架底部的黄色防撞护角。
      for (const along of [-len / 2 + 0.16, len / 2 - 0.16]) {
        const px = horizontal ? s.x + along : faceX;
        const pz = horizontal ? faceZ : s.z + along;
        detail(0.22, 0.16, 0.12, px, 0.09, pz, 0xb87932, 0xffa34a);
      }

      // 货架上的箱子
      const rnd = mulberry32(Math.round((s.x + 30) * 131 + (s.z + 30) * 17));
      const n = Math.max(1, Math.floor(len / 2.2));
      for (let i = 0; i < n; i++) {
        if (rnd() < 0.25) continue;
        const cw = 0.7 + rnd() * 0.5, ch = 0.5 + rnd() * 0.55, cd = 0.7 + rnd() * 0.4;
        const off = (i + 0.5) / n * len - len / 2 + (rnd() - 0.5) * 0.4;
        const bx = horizontal ? s.x + off : s.x + (rnd() - 0.5) * 0.1;
        const bz = horizontal ? s.z + (rnd() - 0.5) * 0.1 : s.z + off;
        const crate = new THREE.Mesh(new THREE.BoxGeometry(horizontal ? cw : cd, ch, horizontal ? cd : cw), new THREE.MeshLambertMaterial({ color: 0x3c3025 }));
        crate.position.set(bx, s.h + 0.1 + ch / 2, bz);
        scene.add(crate);
        reg(crate, 0x0d0a08);
      }
    }

    // 地面箱子
    for (const c of CRATES) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(c.s, c.s, c.s), new THREE.MeshLambertMaterial({ color: 0x3a2f24 }));
      m.position.set(c.x, c.s / 2, c.z);
      m.rotation.y = (c.x * 0.7 + c.z * 1.3) % 0.4;
      scene.add(m);
      reg(m, 0x0d0a08);
    }

    // 吊灯
    for (const l of LAMPS) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
      bulb.position.set(l.x, 3.05, l.z);
      scene.add(bulb);
      reg(bulb, 0xffffff);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.24, 12, 1, true), new THREE.MeshLambertMaterial({ color: 0x2b2f3a, side: THREE.DoubleSide }));
      shade.position.set(l.x, 3.16, l.z);
      scene.add(shade);
      reg(shade, 0x1a1a1f);
      // 灯具吊线与顶座：让光源有明确的安装结构，而不是悬浮在空中。
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.58, 6), new THREE.MeshLambertMaterial({ color: 0x171c26 }));
      cable.position.set(l.x, 3.58, l.z);
      scene.add(cable);
      reg(cable, 0x080a10);
      boxMesh(0.28, 0.055, 0.28, l.x, 3.89, l.z, 0x343b49, 0x10131b);
      l.light = new THREE.PointLight(0xffb066, l.intensity, l.dist, 1.5);
      l.light.position.set(l.x, 2.95, l.z);
      scene.add(l.light);
    }

    // 墙脚防护踢脚线与顶部走线槽，给白盒仓库补足尺度和结构层次。
    for (const w of OUTER) {
      const horizontal = w.w > w.d;
      const innerOffset = horizontal ? (w.z < 0 ? 1 : -1) : (w.x < 0 ? 1 : -1);
      const trimLength = horizontal ? w.w - 0.45 : w.d - 0.45;
      const trimX = horizontal ? w.x : w.x + innerOffset * (w.w / 2 + 0.025);
      const trimZ = horizontal ? w.z + innerOffset * (w.d / 2 + 0.025) : w.z;
      const trim = boxMesh(horizontal ? trimLength : 0.07, 0.12, horizontal ? 0.07 : trimLength,
        trimX, 0.16, trimZ, 0x3b4351, 0x111722);
      const upper = boxMesh(horizontal ? trimLength : 0.055, 0.055, horizontal ? 0.055 : trimLength,
        trimX, 3.62, trimZ, 0x242c39, 0x0b1019);
      trim.castShadow = upper.castShadow = false;
    }
  }

  function buildExit() {
    const g = new THREE.Group();
    g.position.set(EXIT.x, 0, EXIT.z);

    const frameMat = new THREE.MeshLambertMaterial({ color: 0x333845 });
    for (const px of [-1.1, 1.1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.7, 0.24), frameMat);
      post.position.set(px, 1.35, 0);
      g.add(post); reg(post, 0x2a1512);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.2, 0.28), frameMat);
    lintel.position.set(0, 2.78, 0);
    g.add(lintel); reg(lintel, 0x2a1512);

    const doorMat = new THREE.MeshBasicMaterial({ color: 0x1c0909 });
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.5), doorMat);
    door.position.set(0, 1.26, 0.06);
    g.add(door); reg(door, 0x2e1010);

    const signTex = makeTextTexture('EXIT', '#ff6a5a');
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, transparent: true, color: 0xffffff, fog: false });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.56), signMat);
    sign.position.set(0, 3.08, 0.08);
    g.add(sign); reg(sign, 0x101010);

    scene.add(g);
    return { group: g, door, doorMat, sign, signMat };
  }

  // ---------------- 玩家本体 ----------------
  function buildPlayer() {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x6b7383 });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.15, 22), bodyMat);
    barrel.position.y = 0.72;
    g.add(barrel); reg(barrel, 0xff9a55);

    const bandMat = new THREE.MeshLambertMaterial({ color: 0x2b303b });
    for (const y of [0.32, 0.72, 1.12]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.435, 0.435, 0.07, 22), bandMat);
      band.position.y = y;
      g.add(band); reg(band, 0xc0662c);
    }

    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.42, 0.12, 22), new THREE.MeshLambertMaterial({ color: 0x858f9f }));
    lid.position.y = 1.36;
    g.add(lid); reg(lid, 0xffb060);

    // 背后摄像头
    const camBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.12), new THREE.MeshLambertMaterial({ color: 0x1e222c }));
    camBox.position.set(0, 1.24, 0.43);
    g.add(camBox); reg(camBox, 0x7a3a1a);
    const camLens = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: 0x8b9bb2 }));
    camLens.position.set(0, 1.24, 0.5);
    g.add(camLens); reg(camLens, 0xff7030);

    // 手部接口
    const jointMat = new THREE.MeshLambertMaterial({ color: 0x333947 });
    for (const sx of [-1, 1]) {
      const joint = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), jointMat);
      joint.position.set(sx * 0.46, 0.85, -0.05);
      g.add(joint); reg(joint, 0xb05a28);
    }

    // 桶身自带的一点微光，让脚下的地板、管道隐约可见
    const glow = new THREE.PointLight(0x9fb4d8, 0.6, 4.2, 1.5);
    glow.position.set(0, 1.1, 0);
    g.add(glow);

    // 放进 layer 1：主视角（第一人称）不渲染自己的身体，避免挡住视线；小车传感器视角能看见它
    g.traverse((o) => { if (o.isMesh) o.layers.set(1); });

    scene.add(g);
    return g;
  }

  // ---------------- 小车 ----------------
  function buildCart(accent) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x707a8c });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.17, 0.52), bodyMat);
    body.position.y = 0.21;
    g.add(body); reg(body, 0xff8a3c);

    // 车顶发光条，黑夜里也能看清两只小车
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.1), new THREE.MeshBasicMaterial({ color: accent }));
    strip.position.set(0, 0.305, 0.12);
    g.add(strip); reg(strip, 0xffffff);

    const wheelMat = new THREE.MeshLambertMaterial({ color: 0x15171d });
    const wheelGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.06, 12);
    for (const [wx, wz] of [[-0.19, 0.16], [0.19, 0.16], [-0.19, -0.16], [0.19, -0.16]]) {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.085, wz);
      g.add(wheel); reg(wheel, 0x703418);
    }

    const lensMat = new THREE.MeshBasicMaterial({ color: accent });
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), lensMat);
    lens.position.set(0, 0.3, -0.26);
    g.add(lens); reg(lens, 0xffffff);

    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.1), new THREE.MeshLambertMaterial({ color: 0x22262f }));
    lamp.position.set(0, 0.34, -0.17);
    g.add(lamp); reg(lamp, 0x8a4420);

    const light = new THREE.PointLight(accent, 1.2, 7.5, 1.3);
    light.position.set(0, 0.75, -0.08);
    g.add(light);

    scene.add(g);
    return { group: g, light, lens };
  }

  function buildPipes() {
    const mat = new THREE.MeshLambertMaterial({ color: 0x4e5668 });
    const geo = new THREE.CylinderGeometry(0.055, 0.055, 1, 8);
    const mk = () => {
      const m = new THREE.Mesh(geo, mat);
      scene.add(m);
      reg(m, 0x8a4a20);
      return m;
    };
    return { l: mk(), r: mk() };
  }

  const UP = new THREE.Vector3(0, 1, 0);
  const tmpV = new THREE.Vector3();
  function placePipe(mesh, ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz) || 0.001;
    mesh.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    mesh.scale.set(1, len, 1);
    tmpV.set(dx / len, dy / len, dz / len);
    mesh.quaternion.setFromUnitVectors(UP, tmpV);
  }

  // ---------------- 电池 ----------------
  function buildBattery() {
    const g = new THREE.Group();
    const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.27, 12), new THREE.MeshBasicMaterial({ color: 0xffc94d }));
    cell.position.y = 0.14;
    g.add(cell); reg(cell, 0xffb040);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 8), new THREE.MeshBasicMaterial({ color: 0x1c1c1c }));
    cap.position.y = 0.3;
    g.add(cap); reg(cap, 0x402010);
    scene.add(g);
    return g;
  }

  // ---------------- 聆听者 ----------------
  function buildListener() {
    const g = new THREE.Group();
    const dark = new THREE.MeshLambertMaterial({ color: 0x191b26 });
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.25, 1.5, 10), dark);
    torso.position.y = 0.95;
    g.add(torso); reg(torso, 0xffe9b0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), dark);
    head.position.y = 1.86;
    g.add(head); reg(head, 0xffffd8);

    const armGeo = new THREE.CylinderGeometry(0.045, 0.03, 1.25, 6);
    const armL = new THREE.Mesh(armGeo, dark);
    armL.position.set(-0.3, 1.05, -0.08);
    armL.rotation.z = 0.22;
    g.add(armL); reg(armL, 0xffe0a0);
    const armR = new THREE.Mesh(armGeo, dark);
    armR.position.set(0.3, 1.05, -0.08);
    armR.rotation.z = -0.22;
    g.add(armR); reg(armR, 0xffe0a0);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2c2c });
    for (const sx of [-0.065, 0.065]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 6), eyeMat);
      e.position.set(sx, 1.9, -0.18);
      g.add(e); reg(e, 0xffffff);
    }

    scene.add(g);
    return { group: g, armL, armR };
  }

  // ---------------- 墙角爬影 ----------------
  function buildCrawler() {
    const g = new THREE.Group();
    const dark = new THREE.MeshLambertMaterial({ color: 0x0a0b10 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), dark);
    body.scale.set(1.0, 0.55, 1.35);
    body.position.y = 0.22;
    g.add(body); reg(body, 0xfff0b8);

    const legs = [];
    const legGeo = new THREE.CylinderGeometry(0.028, 0.012, 0.95, 6);
    for (let i = 0; i < 8; i++) {
      const side = i < 4 ? -1 : 1;
      const k = i % 4;
      const leg = new THREE.Mesh(legGeo, dark);
      leg.position.set(side * 0.4, 0.3, -0.36 + k * 0.24);
      leg.rotation.z = side * -1.05;
      leg.rotation.x = (k - 1.5) * 0.32;
      g.add(leg); reg(leg, 0xffe8a0);
      legs.push(leg);
    }

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f });
    for (const [ex, ez] of [[-0.1, -0.4], [0.1, -0.4], [-0.19, -0.33], [0.19, -0.33]]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.033, 8, 6), eyeMat);
      e.position.set(ex, 0.3, ez);
      g.add(e); reg(e, 0xffffff);
    }

    scene.add(g);
    return { group: g, legs };
  }

  // ---------------- 庞然巨物 ----------------
  const levThermalMat = new THREE.MeshBasicMaterial({ color: 0xff7434, fog: false });
  const levNightMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader:
      'varying vec3 vP; uniform float uTime;' +
      'float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }' +
      'void main(){' +
      '  float n = h(floor(vP * 9.0) + floor(uTime * 16.0));' +
      '  float a = 0.22 + n * 0.62;' +
      '  gl_FragColor = vec4(vec3(0.32, 1.0, 0.55) * (0.35 + n * 0.8), a);' +
      '}'
  });

  function buildLeviathan() {
    const g = new THREE.Group();
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const parts = [
      [0, 1.9, 0, 1.6], [1.2, 1.4, 0.4, 1.1], [-1.1, 1.5, -0.3, 1.2],
      [0.3, 3.0, 0.2, 1.2], [-0.4, 2.6, 0.9, 0.9], [0.5, 1.2, -0.8, 0.95]
    ];
    const meshes = [];
    for (const p of parts) {
      const m = new THREE.Mesh(geo, levThermalMat);
      m.position.set(p[0], p[1], p[2]);
      m.scale.setScalar(p[3]);
      g.add(m);
      meshes.push(m);
    }
    g.visible = false;
    scene.add(g);
    return { group: g, meshes };
  }

  // ============================================================
  //  后期：把两个渲染目标画到左右面板里
  // ============================================================
  const panelMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    transparent: true,
    uniforms: {
      tThermal: { value: rtThermal.texture },
      tNight: { value: rtNight.texture },
      uPR: { value: 1 },
      uRectT: { value: new THREE.Vector4(0, 0, 1, 1) },
      uRectN: { value: new THREE.Vector4(0, 0, 1, 1) },
      uThermalOn: { value: 0 },
      uNightOn: { value: 0 },
      uThermalBlocked: { value: 0 },
      uNightBlocked: { value: 0 },
      uTime: { value: 0 },
      uFlash: { value: 0 }
    },
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: [
      'precision highp float;',
      'uniform sampler2D tThermal;',
      'uniform sampler2D tNight;',
      'uniform float uPR;',
      'uniform vec4 uRectT;',
      'uniform vec4 uRectN;',
      'uniform float uThermalOn;',
      'uniform float uNightOn;',
      'uniform float uThermalBlocked;',
      'uniform float uNightBlocked;',
      'uniform float uTime;',
      'uniform float uFlash;',
      'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }',
      'float rbox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }',
      'vec4 panel(vec2 px, vec4 r, sampler2D tex, float on, float night, float blocked){',
      '  if (px.x < r.x || px.y < r.y || px.x > r.x + r.z || px.y > r.y + r.w) return vec4(0.0);',
      '  vec2 p = px - r.xy;',
      '  vec2 size = r.zw;',
      '  float d = rbox(p - size * 0.5, size * 0.5, 14.0);',
      '  float a = 1.0 - smoothstep(-1.5, 0.5, d);',
      '  vec2 uv = p / size;',
      '  float grain = hash(floor(uv * 380.0) + floor(uTime * 30.0) * 3.7);',
      '  vec3 col;',
      '  if (on > 0.5 && blocked > 0.5) {',
      '    // 小车被钳住：画面只剩雪花',
      '    float bn = hash(floor(uv * 160.0) + floor(uTime * 22.0) * 5.1);',
      '    col = night < 0.5 ? vec3(0.30, 0.10, 0.05) * bn : vec3(0.06, 0.26, 0.14) * bn;',
      '  } else if (on > 0.5) {',
      '    vec3 src = texture2D(tex, uv).rgb;',
      '    if (night < 0.5) {',
      '      col = src * 1.15;',
      '      col += (grain - 0.5) * 0.03;',
      '      col *= 0.9 + 0.1 * sin(uv.y * 320.0 + uTime * 20.0);',
      '    } else {',
      '      float l = dot(src, vec3(0.299, 0.587, 0.114));',
      '      l = pow(l, 0.62) * 1.7;',
      '      col = vec3(l * 0.28, l, l * 0.52);',
      '      col += (grain - 0.5) * 0.11;',
      '      col *= 0.86 + 0.14 * sin(uv.y * 300.0 - uTime * 9.0);',
      '      col += uFlash * vec3(0.45, 0.85, 0.6) * 0.45;',
      '    }',
      '    vec2 c = uv - 0.5;',
      '    col *= 1.0 - dot(c, c) * 0.85;',
      '  } else {',
      '    float n = hash(floor(uv * 190.0) + vec2(floor(uTime * 24.0) * 7.3, 1.7));',
      '    col = night < 0.5 ? vec3(0.14, 0.12, 0.09) * n : vec3(0.02, 0.10, 0.05) * n;',
      '  }',
      '  return vec4(col, a);',
      '}',
      'void main(){',
      '  vec2 px = gl_FragCoord.xy / uPR;',
      '  vec4 a = panel(px, uRectT, tThermal, uThermalOn, 0.0, uThermalBlocked);',
      '  vec4 b = panel(px, uRectN, tNight, uNightOn, 1.0, uNightBlocked);',
      '  gl_FragColor = a.a > 0.001 ? a : b;',
      '}'
    ].join('\n')
  });

  const overlayScene = new THREE.Scene();
  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const panelQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), panelMat);
  panelQuad.frustumCulled = false;
  overlayScene.add(panelQuad);

  // ============================================================
  //  构建所有对象
  // ============================================================
  buildWorld();
  const exitView = buildExit();
  const playerView = buildPlayer();
  const cartLView = buildCart(0xff8a3d);
  const cartRView = buildCart(0x4dff9a);
  const pipes = buildPipes();
  const batteryViews = BATTERY_SPOTS.map(() => buildBattery());
  const listenerView = buildListener();
  const crawlerViews = LAIRS.map(() => buildCrawler());
  const levView = buildLeviathan();

  const flashSpot = new THREE.SpotLight(0xe2fff0, 0, 18, 0.6, 0.55, 1.1);
  scene.add(flashSpot);
  scene.add(flashSpot.target);

  // 回头看时背后摄像头的补光（否则身后一片黑，看不到聆听者）
  const rearLight = new THREE.PointLight(0xffd2b0, 0, 16, 1.4);
  scene.add(rearLight);

  const exitLight = new THREE.PointLight(0x5cff9a, 0, 9, 1.5);
  exitLight.position.set(EXIT.x, 2.2, EXIT.z + 0.6);
  scene.add(exitLight);

  // ============================================================
  //  游戏状态
  // ============================================================
  const G = {
    mode: 'title',
    time: 0,
    power: 100,
    maxPower: 100,
    batteryCount: 0,
    goal: 3,
    thermalOn: false,
    nightOn: false,
    lookBack: false,
    lookBackCd: 0,
    flashT: 0,
    flashCd: 0,
    awareness: 0,
    locked: false,
    heartT: 0,
    toast: '',
    toastT: 0,
    deadReason: '',
    winTime: 0
  };

  const body = { x: START.x, z: START.z, yaw: START.yaw, r: 0.45, moving: false };
  const cartL = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0, r: 0.26, pinned: false };
  const cartR = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0, r: 0.26, pinned: false };
  let camYaw = 0;
  let camPan = 0;

  let listener, crawlers, leviathan, batteries, exitState;
  let trail = [];           // 桶身走过的路径（聆听者沿这条路线跟来）
  let trailTimer = 0;
  let listenerCreakT = 0;
  const keys = new Set();
  // 鼠标：指向地面上的某个点 → 右车开过去并停下（不锁指针，光标一直可见）
  const mouse = { x: 0, y: 0, moved: false };
  const rightTarget = { x: 0, z: 0, has: false };
  const raycaster = new THREE.Raycaster();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitVec = new THREE.Vector3();
  const ndc = new THREE.Vector2();
  const targetMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.26, 0.34, 28),
    new THREE.MeshBasicMaterial({ color: 0x5dff9e, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })
  );
  targetMarker.rotation.x = -Math.PI / 2;
  targetMarker.visible = false;
  targetMarker.layers.set(2);      // 只给主相机看，热成像 / 夜视画面里不出现
  scene.add(targetMarker);
  playerCam.layers.enable(2);
  let audioCtx = null;

  const ui = {
    left: { x: 0, y: 0, w: 200, h: 200 },
    right: { x: 0, y: 0, w: 200, h: 200 }
  };

  function layoutUI() {
    const s = Math.round(clamp(Math.min(W, H) * 0.27, 150, 250));
    ui.left = { x: 18, y: Math.round(H / 2 - s / 2), w: s, h: s };
    ui.right = { x: W - 18 - s, y: Math.round(H / 2 - s / 2), w: s, h: s };
  }

  function pointOverUI(x, y) {
    const inRect = (r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    if (inRect(ui.left) || inRect(ui.right)) return true;
    if (x >= 18 && x <= 286 && y >= 18 && y <= 126) return true; // 左上状态面板
    if (y >= H - 46) return true;                                 // 底部按键提示
    return false;
  }

  // ============================================================
  //  音效
  // ============================================================
  function beep(freq, dur, type, gain) {
    if (!audioCtx || audioCtx.state !== 'running') return;
    try {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(gain || 0.04, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      o.connect(g);
      g.connect(audioCtx.destination);
      o.start();
      o.stop(audioCtx.currentTime + dur);
    } catch (e) { /* ignore */ }
  }

  // ============================================================
  //  输入
  // ============================================================
  window.addEventListener('keydown', (e) => {
    const c = e.code;
    if (c === 'Space' || c.indexOf('Arrow') === 0) e.preventDefault();
    if (e.repeat) { keys.add(c); return; }
    keys.add(c);
    if (c === 'Escape') {
      if (G.mode === 'playing') pauseGame();
      else if (G.mode === 'paused') resumeGame();
      return;
    }
    if (G.mode !== 'playing') {
      if (c === 'Enter' || c === 'Space') {
        if (G.mode === 'paused') resumeGame(); else startGame();
      }
      return;
    }
    if (c === 'KeyQ') {
      G.thermalOn = !G.thermalOn;
      beep(G.thermalOn ? 880 : 420, 0.07, 'square', 0.025);
    }
    if (c === 'KeyE') {
      G.nightOn = !G.nightOn;
      beep(G.nightOn ? 980 : 420, 0.07, 'square', 0.025);
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  // 鼠标移动：记录光标位置，下一帧投影到地面作为右车的目标点
  window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    if (G.mode === 'playing') mouse.moved = true;
  });
  window.addEventListener('mousedown', (e) => {
    if (e.button === 0 && G.mode === 'playing') tryFlash();
  });

  // ============================================================
  //  重置 / 流程
  // ============================================================
  function reset() {
    G.time = 0;
    G.power = G.maxPower;
    G.batteryCount = 0;
    G.thermalOn = false;
    G.nightOn = false;
    G.lookBack = false;
    G.lookBackCd = 0;
    G.flashT = 0;
    G.flashCd = 0;
    G.awareness = 0;
    G.locked = false;
    G.heartT = 0;
    G.toast = '';
    G.toastT = 0;
    G.deadReason = '';
    G.winTime = 0;

    body.x = START.x; body.z = START.z; body.yaw = START.yaw; body.moving = false;
    const fx = -Math.sin(body.yaw), fz = -Math.cos(body.yaw);
    const rx = Math.cos(body.yaw), rz = -Math.sin(body.yaw);
    cartL.x = body.x + fx * 2.3 - rx * 1.15; cartL.z = body.z + fz * 2.3 - rz * 1.15; cartL.yaw = body.yaw;
    cartR.x = body.x + fx * 2.3 + rx * 1.15; cartR.z = body.z + fz * 2.3 + rz * 1.15; cartR.yaw = body.yaw;
    cartL.vx = cartL.vz = cartR.vx = cartR.vz = 0;
    cartL.pinned = false; cartR.pinned = false;
    camYaw = body.yaw;
    camPan = 0;

    // 聆听者：从起点后方出发，沿桶身的足迹跟来（开局给 5 秒缓冲）
    trail = [{ x: body.x, z: body.z }];
    trailTimer = 0;
    listener = { x: body.x, z: body.z + 1.4, r: 0.32, yaw: 0, ti: 0, fleeT: 0, startDelay: 5 };
    listenerCreakT = 0;
    // 墙角爬影：三只，各守一个角落 / 一块电池
    crawlers = LAIRS.map((l) => ({ hx: l.x, hz: l.z, x: l.x, z: l.z, yaw: 0, state: 'sleep', clingCart: null, hideT: 0 }));
    // 庞然巨物：从东北方向慢慢漂过来
    leviathan = { x: LEVI_START.x, z: LEVI_START.z, dist: 99 };

    batteries = BATTERY_SPOTS.map((b) => ({ x: b.x, z: b.z, taken: false, phase: Math.random() * TAU }));
    exitState = { unlocked: false };

    exitView.doorMat.color.setHex(0x1c0909);
    exitView.signMat.color.setHex(0xffffff);
    exitView.door.userData._thermal.color.setHex(0x2e1010);
    exitView.sign.userData._thermal.color.setHex(0x101010);
    exitLight.intensity = 0;

    // 光标初始放在左上角面板上（不算“指着地面”），免得开局右车自己往前跑
    mouse.moved = false;
    mouse.x = 40; mouse.y = 60;
    rightTarget.x = cartR.x; rightTarget.z = cartR.z; rightTarget.has = false;
    cartR.stuckT = 0;
  }

  function pauseGame() {
    if (G.mode !== 'playing') return;
    G.mode = 'paused';
    keys.clear();
    showOverlay('paused');
  }

  function resumeGame() {
    if (G.mode !== 'paused') return;
    G.mode = 'playing';
    keys.clear();
    mouse.moved = false;
    document.getElementById('overlay').classList.remove('show');
    last = performance.now();
  }

  function startGame() {
    if (!audioCtx) {
      try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audioCtx = null; }
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    keys.clear();
    reset();
    G.mode = 'playing';
    document.getElementById('overlay').classList.remove('show');
  }

  function pushToast(text) {
    G.toast = text;
    G.toastT = 2.4;
  }

  function die(reason) {
    if (G.mode !== 'playing') return;
    G.mode = 'dead';
    G.deadReason = reason;
    beep(90, 0.8, 'sawtooth', 0.07);
    showOverlay('dead');
  }

  function win() {
    if (G.mode !== 'playing') return;
    G.mode = 'win';
    G.winTime = G.time;
    beep(660, 0.15, 'triangle', 0.05);
    setTimeout(() => beep(880, 0.25, 'triangle', 0.05), 140);
    showOverlay('win');
  }

  function tryFlash() {
    if (G.mode !== 'playing' || !G.nightOn || G.flashCd > 0 || G.flashT > 0.4) return;
    G.flashT = FLASH_TIME;
    G.flashCd = FLASH_CD;
    G.power = Math.max(0, G.power - 4);
    beep(1200, 0.12, 'square', 0.03);
    beep(300, 0.3, 'sawtooth', 0.02);
  }

  // ============================================================
  //  游戏逻辑
  // ============================================================
  function moveCart(c, dt) {
    if (c.pinned) return;   // 被墙角爬影钳住：动不了
    c.x += c.vx * dt;
    c.z += c.vz * dt;
    collide(c, c.r);
    const sp = Math.hypot(c.vx, c.vz);
    if (sp > 0.2) c.yaw = angleLerp(c.yaw, Math.atan2(-c.vx, -c.vz), 1 - Math.exp(-dt * 6));
  }

  // 牵引扇形：把任意点限制在桶身正前方 —— 距离 [LEASH_MIN, PIPE_MAX]，偏角 ±CONE
  // 两辆小车永远只能在这个扇形里，所以不会跑到身后/视野外，也不会把镜头拽着转一圈
  function leashPoint(px, pz) {
    const Fx = -Math.sin(body.yaw), Fz = -Math.cos(body.yaw);
    const Rx = Math.cos(body.yaw), Rz = -Math.sin(body.yaw);
    const dx = px - body.x, dz = pz - body.z;
    let f = dx * Fx + dz * Fz;
    let l = dx * Rx + dz * Rz;
    let d = Math.hypot(f, l);
    if (d < 0.001) { f = 1; l = 0; d = 1; }
    const ang = clamp(Math.atan2(l, f), -CONE, CONE);
    const rad = clamp(d, LEASH_MIN, PIPE_MAX);
    const nf = Math.cos(ang) * rad, nl = Math.sin(ang) * rad;
    return { x: body.x + Fx * nf + Rx * nl, z: body.z + Fz * nf + Rz * nl };
  }

  function clampLeash(c) {
    const p = leashPoint(c.x, c.z);
    c.x = p.x; c.z = p.z;
  }

  function updateCamera(dt) {
    // 镜头跟着雪橇朝向走；两车中点偏左/偏右时再往那边多偏一点（最多约 20°），始终朝前
    let panTarget = 0;
    const mx = (cartL.x + cartR.x) / 2, mz = (cartL.z + cartR.z) / 2;
    const dx = mx - body.x, dz = mz - body.z;
    if (Math.hypot(dx, dz) > 0.4) {
      const da = (((Math.atan2(-dx, -dz) - body.yaw + Math.PI) % TAU) + TAU) % TAU - Math.PI;
      panTarget = clamp(da * 0.5, -0.35, 0.35);
    }
    camPan = lerp(camPan, panTarget, 1 - Math.exp(-dt * 4.0));
    const targetYaw = body.yaw + camPan + (G.lookBack ? Math.PI : 0);
    camYaw = angleLerp(camYaw, targetYaw, 1 - Math.exp(-dt * 9));
  }

  function update(dt) {
    if (G.mode !== 'playing') { updateCamera(dt); return; }
    G.time += dt;
    if (G.toastT > 0) G.toastT = Math.max(0, G.toastT - dt);
    G.flashT = Math.max(0, G.flashT - dt);
    G.flashCd = Math.max(0, G.flashCd - dt);

    // ---- 回望（背后摄像头）----
    if (keys.has('Space') && G.lookBackCd <= 0) {
      if (!G.lookBack) beep(300, 0.1, 'sawtooth', 0.02);
      G.lookBack = true;
    } else if (G.lookBack) {
      G.lookBack = false;
      G.lookBackCd = 1.6;
    }
    if (!G.lookBack) G.lookBackCd = Math.max(0, G.lookBackCd - dt);

    // 相机水平轴
    const fx = -Math.sin(body.yaw), fz = -Math.cos(body.yaw);
    const rx = Math.cos(body.yaw), rz = -Math.sin(body.yaw);

    // ---- 左车：W / A / D（前 / 左 / 右；S 是倒车，不移动左车）----
    let lx = 0, lz = 0;
    if (!G.lookBack) {
      if (keys.has('KeyW') || keys.has('ArrowUp')) lz += 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) lx += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) lx -= 1;
      const l = Math.hypot(lx, lz);
      if (l > 0) { lx /= l; lz /= l; }
    }
    const ltvx = (fx * lz + rx * lx) * CART_SPEED;
    const ltvz = (fz * lz + rz * lx) * CART_SPEED;

    // ---- 右车：鼠标指着地面 → 右车一直朝光标下的地面点跑（跑到就停）----
    // 光标停在原地、桶身往前走时，光标下的地面点也跟着往前走，右车就会一直跟着“被牵着走”
    let aimValid = false;
    if (!G.lookBack && !pointOverUI(mouse.x, mouse.y)) {
      ndc.set((mouse.x / W) * 2 - 1, -(mouse.y / H) * 2 + 1);
      playerCam.updateMatrixWorld();
      raycaster.setFromCamera(ndc, playerCam);
      const hit = raycaster.ray.intersectPlane(groundPlane, hitVec);
      if (hit) {
        // 目标点也只能落在桶身正前方的牵引扇形里
        const cp = leashPoint(hitVec.x, hitVec.z);
        rightTarget.x = cp.x; rightTarget.z = cp.z; rightTarget.has = true;
        aimValid = true;
        cartR.stuckT = 0;
      }
    }
    let rtvx = 0, rtvz = 0;
    if (!G.lookBack && rightTarget.has && !cartR.pinned) {
      // 桶身在移动/转向，每帧把目标点重新夹进牵引扇形，保证右车不会跑去视野外
      const tp = leashPoint(rightTarget.x, rightTarget.z);
      rightTarget.x = tp.x; rightTarget.z = tp.z;
      const tdx = rightTarget.x - cartR.x, tdz = rightTarget.z - cartR.z;
      const td = Math.hypot(tdx, tdz);
      if (td < 0.25) {
        if (!aimValid) rightTarget.has = false;   // 鼠标没指着时，到了就停
      } else {
        const k = Math.min(1, td / 0.7);       // 接近目标时减速
        rtvx = (tdx / td) * CART_SPEED * k;
        rtvz = (tdz / td) * CART_SPEED * k;
      }
    }

    // 加速度平滑
    const accL = 1 - Math.exp(-dt * 9);
    const accR = 1 - Math.exp(-dt * 11);
    cartL.vx = lerp(cartL.vx, ltvx, accL);
    cartL.vz = lerp(cartL.vz, ltvz, accL);
    cartR.vx = lerp(cartR.vx, rtvx, accR);
    cartR.vz = lerp(cartR.vz, rtvz, accR);

    const prx = cartR.x, prz = cartR.z;
    moveCart(cartL, dt);
    moveCart(cartR, dt);
    // 右车被墙 / 箱子挡住时放弃当前目标，避免一直顶着墙
    if (rightTarget.has) {
      const want = Math.hypot(cartR.vx, cartR.vz) * dt;
      const got = Math.hypot(cartR.x - prx, cartR.z - prz);
      if (want > 0.004 && got < want * 0.35) {
        cartR.stuckT = (cartR.stuckT || 0) + dt;
        if (cartR.stuckT > 0.45) {
          rightTarget.has = false;
          rightTarget.x = cartR.x; rightTarget.z = cartR.z;
          cartR.stuckT = 0;
        }
      } else {
        cartR.stuckT = Math.max(0, (cartR.stuckT || 0) - dt);
      }
    }

    // ---- 雪橇 / 马车模型：两辆小车是拉车的“马”，永远在桶身正前方 ±CONE 的扇形里；
    //      桶身跟在两车中点后面 LEAD 处，并朝中点方向转（车头跟着马走）----
    const midx = (cartL.x + cartR.x) / 2, midz = (cartL.z + cartR.z) / 2;
    let moved = 0;
    if (keys.has('KeyS') && !G.lookBack) {
      // S：倒车（桶身直接后退，两车在前面被拖着走）
      body.x += Math.sin(body.yaw) * BACK_SPEED * dt;
      body.z += Math.cos(body.yaw) * BACK_SPEED * dt;
      collide(body, body.r);
      moved = BACK_SPEED * dt;
    } else {
      const dx = midx - body.x, dz = midz - body.z;
      const md = Math.hypot(dx, dz) || 0.0001;
      // 桶身朝向两车中点方向
      if (md > 0.5) {
        const tyaw = Math.atan2(-dx, -dz);
        body.yaw = angleLerp(body.yaw, tyaw, 1 - Math.exp(-dt * TURN_RATE));
      }
      // 桶身保持在中点后方 LEAD 距离处
      if (md > LEAD) {
        const tx = midx - (dx / md) * LEAD;
        const tz = midz - (dz / md) * LEAD;
        const bdx = tx - body.x, bdz = tz - body.z;
        const bd = Math.hypot(bdx, bdz);
        const step = Math.min(bd, BODY_SPEED * dt);
        if (bd > 1e-5) {
          body.x += (bdx / bd) * step;
          body.z += (bdz / bd) * step;
          collide(body, body.r);
          moved = step;
        }
      }
    }
    body.moving = moved > 0.0005;
    // 被钳住的小车像锚：桶身最远只能离它 PIPE_MAX（雪橇被拽住，走不远）
    for (const c of [cartL, cartR]) {
      if (!c.pinned) continue;
      const dxp = body.x - c.x, dzp = body.z - c.z;
      const dp = Math.hypot(dxp, dzp) || 0.001;
      if (dp > PIPE_MAX - 0.05) {
        body.x = c.x + (dxp / dp) * (PIPE_MAX - 0.05);
        body.z = c.z + (dzp / dp) * (PIPE_MAX - 0.05);
      }
    }
    if (!cartL.pinned) clampLeash(cartL);
    if (!cartR.pinned) clampLeash(cartR);

    // ---- 耗电 ----
    const dual = G.thermalOn && G.nightOn;
    const cartSp = (Math.hypot(cartL.vx, cartL.vz) + Math.hypot(cartR.vx, cartR.vz)) / 2;
    let drain = 0.06 + 0.14 * (cartSp / CART_SPEED);
    if (G.thermalOn) drain += 0.35;
    if (G.nightOn) drain += 0.35;
    if (dual) drain += 0.65;
    if (G.lookBack) drain += 0.5;
    if (G.flashT > 0) drain += 0.5;
    G.power -= drain * dt;

    // ---- 电量归零 ----
    if (G.power <= 0) { G.power = 0; die('电量耗尽'); return; }

    // ---- 电池 ----
    for (const b of batteries) {
      if (b.taken) continue;
      if (dist(body.x, body.z, b.x, b.z) < PICKUP) {
        b.taken = true;
        G.power = Math.min(G.maxPower, G.power + 30);
        G.batteryCount++;
        beep(660, 0.10, 'triangle', 0.05);
        beep(990, 0.12, 'triangle', 0.04);
        pushToast('电池 +30%');
        if (G.batteryCount >= G.goal && !exitState.unlocked) {
          exitState.unlocked = true;
          exitView.doorMat.color.setHex(0x0f3a22);
          exitView.door.userData._thermal.color.setHex(0x3cff92);
          exitView.signMat.color.setHex(0x7dffb0);
          exitView.sign.userData._thermal.color.setHex(0x40ff90);
          exitLight.intensity = 1.8;
          pushToast('出口闸门已解锁');
        }
      }
    }

    // ---- 出口 ----
    if (exitState.unlocked && dist(body.x, body.z, EXIT.x, EXIT.z) < 2.0) { win(); return; }

    // ---- 怪物 ----
    updateTrail(dt);
    updateListener(dt);
    if (G.mode !== 'playing') return;
    updateCrawlers(dt);
    if (G.mode !== 'playing') return;
    updateLeviathan(dt);
    if (G.mode !== 'playing') return;

    updateCamera(dt);
  }

  // ============================================================
  //  怪物
  // ============================================================

  // 记录桶身走过的路径（聆听者沿这条路线跟来）
  function updateTrail(dt) {
    trailTimer -= dt;
    if (trailTimer > 0) return;
    trailTimer = 0.4;
    const last = trail[trail.length - 1];
    if (!last || Math.hypot(body.x - last.x, body.z - last.z) > 0.4) {
      trail.push({ x: body.x, z: body.z });
      if (trail.length > 60) {
        trail.shift();
        listener.ti = Math.max(0, listener.ti - 1);
      }
    }
  }

  // 强光是否照到某个点（夜视车正前方 FLASH_RANGE 米、±FLASH_CONE 的锥形内）
  function flashHitsPoint(px, pz) {
    const dx = px - cartR.x, dz = pz - cartR.z;
    const d = Math.hypot(dx, dz);
    if (d < 1.0) return true;
    if (d > FLASH_RANGE) return false;
    const fx = -Math.sin(cartR.yaw), fz = -Math.cos(cartR.yaw);
    return (dx * fx + dz * fz) / d > Math.cos(FLASH_CONE);
  }

  // 聆听者：沿足迹从背后跟来；移动时快、停下时慢；回头看到它就退走 7 秒
  function updateListener(dt) {
    const L = listener;
    if (L.startDelay > 0) { L.startDelay -= dt; return; }
    const dP = dist(L.x, L.z, body.x, body.z);

    if (L.fleeT > 0) {
      L.fleeT -= dt;
      const dx = L.x - body.x, dz = L.z - body.z;
      const d = Math.hypot(dx, dz) || 1;
      L.x += (dx / d) * LISTENER_FLEE_SPEED * dt;
      L.z += (dz / d) * LISTENER_FLEE_SPEED * dt;
      collide(L, L.r);
      L.yaw = Math.atan2(-dx, -dz);
      if (L.fleeT <= 0) {
        // 回到足迹上：找离它最近的一个路径点
        let best = 0, bd = 1e9;
        for (let i = 0; i < trail.length; i++) {
          const dd = Math.hypot(trail[i].x - L.x, trail[i].z - L.z);
          if (dd < bd) { bd = dd; best = i; }
        }
        L.ti = Math.min(best + 1, trail.length - 1);
      }
      return;
    }

    // 回头看：在身后 12m 内看到它 → 吓退
    if (G.lookBack && dP < LISTENER_SCARE_DIST) {
      L.fleeT = LISTENER_FLEE_T;
      pushToast('它退走了');
      beep(520, 0.25, 'sine', 0.04);
      return;
    }

    // 沿足迹前进；走到足迹尽头后直接朝玩家
    let tx = body.x, tz = body.z;
    if (L.ti < trail.length - 1) {
      const p = trail[Math.max(0, L.ti)];
      tx = p.x; tz = p.z;
    }
    const dx = tx - L.x, dz = tz - L.z;
    const d = Math.hypot(dx, dz) || 1;
    if (d < 0.45 && L.ti < trail.length - 1) {
      L.ti++;
    } else {
      const sp = body.moving ? LISTENER_FOLLOW : LISTENER_STILL;
      L.x += (dx / d) * sp * dt;
      L.z += (dz / d) * sp * dt;
    }
    collide(L, L.r);
    L.yaw = Math.atan2(-dx, -dz);

    // 声音提示：越近越急
    listenerCreakT -= dt;
    if (dP < 14 && listenerCreakT <= 0) {
      listenerCreakT = 0.55 + dP * 0.09;
      beep(90 + Math.max(0, 9 - dP) * 7, 0.12, 'sawtooth', 0.018 + Math.max(0, 10 - dP) * 0.004);
    }

    if (dP < LISTENER_KILL_DIST) die('被聆听者抓住了');
  }

  // 墙角爬影：缩在巢穴里；小车靠太近就扑上去钳住它（小车动不了，还像锚一样拽住桶身）；
  // 本体直接贴到巢穴会被拖走；夜视车强光照到它 → 松口缩回角落 6 秒
  function updateCrawlers(dt) {
    for (const c of crawlers) {
      if (c.state === 'hidden') {
        c.hideT -= dt;
        if (c.hideT <= 0) { c.state = 'sleep'; c.x = c.hx; c.z = c.hz; }
        continue;
      }
      if (c.state === 'cling') {
        const cart = c.clingCart;
        if (!cart) { c.state = 'sleep'; c.x = c.hx; c.z = c.hz; continue; }
        c.x = cart.x; c.z = cart.z;
        c.yaw = Math.atan2(-(body.x - c.x), -(body.z - c.z));
        if (G.flashT > 0.1 && flashHitsPoint(c.x, c.z)) {
          cart.pinned = false;
          c.clingCart = null;
          c.state = 'hidden'; c.hideT = CRAWLER_HIDE_T;
          c.x = c.hx; c.z = c.hz;
          pushToast('强光逼它松开了' + (cart === cartL ? '左车' : '右车'));
          beep(1400, 0.15, 'square', 0.03);
        }
        continue;
      }
      // sleep：本体贴到巢穴 → 拖走
      if (dist(c.x, c.z, body.x, body.z) < CRAWLER_BODY_KILL) { die('被墙角爬影拖进角落'); return; }
      // 哪辆小车靠近就钳哪辆
      for (const cart of [cartL, cartR]) {
        if (cart.pinned) continue;
        if (dist(c.x, c.z, cart.x, cart.z) < CRAWLER_TRIGGER) {
          cart.pinned = true;
          cart.vx = 0; cart.vz = 0;
          c.state = 'cling';
          c.clingCart = cart;
          c.x = cart.x; c.z = cart.z;
          pushToast((cart === cartL ? '左车' : '右车') + '被墙角爬影钳住了！用夜视车强光照它');
          beep(140, 0.4, 'sawtooth', 0.06);
          break;
        }
      }
      // 提前用强光照角落 → 它缩回去
      if (c.state === 'sleep' && G.flashT > 0.1 && flashHitsPoint(c.x, c.z)) {
        c.state = 'hidden'; c.hideT = CRAWLER_HIDE_T;
        pushToast('强光把它逼回了角落');
        beep(1400, 0.15, 'square', 0.03);
      }
    }
  }

  // 庞然巨物：看不见，靠电量感应 —— 双开传感器 / 强光会让它兴奋；
  // 只开一个传感器它几乎不动；全关 + 不动它很快失去兴趣
  function updateLeviathan(dt) {
    const dual = G.thermalOn && G.nightOn;
    let aw = G.awareness;
    if (dual) aw += 22 * dt;
    if (G.flashT > 0) aw += 26 * dt;
    if (!dual && G.flashT <= 0) {
      if (G.thermalOn || G.nightOn || body.moving) aw -= 5 * dt;
      else aw -= 25 * dt;
    }
    G.awareness = clamp(aw, 0, 100);
    if (G.awareness >= 100) G.locked = true;
    if (G.locked && G.awareness <= 60) G.locked = false;

    const L = leviathan;
    const sp = G.locked ? 1.7 : 0.1 + (G.awareness / 100) * 0.55;
    const dx = body.x - L.x, dz = body.z - L.z;
    const d = Math.hypot(dx, dz) || 1;
    L.x += (dx / d) * sp * dt;
    L.z += (dz / d) * sp * dt;
    L.dist = d;

    if (d < 10) {
      G.heartT -= dt;
      if (G.heartT <= 0) {
        G.heartT = 1.2 - (1 - d / 10) * 0.7;
        beep(52, 0.16, 'sine', 0.03 + (1 - d / 10) * 0.04);
      }
    } else {
      G.heartT = 0;
    }
    if (d < LEVI_KILL_DIST) die('被庞然巨物吞没');
  }

  // ============================================================
  //  视觉同步（每帧）
  // ============================================================
  const flicker = (l, t) => {
    const s = Math.sin(t * 2.1 + l.phase) * 0.5 + 0.5;
    let f = 1 - l.flicker * (0.25 + 0.75 * s);
    const d = Math.sin(t * 9.3 + l.phase * 3.1) * Math.sin(t * 3.7 + l.phase);
    if (d > 0.8) f *= 0.4;
    return f;
  };

  function syncVisuals() {
    const t = clock();

    // 本体 / 小车
    playerView.position.set(body.x, 0, body.z);
    playerView.rotation.y = body.yaw;
    cartLView.group.position.set(cartL.x, 0, cartL.z);
    cartLView.group.rotation.y = cartL.yaw;
    cartRView.group.position.set(cartR.x, 0, cartR.z);
    cartRView.group.rotation.y = cartR.yaw;

    // 管道
    placePipe(pipes.l, body.x - 0.46 * Math.cos(body.yaw), 0.85, body.z + 0.46 * Math.sin(body.yaw), cartL.x, 0.3, cartL.z);
    placePipe(pipes.r, body.x + 0.46 * Math.cos(body.yaw), 0.85, body.z - 0.46 * Math.sin(body.yaw), cartR.x, 0.3, cartR.z);

    // 灯与传感器灯
    for (const l of LAMPS) l.light.intensity = l.intensity * flicker(l, t);
    cartLView.light.intensity = G.thermalOn ? 1.75 : 1.1;
    cartRView.light.intensity = G.nightOn ? 1.85 : 1.1;
    const flashFrac = G.flashT > 0 ? clamp(G.flashT / FLASH_TIME, 0, 1) : 0;
    flashSpot.position.set(cartR.x, 0.42, cartR.z);
    flashSpot.target.position.set(cartR.x - Math.sin(cartR.yaw) * 9, 0.2, cartR.z - Math.cos(cartR.yaw) * 9);
    flashSpot.intensity = 0.9 + (G.nightOn ? 1.0 : 0) + flashFrac * 7.5;
    rearLight.position.set(body.x, 2.3, body.z);
    rearLight.intensity = G.lookBack ? 2.4 : 0;

    // 电池
    batteries.forEach((b, i) => {
      const v = batteryViews[i];
      v.visible = !b.taken;
      if (!b.taken) {
        v.position.set(b.x, 0.06 + Math.sin(t * 2 + b.phase) * 0.035, b.z);
        v.rotation.y = t * 1.1 + b.phase;
      }
    });

    // 右车目标点标记
    const tgDist = Math.hypot(rightTarget.x - cartR.x, rightTarget.z - cartR.z);
    const showTarget = rightTarget.has && G.mode === 'playing' && tgDist > 0.35;
    targetMarker.visible = showTarget;
    if (showTarget) {
      targetMarker.position.set(rightTarget.x, 0.035, rightTarget.z);
      const pulse = 0.5 + 0.5 * Math.sin(t * 6);
      targetMarker.scale.setScalar(0.9 + 0.18 * pulse);
      targetMarker.material.opacity = 0.45 + 0.4 * pulse;
    }

    // 聆听者
    listenerView.group.position.set(listener.x, 0, listener.z);
    listenerView.group.rotation.y = listener.yaw;
    const sway = Math.sin(t * 3.2) * 0.12;
    listenerView.armL.rotation.x = sway;
    listenerView.armR.rotation.x = -sway;

    // 墙角爬影：睡觉 / 躲藏时在巢穴；钳住时趴在小车上
    crawlers.forEach((c, i) => {
      const v = crawlerViews[i];
      const hidden = c.state === 'hidden';
      const cling = c.state === 'cling';
      v.group.visible = !hidden;
      v.group.position.set(c.x, cling ? 0.14 : 0, c.z);
      v.group.rotation.y = c.yaw;
      for (let k = 0; k < v.legs.length; k++) {
        const leg = v.legs[k];
        leg.rotation.x = (k % 4 - 1.5) * 0.32 + (cling ? Math.sin(t * 16 + k * 1.7) * 0.25 : Math.sin(t * 1.6 + k) * 0.05);
      }
    });

    // 庞然巨物（只在传感器通道里显形）
    levView.group.position.set(leviathan.x, 0, leviathan.z);
    levNightMat.uniforms.uTime.value = t;
    for (const m of levView.meshes) m.rotation.y = t * 0.12;

    // 出口
    exitView.signMat.opacity = exitState.unlocked ? 1 : 0.45;

    // 主相机
    const bob = body.moving ? Math.sin(G.time * 8.5) * 0.02 : 0;
    playerCam.position.set(body.x, 1.52 + bob, body.z);
    playerCam.rotation.set(-0.11 + (G.lookBack ? 0.04 : 0), camYaw, 0);

    // 传感器相机：放在小车镜头前上方，避免被自己车身挡住
    thermalCam.position.set(cartL.x - Math.sin(cartL.yaw) * 0.4, 0.46, cartL.z - Math.cos(cartL.yaw) * 0.4);
    thermalCam.rotation.set(0.03, cartL.yaw, 0);
    nightCam.position.set(cartR.x - Math.sin(cartR.yaw) * 0.4, 0.46, cartR.z - Math.cos(cartR.yaw) * 0.4);
    nightCam.rotation.set(0.03, cartR.yaw, 0);
  }

  // ============================================================
  //  渲染
  // ============================================================
  function renderGL() {
    const u = panelMat.uniforms;

    // 主视角
    renderer.setRenderTarget(null);
    renderer.render(scene, playerCam);

    // 热成像通道
    for (const m of thermalList) m.material = m.userData._thermal;
    levView.group.visible = true;
    for (const m of levView.meshes) m.material = levThermalMat;
    renderer.setRenderTarget(rtThermal);
    renderer.render(scene, thermalCam);
    for (const m of thermalList) m.material = m.userData._normal;

    // 夜视通道
    for (const m of levView.meshes) m.material = levNightMat;
    renderer.setRenderTarget(rtNight);
    renderer.render(scene, nightCam);
    levView.group.visible = false;

    // 面板合成
    renderer.setRenderTarget(null);
    u.uThermalOn.value = G.thermalOn ? 1 : 0;
    u.uNightOn.value = G.nightOn ? 1 : 0;
    u.uThermalBlocked.value = cartL.pinned ? 1 : 0;
    u.uNightBlocked.value = cartR.pinned ? 1 : 0;
    u.uTime.value = clock();
    u.uFlash.value = G.flashT > 0 ? clamp(G.flashT / FLASH_TIME, 0, 1) : 0;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(overlayScene, orthoCam);
    renderer.autoClear = true;
  }

  // ============================================================
  //  HUD（2D 画布）
  // ============================================================
  function drawHUD() {
    hctx.setTransform(HDPR, 0, 0, HDPR, 0, 0);
    hctx.clearRect(0, 0, W, H);

    drawPanelsHUD();
    if (G.mode === 'title') return;

    const t = clock();
    hctx.textBaseline = 'middle';

    // ---- 左上状态面板 ----
    const px = 18, py = 18, pw = 268, ph = 106;
    rr(hctx, px, py, pw, ph, 12);
    hctx.fillStyle = 'rgba(7,9,15,0.74)';
    hctx.fill();
    hctx.strokeStyle = 'rgba(120,140,180,0.22)';
    hctx.lineWidth = 1;
    hctx.stroke();

    const low = G.power < 22;
    hctx.font = '11px Consolas, "Microsoft YaHei", monospace';
    hctx.fillStyle = '#8b97ab';
    hctx.textAlign = 'left';
    hctx.fillText('POWER 电量', px + 14, py + 20);
    hctx.textAlign = 'right';
    hctx.font = 'bold 14px Consolas, monospace';
    hctx.fillStyle = low ? '#ff5b5b' : '#dfe6f2';
    hctx.fillText(Math.ceil(G.power) + '%', px + pw - 14, py + 20);
    hctx.textAlign = 'left';

    const bx = px + 14, by = py + 35, bw = pw - 28, bh = 9;
    rr(hctx, bx, by, bw, bh, 5);
    hctx.fillStyle = 'rgba(255,255,255,0.08)';
    hctx.fill();
    const frac = clamp(G.power / G.maxPower, 0, 1);
    if (frac > 0.002) {
      rr(hctx, bx, by, Math.max(6, bw * frac), bh, 5);
      hctx.fillStyle = G.power > 50 ? '#6fe6a0' : G.power > 25 ? '#ffcf5a' : '#ff5b5b';
      hctx.fill();
    }

    hctx.font = '12px "Microsoft YaHei", sans-serif';
    hctx.fillStyle = '#b9c3d3';
    hctx.fillText('电池', px + 14, py + 65);
    for (let i = 0; i < G.goal; i++) {
      const bx2 = px + 52 + i * 20, by2 = py + 65;
      rr(hctx, bx2, by2 - 7, 14, 14, 3);
      hctx.fillStyle = i < G.batteryCount ? '#ffd166' : 'rgba(255,255,255,0.1)';
      hctx.fill();
      if (i >= G.batteryCount) {
        hctx.strokeStyle = 'rgba(255,255,255,0.2)';
        hctx.lineWidth = 1;
        hctx.stroke();
      }
    }
    hctx.fillStyle = '#8b97ab';
    hctx.font = '11px Consolas, monospace';
    hctx.fillText(G.batteryCount + ' / ' + G.goal, px + 52 + G.goal * 20 + 2, py + 65);

    hctx.font = '11px Consolas, "Microsoft YaHei", monospace';
    hctx.fillStyle = G.thermalOn ? '#ff9a4d' : '#5a6478';
    hctx.fillText('Q 热成像', px + 14, py + 89);
    hctx.beginPath(); hctx.arc(px + 80, py + 89, 4, 0, TAU);
    hctx.fillStyle = G.thermalOn ? '#ff9a4d' : 'rgba(120,130,150,0.4)';
    hctx.fill();
    hctx.fillStyle = G.nightOn ? '#4dff9a' : '#5a6478';
    hctx.fillText('E 夜视', px + 96, py + 89);
    hctx.beginPath(); hctx.arc(px + 150, py + 89, 4, 0, TAU);
    hctx.fillStyle = G.nightOn ? '#4dff9a' : 'rgba(120,130,150,0.4)';
    hctx.fill();
    const lbReady = G.lookBackCd <= 0;
    hctx.fillStyle = G.lookBack ? '#ff5b5b' : lbReady ? '#9fb0c8' : '#5a6478';
    hctx.fillText(G.lookBack ? '回望中' : (lbReady ? '空格 回望' : '回望 ' + G.lookBackCd.toFixed(1) + 's'), px + 176, py + 89);

    // ---- 右侧强光冷却条 ----
    const rrct = ui.right;
    const hx = rrct.x + 10, hy = rrct.y + rrct.h + 12, hw = rrct.w - 20;
    rr(hctx, hx, hy, hw, 5, 3);
    hctx.fillStyle = 'rgba(255,255,255,0.1)';
    hctx.fill();
    const flashReady = G.flashCd <= 0;
    const ffrac = flashReady ? 1 : clamp(1 - G.flashCd / FLASH_CD, 0, 1);
    rr(hctx, hx, hy, Math.max(3, hw * ffrac), 5, 3);
    hctx.fillStyle = flashReady ? '#8dffbe' : '#5a6478';
    hctx.fill();
    hctx.font = '10px Consolas, "Microsoft YaHei", monospace';
    hctx.textAlign = 'left';
    hctx.fillStyle = flashReady ? 'rgba(141,255,190,0.75)' : 'rgba(140,150,165,0.6)';
    hctx.fillText('左键 强光', rrct.x + 10, hy + 16);

    // ---- 顶部中间：庞然巨物的电量感应 ----
    if (G.awareness > 2 || G.locked) {
      const aw = G.awareness / 100;
      const bw2 = 260, bx2 = W / 2 - bw2 / 2, by2 = 22;
      rr(hctx, bx2, by2, bw2, 8, 4);
      hctx.fillStyle = 'rgba(255,255,255,0.08)';
      hctx.fill();
      if (aw > 0.01) {
        rr(hctx, bx2, by2, Math.max(4, bw2 * aw), 8, 4);
        hctx.fillStyle = G.locked ? '#ff3d3d' : '#ff7a4d';
        hctx.fill();
      }
      hctx.font = '11px Consolas, "Microsoft YaHei", monospace';
      hctx.textAlign = 'center';
      hctx.fillStyle = G.locked ? '#ff6a6a' : '#ffb072';
      hctx.fillText(G.locked ? '它锁定了你' : '电量感应', W / 2, by2 + 26);
      hctx.textAlign = 'left';
    }

    // ---- 准星 ----
    const cx = W / 2, cy = H / 2;
    hctx.strokeStyle = 'rgba(255,255,255,0.22)';
    hctx.lineWidth = 1;
    hctx.beginPath(); hctx.arc(cx, cy, 5, 0, TAU); hctx.stroke();
    hctx.fillStyle = 'rgba(255,255,255,0.4)';
    hctx.beginPath(); hctx.arc(cx, cy, 1.5, 0, TAU); hctx.fill();
    // 光标 = 右车目标点（地面上有绿色圆环标记）
    if (G.mode === 'playing') {
      const hx = mouse.x, hy = mouse.y;
      hctx.strokeStyle = 'rgba(110,255,170,0.55)';
      hctx.lineWidth = 1.5;
      hctx.beginPath(); hctx.arc(hx, hy, 9, 0, TAU); hctx.stroke();
      hctx.fillStyle = 'rgba(110,255,170,0.85)';
      hctx.beginPath(); hctx.arc(hx, hy, 2, 0, TAU); hctx.fill();
    }

    // ---- 警告 ----
    hctx.textAlign = 'center';
    if (G.power < 22) {
      const a = 0.5 + 0.5 * Math.sin(t * 6);
      hctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
      hctx.fillStyle = 'rgba(255,80,80,' + a + ')';
      hctx.fillText('电量不足', W / 2, 112);
    }
    if (G.thermalOn && G.nightOn) {
      const a = 0.55 + 0.45 * Math.sin(t * 8);
      hctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
      hctx.fillStyle = 'rgba(255,90,70,' + a + ')';
      hctx.fillText('双开传感器 —— 它在感应你的电量', W / 2, H - 118);
    }
    // 背后的脚步声（聆听者靠近时给个文字提示）
    if (listener.startDelay <= 0 && listener.fleeT <= 0) {
      const dl = dist(listener.x, listener.z, body.x, body.z);
      if (dl < 9) {
        const a = 0.45 + 0.4 * Math.sin(t * 5);
        hctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
        hctx.fillStyle = 'rgba(255,150,110,' + a + ')';
        hctx.fillText('背后有脚步声 —— 按住空格回头看', W / 2, H - 94);
      }
    }
    if (G.lookBack) {
      hctx.font = 'bold 13px Consolas, "Microsoft YaHei", monospace';
      hctx.fillStyle = '#ff5b5b';
      hctx.fillText('● REC · 回望中（背后摄像头）', W / 2, H - 142);
    }
    if (G.toastT > 0) {
      const a = clamp(G.toastT / 0.5, 0, 1);
      hctx.globalAlpha = a;
      hctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
      hctx.fillStyle = '#ffd166';
      hctx.fillText(G.toast, W / 2, H - 166);
      hctx.globalAlpha = 1;
    }
    hctx.textAlign = 'left';

    // ---- 底部提示 ----
    hctx.font = '11px Consolas, "Microsoft YaHei", monospace';
    hctx.textAlign = 'center';
    hctx.fillStyle = 'rgba(160,172,190,0.55)';
    hctx.fillText('W 左车前进 · A/D 往左/右拉 · S 倒车 · 鼠标指地面 右车 · Q 热成像 · E 夜视 · 左键 强光 · 空格 回头 · Esc 暂停', W / 2, H - 22);
    hctx.textAlign = 'left';

    // 低电 / 庞然巨物逼近 红色暗角
    let red = 0;
    if (G.mode === 'playing') {
      if (G.power < 22) red = (1 - G.power / 22) * (0.25 + 0.12 * Math.sin(t * 5));
      const near = clamp(1 - leviathan.dist / 12, 0, 1);
      red = Math.max(red, near * (0.3 + 0.1 * Math.sin(t * 3)));
      if (G.locked) red = Math.max(red, 0.25 + 0.1 * Math.sin(t * 9));
      if (listener && listener.startDelay <= 0 && listener.fleeT <= 0) {
        const dl = dist(listener.x, listener.z, body.x, body.z);
        if (dl < 6) red = Math.max(red, (1 - dl / 6) * (0.3 + 0.15 * Math.sin(t * 7)));
      }
    }
    if (red > 0.01) {
      const g = hctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.72);
      g.addColorStop(0, 'rgba(160,0,0,0)');
      g.addColorStop(1, 'rgba(160,0,0,' + clamp(red, 0, 0.6) + ')');
      hctx.fillStyle = g;
      hctx.fillRect(0, 0, W, H);
    }
  }

  function drawPanelsHUD() {
    const blink = 0.55 + 0.45 * Math.sin(clock() * 8);
    const defs = [
      { r: ui.left, on: G.thermalOn, accent: '#ff9a4d', label: 'THERMAL · 左车 [Q]', pinned: cartL.pinned },
      { r: ui.right, on: G.nightOn, accent: '#4dff9a', label: 'NIGHT · 右车 [E]', pinned: cartR.pinned }
    ];
    for (const d of defs) {
      const r = d.r;
      rr(hctx, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 12);
      hctx.strokeStyle = d.pinned ? 'rgba(255,75,75,' + blink + ')' : d.on ? d.accent : 'rgba(110,120,140,0.35)';
      hctx.lineWidth = d.pinned ? 3 : 2;
      hctx.stroke();
      hctx.save();
      hctx.textBaseline = 'top';
      hctx.font = 'bold 12px Consolas, "Microsoft YaHei", monospace';
      hctx.shadowColor = 'rgba(0,0,0,0.9)';
      hctx.shadowBlur = 4;
      hctx.fillStyle = d.on ? d.accent : 'rgba(160,170,185,0.6)';
      hctx.textAlign = 'left';
      hctx.fillText(d.label, r.x + 12, r.y + 12);
      hctx.textAlign = 'right';
      if (d.pinned) {
        hctx.fillStyle = 'rgba(255,90,90,' + blink + ')';
        hctx.fillText('被钳住！', r.x + r.w - 12, r.y + 12);
      } else {
        hctx.fillText(d.on ? 'ON' : 'OFF', r.x + r.w - 12, r.y + 12);
      }
      hctx.restore();
    }
  }

  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  // ============================================================
  //  覆盖层
  // ============================================================
  function showOverlay(kind) {
    const overlay = document.getElementById('overlay');
    const ovEyebrow = document.getElementById('ovEyebrow');
    const ovTitle = document.getElementById('ovTitle');
    const ovText = document.getElementById('ovText');
    const ovKeys = document.getElementById('ovKeys');
    const ovGoal = document.getElementById('ovGoal');
    const ovTips = document.getElementById('ovTips');
    const startBtn = document.getElementById('startBtn');

    overlay.classList.add('show');
    if (kind === 'title') {
      ovEyebrow.textContent = 'DUAL-SENSOR HORROR · 3D 玩法原型';
      ovTitle.textContent = '桶形机器人';
      ovText.innerHTML = '你是一台桶形机器人，两辆小车像拉雪橇的狗一样拴在桶身正前方：左边的小车装<b>热成像</b>，右边的小车装<b>夜视仪</b>，背后还有一台摄像头。<br>两辆车永远只在桶身正前方约 ±30° 的扇形里跑（不会跑出视野，也不会把镜头拽着转圈）。<b>W</b> 左车前进、<b>A / D</b> 左车往左 / 右拉，<b>鼠标指向地面</b> 右车就开过去，<b>S</b> 倒车；桶身被两车的中点拖着走，并朝它们的方向转。想看身后按住空格<b>回头看</b>。';
      ovKeys.style.display = '';
      ovGoal.style.display = '';
      ovTips.textContent = '三只怪物：聆听者沿你的足迹从背后跟来（回头看到它就退走）；墙角爬影会钳住靠太近的小车（夜视车强光能逼退它，被钳住的画面会变雪花）；庞然巨物靠电量感应（别同时开两个传感器，全关并停下它就会失去兴趣）。';
      startBtn.textContent = '进入仓库';
    } else if (kind === 'paused') {
      ovEyebrow.textContent = 'PAUSED';
      ovTitle.textContent = '已暂停';
      ovText.innerHTML = '游戏暂停中。点击下方按钮继续。';
      ovKeys.style.display = 'none';
      ovGoal.style.display = 'none';
      ovTips.textContent = '按 Enter 或点击按钮继续';
      startBtn.textContent = '继续';
    } else if (kind === 'dead') {
      ovEyebrow.textContent = 'SIGNAL LOST';
      ovTitle.textContent = '信号中断';
      ovText.innerHTML = G.deadReason + '。<br><span class="dim">存活 ' + G.time.toFixed(1) + ' 秒 · 电池 ' + G.batteryCount + ' / ' + G.goal + '</span>';
      ovKeys.style.display = 'none';
      ovGoal.style.display = 'none';
      ovTips.textContent = '按 Enter 或点击按钮重新开始';
      startBtn.textContent = '再试一次';
    } else if (kind === 'win') {
      ovEyebrow.textContent = 'ESCAPED';
      ovTitle.textContent = '逃出仓库';
      ovText.innerHTML = '闸门在身后合上，仓库重新陷入黑暗。<br><span class="dim">用时 ' + G.winTime.toFixed(1) + ' 秒 · 剩余电量 ' + Math.ceil(G.power) + '% · 电池 ' + G.batteryCount + ' / ' + G.goal + '</span>';
      ovKeys.style.display = 'none';
      ovGoal.style.display = 'none';
      ovTips.textContent = '按 Enter 或点击按钮再来一次';
      startBtn.textContent = '再来一次';
    }
  }

  // ============================================================
  //  尺寸
  // ============================================================
  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    PR = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(PR);
    renderer.setSize(W, H, true);
    glCanvas.style.width = W + 'px';
    glCanvas.style.height = H + 'px';

    HDPR = Math.min(window.devicePixelRatio || 1, 2);
    hudCanvas.width = Math.round(W * HDPR);
    hudCanvas.height = Math.round(H * HDPR);
    hudCanvas.style.width = W + 'px';
    hudCanvas.style.height = H + 'px';

    playerCam.aspect = W / H;
    // 窄窗口时自动加大纵向 FOV，保证横向视野至少约 88°，两辆小车永远在画面里
    const tanHalf = Math.max(Math.tan((36 * Math.PI) / 180), 0.97 / (W / H));
    playerCam.fov = (2 * Math.atan(tanHalf) * 180) / Math.PI;
    playerCam.updateProjectionMatrix();

    layoutUI();
    panelMat.uniforms.uPR.value = PR;
    panelMat.uniforms.uRectT.value.set(ui.left.x, H - ui.left.y - ui.left.h, ui.left.w, ui.left.h);
    panelMat.uniforms.uRectN.value.set(ui.right.x, H - ui.right.y - ui.right.h, ui.right.w, ui.right.h);
  }
  window.addEventListener('resize', resize);

  // ============================================================
  //  主循环
  // ============================================================
  let last = performance.now();
  function step(dt) {
    update(dt);
    syncVisuals();
    renderGL();
    drawHUD();
  }
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    step(dt);
    requestAnimationFrame(frame);
  }

  document.getElementById('startBtn').addEventListener('click', () => {
    if (G.mode === 'paused') resumeGame();
    else if (G.mode !== 'playing') startGame();
  });

  resize();
  reset();
  showOverlay('title');

  // 调试句柄
  window.__game = {
    G, body, cartL, cartR, keys, mouse, rightTarget, startGame, reset, tryFlash, step,
    pauseGame, resumeGame,
    get camPan() { return camPan; },
    get listener() { return listener; },
    get crawlers() { return crawlers; },
    get leviathan() { return leviathan; },
    get trail() { return trail; },
    get batteries() { return batteries; },
    get exitState() { return exitState; },
    get ui() { return ui; },
    get renderer() { return renderer; },
    get scene() { return scene; },
    get playerCam() { return playerCam; },
    get thermalCam() { return thermalCam; },
    get nightCam() { return nightCam; }
  };

  requestAnimationFrame(frame);
})();
