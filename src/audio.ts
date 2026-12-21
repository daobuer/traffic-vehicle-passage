import type { VehicleKind } from './game-types';

/** 三段预生成男童声提示的标识。 */
type VoiceName = 'congestion' | 'noRedLight' | 'success';

/** 车辆音效参数：不同车型通过频率、脉冲数和时长形成可区分的行驶声音。 */
interface EngineProfile {
  /** 起始发动机频率，单位赫兹。 */
  frequency: number;
  /** 结束频率；需要加速感时与起始频率不同。 */
  endFrequency: number;
  /** 振荡器波形，方波和锯齿波更接近机械声。 */
  wave: OscillatorType;
  /** 单次脉冲持续秒数。 */
  duration: number;
  /** 一辆车驶过时播放的脉冲次数。 */
  pulses: number;
  /** 相邻脉冲的起始间隔秒数。 */
  interval: number;
  /** 主音量，保持较低以免覆盖语音。 */
  volume: number;
}

/** 九种车型各自对应的合成音效配置。 */
const ENGINE_PROFILES: Record<VehicleKind, EngineProfile> = {
  // 卡车：低频、较慢的三次轰鸣。
  truck: { frequency: 82, endFrequency: 68, wave: 'sawtooth', duration: 0.32, pulses: 3, interval: 0.27, volume: 0.026 },
  // 轿车：轻快的中频两次引擎声。
  sedan: { frequency: 190, endFrequency: 230, wave: 'triangle', duration: 0.2, pulses: 2, interval: 0.22, volume: 0.035 },
  // 越野车：比轿车更厚重的中频脉冲。
  suv: { frequency: 145, endFrequency: 165, wave: 'triangle', duration: 0.26, pulses: 2, interval: 0.25, volume: 0.034 },
  // 客车：较低且平稳的三次脉冲。
  bus: { frequency: 118, endFrequency: 108, wave: 'sawtooth', duration: 0.28, pulses: 3, interval: 0.24, volume: 0.025 },
  // 消防车：具体播放时切换为双音警笛。
  fireTruck: { frequency: 660, endFrequency: 880, wave: 'sine', duration: 0.65, pulses: 1, interval: 0.2, volume: 0.035 },
  // 救护车：具体播放时切换为更高的双音警笛。
  ambulance: { frequency: 760, endFrequency: 980, wave: 'sine', duration: 0.65, pulses: 1, interval: 0.2, volume: 0.032 },
  // 工程车：低缓机械脉冲中加入短促金属感。
  excavator: { frequency: 105, endFrequency: 92, wave: 'square', duration: 0.18, pulses: 4, interval: 0.2, volume: 0.018 },
  // 警用车：具体播放时切换为快速双音警笛。
  police: { frequency: 720, endFrequency: 940, wave: 'sine', duration: 0.6, pulses: 1, interval: 0.18, volume: 0.032 },
  // 摩托车：频率快速上扬又回落，表现轻巧加速。
  motorcycle: { frequency: 300, endFrequency: 470, wave: 'sawtooth', duration: 0.3, pulses: 2, interval: 0.25, volume: 0.022 },
};

/** 语音名称与静态文件、后备朗读文本之间的对应表。 */
const VOICE_DEFINITIONS: Record<VoiceName, { src: string; text: string }> = {
  // 少选车辆时播放“发生拥堵”。
  congestion: { src: 'audio/congestion.mp3', text: '发生拥堵' },
  // 多选车辆时播放“禁止闯红灯”。
  noRedLight: { src: 'audio/no-red-light.mp3', text: '禁止闯红灯' },
  // 数量正确、没有异常时播放“车辆顺利通过”。
  success: { src: 'audio/success.mp3', text: '车辆顺利通过' },
};

/** 兼容 Safari 12 中 webkitAudioContext 构造函数的窗口类型补充。 */
interface WebkitAudioWindow extends Window {
  /** 旧版 Safari 使用的音频上下文构造函数。 */
  webkitAudioContext?: typeof AudioContext;
}

