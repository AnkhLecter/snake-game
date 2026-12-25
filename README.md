<div align="center">

# 蛇行 · Snake Garden

**一款零依赖、单文件的 HTML5 贪吃蛇。**

[在线试玩](https://ankhlecter.github.io/snake-game/) · [查看源码](https://github.com/AnkhLecter/snake-game) · [报告问题](https://github.com/AnkhLecter/snake-game/issues)

![蛇行游戏界面](docs/screenshot.webp)

</div>

## 在线试玩

直接打开 **[ankhlecter.github.io/snake-game](https://ankhlecter.github.io/snake-game/)** 即可开始，电脑和手机都能玩。

也可以把仓库下载到本地，双击 `index.html`。游戏不需要安装依赖、不加载外部字体或脚本，断网时同样可玩。

## 亮点

- **一份文件，完整游戏**：HTML、CSS、Canvas 渲染和全部逻辑都收在 `index.html` 里。
- **键盘与触屏都顺手**：方向键、WASD、屏幕方向键、棋盘滑动均可操作。
- **会加速的经典玩法**：20 × 20 棋盘；每吃 4 颗果实升一级，移动间隔缩短 9 毫秒（最快 70 毫秒一步）。
- **完整的游戏状态**：开始、暂停、继续、重新开始、撞墙/咬到自己结束，以及填满棋盘的隐藏通关状态。
- **本地最高分**：最高纪录通过 `localStorage` 保存在当前浏览器里，离线也有效。
- **有细节的反馈**：进食粒子、得分弹跳、撞击震动，以及用 Web Audio 实时合成的音效（不需要音频文件）。
- **照顾每一种屏幕**：自适应桌面、平板和手机；支持 `prefers-reduced-motion`，键盘焦点清晰，并提供读屏状态提示。

## 操作

| 动作 | 键盘 | 触屏 |
| --- | --- | --- |
| 开始 / 继续 | `空格`、`Enter`，或点击按钮 | 点击按钮 |
| 转向 | `↑ ↓ ← →` 或 `W A S D` | 屏幕方向键，或在棋盘上滑动 |
| 暂停 / 继续 | `P` 或 `空格` | 暂停按钮 |
| 重新开始 | `R` | 结束或暂停界面里的按钮 |
| 开关音效 | `M` 或右上角音效按钮 | 右上角音效按钮 |

不能直接 180° 回头；快速连续按两个有效方向键时，游戏会按顺序缓存这两次转向。

## 计分与规则

- 每吃一颗果实得 **10 分**，蛇身增长一格。
- 每吃下 **4 颗**果实，速度等级 +1，移动间隔为 `max(70, 160 - (等级 - 1) × 9)` 毫秒。
- 撞到棋盘边界或自己的身体，本局结束。
- 当蛇填满全部 400 格时通关。
- 页面切到后台时会自动暂停。

## 本地运行与测试

无需构建步骤。可以直接打开 `index.html`，或者启动任意静态文件服务器：

```bash
python -m http.server 8000
# 打开 http://localhost:8000
```

引擎测试只依赖 Node.js 自带的模块（Node.js 18+），不需要 `npm install`：

```bash
node tests/engine.test.mjs
```

测试覆盖初始状态、移动与增长、转向缓冲、长度与升级、撞墙、撞到自己、允许进入即将腾空的尾格、暂停/恢复、通关、食物生成边界，以及页面结构的离线和可访问性约束。

## 项目结构

```text
.
├── index.html              # 完整游戏（结构、样式、引擎、界面与音效）
├── tests/
│   └── engine.test.mjs     # 零依赖的引擎与页面检查
├── docs/
│   └── screenshot.webp     # README 预览图
├── LICENSE                 # MIT License
├── README.md
└── .gitignore
```

## 实现小记

游戏引擎 `SnakeEngine` 是只处理网格状态的纯 JavaScript 类，不依赖 DOM；页面层负责输入、计时、Canvas 插值渲染、界面和音效。固定逻辑坐标 600 × 600，按设备像素比缩放 Canvas；移动使用 `requestAnimationFrame` 加固定时间步累加器，画面在相邻网格之间平滑插值。

## License

[MIT](LICENSE) © 2026 AnkhLecter
