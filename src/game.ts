import { TrafficAudio } from './audio';
import type { FeedbackTone, LightPhase, Vehicle, VehicleLane } from './game-types';
import { createVehicle, vehicleSvg } from './vehicles';

/** 每条车道固定展示的车辆数，上下两队合计 12 辆；驶离后在黄灯阶段按车道补齐。 */
const CARS_PER_LANE = 6;

/** 同一车道相邻圆角选中框之间要求保留的净间距，单位为 CSS 像素。 */
const FRAME_GAP_X = 10;

/** 上下两条车道的圆角选中框之间要求保留的垂直净间距，单位为 CSS 像素。 */
const FRAME_GAP_Y = 20;

/** 选中框相对车身左右两侧的外扩距离，必须与 road.css 中的 left/right 保持一致。 */
const FRAME_EXTENSION_X = 5;

/** 选中框相对车辆顶部的向上外扩距离，必须与 road.css 中的 top 保持一致。 */
const FRAME_TOP_EXTENSION = 6;

/** 选中框相对车辆底部的内收距离，必须与 road.css 中的 bottom 保持一致。 */
const FRAME_BOTTOM_INSET = 2;

/** 车辆 SVG 的固有高宽比，用于由宽度计算实际车高和两车道垂直位置。 */
const VEHICLE_SVG_HEIGHT_RATIO = 84 / 150;

/** 宽屏下车身的最大宽度，避免六辆车在超大显示器上被拉得过长。 */
const MAX_CAR_WIDTH = 128;

/** 题牌允许出现的最大车辆数，同时也是绿灯的最长持续秒数。 */
const MAX_TARGET = 10;

/** 红灯固定倒计时秒数。 */
const RED_SECONDS = 5;

/** 黄灯固定倒计时秒数，同时供后方车辆完成补位。 */
const YELLOW_SECONDS = 3;

/** 相邻两辆车上路的间隔毫秒数。 */
const DEPARTURE_INTERVAL_MS = 1000;

/** 车辆从停止线驶向画面左侧之外的动画时长。 */
const PASS_ANIMATION_MS = 820;

/** 少选或多选光晕、语音反馈的持续毫秒数。 */
const FEEDBACK_DURATION_MS = 2000;

/** 黄灯开始后等待最后一辆车完全驶出，再压缩车队并补位。 */
const REPLENISH_DELAY_MS = 850;

/** 反馈条左侧的三种静态 SVG 图标。 */
const FEEDBACK_ICONS: Record<FeedbackTone, string> = {
  // 正确：圆形底上的对勾。
  correct: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 17l6 6 11-13" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" /></svg>',
  // 少选：圆形底上的感叹号。
  short: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 8v11" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" /><circle cx="16" cy="24" r="2.2" fill="currentColor" /></svg>',
  // 多选：圆形底上的停止手掌简化图形。
  extra: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M11 16V9a2 2 0 0 1 4 0v6-8a2 2 0 0 1 4 0v8-6a2 2 0 0 1 4 0v7-4a2 2 0 0 1 4 0v8q0 8-8 8h-1q-5 0-8-5l-4-6q-1.5-2.5 1-4 2-1.2 4 1z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>',
};

/** 双车道布局在一次尺寸计算中得到的共用参数。 */
interface LayoutMetrics {
  /** 每条车道第一辆车的横坐标。 */
  firstX: number;
  /** 车辆 SVG 与按钮宽度。 */
  carWidth: number;
  /** 同车道相邻车辆的横坐标间距。 */
  slot: number;
  /** 上下两条车道之间的垂直距离。 */
  laneStep: number;
  /** 路口场景宽度，供新车从右侧进入时计算起点。 */
  sceneWidth: number;
}

/** 由游戏时钟驱动的一次性延时任务，页面隐藏时不会推进到期时间。 */
interface ScheduledTask {
  /** 任务唯一编号，便于调试和后续扩展取消能力。 */
  id: number;
  /** 任务应当执行时的游戏内累计毫秒数。 */
  dueAt: number;
  /** 到期后执行的具体游戏逻辑。 */
  callback: () => void;
}


/** 游戏需要频繁访问的 DOM 节点集合。 */
interface GameElements {
  /** 整个路口场景，同时作为车辆位置计算的宽度基准。 */
  scene: HTMLElement;
  /** 容纳所有车辆按钮的绝对定位图层。 */
  vehicleLayer: HTMLElement;
  /** 停止线节点，用于读取其实际横坐标。 */
  stopLine: HTMLElement;
  /** 中央题牌外框，用于切换正确或错误状态。 */
  questionBoard: HTMLElement;
  /** 中央题牌数字。 */
  questionNumber: HTMLElement;
  /** 题牌底部的简短说明。 */
  questionCaption: HTMLElement;
  /** 左侧任务卡中的目标数字。 */
  targetNumber: HTMLElement;
  /** 当前已选车辆数。 */
  selectedNumber: HTMLElement;
  /** 选择卡中的目标数字。 */
  selectedTarget: HTMLElement;
  /** 连续选择进度圆点容器。 */
  selectionDots: HTMLElement;
  /** 选车操作提示。 */
  selectionHint: HTMLElement;
  /** 清空选择按钮。 */
  clearButton: HTMLButtonElement;
  /** 显示或隐藏车辆上方数字号牌的切换按钮。 */
  numbersToggleButton: HTMLButtonElement;
  /** 号牌切换按钮中的动作文字。 */
  numbersToggleText: HTMLElement;
  /** 红灯、绿灯、黄灯三个 SVG 灯体。 */
  lights: Record<LightPhase, SVGElement>;
  /** 信号灯旁的 LED 倒计时外框。 */
  ledCounter: HTMLElement;
  /** LED 倒计时数字。 */
  countdownNumber: HTMLElement;
  /** 当前阶段名称。 */
  phaseLabel: HTMLElement;
  /** 阶段说明文字。 */
  phaseDescription: HTMLElement;
  /** 当前阶段胶囊。 */
  phasePill: HTMLElement;
  /** 顶部轮次数字。 */
  roundValue: HTMLElement;
  /** 顶部答对次数。 */
  correctValue: HTMLElement;
  /** 顶部安全通行车辆总数。 */
  passedValue: HTMLElement;
  /** 教练提示标题。 */
  coachTitle: HTMLElement;
  /** 教练提示正文。 */
  coachText: HTMLElement;
  /** 反馈条外框。 */
  feedbackToast: HTMLElement;
  /** 反馈条图标容器。 */
  feedbackIcon: HTMLElement;
  /** 反馈条标题。 */
  feedbackTitle: HTMLElement;
  /** 反馈条正文。 */
  feedbackText: HTMLElement;
  /** 声音开关按钮。 */
  soundButton: HTMLButtonElement;
  /** 重新开始按钮。 */
  restartButton: HTMLButtonElement;
}