/**
 * 游戏音频管理器：负责用户手势解锁、车型音效、成功和弦及预生成儿童语音。
 * 所有声音均在浏览器本地合成或读取 public/audio 中的静态文件，不需要音频服务端。
 */
export class TrafficAudio {
  /** Web Audio 上下文；首次用户操作前保持为空，避免浏览器自动播放限制。 */
  private context: AudioContext | null = null;

  /** 全局声音开关，仅保存在当前页面内存中。 */
  private enabled: boolean = true;

  /** 三个语音播放器实例，首次解锁时创建并复用。 */
  private readonly voicePlayers: Partial<Record<VoiceName, HTMLAudioElement>> = {};

  /** 因页面进入后台而被主动暂停的语音，恢复前台时只继续播放这些语音。 */
  private visibilityPausedVoices: VoiceName[] = [];

  /**
   * 在点击等用户手势中创建并恢复音频上下文，同时预解锁语音元素。
   */
  public unlock(): void {
    // 静音状态下不创建任何声音资源。
    if (!this.enabled) {
      return;
    }

    // 同时兼容标准 AudioContext 和旧版 Safari 的 webkitAudioContext。
    const audioWindow: WebkitAudioWindow = window as WebkitAudioWindow;
    const AudioContextConstructor: typeof AudioContext | undefined =
      typeof AudioContext !== 'undefined' ? AudioContext : audioWindow.webkitAudioContext;

    // 浏览器支持 Web Audio 且上下文尚未创建时进行实例化。
    if (!this.context && AudioContextConstructor) {
      try {
        this.context = new AudioContextConstructor();
      } catch {
        // 某些隐私模式可能禁止创建音频上下文；游戏视觉功能仍可继续运行。
        this.context = null;
      }
    }

    // 如果上下文被浏览器挂起，则尝试恢复；失败时不影响游戏状态。
    if (this.context && this.context.state === 'suspended') {
      this.context.resume().catch(() => undefined);
    }

    // 创建并解锁三个 HTMLAudioElement，提高后续定时语音播放的兼容性。
    this.ensureVoicePlayers();
  }

  /**
   * 切换声音开关。
   * @returns 切换后的开启状态，供按钮更新图标和无障碍文案。
   */
  public toggle(): boolean {
    this.enabled = !this.enabled;

    // 关闭声音时立即停止正在播放的语音和系统朗读。
    if (!this.enabled) {
      Object.keys(this.voicePlayers).forEach((key: string) => {
        const player: HTMLAudioElement | undefined = this.voicePlayers[key as VoiceName];
        if (player) {
          player.pause();
          player.currentTime = 0;
        }
      });
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } else {
      // 重新开启时仍需在用户点击手势中完成解锁。
      this.unlock();
    }

    return this.enabled;
  }

  /** 页面进入后台时挂起合成音效并暂停正在播放的语音。 */
  public pauseAll(): void {
    // 记录真正处于播放状态的语音，避免恢复时从头播放未使用的播放器。
    this.visibilityPausedVoices = [];
    Object.keys(this.voicePlayers).forEach((key: string) => {
      const voiceName: VoiceName = key as VoiceName;
      const player: HTMLAudioElement | undefined = this.voicePlayers[voiceName];
      if (player && !player.paused && !player.ended) {
        player.pause();
        this.visibilityPausedVoices.push(voiceName);
      }
    });

    // 挂起 Web Audio 上下文，防止浏览器在后台继续播放引擎长音。
    if (this.context && this.context.state === 'running') {
      this.context.suspend().catch(() => undefined);
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.pause();
    }
  }

