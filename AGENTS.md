# 项目上下文

## 项目概览

- 名称：`traffic-vehicle-passage`（界面名“车流小指挥”）。
- 类型：Vite 8 + Vanilla TypeScript 纯静态数感训练游戏。
- 数据：仅保存在当前页面内存中，不连接数据库，不依赖业务服务端或外部运行时接口。
- 兼容：源码目标 ES2019，构建目标包含 Safari 12 / iOS 12。

## 技术栈

- Vite 8、TypeScript 5、原生 DOM 与 SVG。
- Tailwind CSS 3 保留为基础样式能力，主要界面由 `src/` 下的模块化 CSS 实现。
- Web Audio 合成不同车型的行驶音效；单个共享 HTMLAudioElement 播放“车辆顺利通过”“发生拥堵”“禁止闯红灯”童声提示，并通过首次触摸解锁、加载后播放和系统朗读兜底兼容 iOS 12。
- 每轮展示上下双车道，每队 6 辆；上队奇数号、下队偶数号，全局序号 1–12 交替递增。题牌范围为 1–10；红灯 5 秒，绿灯秒数等于题牌数量，黄灯 3 秒。车辆号牌默认显示，可由 `#numbers-toggle` 切换 `.numbers-hidden`。

## 目录结构

```text
├── public/audio/        # 本地静态语音提示
├── scripts/             # 沙箱构建、Vite 启动与静态预览脚本
├── src/
│   ├── audio.ts         # 音频解锁、车型音效、正确提示与语音降级
│   ├── game-types.ts    # 游戏阶段、车辆和 DOM 类型
│   ├── game.ts          # 信号灯、选车、车队布局、通行与判定
│   ├── index.ts         # 应用入口
│   ├── main.ts          # 静态页面结构与 SVG 图标
│   ├── vehicles.ts      # 9 类车辆的随机配色和 SVG
│   ├── index.css        # 设计变量、基础样式与通用组件
│   ├── control.css      # 左侧任务面板
│   ├── scene.css        # 路口场景、题牌、信号灯和反馈
│   ├── road.css         # 道路、车辆与光晕动效
│   └── responsive.css   # 平板和手机适配
├── index.html           # HTML 入口
└── vite.config.ts       # Vite 构建、开发和静态预览配置
```

## 构建与运行

仅使用 pnpm：

```bash
pnpm install
pnpm dev
pnpm build
pnpm preview
```

- `pnpm dev` 实际执行 Vite。
- `pnpm build` 只生成 `dist/`，没有服务端打包。
- `pnpm preview` 仅用于预览静态构建产物。
- 沙箱端口从 `DEPLOY_RUN_PORT` 读取，禁止硬编码服务端口。

## 检查命令

```bash
pnpm ts-check
pnpm lint:build
pnpm lint:style
```

## 编码规范

- 保持 TypeScript `strict`，禁止隐式 `any` 和 `as any`；事件对象、DOM 查询、catch 错误均需明确类型或收窄。
- 所有 TS 变量、函数、类方法及关键流程使用详细中文注释。
- 每个自定义 CSS 类选择器前保留中文注释，说明类名含义、目标元素和样式功效。
- 复用现有状态与 DOM 引用，避免在定时器中重复查询无关节点；阶段倒计时与车辆延时任务统一由可暂停的游戏时钟驱动，页面隐藏时冻结，恢复时丢弃后台时间差。
- 车辆位置变化优先使用 `transform`，不要逐帧修改 `left` / `top`。
- 不引入运行时后端、数据库、硬编码密钥或模拟接口。
