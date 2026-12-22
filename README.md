# Barrel Robot — Prototype 0

**桶形机器人 / 双传感器第一人称 3D 游戏原型**

> 当前项目处于前期验证阶段。它不是一款完成的游戏，也尚未证明核心玩法成立。

## 项目在验证什么

玩家操纵一台桶形机器人。两条实体管道分别连接两辆小车：左车搭载热成像，右车搭载夜视；桶身背后还有一台摄像头。玩家通过两辆位置不同、能力不同的实体传感器探索环境。

核心假设是：**双车的空间位置与双传感器的信息差，能否形成独特、可理解且值得操作的探索体验？**

目前保留桶形机器人、双车、传感器和现有牵引移动作为实验基线。怪物、正式美术、完整关卡和最终玩法均未定。旧版电池收集与出口流程只是临时测试机制。

## 项目控制台

[打开研发进度看板](https://kerwinh-coder.github.io/barrel-robot/dashboard/) — 查看阶段进度、最近提交、PR 与 GitHub Actions 状态。

## 当前原型

- Three.js r128，本地静态网页，无构建步骤。
- 第一人称 3D 白盒仓库。
- 左右小车、管道连接、狗拉雪橇 / 马车式牵引移动。
- 热成像与夜视两个离屏渲染视图。
- 电量、电池、出口等临时系统。
- 怪物系统已移除；强光目前仅为照明。

## 运行

使用 Chrome / Edge 打开 `index.html`。若浏览器限制本地文件资源，可在仓库目录启动任意静态 HTTP 服务后访问。

## 当前操作（实验基线）

| 输入 | 作用 |
|---|---|
| W / A / D | 控制左侧热成像车前进、左拉、右拉 |
| S | 桶身倒车 |
| 鼠标指向地面 | 右侧夜视车朝目标点移动 |
| Q / E | 切换热成像 / 夜视 |
| 鼠标左键 | 夜视强光（临时效果） |
| 空格（按住） | 回头看 |
| Esc | 暂停 |

## 双车牵引实验场（v0.1）

打开 [`movement-lab.html`](movement-lab.html) 可独立测试双车牵引模型，不会修改正式仓库关卡。左车使用 WASD，右车默认点击地面给出目标点，也可切换方向模式；画面显示管道张力、车速、主体速度与角速度。模型位于 `src/movement/physics-model.js`，不依赖 Three.js 或 DOM。

## 协调牵引实验场（v8.2）

打开 [`movement-lab-v8.html`](movement-lab-v8.html) 查看主体控制器与双车驱动的独立实验。左车 W/A/D 控制前进与转向（S 不倒车），右车鼠标指向地面目标；主体只由双车驱动前进，鼠标指向主体后方时会被限制在前方转向范围内。该版本不含正式场景碰撞，且不替换 v7 正式关卡。模型与自动测试分别位于 `src/movement/coordinated-tow-v8.js` 和 `tests/movement/coordinated-tow-v8.test.cjs`。

## 研发文档

- [项目状态与研发边界](docs/00-项目状态与研发边界.md) — 当前定位、保留/暂停项、证据等级。
- [原始构想](docs/01-原始构想.md) — 最初概念与历史怪物草稿。
- [控制方案迭代](docs/02-控制方案迭代.md) — 2D 到 v7 雪橇模型的来路。
- [对话记录](docs/03-对话记录.md) — 用户反馈与方案变化。
- [技术实现与验证](docs/04-技术实现与验证.md) — 旧实现细节与既有自动化验证。
- [重构路线图](docs/05-重构路线图.md) — 分阶段工作顺序与完成标准。
- [目标代码架构](docs/06-目标代码架构.md) — 模块职责与渐进拆分方式。
- [验证矩阵](docs/07-验证矩阵.md) — 代码、系统、可用性和体验验证。
- [控制手感诊断](docs/08-控制手感诊断.md) — v7 为什么偏离双车驱动，以及 v8 牵引模型实验假设。
- [双车牵引实验记录](docs/09-双车牵引实验记录.md)
- [协调牵引 v8 设计与验收](docs/10-协调牵引v8设计与验收.md) — 实验场操作、模型假设、当前限制与验收记录。

## 重构原则

1. 先保护现有可运行基线，再逐步拆分。
2. 先保持行为不变完成代码职责拆分；玩法调整单独进行。
3. 自动化测试通过不等于玩家体验成立。
4. 不恢复已移除的怪物，不擅自确定美术和最终玩法。
5. 每一步都可运行、可比较、可回退。

## 开发测试

纯移动数学测试使用 Node.js 内置测试依赖：

```bash
node --check game.js
node --check src/movement/movement-math.js
node tests/movement/movement-math.test.cjs
node --check src/movement/coordinated-tow-v8.js
node tests/movement/coordinated-tow-v8.test.cjs
node --check src/movement/physics-model.js
node tests/movement/physics-model.test.cjs
```

## 历史版本

- `legacy-2d/` 保留早期 2D 原型，仅供历史对照。
- `main` 保留原始版本；当前整理工作在 `refactor/prototype-foundation` 分支进行。

## 许可

- `vendor/three.min.js`：Three.js r128，MIT License。
- 其余项目代码与文档按仓库现有许可声明处理。