/**
 * 在指定父节点中查询必需元素，并收窄其 TypeScript 类型。
 * @param parent 查询父节点。
 * @param selector CSS 选择器。
 * @returns 找到的元素。
 */
function requireElement<T extends Element>(parent: ParentNode, selector: string): T {
  // 使用泛型保留 HTMLButtonElement、SVGElement 等具体类型。
  const element: T | null = parent.querySelector<T>(selector);
  if (!element) {
    throw new Error(`游戏初始化失败，缺少节点：${selector}`);
  }
  return element;
}

/**
 * 一次性缓存游戏常用节点，避免倒计时每秒重复查询 DOM。
 * @param root 应用挂载根节点。
 * @returns 完整的游戏节点集合。
 */
function collectElements(root: ParentNode): GameElements {
  return {
    scene: requireElement<HTMLElement>(root, '#scene'),
    vehicleLayer: requireElement<HTMLElement>(root, '#vehicle-layer'),
    stopLine: requireElement<HTMLElement>(root, '#stop-line'),
    questionBoard: requireElement<HTMLElement>(root, '#question-board'),
    questionNumber: requireElement<HTMLElement>(root, '#question-number'),
    questionCaption: requireElement<HTMLElement>(root, '#question-caption'),
    targetNumber: requireElement<HTMLElement>(root, '#target-number'),
    selectedNumber: requireElement<HTMLElement>(root, '#selected-number'),
    selectedTarget: requireElement<HTMLElement>(root, '#selected-target'),
    selectionDots: requireElement<HTMLElement>(root, '#selection-dots'),
    selectionHint: requireElement<HTMLElement>(root, '#selection-hint'),
    clearButton: requireElement<HTMLButtonElement>(root, '#clear-button'),
    numbersToggleButton: requireElement<HTMLButtonElement>(root, '#numbers-toggle'),
    numbersToggleText: requireElement<HTMLElement>(root, '#numbers-toggle-text'),
    lights: {
      red: requireElement<SVGElement>(root, '[data-light="red"]'),
      yellow: requireElement<SVGElement>(root, '[data-light="yellow"]'),
      green: requireElement<SVGElement>(root, '[data-light="green"]'),
    },
    ledCounter: requireElement<HTMLElement>(root, '#led-counter'),
    countdownNumber: requireElement<HTMLElement>(root, '#countdown-number'),
    phaseLabel: requireElement<HTMLElement>(root, '#phase-label'),
    phaseDescription: requireElement<HTMLElement>(root, '#phase-description'),
    phasePill: requireElement<HTMLElement>(root, '#phase-pill'),
    roundValue: requireElement<HTMLElement>(root, '#round-value'),
    correctValue: requireElement<HTMLElement>(root, '#correct-value'),
    passedValue: requireElement<HTMLElement>(root, '#passed-value'),
    coachTitle: requireElement<HTMLElement>(root, '#coach-title'),
    coachText: requireElement<HTMLElement>(root, '#coach-text'),
    feedbackToast: requireElement<HTMLElement>(root, '#feedback-toast'),
    feedbackIcon: requireElement<HTMLElement>(root, '#feedback-icon'),
    feedbackTitle: requireElement<HTMLElement>(root, '#feedback-title'),
    feedbackText: requireElement<HTMLElement>(root, '#feedback-text'),
    soundButton: requireElement<HTMLButtonElement>(root, '#sound-button'),
    restartButton: requireElement<HTMLButtonElement>(root, '#restart-button'),
  };
}

/**
 * 生成指定闭区间内的随机整数。
 * @param minimum 最小值，包含在结果内。
 * @param maximum 最大值，包含在结果内。
 * @returns 随机整数。
 */
function randomInteger(minimum: number, maximum: number): number {
  return Math.floor(Math.random() * (maximum - minimum + 1)) + minimum;
}

/**
 * 红绿灯车辆通行游戏控制器。
 * 负责全部内存状态、倒计时、连续选择、车辆补位、通行动画和声音反馈。
 */
export class TrafficGame {
  /** 缓存后的界面节点。 */
  private readonly ui: GameElements;

  /** 本地音频管理器。 */
  private readonly audio: TrafficAudio;

  /** 当前车队，数组顺序就是从停止线向后的连续顺序。 */
  private vehicles: Vehicle[] = [];

  /** 每辆车当前的横向像素位置，键为车辆唯一编号。 */
  private readonly vehiclePositions: Map<number, number> = new Map<number, number>();

  /** 下一辆新车的自增编号。 */
  private nextVehicleId: number = 1;

  /** 当前信号灯阶段。 */
  private phase: LightPhase = 'red';

  /** 当前题牌要求的车辆数。 */
  private targetCount: number = 0;

  /** 本次绿灯的总秒数；每轮开始时设置为与题牌车辆数相同。 */
  private greenSeconds: number = 0;

  /** 当前阶段剩余整秒数，仅用于更新 LED 数字。 */
  private remainingSeconds: number = RED_SECONDS;

  /** 当前阶段剩余的精确毫秒数，恢复前台时从该值继续扣减。 */
  private phaseRemainingMs: number = RED_SECONDS * 1000;

  /** 游戏主循环的 interval 编号；重新开始时复用，避免产生多个计时循环。 */
  private clockTimer: number | null = null;

  /** 上一次游戏时钟 tick 的真实时间戳；暂停或刚恢复时为 null。 */
  private lastClockTimestamp: number | null = null;

  /** 仅在前台累计的游戏内毫秒数，所有车辆延时任务都以它为时间基准。 */
  private gameClockMs: number = 0;

  /** 等待执行的一次性任务列表，按到期时间排序。 */
  private scheduledTasks: ScheduledTask[] = [];

  /** 下一个延时任务的唯一编号。 */
  private nextTaskId: number = 1;

  /** 页面是否因进入后台而暂停；为 true 时冻结阶段倒计时和全部车辆任务。 */
  private pagePaused: boolean = false;

  /** 进入后台时正在播放的 CSS 动画与过渡，回到前台后逐一恢复。 */
  private pausedAnimations: Animation[] = [];

  /** 当前已进行的轮次，从 1 开始。 */
  private round: number = 0;

  /** 累计答对轮数。 */
  private correctRounds: number = 0;

  /** 累计实际通过停止线的车辆数。 */
  private passedVehicles: number = 0;

  /** 绿灯开始时锁定的玩家选择数量。 */
  private roundSelectedCount: number = 0;

  /** 本轮是否已经完成数量判定，防止延时任务重复执行。 */
  private roundEvaluated: boolean = false;

