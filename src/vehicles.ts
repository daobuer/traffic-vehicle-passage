import type { Vehicle, VehicleKind, VehicleLane } from './game-types';

/** 车辆类型定义：包含类型标识、中文名称和该类型专属的随机车身色板。 */
interface VehicleTypeDefinition {
  /** 用于选择 SVG 造型和音效的类型标识。 */
  kind: VehicleKind;
  /** 展示给屏幕阅读器和车辆提示的中文名称。 */
  label: string;
  /** 同一车型可随机使用的颜色集合，不同车型拥有不同的主色倾向。 */
  colors: readonly string[];
}

/** 九种车辆的静态定义表；运行时只读，不写入任何外部存储。 */
const VEHICLE_TYPES: readonly VehicleTypeDefinition[] = [
  // 卡车使用橙棕与货物绿，突出长货厢。
  { kind: 'truck', label: '卡车', colors: ['#e7a14b', '#d98255', '#78a487', '#d7b35c'] },
  // 轿车使用珊瑚红与玫瑰色，保持圆润的三厢轮廓。
  { kind: 'sedan', label: '轿车', colors: ['#e96f63', '#df8b76', '#c96572', '#e39a83'] },
  // 越野车使用蓝色与青灰色，配合较高的车顶和行李架。
  { kind: 'suv', label: '越野车', colors: ['#4d86ad', '#6d9fb4', '#5d7fa5', '#7596a8'] },
  // 客车使用暖黄色，安排一排宽大的乘客窗。
  { kind: 'bus', label: '客车', colors: ['#efbf58', '#e5aa4f', '#e8cd70', '#dfb660'] },
  // 消防车使用消防红，并在车顶加入警灯和梯子。
  { kind: 'fireTruck', label: '消防车', colors: ['#df5b50', '#e87567', '#cf514b'] },
  // 救护车使用暖白和浅青绿，方便识别红十字。
  { kind: 'ambulance', label: '救护车', colors: ['#f4f0e4', '#e7eee8', '#f7f4eb'] },
  // 工程车使用工程黄与橙黄色，加入机械臂和履带。
  { kind: 'excavator', label: '工程车', colors: ['#e3b33f', '#dba13b', '#edc45b'] },
  // 警用车使用深蓝和警灯配色，车身加入盾牌标记。
  { kind: 'police', label: '警用车', colors: ['#3f6f9f', '#4b7fac', '#365f8d'] },
  // 摩托车使用轻盈的绿、橙和黄色，车身尺寸在 SVG 内部单独收窄。
  { kind: 'motorcycle', label: '摩托车', colors: ['#78a98b', '#e08b72', '#d7b45c', '#6f9db2'] },
];

/** 统一的深蓝墨线颜色，所有车型共用，维持手绘纸板风格。 */
const INK_COLOR = '#173b4f';

/** 统一的车窗颜色，使用低饱和浅蓝避免抢去车身颜色。 */
const WINDOW_COLOR = '#cfe4e7';

/**
 * 从只读数组中随机取一项。
 * @param items 任意非空只读数组。
 * @returns 数组中的随机元素。
 */
function randomItem<T>(items: readonly T[]): T {
  // 使用 Math.random 仅做本地外观随机，不涉及安全随机数。
  return items[Math.floor(Math.random() * items.length)];
}

/**
 * 生成车辆轮胎的 SVG 字符串。
 * @param centerX 轮心的横坐标。
 * @param centerY 轮心的纵坐标。
 * @param radius 轮胎外圆半径，不同车型可略有差异。
 * @returns 包含外胎、内圈和轴点的 SVG 图形。
 */
function wheelSvg(centerX: number, centerY: number, radius: number = 11): string {
  return `
    <g class="vehicle-wheel">
      <circle cx="${centerX}" cy="${centerY}" r="${radius}" fill="#f8f4e8" stroke="${INK_COLOR}" stroke-width="4" />
      <circle cx="${centerX}" cy="${centerY}" r="${Math.max(3, radius * 0.36)}" fill="${INK_COLOR}" />
    </g>
  `;
}

/**
 * 根据唯一编号、车道和全局序号创建一辆排队车辆。
 * @param id 新车辆的唯一编号。
 * @param lane 车辆所属的上下车道。
 * @param order 车身上展示的全局交替序号。
 * @returns 初始化完成的内存车辆对象，默认未选择、未通行、无光晕。
 */
export function createVehicle(id: number, lane: VehicleLane, order: number): Vehicle {
  // 先随机选择车型定义，再从该车型色板中随机选择车身颜色。
  const definition: VehicleTypeDefinition = randomItem(VEHICLE_TYPES);
  const bodyColor: string = randomItem(definition.colors);

  return {
    id,
    kind: definition.kind,
    label: definition.label,
    lane,
    order,
    bodyColor,
    selected: false,
    status: 'queued',
    highlight: 'none',
  };
}

