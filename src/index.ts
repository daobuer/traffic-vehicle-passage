// 引入全局设计令牌、顶部栏、主卡片和通用组件样式。
import './index.css';
// 引入左侧题牌、连续选择进度和信号灯规则样式。
import './control.css';
// 引入右侧舞台、中央题牌、信号灯、反馈条和教练提示样式。
import './scene.css';
// 引入停止线、九种车辆、选择光晕和通行动画样式。
import './road.css';
// 引入平板、手机、窄屏和减弱动态效果的适配样式。
import './responsive.css';
// 引入页面挂载与游戏初始化函数。
import { initApp } from './main';
// 引入底部上拉刷新手势初始化函数。
import { initBottomPullRefresh } from './pull-refresh';

// 启动红绿灯车辆通行数感训练游戏。
initApp();
// 启用页面底部继续上拉刷新，不介入游戏内部状态。
initBottomPullRefresh();
