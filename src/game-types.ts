/**
 * 车辆类型联合：覆盖卡车、轿车、越野车、客车、消防车、救护车、工程车、警用车和摩托车。
 */
export type VehicleKind =
  | 'truck'
  | 'sedan'
  | 'suv'
  | 'bus'
  | 'fireTruck'
  | 'ambulance'
  | 'excavator'
  | 'police'
  | 'motorcycle';

/** 车道编号：0 为上方车队，1 为下方车队。 */
export type VehicleLane = 0 | 1;

/** 信号灯阶段：红灯选车、绿灯放行、黄灯补位。 */
export type LightPhase = 'red' | 'green' | 'yellow';

/** 车辆运行状态：排队等待、正在驶出、已经通过。 */
export type VehicleStatus = 'queued' | 'leaving' | 'passed';

/** 车辆光晕类型：无提示、少选短少位置、多选超额车辆、正确通过。 */
export type VehicleHighlight = 'none' | 'short' | 'extra' | 'correct';

/** 反馈条语义：正确、少选造成拥堵、多选闯红灯。 */
export type FeedbackTone = 'correct' | 'short' | 'extra';

/** 单辆汽车在内存中的完整状态。 */
export interface Vehicle {
  /** 自增唯一编号，用于 DOM 事件委托和动画期间定位车辆。 */
  id: number;
  /** 车辆外观类型，决定 SVG 轮廓和行驶音效。 */
  kind: VehicleKind;
  /** 车辆中文名称，用于按钮无障碍标签。 */
  label: string;
  /** 车辆所在车道；补位和窗口缩放时始终保持在同一队。 */
  lane: VehicleLane;
  /** 车身上的全局序号，按上下两队交替递增。 */
  order: number;
  /** 从该类型专用色板中随机选出的车身颜色。 */
  bodyColor: string;
  /** 是否被玩家纳入从停止线开始的连续车队。 */
  selected: boolean;
  /** 当前通行状态，避免同一辆车被重复调度。 */
  status: VehicleStatus;
  /** 当前需要展示的描边光晕类型。 */
  highlight: VehicleHighlight;
}