  /** 当前是否有结果反馈条显示，避免阶段文案立即覆盖结果。 */
  private feedbackVisible: boolean = false;

  /** 是否显示车辆上方的全局序号；默认显示，切换轮次时保留玩家选择。 */
  private numbersVisible: boolean = true;

  /** 窗口尺寸变化对应的 requestAnimationFrame 编号。 */
  private resizeFrame: number | null = null;

  /**
   * 创建游戏并绑定交互。
   * @param root 应用挂载节点。
   */
  public constructor(root: HTMLElement) {
    this.ui = collectElements(root);
    this.audio = new TrafficAudio();

    // 使用事件委托处理所有车辆按钮，补位后无需重新绑定监听器。
    this.ui.vehicleLayer.addEventListener('click', this.handleVehicleClick);
    this.ui.clearButton.addEventListener('click', this.handleClearClick);
    this.ui.numbersToggleButton.addEventListener('click', this.handleNumbersToggleClick);
    this.ui.restartButton.addEventListener('click', this.handleRestartClick);
    this.ui.soundButton.addEventListener('click', this.handleSoundClick);
    // iOS 12 的音频授权最好在 touchstart 同步调用栈中完成，不能只等待 click。
    document.addEventListener('touchstart', this.handleFirstTouch, { passive: true, once: true });
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
    // 监听页面前后台切换，在移动端 Safari 切换应用或标签页时冻结游戏。
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.pagePaused = document.hidden;
    this.ui.scene.dataset.paused = String(this.pagePaused);

    // 启动全新游戏并生成第一批车辆。
    this.resetGame();
  }

  /**
   * 处理车辆按钮点击；只有红灯阶段允许修改连续选择。
   * @param event 鼠标或触屏 click 事件。
   */
  private readonly handleVehicleClick = (event: MouseEvent): void => {
    // 首次点击同时解锁移动浏览器的音频播放能力。
    this.audio.unlock();

    // 非红灯阶段直接忽略，保证绿灯亮起后无法再选择或改选。
    if (this.phase !== 'red') {
      return;
    }

    // 确保事件来自车辆按钮内部的 SVG、编号或按钮本身。
    const target: EventTarget | null = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const button: HTMLButtonElement | null = target.closest<HTMLButtonElement>('.vehicle');
    if (!button || !button.dataset.vehicleId) {
      return;
    }

    // 将 data 属性中的编号转换为数字并找到队列位置。
    const vehicleId: number = Number(button.dataset.vehicleId);
    const clickedIndex: number = this.vehicles.findIndex((vehicle: Vehicle) => vehicle.id === vehicleId);
    if (clickedIndex < 0 || this.vehicles[clickedIndex].status !== 'queued') {
      return;
    }

    // 当前已选数量等于队列前缀长度。
    const selectedCount: number = this.getSelectedCount();
    let nextCount: number = clickedIndex + 1;

    if (clickedIndex === selectedCount - 1) {
      // 再次点击当前已选车队的最后一辆时取消它。
      nextCount = clickedIndex;
    } else if (clickedIndex < selectedCount) {
      // 点击更靠前的已选车辆时，把车队缩短到该车为止。
      nextCount = clickedIndex + 1;
    }

    this.applySelectionCount(nextCount);
    this.audio.playClick();
  };

  /** 清空当前连续选择；红灯阶段才可用。 */
  private readonly handleClearClick = (): void => {
    this.audio.unlock();
    if (this.phase === 'red') {
      this.applySelectionCount(0);
      this.audio.playClick();
    }
  };

  /** 首次触摸页面时尽早解锁音频；后续 click 中的重复调用会由音频管理器去重。 */
  private readonly handleFirstTouch = (): void => {
    this.audio.unlock();
  };

  /** 切换车辆数字号牌的可见性；只改变徽章透明度，不参与车位尺寸计算。 */
  private readonly handleNumbersToggleClick = (): void => {
    this.audio.unlock();
    this.numbersVisible = !this.numbersVisible;
    this.ui.vehicleLayer.classList.toggle('numbers-hidden', !this.numbersVisible);
    this.ui.numbersToggleButton.setAttribute('aria-pressed', String(this.numbersVisible));
    this.ui.numbersToggleButton.setAttribute(
      'aria-label',
      this.numbersVisible ? '隐藏车辆上方数字号牌' : '显示车辆上方数字号牌',
    );
    this.ui.numbersToggleText.textContent = this.numbersVisible ? '隐藏号牌' : '显示号牌';
    this.audio.playClick();
  };

  /** 重新开始按钮：清空比分、计时、延时任务和车队。 */
  private readonly handleRestartClick = (): void => {
    this.audio.unlock();
    this.resetGame();
    this.audio.playClick();
  };

  /** 声音按钮：切换静音并更新按钮图标与无障碍状态。 */
  private readonly handleSoundClick = (): void => {
    const enabled: boolean = this.audio.toggle();
    this.updateSoundButton(enabled);
  };

  /** 窗口尺寸变化时合并到下一帧重新计算车辆位置。 */
  private readonly handleResize = (): void => {
    // 已有等待执行的帧时不重复安排。
    if (this.resizeFrame !== null) {
      return;
    }
    this.resizeFrame = window.requestAnimationFrame(() => {
      this.resizeFrame = null;
      this.layoutVehicles(false);
    });
  };

  /** 页面进入后台时冻结游戏，回到前台后从冻结时的进度继续。 */
  private readonly handleVisibilityChange = (): void => {
    // document.hidden 为 true 表示标签页或应用页面已不可见。
    if (document.hidden) {
      this.pagePaused = true;
      this.lastClockTimestamp = null;
      this.ui.scene.dataset.paused = 'true';
      this.pauseVisualAnimations();
      this.audio.pauseAll();
      return;
    }

    // 恢复时丢弃后台产生的时间差，避免倒计时和车辆任务一次性补跑。
    this.pagePaused = false;
    this.lastClockTimestamp = null;
    this.ui.scene.dataset.paused = 'false';
    this.resumeVisualAnimations();
    this.audio.resumeAll();
  };

  /** 暂停当前车辆过渡、待机动画和题牌动画；不支持 Web Animations 时由 CSS 类兜底。 */
  private pauseVisualAnimations(): void {
    // 旧版 Safari 没有该方法时直接使用 CSS animation-play-state 兜底。
    if (typeof document.getAnimations !== 'function') {
      return;
    }

    // 只记录仍在运行的动画，避免恢复时重新播放已经结束的反馈效果。
    this.pausedAnimations = document.getAnimations();
    this.pausedAnimations.forEach((animation: Animation) => animation.pause());
  }

  /** 恢复进入后台前被主动暂停的全部视觉动画。 */
  private resumeVisualAnimations(): void {
    this.pausedAnimations.forEach((animation: Animation) => animation.play());
    this.pausedAnimations = [];
  }