/**
 * 生成一辆车的内联 SVG；所有车型统一朝左，与停止线位于车队左侧的场景一致。
 * @param vehicle 包含车型和车身颜色的车辆对象。
 * @returns 可直接插入车辆按钮内部的 SVG 字符串。
 */
export function vehicleSvg(vehicle: Vehicle): string {
  // 从车辆对象取出常用绘制参数，减少模板字符串中的重复访问。
  const body: string = vehicle.bodyColor;
  const ink: string = INK_COLOR;
  const windowFill: string = WINDOW_COLOR;
  // 这些车型的原始造型朝向右侧；统一水平翻转后，与其他车型一样朝左驶向停止线。
  const shouldFlipHorizontal: boolean =
    vehicle.kind === 'sedan' ||
    vehicle.kind === 'suv' ||
    vehicle.kind === 'excavator' ||
    vehicle.kind === 'police' ||
    vehicle.kind === 'motorcycle';
  let drawing: string = '';

  // 按车型绘制完全不同的轮廓，而不是只更换颜色。
  switch (vehicle.kind) {
    case 'truck':
      drawing = `
        <path d="M62 25h69q6 0 6 6v31H62z" fill="${body}" stroke="${ink}" stroke-width="4" />
        <path d="M14 61V41q0-9 9-9h25l15 16v13z" fill="${body}" stroke="${ink}" stroke-width="4" stroke-linejoin="round" />
        <path d="M24 39h19l10 11H24z" fill="${windowFill}" stroke="${ink}" stroke-width="3" stroke-linejoin="round" />
        <path d="M73 36h51M73 46h35" fill="none" stroke="${ink}" stroke-width="2.5" opacity=".32" stroke-linecap="round" />
        <path d="M20 61h116" stroke="${ink}" stroke-width="4" stroke-linecap="round" />
        ${wheelSvg(39, 67)}${wheelSvg(111, 67)}
      `;
      break;

    case 'sedan':
      drawing = `
        <path d="M12 59l3-14q2-8 12-9l15-14q6-6 16-6h27q10 0 16 7l13 14 15 4q9 3 8 12l-2 7H12z"
          fill="${body}" stroke="${ink}" stroke-width="4" stroke-linejoin="round" />
        <path d="M48 27h17v17H33zM72 27h12q7 0 11 5l10 12H72z"
          fill="${windowFill}" stroke="${ink}" stroke-width="3" stroke-linejoin="round" />
        <path d="M19 48h10M126 48h8" stroke="#f7d77b" stroke-width="5" stroke-linecap="round" />
        <path d="M73 51v9" stroke="${ink}" stroke-width="3" stroke-linecap="round" opacity=".55" />
        ${wheelSvg(40, 66)}${wheelSvg(111, 66)}
      `;
      break;

    case 'suv':
      drawing = `
        <path d="M15 59V40q0-8 9-9l12-13q6-6 16-6h42q10 0 16 7l12 14 13 5q6 3 6 10v11z"
          fill="${body}" stroke="${ink}" stroke-width="4" stroke-linejoin="round" />
        <path d="M43 20h20v18H31zM70 20h22q7 0 11 5l9 13H70z"
          fill="${windowFill}" stroke="${ink}" stroke-width="3" stroke-linejoin="round" />
        <path d="M38 10h58M45 6v8M88 6v8" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round" />
        <path d="M21 48h9M128 48h7" stroke="#f7d77b" stroke-width="5" stroke-linecap="round" />
        ${wheelSvg(40, 67, 12)}${wheelSvg(112, 67, 12)}
      `;
      break;

    case 'bus':
      drawing = `
        <rect x="12" y="18" width="126" height="45" rx="10" fill="${body}" stroke="${ink}" stroke-width="4" />
        <path d="M22 28h105v17H22z" fill="${windowFill}" stroke="${ink}" stroke-width="3" />
        <path d="M43 28v17M64 28v17M85 28v17M106 28v17" stroke="${ink}" stroke-width="3" />
        <path d="M22 53h105" stroke="${ink}" stroke-width="3" opacity=".45" />
        <path d="M20 58h8M124 58h8" stroke="#fff3bd" stroke-width="5" stroke-linecap="round" />
        ${wheelSvg(40, 67)}${wheelSvg(111, 67)}
      `;
      break;

    case 'fireTruck':
      drawing = `
        <path d="M13 61V39q0-8 8-8h27l15 17v13z" fill="${body}" stroke="${ink}" stroke-width="4" stroke-linejoin="round" />
        <rect x="62" y="25" width="72" height="36" rx="4" fill="${body}" stroke="${ink}" stroke-width="4" />
        <path d="M24 38h18l10 12H24z" fill="${windowFill}" stroke="${ink}" stroke-width="3" />
        <path d="M70 19h57M76 14v10M121 14v10" stroke="${ink}" stroke-width="4" stroke-linecap="round" />
        <path d="M73 36h49M73 45h49" stroke="#f8e7b0" stroke-width="4" stroke-linecap="round" />
        <rect x="29" y="25" width="15" height="6" rx="3" fill="#6fb4d1" stroke="${ink}" stroke-width="2" />
        ${wheelSvg(39, 67)}${wheelSvg(111, 67)}
      `;
      break;

    case 'ambulance':
      drawing = `
        <path d="M13 61V39q0-8 8-8h27l15 17v13z" fill="${body}" stroke="${ink}" stroke-width="4" stroke-linejoin="round" />
        <rect x="62" y="23" width="72" height="38" rx="5" fill="${body}" stroke="${ink}" stroke-width="4" />
        <path d="M24 38h18l10 12H24z" fill="${windowFill}" stroke="${ink}" stroke-width="3" />
        <path d="M94 31v20M84 41h20" stroke="#df5b50" stroke-width="6" stroke-linecap="round" />
        <path d="M68 54h60" stroke="#78a98b" stroke-width="5" stroke-linecap="round" />
        <rect x="29" y="25" width="15" height="6" rx="3" fill="#df5b50" stroke="${ink}" stroke-width="2" />
        ${wheelSvg(39, 67)}${wheelSvg(111, 67)}
      `;
      break;

    case 'excavator':
      drawing = `
        <path d="M55 43l25-25 27 12" fill="none" stroke="${ink}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M55 43l25-25 27 12" fill="none" stroke="${body}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M105 29l19-8-5 18-12 4z" fill="${body}" stroke="${ink}" stroke-width="4" stroke-linejoin="round" />
        <path d="M30 43h65q8 0 8 8v10H25V51q0-8 5-8z" fill="${body}" stroke="${ink}" stroke-width="4" />
        <path d="M39 31h25v15H39z" fill="${body}" stroke="${ink}" stroke-width="4" />
        <path d="M44 35h14v9H44z" fill="${windowFill}" stroke="${ink}" stroke-width="2.5" />
        <rect x="20" y="57" width="91" height="20" rx="10" fill="#425b64" stroke="${ink}" stroke-width="4" />
        <circle cx="38" cy="67" r="5" fill="#f4f0e4" /><circle cx="65" cy="67" r="5" fill="#f4f0e4" /><circle cx="92" cy="67" r="5" fill="#f4f0e4" />
      `;
      break;

    case 'police':
      drawing = `
        <path d="M12 59l3-14q2-8 12-9l15-14q6-6 16-6h27q10 0 16 7l13 14 15 4q9 3 8 12l-2 7H12z"
          fill="${body}" stroke="${ink}" stroke-width="4" stroke-linejoin="round" />
        <path d="M48 27h17v17H33zM72 27h12q7 0 11 5l10 12H72z"
          fill="${windowFill}" stroke="${ink}" stroke-width="3" stroke-linejoin="round" />
        <path d="M20 51h113" stroke="#f4f0e4" stroke-width="6" />
        <path d="M68 46l8 4v8q0 6-8 9-8-3-8-9v-8z" fill="#efbf58" stroke="${ink}" stroke-width="2.5" />
        <path d="M58 13h20" stroke="${ink}" stroke-width="4" stroke-linecap="round" />
        <rect x="61" y="8" width="7" height="6" rx="2" fill="#e96f63" /><rect x="69" y="8" width="7" height="6" rx="2" fill="#6fb4d1" />
        ${wheelSvg(40, 66)}${wheelSvg(111, 66)}
      `;
      break;

    case 'motorcycle':
      drawing = `
        <path d="M35 61l22-25h28l20 25M52 43h35M78 36l10-15h15" fill="none" stroke="${ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M46 38q17-10 34 0l-5 12H52z" fill="${body}" stroke="${ink}" stroke-width="4" stroke-linejoin="round" />
        <path d="M61 29h24" stroke="${ink}" stroke-width="6" stroke-linecap="round" />
        <circle cx="34" cy="66" r="14" fill="none" stroke="${ink}" stroke-width="5" />
        <circle cx="111" cy="66" r="14" fill="none" stroke="${ink}" stroke-width="5" />
        <circle cx="34" cy="66" r="4" fill="${ink}" /><circle cx="111" cy="66" r="4" fill="${ink}" />
        <path d="M91 24h12" stroke="#f7d77b" stroke-width="5" stroke-linecap="round" />
      `;
      break;

    default:
      // 理论上不会进入此分支；保留普通轿车轮廓作为类型穷尽时的安全兜底。
      drawing = `
        <rect x="18" y="30" width="112" height="31" rx="10" fill="${body}" stroke="${ink}" stroke-width="4" />
        ${wheelSvg(40, 66)}${wheelSvg(111, 66)}
      `;
  }

  // 统一的画布与无无障碍声明：按钮本身已经提供中文名称，SVG 不需要重复朗读。
  return `
    <svg class="vehicle-svg" viewBox="0 0 150 84" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      ${shouldFlipHorizontal ? `<g transform="translate(150 0) scale(-1 1)">${drawing}</g>` : drawing}
    </svg>
  `;
}