  /** 页面回到前台时恢复音频上下文，并继续后台前未播完的语音。 */
  public resumeAll(): void {
    if (!this.enabled) {
      return;
    }

    if (this.context && this.context.state === 'suspended') {
      this.context.resume().catch(() => undefined);
    }

    // 仅恢复由 visibilitychange 暂停的语音，播放失败时静默降级，不影响游戏。
    this.visibilityPausedVoices.forEach((voiceName: VoiceName) => {
      const player: HTMLAudioElement | undefined = this.voicePlayers[voiceName];
      if (player) {
        player.play().catch(() => undefined);
      }
    });
    this.visibilityPausedVoices = [];

    if ('speechSynthesis' in window) {
      window.speechSynthesis.resume();
    }
  }

  /** 播放一次短促的选车确认声。 */
  public playClick(): void {
    // 未开启声音或音频上下文不可用时直接跳过。
    if (!this.enabled || !this.context) {
      return;
    }

    // 使用 560Hz 三角波模拟轻快的木质按钮声。
    this.playTone(560, 720, 0.07, 'triangle', 0.025, 0);
  }

  /**
   * 按车型播放对应行驶音效。
   * @param kind 当前通过车辆的类型。
   */
  public playVehicle(kind: VehicleKind): void {
    // 每次车辆启动前尝试恢复上下文，兼容中途被系统挂起的情况。
    this.unlock();
    if (!this.enabled || !this.context) {
      return;
    }

    // 消防车、救护车和警用车使用 alternating 双音警笛。
    if (kind === 'fireTruck' || kind === 'ambulance' || kind === 'police') {
      this.playSiren(kind);
      return;
    }

    // 普通车辆读取对应配置，并按脉冲数量依次合成发动机声。
    const profile: EngineProfile = ENGINE_PROFILES[kind];
    for (let pulseIndex: number = 0; pulseIndex < profile.pulses; pulseIndex += 1) {
      const delay: number = pulseIndex * profile.interval;
      this.playTone(
        profile.frequency,
        profile.endFrequency,
        profile.duration,
        profile.wave,
        profile.volume,
        delay,
      );
    }
  }

  /** 播放数量完全正确时的三音上行和弦。 */
  public playSuccess(): void {
    // 音频不可用时静默降级，不阻断通行流程。
    if (!this.enabled || !this.context) {
      return;
    }

    // 三个音符依次出现，形成简短的积极反馈。
    this.playTone(523.25, 523.25, 0.18, 'sine', 0.03, 0);
    this.playTone(659.25, 659.25, 0.18, 'sine', 0.03, 0.13);
    this.playTone(783.99, 783.99, 0.28, 'sine', 0.032, 0.26);
  }

  /**
   * 播放预生成的男童声提示；若浏览器拒绝音频播放，则使用系统中文语音作为失败兜底。
   * @param voiceName 提示名称。
   */
  public playVoice(voiceName: VoiceName): void {
    // 静音时不播报。
    if (!this.enabled) {
      return;
    }

    // 确保播放器已经在用户手势中创建。
    this.ensureVoicePlayers();
    const player: HTMLAudioElement | undefined = this.voicePlayers[voiceName];
    if (!player) {
      return;
    }

    try {
      // 每次重播前回到开头，保证连续两轮提示也能完整播放。
      player.currentTime = 0;
    } catch {
      // 媒体尚未加载完成时重置时间可能抛错，忽略并继续播放。
    }

    // 播放静态 MP3；只有真实播放失败时才进入系统语音兜底。
    const playResult: Promise<void> = player.play();
    if (playResult && typeof playResult.catch === 'function') {
      playResult.catch(() => {
        this.speakFallback(VOICE_DEFINITIONS[voiceName].text);
      });
    }
  }