  /** 清理旧任务并恢复初始比分，然后开始第一轮红灯。 */
  private resetGame(): void {
    // 清空旧轮次的车辆出发、判定、补位和光晕任务。
    this.scheduledTasks = [];

    // 重置全部内存成绩和轮次状态。
    this.round = 0;
    this.correctRounds = 0;
    this.passedVehicles = 0;
    this.roundSelectedCount = 0;
    this.roundEvaluated = false;
    this.feedbackVisible = false;
    this.nextVehicleId = 1;
    this.vehiclePositions.clear();

    // 重新生成上下两队各六辆随机车型、随机颜色的初始车队。
    this.vehicles = [];
    this.fillVehicleLanes();
    this.reindexVehicleOrder();

    // 立即移除旧反馈样式并刷新成绩。
    this.ui.feedbackToast.classList.remove('is-visible', 'is-correct', 'is-short', 'is-extra');
    this.ui.scene.dataset.result = 'none';
    this.updateScoreboard();
    this.startRound();
  }

  /** 开始新一轮红灯：生成 1–10 的题牌，并让绿灯秒数与题牌数量相等。 */
  private startRound(): void {
    // 轮次从 1 递增，顶部始终显示两位数字。
    this.round += 1;
    this.roundEvaluated = false;
    this.roundSelectedCount = 0;

    // 题牌在 1–10 内随机生成；绿灯不再单独随机，严格使用相同的秒数。
    this.targetCount = randomInteger(1, MAX_TARGET);
    this.greenSeconds = this.targetCount;

    // 清理上一轮已经通过或仍在离开的车辆，只保留仍在排队的车。
    this.vehicles = this.vehicles.filter((vehicle: Vehicle) => vehicle.status === 'queued');
    this.vehicles.forEach((vehicle: Vehicle) => {
      vehicle.selected = false;
      vehicle.highlight = 'none';
      vehicle.status = 'queued';
    });
    // 分别补齐两条车道，并在新一轮按车道位置重新编号为 1–12。
    this.fillVehicleLanes();
    this.reindexVehicleOrder();

    // 同步中央题牌和左侧任务卡中的目标数字。
    this.ui.questionNumber.textContent = String(this.targetCount);
    this.ui.targetNumber.textContent = String(this.targetCount);
    this.ui.selectedTarget.textContent = String(this.targetCount);
    this.ui.questionCaption.textContent = '看清数量再选择';

    // 重新触发题牌入场动画，但不改变数字本身。
    this.ui.questionBoard.classList.remove('is-new-round');
    void this.ui.questionBoard.offsetWidth;
    this.ui.questionBoard.classList.add('is-new-round');

    // 重建车队按钮并应用未选择状态。
    this.renderVehicleButtons();
    this.applySelectionCount(0);
    this.updateScoreboard();
    this.hideFeedback();

    // 红灯固定 5 秒，并启动每秒倒计时。
    this.setPhase('red');
    this.remainingSeconds = RED_SECONDS;
    this.updateCountdown();
    this.setCoach('红灯亮起，数一数题牌', `从 1 号开始按序号连续选择 ${this.targetCount} 辆，上下两队交替递增。`);
    this.startCountdown();
  }

  /** 检查上下两条车道，并分别补充到每队六辆。 */
  private fillVehicleLanes(): void {
    // 0 是上车道，1 是下车道；逐条处理可避免驶离数量不同导致某一队缺车。
    const lanes: VehicleLane[] = [0, 1];
    lanes.forEach((lane: VehicleLane) => {
      let laneCount: number = this.vehicles.filter((vehicle: Vehicle) => vehicle.lane === lane).length;
      while (laneCount < CARS_PER_LANE) {
        // 新车 id 同时作为补位阶段的临时序号，下一轮开始时会按车道重新编号。
        this.vehicles.push(createVehicle(this.nextVehicleId, lane, this.nextVehicleId));
        this.nextVehicleId += 1;
        laneCount += 1;
      }
    });
  }

  /** 按“上队奇数、下队偶数”的规则重排全局序号，并同步通行数组顺序。 */
  private reindexVehicleOrder(): void {
    const lanes: VehicleLane[] = [0, 1];
    lanes.forEach((lane: VehicleLane) => {
      // 同一车道内保持当前前后顺序，队首始终是该车道的第一辆车。
      const laneVehicles: Vehicle[] = this.vehicles.filter((vehicle: Vehicle) => vehicle.lane === lane);
      laneVehicles.forEach((vehicle: Vehicle, laneIndex: number) => {
        // 上队为 1、3、5…，下队为 2、4、6…，两队合起来连续递增。
        vehicle.order = laneIndex * 2 + lane + 1;
      });
    });

    // 数组顺序就是选择和放行顺序，因此必须与车身的全局序号保持一致。
    this.vehicles.sort((left: Vehicle, right: Vehicle) => left.order - right.order);
  }

  /**
   * 计算当前连续选择数量。
   * @returns 已选车辆数；正常状态下它总是全局序号的一个前缀。
   */
  private getSelectedCount(): number {
    return this.vehicles.filter((vehicle: Vehicle) => vehicle.selected).length;
  }

  /**
   * 将选择前缀设置为指定数量，并同步所有按钮与进度提示。
   * @param requestedCount 期望选择的车辆数，会自动限制在 0 到车队长度之间。
   */
  private applySelectionCount(requestedCount: number): void {
    // 不允许负数或超过当前车队长度的选择。
    const maximumCount: number = this.vehicles.length;
    const nextCount: number = Math.max(0, Math.min(requestedCount, maximumCount));

    // 只有前 nextCount 辆排队车辆进入已选状态，从数据层保证连续性。
    this.vehicles.forEach((vehicle: Vehicle, index: number) => {
      vehicle.selected = index < nextCount && vehicle.status === 'queued';
    });

    this.updateSelectionUI();
    this.updateVehicleStates();
  }

