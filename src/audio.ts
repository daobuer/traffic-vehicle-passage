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

  /** 唯一的语音播放器；iOS 12 对多个 audio 实例的手势激活更严格，复用一个实例更可靠。 */
  private voicePlayer: HTMLAudioElement | null = null;

  /** 当前已设置到共享播放器的语音名称，避免重复赋值和中断加载。 */
  private loadedVoice: VoiceName | null = null;

  /** 因页面进入后台而被主动暂停的语音，恢复前台时重新加载并播放。 */
  private visibilityPausedVoice: VoiceName | null = null;

  /** 是否正在执行首次静音解锁，防止 touchstart 与 click 重复调用 play()。 */
  private voicePriming: boolean = false;

  /** 共享播放器是否已在用户手势中成功完成一次播放。 */
  private voicePrimed: boolean = false;

  /** 解锁尚未完成时收到的语音请求，解锁成功后只补播最后一条，避免语音叠加。 */
  private queuedVoice: VoiceName | null = null;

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

    // 创建并解锁唯一的 HTMLAudioElement，后续三种提示共用同一次手势授权。
    this.primeVoicePlayer();
  }

  /**
   * 切换声音开关。
   * @returns 切换后的开启状态，供按钮更新图标和无障碍文案。
   */
  public toggle(): boolean {
    this.enabled = !this.enabled;

    // 关闭声音时立即停止共享语音播放器和系统朗读。
    if (!this.enabled) {
      if (this.voicePlayer) {
        this.voicePlayer.pause();
        this.voicePlayer.currentTime = 0;
      }
      this.queuedVoice = null;
      this.visibilityPausedVoice = null;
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
    // 只记录共享播放器当前的语音，避免恢复时误播未使用的音频。
    this.visibilityPausedVoice = null;
    if (this.voicePlayer && this.loadedVoice && !this.voicePlayer.paused && !this.voicePlayer.ended) {
      this.voicePlayer.pause();
      this.visibilityPausedVoice = this.loadedVoice;
    }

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

    // iOS 12 后台恢复后直接 play() 可能无声，重新 load 并等待可播放后再继续提示。
    const resumeVoice: VoiceName | null = this.visibilityPausedVoice;
    this.visibilityPausedVoice = null;
    if (resumeVoice) {
      this.reloadAndPlayVoice(resumeVoice);
    }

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
    // 静音时不播报；若提示音即将开始时页面已隐藏，则留给恢复前台后处理。
    if (!this.enabled) {
      return;
    }
    if (document.hidden) {
      this.visibilityPausedVoice = voiceName;
      return;
    }

    // 首次静音解锁尚未完成时先记住最后一条提示，避免抢跑导致静音或加载中断。
    if (this.voicePriming) {
      this.queuedVoice = voiceName;
      return;
    }

    const player: HTMLAudioElement | null = this.ensureVoicePlayer();
    if (!player) {
      return;
    }

    // 切换提示音时先加载新音源，等 canplaythrough 后再播放，避免 load 与 play 竞争。
    if (this.loadedVoice !== voiceName) {
      this.prepareAndPlayVoice(voiceName);
      return;
    }

    try {
      // 同一音源重播前回到开头，保证连续两轮提示也能完整播放。
      player.currentTime = 0;
    } catch {
      // 媒体尚未加载完成时重置时间可能抛错，交给后续加载流程处理。
    }
    this.tryPlayVoice(voiceName, true);
  }

  /**
   * 取得指定语音的完整静态地址。
   * @param voiceName 提示名称。
   * @returns 包含 Vite BASE_URL 的音频地址。
   */
  private getVoiceUrl(voiceName: VoiceName): string {
    // BASE_URL 默认为 './'，可兼容当前域名和子目录部署。
    return `${import.meta.env.BASE_URL}${VOICE_DEFINITIONS[voiceName].src}`;
  }

  /** 创建唯一的语音元素；不同提示通过修改 src 复用同一个 iOS 播放授权。 */
  private ensureVoicePlayer(): HTMLAudioElement | null {
    // 已创建时直接返回，保证整个页面只有一个语音实例。
    if (this.voicePlayer) {
      return this.voicePlayer;
    }

    try {
      const player: HTMLAudioElement = document.createElement('audio');
      player.preload = 'auto';
      player.volume = 0.92;
      player.setAttribute('playsinline', '');
      this.voicePlayer = player;
      this.loadedVoice = null;
      return player;
    } catch {
      // 极端隐私模式下可能无法创建媒体元素；调用方会使用系统语音兜底。
      return null;
    }
  }

  /** 在首次用户手势中静音播放共享元素，成功后立即暂停并保留播放授权。 */
  private primeVoicePlayer(): void {
    // 已成功、正在解锁或关闭声音时不重复调用 play()。
    if (this.voicePrimed || this.voicePriming || !this.enabled) {
      return;
    }

    const player: HTMLAudioElement | null = this.ensureVoicePlayer();
    if (!player) {
      return;
    }

    // 首次先加载“发生拥堵”，后续可在同一元素上切换为另外两个文件。
    if (!this.loadedVoice) {
      this.loadedVoice = 'congestion';
      player.src = this.getVoiceUrl('congestion');
    }

    this.voicePriming = true;
    player.muted = true;
    let settled: boolean = false;
    // 某些旧浏览器可能既不触发 playing，也不明确拒绝 Promise，用超时解除等待状态。
    let primeTimeoutId: number = 0;

    // 无论 play() 返回 Promise 还是旧版 Safari 的 undefined，都在真正开始播放后结束解锁。
    const finishPriming = (): void => {
      if (settled) {
        return;
      }
      settled = true;
      window.clearTimeout(primeTimeoutId);
      player.removeEventListener('playing', finishPriming);
      player.pause();
      try {
        player.currentTime = 0;
      } catch {
        // 重置到开头失败不影响本次播放授权，下一次 play 仍会正常加载。
      }
      player.muted = false;
      this.voicePriming = false;
      this.voicePrimed = true;

      // 如果解锁期间已有反馈到达，则补播最后一条语音。
      const queued: VoiceName | null = this.queuedVoice;
      this.queuedVoice = null;
      if (queued) {
        this.playVoice(queued);
      }
    };

    // 播放失败时恢复状态，下一次 touchstart/click 仍可重新尝试激活。
    const failPriming = (): void => {
      if (settled) {
        return;
      }
      settled = true;
      window.clearTimeout(primeTimeoutId);
      player.removeEventListener('playing', finishPriming);
      // 超时或拒绝后主动暂停，避免延迟启动的静音音源在稍后突然出声。
      player.pause();
      player.muted = false;
      this.voicePriming = false;
      this.voicePrimed = false;
      const queued: VoiceName | null = this.queuedVoice;
      this.queuedVoice = null;
      if (queued) {
        this.speakFallback(VOICE_DEFINITIONS[queued].text);
      }
    };

    player.addEventListener('playing', finishPriming, { once: true });
    primeTimeoutId = window.setTimeout(failPriming, 4000);
    try {
      player.load();
      const playResult: Promise<void> | undefined = player.play();
      if (playResult && typeof playResult.then === 'function') {
        playResult.then(finishPriming).catch(failPriming);
      }
    } catch {
      failPriming();
    }
  }

  /**
   * 加载指定音源，并在 canplaythrough 后开始播放。
   * @param voiceName 准备播放的提示名称。
   */
  private prepareAndPlayVoice(voiceName: VoiceName): void {
    const player: HTMLAudioElement | null = this.ensureVoicePlayer();
    if (!player) {
      this.speakFallback(VOICE_DEFINITIONS[voiceName].text);
      return;
    }

    let settled: boolean = false;
    const cleanup = (): void => {
      player.removeEventListener('canplaythrough', handleReady);
      player.removeEventListener('error', handleError);
      window.clearTimeout(timeoutId);
    };

    // 媒体可以完整播放后再重置进度并启动，避免 iOS 12 的加载/播放竞争。
    const handleReady = (): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      if (this.loadedVoice !== voiceName || !this.enabled) {
        return;
      }
      // 加载完成时若页面已经隐藏，不启动声音，仅记录待恢复的提示。
      if (document.hidden) {
        this.visibilityPausedVoice = voiceName;
        return;
      }
      try {
        player.currentTime = 0;
      } catch {
        // 若此时仍无法定位到开头，直接从当前位置播放即可。
      }
      this.tryPlayVoice(voiceName, false);
    };

    // 解码或网络失败时改用系统中文朗读，不阻断游戏判定。
    const handleError = (): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      if (this.enabled && !document.hidden) {
        this.speakFallback(VOICE_DEFINITIONS[voiceName].text);
      }
    };

    // 弱网下避免提示永远等待，4 秒后进入系统语音兜底。
    const timeoutId: number = window.setTimeout(() => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      if (this.enabled && !document.hidden) {
        this.speakFallback(VOICE_DEFINITIONS[voiceName].text);
      }
    }, 4000);

    player.addEventListener('canplaythrough', handleReady);
    player.addEventListener('error', handleError);
    this.loadedVoice = voiceName;
    player.src = this.getVoiceUrl(voiceName);
    player.load();
  }

  /**
   * 尝试播放当前已加载的语音，并识别 iOS 12 常见的 AbortError。
   * @param voiceName 当前提示名称。
   * @param allowPrepareOnAbort 是否允许在加载中断时重新等待 canplaythrough。
   */
  private tryPlayVoice(voiceName: VoiceName, allowPrepareOnAbort: boolean): void {
    // 异步加载结束后用户可能已经静音或切到后台，此时不再启动播放。
    if (!this.enabled || document.hidden) {
      if (document.hidden) {
        this.visibilityPausedVoice = voiceName;
      }
      return;
    }

    const player: HTMLAudioElement | null = this.voicePlayer;
    if (!player) {
      this.speakFallback(VOICE_DEFINITIONS[voiceName].text);
      return;
    }

    try {
      const playResult: Promise<void> | undefined = player.play();
      if (playResult && typeof playResult.catch === 'function') {
        playResult.catch((error: unknown) => {
          // 静音或后台导致的中断不需要系统朗读兜底。
          if (!this.enabled || document.hidden) {
            return;
          }
          // load 与 play 竞争造成的中断可重新加载；权限或解码错误直接使用朗读兜底。
          if (allowPrepareOnAbort && error instanceof DOMException && error.name === 'AbortError') {
            this.prepareAndPlayVoice(voiceName);
            return;
          }
          this.speakFallback(VOICE_DEFINITIONS[voiceName].text);
        });
      }
    } catch {
      this.speakFallback(VOICE_DEFINITIONS[voiceName].text);
    }
  }

  /**
   * 从后台恢复时强制重新加载当前提示，规避 iOS 12 直接 play() 无声的问题。
   * @param voiceName 后台暂停前的提示名称。
   */
  private reloadAndPlayVoice(voiceName: VoiceName): void {
    if (!this.enabled) {
      return;
    }
    this.prepareAndPlayVoice(voiceName);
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
    // 静音、后台或不支持语音合成时不发起系统朗读。
    if (!this.enabled || document.hidden || !('speechSynthesis' in window)) {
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
