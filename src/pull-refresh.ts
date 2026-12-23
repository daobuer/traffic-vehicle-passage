// 引入底部上拉刷新提示条的独立样式，避免影响游戏界面。
import './pull-refresh.css';

// 触发刷新所需的最小上拉距离，单位为 CSS 像素。
const REFRESH_DISTANCE = 72;
// 达到该距离后提前切换提示状态，让用户知道继续上拉即可刷新。
const READY_DISTANCE = 48;
// 与页面底部允许的误差，兼容 iOS 工具栏和小数滚动位置。
const BOTTOM_TOLERANCE = 4;
// 页面高度超过视口多少像素后才启用手势，防止不可滚动页面误触刷新。
const SCROLLABLE_TOLERANCE = 8;

/**
 * 判断页面本身是否可以纵向滚动。
 * @returns 页面内容明显高于当前视口时返回 true。
 */
function canPageScroll(): boolean {
  // 读取文档总高度，同时兼容 body 与 documentElement 的不同滚动实现。
  const documentHeight = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
  // 视口高度使用 window.innerHeight，可包含 iOS 可视区域的实时尺寸。
  return documentHeight - window.innerHeight > SCROLLABLE_TOLERANCE;
}

/**
 * 判断页面是否已经滚动到最底部。
 * @returns 距底部不超过容差时返回 true。
 */
function isAtPageBottom(): boolean {
  // pageYOffset 在旧版 iOS Safari 中具有较好的兼容性。
  const scrollTop = window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop;
  // 计算当前视口下沿到文档底部的剩余距离。
  const remaining = document.documentElement.scrollHeight - scrollTop - window.innerHeight;
  // 剩余距离处于容差范围内即视为到达底部。
  return remaining <= BOTTOM_TOLERANCE;
}

/**
 * 初始化底部上拉刷新手势与轻量提示。
 * 仅监听 document 上的触摸事件，不介入车辆按钮和游戏时钟。
 */