  /** 更新已选数字、目标进度圆点、操作提示和清空按钮。 */
  private updateSelectionUI(): void {
    // 读取实际数据，避免界面数字与车辆状态不一致。
    const selectedCount: number = this.getSelectedCount();
    const remainingCount: number = this.targetCount - selectedCount;
    this.ui.selectedNumber.textContent = String(selectedCount);
    this.ui.selectedTarget.textContent = String(this.targetCount);

    // 生成目标数量的圆点；若玩家超额选择，则额外显示橙色/红色圆点。
    const dotTotal: number = Math.max(this.targetCount, selectedCount);
    let dotsHtml: string = '';
    for (let index: number = 0; index < dotTotal; index += 1) {
      const filledClass: string = index < selectedCount ? ' is-filled' : '';
      const extraClass: string = index >= this.targetCount && index < selectedCount ? ' is-over' : '';
      dotsHtml += `<span class="selection-dot${filledClass}${extraClass}"></span>`;
    }
    this.ui.selectionDots.innerHTML = dotsHtml;

    // 根据阶段和差额给出明确的下一步操作。
    if (this.phase !== 'red') {
      this.ui.selectionHint.textContent = '选择已经锁定，请观察车辆通行。';
    } else if (selectedCount === 0) {
      this.ui.selectionHint.textContent = '从 1 号开始，上下两队交替点选。';
    } else if (remainingCount > 0) {
      this.ui.selectionHint.textContent = `还需 ${remainingCount} 辆，下一辆点 ${selectedCount + 1} 号。`;
    } else if (remainingCount === 0) {
      this.ui.selectionHint.textContent = '数量正好，可以等待绿灯。';
    } else {
      this.ui.selectionHint.textContent = `已超出 ${-remainingCount} 辆，可点靠前车辆缩短。`;
    }

    // 只有红灯且存在选择时允许清空。
    this.ui.clearButton.disabled = this.phase !== 'red' || selectedCount === 0;
  }

  /** 把每辆车的选中、禁用、光晕和无障碍名称同步到对应按钮。 */
  private updateVehicleStates(): void {
    // 查询当前仍然存在的全部车辆按钮。
    const buttons: NodeListOf<HTMLButtonElement> =
      this.ui.vehicleLayer.querySelectorAll<HTMLButtonElement>('.vehicle');

    buttons.forEach((button: HTMLButtonElement) => {
      // 通过 data-id 找到数据对象，避免补位后仅依赖数组下标。
      const vehicleId: number = Number(button.dataset.vehicleId);
      const vehicle: Vehicle | undefined = this.vehicles.find((item: Vehicle) => item.id === vehicleId);
      if (!vehicle) {
        return;
      }

      // 切换选中与光晕类，具体视觉效果由 CSS 实现。
      button.classList.toggle('is-selected', vehicle.selected);
      button.classList.toggle('is-short', vehicle.highlight === 'short');
      button.classList.toggle('is-extra', vehicle.highlight === 'extra');
      button.classList.toggle('is-correct', vehicle.highlight === 'correct');
      button.classList.toggle('is-leaving', vehicle.status === 'leaving');
      button.classList.toggle('is-passed', vehicle.status === 'passed');

      // 非红灯或已出发车辆不可再次选择。
      button.disabled = this.phase !== 'red' || vehicle.status !== 'queued';
      button.setAttribute('aria-pressed', String(vehicle.selected));

      // 按钮名称包含全局序号、所在车道、车型和当前选择状态。
      const selectionText: string = vehicle.selected ? '已选择' : '未选择';
      const laneText: string = vehicle.lane === 0 ? '上车道' : '下车道';
      button.setAttribute('aria-label', `第 ${vehicle.order} 辆，${laneText}，${vehicle.label}，${selectionText}`);

      // 编号徽章保留车辆的全局交替序号，帮助儿童按 1、2、3…逐辆点数。
      const orderBadge: HTMLElement | null = button.querySelector<HTMLElement>('.vehicle-order');
      if (orderBadge) {
        orderBadge.textContent = String(vehicle.order);
      }
    });
  }

  /** 按当前车辆数组重建 SVG 按钮；位置由随后的布局计算写入。 */
  private renderVehicleButtons(): void {
    // 将每辆车渲染为独立按钮，内部包含序号、SVG 和光晕层。
    const buttonsHtml: string = this.vehicles.map((vehicle: Vehicle) => {
      return `
        <button
          class="vehicle no-transition"
          type="button"
          data-vehicle-id="${vehicle.id}"
          data-lane="${vehicle.lane}"
          data-order="${vehicle.order}"
          aria-pressed="false"
          aria-label="${vehicle.label}"
        >
          <span class="vehicle-inner">
            <span class="vehicle-order">${vehicle.order}</span>
            ${vehicleSvg(vehicle)}
            <span class="vehicle-frame" aria-hidden="true"></span>
          </span>
        </button>
      `;
    }).join('');

    this.ui.vehicleLayer.innerHTML = buttonsHtml;

    // 同步车辆宽度、停止线后的起始位置和横向排列。
    this.layoutVehicles(false);
    this.updateVehicleStates();
  }

  /**
   * 根据场景实际宽度计算车辆尺寸、同车道间距和上下车道间距。
   * @returns 双车道布局共用参数。
   */
  private getLayoutMetrics(): LayoutMetrics {
    // 停止线的 offsetLeft 以道路区域为定位父节点，与车辆图层保持同一坐标系。
    const lineEndX: number = this.ui.stopLine.offsetLeft + this.ui.stopLine.offsetWidth;
    const sceneWidth: number = this.ui.scene.clientWidth;
    // 小屏使用较小的起步间距和右侧留白，让六辆车在窄屏上也能适当放大。
    const firstX: number = lineEndX + (sceneWidth < 520 ? 6 : 14);
    const rightPadding: number = sceneWidth < 720 ? 8 : 14;
    const availableWidth: number = Math.max(120, sceneWidth - firstX - rightPadding);

    // 六个框体与五个横向净距共同分配可用宽度；框宽包含左右各 5px 的外扩。
    const frameGapTotal: number = (CARS_PER_LANE - 1) * FRAME_GAP_X;
    const fittedFrameWidth: number = (availableWidth - frameGapTotal) / CARS_PER_LANE;
    const maxFrameWidth: number = MAX_CAR_WIDTH + FRAME_EXTENSION_X * 2;
    const frameWidth: number = Math.min(maxFrameWidth, fittedFrameWidth);
    const carWidth: number = Math.max(1, frameWidth - FRAME_EXTENSION_X * 2);

    // 按钮间距 = 框宽 + 10px；由于相邻框各外扩 5px，最终框间净距恰好为 10px。
    const slot: number = frameWidth + FRAME_GAP_X;
    const svgHeight: number = carWidth * VEHICLE_SVG_HEIGHT_RATIO;
    // 下框顶部位于车高 + 6px，上框底部位于车道间距 + 2px，因此这里让两者相差 20px。
    const laneStep: number = svgHeight + FRAME_GAP_Y + FRAME_TOP_EXTENSION - FRAME_BOTTOM_INSET;

    return { firstX, carWidth, slot, laneStep, sceneWidth };
  }

