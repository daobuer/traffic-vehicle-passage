import { TrafficGame } from './game';

/** 页面静态骨架：所有动态数字、车辆和反馈文字均由 TrafficGame 在内存中更新。 */
const APP_TEMPLATE: string = `
  <div class="app-shell">
    <header class="topbar">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 52 52" xmlns="http://www.w3.org/2000/svg">
            <rect x="12" y="5" width="28" height="38" rx="9" fill="#173b4f" />
            <circle cx="26" cy="15" r="4" fill="#e96f63" />
            <circle cx="26" cy="26" r="4" fill="#efbf58" />
            <circle cx="26" cy="37" r="4" fill="#7fa78b" />
          </svg>
        </span>
        <div class="brand-copy">
          <p class="brand-eyebrow">NUMBER SENSE · 交通小课堂</p>
          <h1 class="brand-title">车流小指挥</h1>
        </div>
      </div>

      <div class="top-actions">
        <div class="scoreboard" aria-label="本轮游戏成绩">
          <div class="score-item">
            <span class="score-label">轮次</span>
            <strong class="score-value" id="round-value">01</strong>
          </div>
          <span class="score-divider" aria-hidden="true"></span>
          <div class="score-item">
            <span class="score-label">答对</span>
            <strong class="score-value" id="correct-value">0</strong>
          </div>
          <span class="score-divider score-divider-wide" aria-hidden="true"></span>
          <div class="score-item score-item-wide">
            <span class="score-label">安全通行</span>
            <strong class="score-value" id="passed-value">0<span class="score-unit">辆</span></strong>
          </div>
        </div>
        <button class="icon-button" id="sound-button" type="button" aria-label="关闭声音" aria-pressed="true">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9v6h4l5 4V5L8 9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
            <path class="sound-wave" d="M16 9q3 3 0 6M18.5 6.5q5 5.5 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
        </button>
        <button class="restart-button" id="restart-button" type="button" aria-label="重新开始">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20 11a8 8 0 1 0-2.3 6.7M20 5v6h-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <span>重新开始</span>
        </button>
      </div>
    </header>

    <main class="game-board">
      <aside class="control-panel" aria-labelledby="control-title">
        <div class="section-heading">
          <span class="step-badge step-badge-blue" aria-hidden="true">01</span>
          <div>
            <h2 class="section-title" id="control-title">先数一数，再选车</h2>
            <p class="section-subtitle">两队交替编号，按顺序连续点选</p>
          </div>
        </div>

        <section class="target-card" aria-label="本轮题牌数量">
          <div class="target-card-copy">
            <span class="target-eyebrow">本次可通行</span>
            <div class="target-number-line">
              <strong class="target-number" id="target-number">?</strong>
              <span class="target-unit">辆</span>
            </div>
            <span class="target-caption">看清数字，不多也不少</span>
          </div>
          <div class="target-illustration" aria-hidden="true">
            <svg viewBox="0 0 112 104" xmlns="http://www.w3.org/2000/svg">
              <rect x="22" y="8" width="68" height="78" rx="8" fill="#fffdf7" transform="rotate(3 56 47)" />
              <rect x="17" y="5" width="68" height="78" rx="8" fill="#efbf58" stroke="#173b4f" stroke-width="3.5" transform="rotate(-3 51 44)" />
              <path d="M35 31h31M34 61h20" stroke="#173b4f" stroke-width="4" stroke-linecap="round" opacity=".35" />
              <circle cx="84" cy="82" r="15" fill="#7fa78b" stroke="#173b4f" stroke-width="3" />
              <path d="M77 82l5 5 9-11" fill="none" stroke="#fffdf7" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </div>
        </section>

        <section class="selection-card" aria-label="当前连续选择数量">
          <div class="selection-summary">
            <span class="selection-label">已连续选择</span>
            <div class="selection-count" aria-live="polite">
              <strong id="selected-number">0</strong>
              <span class="selection-slash">/</span>
              <span id="selected-target">?</span>
              <span class="selection-count-unit">辆</span>
            </div>
          </div>
          <div class="selection-dots" id="selection-dots" aria-hidden="true"></div>
          <p class="selection-hint" id="selection-hint">从 1 号开始，上下两队交替点选。</p>
          <div class="selection-actions">
            <button
              class="number-toggle-button"
              id="numbers-toggle"
              type="button"
              aria-pressed="true"
              aria-label="隐藏车辆上方数字号牌"
            >
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M7 3L5.5 17M14.5 3L13 17M4 7h12M3 13h12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
              </svg>
              <span id="numbers-toggle-text">隐藏号牌</span>
            </button>
            <button class="clear-button" id="clear-button" type="button" disabled>清空重选</button>
          </div>
        </section>

        <section class="rules-list" aria-label="信号灯规则">
          <div class="rule-row">
            <span class="rule-light rule-light-red" aria-hidden="true"></span>
            <div class="rule-copy">
              <strong>红灯选车</strong>
              <p>5 秒内完成连续选择</p>
            </div>
            <span class="rule-time">5s</span>
          </div>
          <div class="rule-row">
            <span class="rule-light rule-light-green" aria-hidden="true"></span>
            <div class="rule-copy">
              <strong>绿灯通行</strong>
              <p>题牌是几辆，绿灯就有几秒</p>
            </div>
            <span class="rule-time">数量=秒数</span>
          </div>
          <div class="rule-row">
            <span class="rule-light rule-light-yellow" aria-hidden="true"></span>
            <div class="rule-copy">
              <strong>黄灯补位</strong>
              <p>后方新车缓慢开到停止线</p>
            </div>
            <span class="rule-time">3s</span>
          </div>
        </section>

        <div class="panel-tip">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
          </svg>
          <p>点靠前的已选车辆可缩短车队；点当前末尾车辆可取消最后一辆。</p>
        </div>
      </aside>

      <section class="stage-panel" aria-labelledby="stage-title">
        <div class="stage-heading">
          <span class="step-badge step-badge-green" aria-hidden="true">02</span>
          <div class="stage-heading-copy">
            <h2 class="section-title" id="stage-title">看准数量，安全放行</h2>
            <p class="section-subtitle" id="phase-description">红灯亮起，开始连续选车</p>
          </div>
          <div class="phase-pill" id="phase-pill">
            <span class="phase-dot" aria-hidden="true"></span>
            <strong id="phase-label">红灯选车</strong>
          </div>
        </div>

        <div class="guide-banner">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z" fill="currentColor" />
          </svg>
          <p>先数一数题牌，再从 <strong>1 号</strong>开始按序号点选，上下两队交替递增。</p>
        </div>

        <div class="scene" id="scene" data-phase="red" data-result="none">
          <svg class="cloud cloud-one" viewBox="0 0 150 58" aria-hidden="true">
            <path d="M18 46q-13 0-13-11 0-10 12-11 4-15 20-15 13 0 18 11 7-6 16-2 8 3 9 11 12 0 12 10 0 7-10 7z" fill="#fffdf7" />
          </svg>
          <svg class="cloud cloud-two" viewBox="0 0 126 48" aria-hidden="true">
            <path d="M15 39q-11 0-11-9 0-8 10-9 4-12 16-12 11 0 15 9 6-5 13-2 7 2 8 9 10 0 10 8 0 6-8 6z" fill="#fffdf7" />
          </svg>
          <svg class="bird bird-one" viewBox="0 0 42 16" aria-hidden="true">
            <path d="M2 12q9-10 19 0 10-10 19 0" fill="none" stroke="#8a9b91" stroke-width="2" stroke-linecap="round" />
          </svg>
          <svg class="bird bird-two" viewBox="0 0 30 12" aria-hidden="true">
            <path d="M2 9q7-7 13 0 7-7 13 0" fill="none" stroke="#8a9b91" stroke-width="1.7" stroke-linecap="round" />
          </svg>

          <svg class="scene-hills" viewBox="0 0 1000 180" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 96Q150 32 300 88T600 82T1000 72v108H0z" fill="#dce7d8" />
            <path d="M0 132Q170 76 350 126T700 118T1000 120v60H0z" fill="#cbdcc5" />
            <g fill="#a9c2a5" opacity=".72">
              <circle cx="80" cy="112" r="22" /><rect x="76" y="112" width="8" height="28" rx="4" />
              <circle cx="902" cy="104" r="27" /><rect x="897" y="108" width="9" height="31" rx="4" />
              <circle cx="946" cy="119" r="17" /><rect x="943" y="121" width="6" height="21" rx="3" />
            </g>
          </svg>

          <div class="question-board" id="question-board">
            <span class="question-eyebrow">本次可通行</span>
            <div class="question-value">
              <strong id="question-number">?</strong>
              <span>辆</span>
            </div>
            <span class="question-caption" id="question-caption">看清数量再选择</span>
          </div>

          <div class="signal-unit" aria-hidden="true">
            <svg class="traffic-light-svg" viewBox="0 0 150 300" xmlns="http://www.w3.org/2000/svg">
              <path d="M31 72v218" stroke="#173b4f" stroke-width="7" stroke-linecap="round" />
              <path d="M15 292h34" stroke="#173b4f" stroke-width="7" stroke-linecap="round" />
              <rect x="34" y="20" width="106" height="54" rx="13" fill="#fffdf7" stroke="#173b4f" stroke-width="5" />
              <circle class="signal-lamp" data-light="red" cx="58" cy="47" r="13" fill="#d8d4c8" stroke="#173b4f" stroke-width="3" />
              <circle class="signal-lamp" data-light="yellow" cx="88" cy="47" r="13" fill="#d8d4c8" stroke="#173b4f" stroke-width="3" />
              <circle class="signal-lamp" data-light="green" cx="118" cy="47" r="13" fill="#d8d4c8" stroke="#173b4f" stroke-width="3" />
            </svg>
            <div class="led-counter" id="led-counter">
              <span class="led-number" id="countdown-number">10</span>
              <span class="led-unit">s</span>
            </div>
          </div>

          <div class="road-area" id="road-area">
            <div class="road-surface" aria-hidden="true"></div>
            <div class="road-baseline" aria-hidden="true"></div>
            <div class="stop-line" id="stop-line">
              <span class="stop-line-label">停止线</span>
            </div>
            <div class="vehicle-layer" id="vehicle-layer"></div>
          </div>

          <div class="feedback-toast" id="feedback-toast" role="status" aria-live="polite">
            <span class="feedback-icon" id="feedback-icon" aria-hidden="true"></span>
            <div class="feedback-copy">
              <strong id="feedback-title">数量正好</strong>
              <p id="feedback-text">车辆安全通过路口</p>
            </div>
          </div>

          <div class="scene-rate">
            <span class="scene-rate-dot" aria-hidden="true"></span>
            每秒通过 1 辆
          </div>
        </div>

        <div class="stage-footer">
          <span class="coach-mark" aria-hidden="true">
            <svg viewBox="0 0 28 28">
              <path d="M7 16q0-8 7-8t7 8v4l3 3H4l3-3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
              <path d="M11 24q3 2 6 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
            </svg>
          </span>
          <div class="coach-copy">
            <strong id="coach-title">观察题牌，不着急</strong>
            <p id="coach-text">按 1、2、3…的顺序点数，别漏掉另一车道。</p>
          </div>
          <span class="rate-badge">数量范围 <strong id="range-value">1–10</strong></span>
        </div>
      </section>
    </main>

    <footer class="page-footer">
      <span>九种车型随机出现 · 所有成绩仅保存在本轮页面内存中</span>
      <span class="footer-keyboard">支持键盘 Tab 选车，Enter / 空格确认</span>
    </footer>
  </div>
`;

/** 初始化页面骨架并启动游戏。 */
export function initApp(): void {
  // 找到 Vite 入口 HTML 中的挂载节点。
  const app: HTMLElement | null = document.getElementById('app');
  if (!app) {
    console.error('未找到 #app 挂载节点');
    return;
  }

  // 写入完整游戏界面，再把事件和状态绑定到这些节点。
  app.innerHTML = APP_TEMPLATE;
  new TrafficGame(app);

  // 标记首屏已经挂载，便于全局样式处理入场动画。
  document.documentElement.classList.add('is-ready');
}