export function initBottomPullRefresh(): void {
  // 创建固定在页面底部的状态提示条。
  const indicator = document.createElement('div');
  // 使用独立类名，所有外观均定义在 pull-refresh.css 中。
  indicator.className = 'bottom-refresh';
  // 将提示暴露给辅助技术，但不抢占触摸事件。
  indicator.setAttribute('role', 'status');
  indicator.setAttribute('aria-live', 'polite');
  // 设置初始文案，后续仅在状态变化时更新。
  indicator.textContent = '继续上拉刷新';
  // 把提示条挂载到 body，避免被游戏卡片的 overflow 裁切。
  document.body.appendChild(indicator);

  // 记录当前触摸是否仍处于按下状态。
  let touching = false;
  // 记录到达底部后本次上拉的起点；null 表示尚未建立底部锚点。
  let anchorY: number | null = null;
  // 记录上一次 touchmove 的纵坐标，用于判断手指运动方向。
  let lastY = 0;
  // 记录当前已经计算出的上拉距离。
  let pullDistance = 0;
  // 防止达到阈值后 location.reload 尚未完成时重复触发。
  let reloadTriggered = false;
  // 缓存“已经就绪”状态，避免每次 touchmove 都重复写入文案。
  let isReady = false;

  /**
   * 更新提示条的可见性、就绪状态和文案。
   * @param visible 是否显示提示条。
   * @param ready 是否已接近刷新阈值。
   */
  function updateIndicator(visible: boolean, ready: boolean): void {
    // 有上拉距离且未触发刷新时显示提示条。
    indicator.classList.toggle('is-visible', visible && !reloadTriggered);
    // 达到就绪距离时使用深色背景强化提示。
    indicator.classList.toggle('is-ready', ready && visible);
    // 仅在就绪状态发生变化时修改文案，减少 DOM 写入。
    if (ready !== isReady) {
      indicator.textContent = ready ? '继续上拉即可刷新' : '继续上拉刷新';
      isReady = ready;
    }
  }

  /**
   * 清除本次手势的距离和视觉状态。
   */
  function resetGesture(): void {
    // 复位底部锚点，下次到底部时重新计算。
    anchorY = null;
    // 上拉距离归零。
    pullDistance = 0;
    // 就绪状态归零。
    isReady = false;
    // 已触发刷新时保留“正在刷新”提示，不执行隐藏。
    if (!reloadTriggered) {
      updateIndicator(false, false);
      indicator.textContent = '继续上拉刷新';
    }
  }

  /**
   * 处理手指按下，仅初始化触摸轨迹。
   * @param event 原生触摸开始事件。
   */
  function handleTouchStart(event: TouchEvent): void {
    // 已触发刷新后忽略新的触摸。
    if (reloadTriggered) {
      return;
    }
    // 标记当前有有效触摸。
    touching = true;
    // 新触摸需要重新建立底部锚点。
    anchorY = null;
    // 重置本次上拉距离。
    pullDistance = 0;
    // 读取第一根触摸点作为初始位置。
    const touch = event.touches[0];
    // 触摸点存在时记录纵坐标，异常空列表则结束本次手势。
    if (touch) {
      lastY = touch.clientY;
    } else {
      touching = false;
    }
  }

  /**
   * 处理底部继续上拉，达到阈值后直接刷新页面。
   * @param event 原生触摸移动事件，需要可取消以阻止 iOS 橡皮筋滚动。
   */
  function handleTouchMove(event: TouchEvent): void {
    // 没有触摸、已经刷新或页面不可滚动时不干预任何默认行为。
    if (!touching || reloadTriggered || !canPageScroll()) {
      return;
    }
    // 读取当前触摸点。
    const touch = event.touches[0];
    // 触摸点丢失时忽略本次移动。
    if (!touch) {
      return;
    }
    // 获取当前手指纵坐标；上拉时该值逐步减小。
    const currentY = touch.clientY;

    // 尚未到达页面底部时不拦截滚动，并清空可能存在的旧锚点。
    if (!isAtPageBottom()) {
      anchorY = null;
      pullDistance = 0;
      updateIndicator(false, false);
      lastY = currentY;
      return;
    }

    // 第一次在底部检测到移动时，以上一次位置作为上拉起点。
    if (anchorY === null) {
      anchorY = lastY;
    }

    // 手指向下回拉时重新设置锚点，使提示和距离可以随回退减少。
    if (currentY > lastY) {
      anchorY = currentY;
    }

    // 锚点与当前位置之差就是向上拉出的距离，最小为 0。
    pullDistance = Math.max(0, anchorY - currentY);
    // 更新上一次位置，供下一次方向判断使用。
    lastY = currentY;

    // 只有确实产生上拉距离时才阻止浏览器默认橡皮筋效果。
    if (pullDistance > 0) {
      event.preventDefault();
    }

    // 根据距离更新提示，超过 6px 后再显示，避免轻微触碰频繁闪现。
    const visible = pullDistance > 6;
    // 超过就绪距离后切换为强调状态。
    const ready = pullDistance >= READY_DISTANCE;
    updateIndicator(visible, ready);

    // 达到刷新阈值后只触发一次页面重载。
    if (pullDistance >= REFRESH_DISTANCE) {
      reloadTriggered = true;
      indicator.classList.remove('is-ready');
      indicator.classList.add('is-refreshing');
      indicator.textContent = '正在刷新…';
      // 在触摸事件中直接调用，符合浏览器对用户手势触发刷新的限制。
      location.reload();
    }
  }

  /**
   * 处理手指离开或触摸取消，恢复下一次可刷新状态。
   */
  function handleTouchEnd(): void {
    // 结束当前触摸标记。
    touching = false;
    // 未达到刷新阈值时隐藏提示并清理距离。
    resetGesture();
  }

  // 使用被动监听记录起点，不阻止页面正常滚动。
  document.addEventListener('touchstart', handleTouchStart, { passive: true });
  // touchmove 需要 preventDefault，因此必须显式设置 passive: false。
  document.addEventListener('touchmove', handleTouchMove, { passive: false });
  // 手指离开后清理本次手势。
  document.addEventListener('touchend', handleTouchEnd, { passive: true });
  // 系统中断触摸时执行同样的清理。
  document.addEventListener('touchcancel', handleTouchEnd, { passive: true });
}