  /**
   * 按当前数组顺序统计每辆车在所属车道内的位置。
   * @returns 车辆唯一编号到车道内下标的映射。
   */
  private getLanePositionMap(): Map<number, number> {
    // 两个计数器分别对应上、下车道，遇到车辆时依次递增。
    const laneIndexes: [number, number] = [0, 0];
    const positions: Map<number, number> = new Map<number, number>();
    this.vehicles.forEach((vehicle: Vehicle) => {
      positions.set(vehicle.id, laneIndexes[vehicle.lane]);
      laneIndexes[vehicle.lane] += 1;
    });
    return positions;
  }

  /**
   * 重新计算所有排队车辆的位置。
   * @param animate 是否使用外层容器的位移动画；窗口缩放和首屏布局时为 false。
   */
  private layoutVehicles(animate: boolean): void {
    // 一次读取布局参数，避免逐辆车读取造成反复重排。
    const metrics: LayoutMetrics =
      this.getLayoutMetrics();

    // 将车道间距传给 CSS，使路面、停止线和反馈条同步适配双车道。
    this.ui.scene.style.setProperty('--lane-step', `${metrics.laneStep}px`);
    const lanePositions: Map<number, number> = this.getLanePositionMap();

    this.vehicles.forEach((vehicle: Vehicle) => {
      // 已出发车辆由 --travel 控制，不再覆盖其离开时的位移。
      if (vehicle.status === 'leaving' || vehicle.status === 'passed') {
        return;
      }

      // 横坐标取所属车道内的位置；lane 0 为奇数号上车队，因此向上偏移一个车道间距。
      const laneIndex: number = lanePositions.get(vehicle.id) ?? 0;
      const x: number = metrics.firstX + laneIndex * metrics.slot;
      const y: number = vehicle.lane === 0 ? -metrics.laneStep : 0;
      this.vehiclePositions.set(vehicle.id, x);

      const button: HTMLButtonElement | null = this.getVehicleButton(vehicle.id);
      if (!button) {
        return;
      }

      button.style.width = `${metrics.carWidth}px`;
      button.style.setProperty('--car-width', `${metrics.carWidth}px`);
      button.style.setProperty('--x', `${x}px`);
      button.style.setProperty('--y', `${y}px`);
      button.style.zIndex = String(10 + vehicle.lane * 10 + laneIndex);
      button.classList.toggle('no-transition', !animate);
    });
  }

  /**
   * 按车辆编号获取当前按钮。
   * @param vehicleId 车辆唯一编号。
   * @returns 找到的按钮；车辆尚未渲染时为 null。
   */
  private getVehicleButton(vehicleId: number): HTMLButtonElement | null {
    return this.ui.vehicleLayer.querySelector<HTMLButtonElement>(
      `[data-vehicle-id="${vehicleId}"]`,
    );
  }

  /**
   * 黄灯补位时，让旧车从原位置缓慢前移，新车从场景右侧驶入。
   * @param previousPositions 压缩队列前记录的车辆横坐标。
   */
  private animateQueueReflow(previousPositions: Map<number, number>): void {
    // 先把所有车辆放回补位前的位置，新车则从右侧画布外进入。
    const metrics: LayoutMetrics = this.getLayoutMetrics();
    const lanePositions: Map<number, number> = this.getLanePositionMap();

    this.vehicles.forEach((vehicle: Vehicle) => {
      const button: HTMLButtonElement | null = this.getVehicleButton(vehicle.id);
      if (!button || vehicle.status !== 'queued') {
        return;
      }
      const startX: number = previousPositions.get(vehicle.id) ?? metrics.sceneWidth + metrics.carWidth + 30;
      button.classList.add('no-transition');
      button.style.setProperty('--x', `${startX}px`);
    });

    // 强制浏览器记录起始位置，再在下一帧切换到目标位置以产生过渡。
    void this.ui.vehicleLayer.offsetWidth;
    window.requestAnimationFrame(() => {
      this.vehicles.forEach((vehicle: Vehicle) => {
        const button: HTMLButtonElement | null = this.getVehicleButton(vehicle.id);
        if (!button || !button.isConnected) {
          return;
        }
        const laneIndex: number = lanePositions.get(vehicle.id) ?? 0;
        const targetX: number = metrics.firstX + laneIndex * metrics.slot;
        button.classList.remove('no-transition');
        button.style.setProperty('--x', `${targetX}px`);
        button.style.zIndex = String(10 + vehicle.lane * 10 + laneIndex);
        this.vehiclePositions.set(vehicle.id, targetX);
      });
    });
  }

  /** 启动游戏主循环，并按当前灯色的整秒数初始化精确剩余时间。 */
  private startCountdown(): void {
    // 每次切换灯色都重新获得完整的阶段时长，同时保留正在运行的主循环编号。
    this.phaseRemainingMs = this.remainingSeconds * 1000;
    this.lastClockTimestamp = null;

    // 整个游戏只保留一个 100ms 循环；车辆出发等任务由游戏时钟统一调度。
    if (this.clockTimer === null) {
      this.clockTimer = window.setInterval(() => {
        this.tickClock();
      }, 100);
    }
  }

  /** 推进前台游戏时钟、执行到期任务，并在灯色倒计时归零后切换阶段。 */
  private tickClock(): void {
    // 后台或刚恢复的那一帧只校准时间戳，绝不把后台耗时补算进游戏。
    if (this.pagePaused || document.hidden) {
      this.lastClockTimestamp = null;
      return;
    }

    // 使用高精度时间计算真实经过的毫秒数，避免 setInterval 每秒漂移。
    const now: number = window.performance.now();
    if (this.lastClockTimestamp === null) {
      this.lastClockTimestamp = now;
      return;
    }
    const elapsedMs: number = Math.max(0, now - this.lastClockTimestamp);
    this.lastClockTimestamp = now;
    this.gameClockMs += elapsedMs;
    this.phaseRemainingMs -= elapsedMs;

    // 先执行本时刻到期的车辆出发、判定和补位任务，再处理灯色阶段切换。
    this.runDueTasks();

    // 剩余时间不足一秒时直接切换，不让 LED 在 0 停留一整拍。
    if (this.phaseRemainingMs > 0) {
      const nextSeconds: number = Math.ceil(this.phaseRemainingMs / 1000);
      if (nextSeconds !== this.remainingSeconds) {
        this.remainingSeconds = nextSeconds;
        this.updateCountdown();
      }
      return;
    }

    if (this.phase === 'red') {
      this.beginGreen();
    } else if (this.phase === 'green') {
      this.beginYellow();
    } else {
      this.startRound();
    }
  }

  /** 按游戏内时间顺序执行所有已经到期的延时任务。 */
  private runDueTasks(): void {
    // 任务按 dueAt 升序排列，执行过程中新增的零延迟任务也会在同一轮被处理。
    while (this.scheduledTasks.length > 0 && this.scheduledTasks[0].dueAt <= this.gameClockMs) {
      const task: ScheduledTask = this.scheduledTasks.shift() as ScheduledTask;
      task.callback();
    }
  }

