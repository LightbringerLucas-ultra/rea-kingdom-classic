# 王国：经典版 · REA 逆向复刻

<p align="center">
  <a href="https://lightbringerlucas-ultra.github.io/rea-kingdom-classic/"><img src="https://img.shields.io/badge/%E2%96%B6%20%E5%9C%A8%E7%BA%BF%E8%AF%95%E7%8E%A9-%E7%82%B9%E6%AD%A4%E5%BC%80%E4%B8%80%E5%B1%80-2ea043?style=for-the-badge" alt="▶ 在线试玩，点此开一局" height="40"></a>
  <a href="https://github.com/LightbringerLucas-ultra/rea-kingdom-classic"><img src="https://img.shields.io/badge/GitHub-%E6%BA%90%E7%A0%81-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub 源码" height="40"></a>
</p>

<p align="center"><b><a href="https://lightbringerlucas-ultra.github.io/rea-kingdom-classic/">▶ 点这里直接开一局</a></b>　·　免安装、免注册，浏览器打开即玩（GitHub Pages）</p>

**用 [REA](https://github.com/morluto/rea) 逆向《王国：经典版》，再用原生 JavaScript + Canvas 把它的规则重写成一份能在浏览器里跑、能逐帧对照、能被测试用例钉住的复刻版。**

A browser rebuild of *Kingdom: Classic* (Steam app 368230, build 1062187), produced by reverse-engineering the shipped Unity build with [REA](https://github.com/morluto/rea) 6.10.1 — static analysis of the managed assemblies, cross-checked against instrumented runs of the real game, then re-implemented in vanilla JS.

![标题页](docs/screenshot-title.png)

> [!WARNING]
> **这是非官方、非商业的逆向研习项目，不是游戏发行物。**
>
> - 《王国：经典版》（Kingdom: Classic）及其全部美术、动画、音频、文本、角色与商标，版权归 **Noio**、**Licorice** 与发行商 **Raw Fury** 所有。
> - 仓库内 `assets/` 下的贴图与图集，是为了做「原版 ↔ 复刻」逐像素对照，从**本机购买的正版游戏**中导出的研究样本，**不随本仓库的 MIT 许可授权**，也不可用于任何再分发或商业用途。
> - 请购买正版支持原作者：[Steam 商店页](https://store.steampowered.com/app/368230/Kingdom_Classic/)
> - 本项目与 Noio / Licorice / Raw Fury / REA 作者均无隶属关系。版权方如提出要求，会立即移除相关素材与仓库。

---

## REA 在这里做了什么

这个仓库的重点不是"做一个像样的横版游戏"，而是**把原作的隐藏规则逼出来，并且让每一条结论都有出处**。REA 承担了这条链路的静态分析环节：

| 环节 | 做法 | 落在这个仓库里的东西 |
| --- | --- | --- |
| 1. 静态分析 | 用 REA 6.10.1 加载本机安装的 Unity 托管程序（`Assembly-CSharp`），查看类型、字段、方法调用关系。传送入口的冷却时长与存档字段就是这样定位的。 | `tests/native-*.cjs`、`tests/original-*.json` 中记录的字段语义 |
| 2. 原机观测 | 在隔离的游戏副本里跑固定按键序列，记录玩家坐标、金币收支、角色状态、门血量、存档快照。 | `tests/original-*.json`（原机采样）、`tests/*.jsonl.gz`（长序列） |
| 3. 交叉验证 | 静态分析给出的假设，必须被原机日志证实或推翻；两者不一致时以原机观测为准，并把差异写进测试。 | 190+ 个 `tests/*.cjs` 断言脚本 |
| 4. 浏览器重放 | 复刻版用同一条输入序列重放，逐帧比对位置、速度、钱包、开火时刻、门血量。 | `tests/check.cjs` 一键跑完全部规则检查 |

REA 本身是 MIT 许可的开源项目：<https://github.com/morluto/rea>。它只是一个分析工具，不包含、也不分发《王国：经典版》的任何内容；本仓库与原作数据相关的部分全部来自本地正版安装，且仅用于研究。

## 快速开始

**在线试玩**：<https://lightbringerlucas-ultra.github.io/rea-kingdom-classic/>

本地跑无需构建、无需 npm install、无任何外网请求（依赖全部在仓库里）。

```bash
git clone https://github.com/LightbringerLucas-ultra/rea-kingdom-classic.git
cd rea-kingdom-classic
python -m http.server 8000
# 打开 http://localhost:8000
```

> 必须走 HTTP，不要双击 `index.html`：贴图与离屏图集的像素读取在 `file://` 下会被浏览器拦截。

**操作**

| 按键 | 作用 |
| --- | --- |
| `←` `→` / `A` `D` | 骑马移动，连按两次同一方向疾驰 |
| 左 `Shift` | 先按住方向键骑行，再按住左 Shift 疾驰。停在草地上吃草可以恢复体力。 |
| `↓` / `S` | 轻按抛一枚金币，长按向建筑或摊位付款 |
| `Esc` | 暂停 / 继续，可保存并返回标题 |
| 手柄 | 左摇杆或方向键移动，扳机疾驰，A / X / 下投币，菜单键暂停 |
| 触屏 | 左下方向键、奔跑、投币按钮 |

## 技术栈

- **纯手写 JavaScript**，42 个模块，无框架、无打包器、无构建步骤
- **Canvas 2D** 负责场景、角色与 UI；水面反射走 **WebGL** 着色器
- **[planck.js](https://github.com/shakiba/planck.js)**（vendored，MIT）负责骑手与传送门碰撞
- **WebAudio** 用振荡器合成提示音，离线可用、不带任何音频文件
- 存档走 `localStorage`，暂停菜单可保存/续档

## 目录结构

```
index.html            入口，按依赖顺序串起全部脚本
game.js               主循环、世界状态、经济与战役推进（最大的一块）
combat.js             战斗、弓手、门与围攻结算
monarch.js            君主移动、体力、疾驰、碰撞
waves.js / fauna.js   波次、野鹿、兔子与狩猎
crown.js / purse.js   王冠物理与钱袋
scene-*.js            场景生成、变体、转场、初始配色
background-tree-depth.js / forest*.js / grass.js   程序化森林与草地
water-gpu.js / water-surface.js / waves.js         水面与波浪
art.js / sprites.js / assets/*.js                  图集、角色帧与绘制
ui.js / tutorial.js / pause-*.{js,css}             界面、教学、暂停菜单
assets/               从正版游戏导出的研究用贴图与图集（版权归原作，不适用 MIT）
vendor/planck.js      物理引擎
tools/                导出脚本：从本机安装的游戏中提取角色、场景、水面、环境图集
tests/                193 个 Node 断言脚本 + 原机采样日志（check.cjs 为总入口）
```

`tools/export-*.py` 需要你本地有正版游戏与对应资源读取环境，仅作为方法论留存；仓库不提供游戏本体。

## 复刻进度与已知差距

不粉饰：这是一个仍在对照中的学习版，下面是实测出来的差距。

| 项目 | 已实测的结果与差距 |
| --- | --- |
| 弓手与收入 | 原版历史 C 局的弓手接触 8 枚猎币，实际入账 6 枚，另有 2 枚在满袋时拾取；翌晨国王持有 8 枚。另两局弓手分别入账 8 和 9 枚。新版弓手领弓后首次执行巡猎或守墙才选边，通过独立定期刷新的金币列表决定追币，并按双方实际朝向及碰撞范围交税。各地图的首次入账和次晨余额仍有实测差额。[首夜逐笔复测](tests/首夜逐笔收支/hunting-income.cjs) |
| 地图与随机行为 | 地图布置与固定输入已核对；树林、居民、猎物的完整随机序列仍有差异，同一组按键在不同开局下结果会变。 |
| 战役与结局 | 复刻版用 343,942 步普通输入复验了第 45 天持冠胜利，结算剩 45 枚金币。原版普通战役记录已连续拆掉三门，但还缺同一局四门胜利的直接对照。 |
| 传送 | 已核对选点暂停、入口约 70 秒冷却及 30 帧/秒下临时出口第 900 帧到期。在原版战役实付传送后采样了选点和落地过程，网页按游戏时钟绘制旋转遮罩、开孔与收束。 |
| 画面 | 可从中文首页进入正常场景对照。夜间点光照到商摊、路面和水面；野外八币宝箱打开、逐枚吐币，空箱停留十秒后淡出。投石车的臂与绳随装填和发射运动，石块在动作事件触发时离开投勺。[建筑时序回归](tests/building-motion.cjs) |
| 界面与声音 | 学习版使用自排的中文首页与操作手册，音效使用网页合成提示音。 |

## 跑测试

```bash
node tests/check.cjs
# ……
# 全部规则检查通过。
```

测试全部是纯 Node 脚本，直接 `require` 游戏模块，把原机采样当输入、把复刻版当被测对象，断言位置、速度、钱包、帧号、门血量等具体数值——不是快照测试，改坏了会真的红。

## 许可

- **代码**（`*.js`、`*.css`、`*.html`、`tests/`、`tools/`）：MIT，见 [LICENSE](LICENSE)
- **美术与音频素材**（`assets/` 下的贴图、图集，以及由原作数据生成的离线图集）：**不适用 MIT**，版权归 Noio / Licorice / Raw Fury，仅作研究对照之用，见 [NOTICE.md](NOTICE.md)
- **planck.js**：MIT，见 `vendor/planck-LICENSE.txt`

## 致谢

- **Noio** 与 **Licorice**：做出了《王国》，一个用极简操作讲复杂系统的教科书。
- **Raw Fury**：发行。
- **[morluto/rea](https://github.com/morluto/rea)**：静态分析工具链，本项目的另一半眼睛。
- **planck.js** 作者：稳定的 2D 物理实现。