  /** 创建并静音播放三个语音文件，以解除移动浏览器对后续播放的限制。 */
  private ensureVoicePlayers(): void {
    // 基于 Vite 的 BASE_URL 生成静态资源地址，兼容部署在子目录的情况。
    const baseUrl: string = import.meta.env.BASE_URL;

    (Object.keys(VOICE_DEFINITIONS) as VoiceName[]).forEach((name: VoiceName) => {
      // 已创建的播放器直接复用。
      if (this.voicePlayers[name]) {
        return;
      }

      // 创建预加载播放器，并设置中文语音对应的 MP3 地址。
      const player: HTMLAudioElement = new Audio(`${baseUrl}${VOICE_DEFINITIONS[name].src}`);
      player.preload = 'auto';
      player.volume = 0.92;
      this.voicePlayers[name] = player;

      // 首次解锁时静音播放后立即暂停，不向用户发出额外声音。
      player.muted = true;
      const unlockResult: Promise<void> = player.play();
      if (unlockResult && typeof unlockResult.then === 'function') {
        unlockResult
          .then(() => {
            player.pause();
            player.currentTime = 0;
            player.muted = false;
          })
          .catch(() => {
            // 解锁失败时恢复非静音，后续真正播放仍会再次尝试。
            player.muted = false;
          });
      } else {
        player.muted = false;
      }
    });
  }

  /**
   * 合成一个带淡入淡出的单音。
   * @param startFrequency 起始频率。
   * @param endFrequency 结束频率。
   * @param duration 持续时间。
   * @param wave 振荡器波形。
   * @param volume 峰值音量。
   * @param delay 相对当前时间的延迟秒数。
   */
  private playTone(
    startFrequency: number,
    endFrequency: number,
    duration: number,
    wave: OscillatorType,
    volume: number,
    delay: number,
  ): void {
    // 没有可用上下文时不创建节点。
    if (!this.context) {
      return;
    }

    // 计算精确的调度起点和终点。
    const startTime: number = this.context.currentTime + delay;
    const endTime: number = startTime + duration;
    const oscillator: OscillatorNode = this.context.createOscillator();
    const gain: GainNode = this.context.createGain();

    // 设置音色和频率变化。
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(Math.max(20, startFrequency), startTime);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), endTime);

    // 用极短淡入和指数淡出避免爆音。
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    // 连接到扬声器并在结束后自动停止、释放节点。
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start(startTime);
    oscillator.stop(endTime + 0.02);
  }

  /**
   * 为紧急车辆播放双音交替警笛。
   * @param kind 紧急车辆类型，用于选择略不同的频率。
   */
  private playSiren(kind: VehicleKind): void {
    // 上下文缺失时直接返回。
    if (!this.context) {
      return;
    }

    // 不同紧急车辆使用不同的高低音组合。
    const high: number = kind === 'ambulance' ? 920 : kind === 'police' ? 840 : 760;
    const low: number = kind === 'ambulance' ? 700 : 620;
    const startTime: number = this.context.currentTime;
    const oscillator: OscillatorNode = this.context.createOscillator();
    const gain: GainNode = this.context.createGain();

    // 在四个半秒区段交替写入两个频率。
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(low, startTime);
    oscillator.frequency.setValueAtTime(high, startTime + 0.18);
    oscillator.frequency.setValueAtTime(low, startTime + 0.36);
    oscillator.frequency.setValueAtTime(high, startTime + 0.54);

    // 保持柔和音量并在结尾淡出。
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(0.032, startTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.72);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start(startTime);
    oscillator.stop(startTime + 0.75);
  }

  /**
   * 浏览器无法播放 MP3 时的系统语音兜底。
   * @param text 需要朗读的中文提示。
   */
  private speakFallback(text: string): void {
    // 仅在浏览器支持语音合成时执行。
    if (!('speechSynthesis' in window)) {
      return;
    }

    // 取消上一条尚未结束的提示，避免声音叠加。
    window.speechSynthesis.cancel();
    const utterance: SpeechSynthesisUtterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    utterance.rate = 0.9;
    // 提高音调以接近男童声；无法保证所有系统都提供儿童音色。
    utterance.pitch = 1.45;
    utterance.volume = 1;
    window.speechSynthesis.speak(utterance);
  }
}