  /**
   * 切换灯色并同步灯体、LED 外框、阶段胶囊和车辆可点击状态。
   * @param phase 新的信号灯阶段。
   */
  private setPhase(phase: LightPhase): void {
    this.phase = phase;
    this.ui.scene.dataset.phase = phase;
    this.ui.phasePill.dataset.phase = phase;
    this.ui.ledCounter.dataset.color = phase;

    // 只有当前灯色点亮，其余灯体保持灰米色。
    (Object.keys(this.ui.lights) as LightPhase[]).forEach((lightPhase: LightPhase) => {
      this.ui.lights[lightPhase].classList.toggle('is-active', lightPhase === phase);
    });

    // 更新右上角阶段名称与说明。
    if (phase === 'red') {
      this.ui.phaseLabel.textContent = '红灯选车';
      this.ui.phaseDescription.textContent = '红灯亮起，开始连续选车';
    } else if (phase === 'green') {
      this.ui.phaseLabel.textContent = '绿灯通行';
      this.ui.phaseDescription.textContent = '选择已经锁定，观察车辆通行';
      this.ui.questionCaption.textContent = '绿灯亮起，停止改选';
    } else {
      this.ui.phaseLabel.textContent = '黄灯补位';
      this.ui.phaseDescription.textContent = '黄灯亮起，后方车辆开始补位';
      this.ui.questionCaption.textContent = '下一轮请准备';
    }

    // 阶段变化会同步禁用或启用车辆按钮。
    this.updateSelectionUI();
    this.updateVehicleStates();
  }

  /** 刷新邻近信号灯的 LED 数字，并重播一次轻微跳动。 */
  private updateCountdown(): void {
    this.ui.countdownNumber.textContent = String(this.remainingSeconds);
    this.ui.countdownNumber.classList.remove('is-counting');
    void this.ui.countdownNumber.offsetWidth;
    this.ui.countdownNumber.classList.add('is-counting');
  }

  /** 进入绿灯阶段，锁定选择并按每秒一辆安排车辆出发。 */
  private beginGreen(): void {
    // 保存本轮选择数，后续即使车辆状态改变也能准确判定多少。
    this.roundSelectedCount = this.getSelectedCount();
    this.roundEvaluated = false;
    this.remainingSeconds = this.greenSeconds;
    this.setPhase('green');
    this.updateCountdown();
    this.setCoach('绿灯亮起，车辆出发', '选择已锁定，看看通过的车辆数量是否和题牌一致。');
    this.startCountdown();

    // 少于题牌时全部已选车辆出发；多于题牌时只允许题牌数量的车辆出发。
    const allowedToDepart: number = Math.min(this.roundSelectedCount, this.targetCount);
    for (let index: number = 0; index < allowedToDepart; index += 1) {
      const vehicle: Vehicle | undefined = this.vehicles[index];
      if (!vehicle) {
        continue;
      }
      // 第一辆在绿灯亮起 250ms 后启动，之后每隔 1 秒出发一辆。
      this.later(() => {
        this.departVehicle(vehicle.id);
      }, 250 + index * DEPARTURE_INTERVAL_MS);
    }

    // 在最后一辆允许出发的车完成驶出后进行数量判定。
    const evaluationDelay: number = allowedToDepart === 0
      ? 450
      : allowedToDepart * DEPARTURE_INTERVAL_MS + 180;
    this.later(() => {
      this.evaluateRound();
    }, evaluationDelay);
  }

  /**
   * 让指定车辆向左驶过停止线，并播放该车型的声音。
   * @param vehicleId 准备出发的车辆编号。
   */
  private departVehicle(vehicleId: number): void {
    // 只允许仍在排队且被选中的车辆出发。
    const vehicle: Vehicle | undefined = this.vehicles.find((item: Vehicle) => item.id === vehicleId);
    const button: HTMLButtonElement | null = this.getVehicleButton(vehicleId);
    if (!vehicle || !button || vehicle.status !== 'queued' || !vehicle.selected) {
      return;
    }

    // 读取当前按钮与车道的实际位置，计算让整车驶出左侧所需的负位移。
    const buttonRect: DOMRect = button.getBoundingClientRect();
    const layerRect: DOMRect = this.ui.vehicleLayer.getBoundingClientRect();
    const travelDistance: number = -(buttonRect.left - layerRect.left + buttonRect.width + 42);
    button.style.setProperty('--travel', `${travelDistance}px`);

    // 切换状态后由 CSS 执行位移动画，并播放对应车型音效。
    vehicle.status = 'leaving';
    button.classList.add('is-passing');
    this.updateVehicleStates();
    this.audio.playVehicle(vehicle.kind);

    // 动画结束后隐藏车辆并累计安全通行数。
    this.later(() => {
      vehicle.status = 'passed';
      this.passedVehicles += 1;
      this.updateScoreboard();
      this.updateVehicleStates();
    }, PASS_ANIMATION_MS);
  }

  /** 比较锁定选择数与题牌数，并分别播放正确、少选或多选反馈。 */
  private evaluateRound(): void {
    // 每轮只判定一次，避免重复延时任务叠加语音或成绩。
    if (this.roundEvaluated) {
      return;
    }
    this.roundEvaluated = true;

    // 使用绿灯开始时保存的数量，确保与玩家在红灯阶段的选择完全一致。
    const selectedCount: number = this.roundSelectedCount;
    const difference: number = selectedCount - this.targetCount;

    if (difference === 0) {
      // 数量正好：答对次数加一，播放积极和弦与“车辆顺利通过”童声，不添加错误光晕。
      this.correctRounds += 1;
      this.updateScoreboard();
      this.ui.scene.dataset.result = 'correct';
      this.showFeedback(
        'correct',
        `正好 ${this.targetCount} 辆`,
        '数量正确，所有选中车辆顺利通过。',
      );
      this.setCoach('数一数，真准确', '车辆数量和题牌一致，继续观察下一轮吧。');
      this.audio.playSuccess();
      this.audio.playVoice('success');
    } else if (difference < 0) {
      // 少选：已选车辆全部离开后，用黄色光晕标出还缺的连续车辆。
      const missingCount: number = -difference;
      const waitingVehicles: Vehicle[] = this.vehicles.filter(
        (vehicle: Vehicle) => vehicle.status === 'queued' && !vehicle.selected,
      );
      waitingVehicles.slice(0, missingCount).forEach((vehicle: Vehicle) => {
        vehicle.highlight = 'short';
      });

      this.ui.scene.dataset.result = 'short';
      this.updateVehicleStates();
      this.showFeedback(
        'short',
        `少选 ${missingCount} 辆`,
        `发生拥堵！黄色光晕处还需要 ${missingCount} 辆。`,
      );
      this.setCoach('车队还没有选够', '看一看黄色光晕，下一轮记得连续数到题牌数字。');
      this.audio.playVoice('congestion');
    } else {
      // 多选：题牌数量的车辆通过后，把多出来的已选车辆标为红色光晕。
      const extraCount: number = difference;
      const extraVehicles: Vehicle[] = this.vehicles.filter(
        (vehicle: Vehicle) => vehicle.selected && vehicle.status === 'queued',
      );
      extraVehicles.forEach((vehicle: Vehicle) => {
        vehicle.highlight = 'extra';
      });

      this.ui.scene.dataset.result = 'extra';
      this.updateVehicleStates();
      this.showFeedback(
        'extra',
        `多选 ${extraCount} 辆`,
        '禁止闯红灯！红色光晕里的车辆不能继续通行。',
      );
      this.setCoach('超过题牌数量了', '红色车辆是多选出的部分，下一轮点靠前车辆可缩短车队。');
      this.audio.playVoice('noRedLight');
    }

    // 光晕和反馈条在整整 2 秒后消失，符合儿童观察和纠错节奏。
    this.later(() => {
      this.clearHighlights();
      this.hideFeedback();
    }, FEEDBACK_DURATION_MS);
  }

  /** 进入黄灯：停止选择，倒计时 3 秒并安排后方车辆缓慢补位。 */
  private beginYellow(): void {
    this.remainingSeconds = YELLOW_SECONDS;
    this.setPhase('yellow');
    this.updateCountdown();
    this.setCoach('黄灯亮了，车队补位', '已通过的车辆正在离场，后方新车会慢慢开到停止线后。');
    this.startCountdown();

    // 等最后一辆车完成离场动画后再压缩数组，避免车辆突然消失或跳动。
    this.later(() => {
      this.replenishQueue();
    }, REPLENISH_DELAY_MS);
  }

  /** 清理已离场车辆、解除上一轮选择，并从右侧补充随机新车。 */
  private replenishQueue(): void {
    // 记录每辆旧车补位前的位置，供 FLIP 位移动画使用。
    const previousPositions: Map<number, number> = new Map<number, number>(this.vehiclePositions);

    // 只保留仍在停止线后排队的车辆；leaving/passed 均已完成它们的本轮动作。
    this.vehicles = this.vehicles.filter((vehicle: Vehicle) => vehicle.status === 'queued');
    this.vehicles.forEach((vehicle: Vehicle) => {
      vehicle.selected = false;
      vehicle.status = 'queued';
      // 少选/多选光晕保留到反馈计时结束，不在这里提前清除。
    });

    // 每条车道独立补充到六辆，理论上可以无限循环生成新车；
    // 黄灯补位期间保留车辆原来的全局编号，下一轮红灯开始时再统一重排为 1–12。
    this.fillVehicleLanes();

    // 重建按钮后，从旧位置平滑过渡到新位置。
    this.renderVehicleButtons();
    this.animateQueueReflow(previousPositions);
    this.updateSelectionUI();
  }

  /** 清除所有车辆光晕和题牌的结果状态。 */
  private clearHighlights(): void {
    this.vehicles.forEach((vehicle: Vehicle) => {
      vehicle.highlight = 'none';
    });
    this.ui.scene.dataset.result = 'none';
    this.updateVehicleStates();
  }

  /**
   * 显示顶部结果反馈条。
   * @param tone 反馈语义，决定颜色与图标。
   * @param title 反馈标题。
   * @param text 反馈正文。
   */
  private showFeedback(tone: FeedbackTone, title: string, text: string): void {
    this.feedbackVisible = true;
    this.ui.feedbackIcon.innerHTML = FEEDBACK_ICONS[tone];
    this.ui.feedbackTitle.textContent = title;
    this.ui.feedbackText.textContent = text;

    // 先移除旧语义类，再添加当前语义类，避免连续轮次颜色互相残留。
    this.ui.feedbackToast.classList.remove('is-correct', 'is-short', 'is-extra');
    this.ui.feedbackToast.classList.add(`is-${tone}`, 'is-visible');
  }

  /** 隐藏反馈条，并根据当前灯色恢复默认教练文案。 */
  private hideFeedback(): void {
    this.feedbackVisible = false;
    this.ui.feedbackToast.classList.remove('is-visible');

    // 如果结果提示消失时仍处于绿灯或黄灯，恢复该阶段的操作说明。
    if (this.phase === 'green') {
      this.setCoach('绿灯通行中', '观察已经出发的车辆，下一轮请重新数清题牌。');
    } else if (this.phase === 'yellow') {
      this.setCoach('黄灯补位中', '后方车辆正在缓慢靠近停止线，请准备下一轮选择。');
    }
  }

  /** 同步轮次、答对数和累计通行车辆数。 */
  private updateScoreboard(): void {
    this.ui.roundValue.textContent = String(this.round).padStart(2, '0');
    this.ui.correctValue.textContent = String(this.correctRounds);
    this.ui.passedValue.innerHTML = `${this.passedVehicles}<span class="score-unit">辆</span>`;
  }

  /**
   * 更新底部教练提示。
   * @param title 简短标题。
   * @param text 具体操作说明。
   */
  private setCoach(title: string, text: string): void {
    // 反馈条可见时，阶段切换不应立即覆盖错误分析；结果消失后会主动恢复。
    if (this.feedbackVisible && this.phase !== 'red') {
      return;
    }
    this.ui.coachTitle.textContent = title;
    this.ui.coachText.textContent = text;
  }

  /**
   * 更新声音按钮的静音样式和无障碍名称。
   * @param enabled 当前声音是否开启。
   */
  private updateSoundButton(enabled: boolean): void {
    this.ui.soundButton.classList.toggle('is-muted', !enabled);
    this.ui.soundButton.setAttribute('aria-pressed', String(enabled));
    this.ui.soundButton.setAttribute('aria-label', enabled ? '关闭声音' : '开启声音');
  }

  /**
   * 登记一个随游戏时钟暂停和恢复的延时任务。
   * @param callback 到游戏内时间后执行的函数。
   * @param delay 需要等待的游戏内毫秒数。
   */
  private later(callback: () => void, delay: number): void {
    // 到期时间基于前台累计时钟，因此后台停留多久都不会让任务提前执行。
    this.scheduledTasks.push({
      id: this.nextTaskId,
      dueAt: this.gameClockMs + Math.max(0, delay),
      callback,
    });
    this.nextTaskId += 1;
    this.scheduledTasks.sort((left: ScheduledTask, right: ScheduledTask) => left.dueAt - right.dueAt);
  }
}
