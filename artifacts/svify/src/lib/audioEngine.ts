type Listener = () => void;

class AudioEngine {
  private audio: HTMLAudioElement;
  private blobUrl: string | null = null;
  private listeners = new Map<string, Set<Listener>>();
  private pendingSeek: number = 0;

  constructor() {
    this.audio = new Audio();
    this.audio.preload = "auto";

    this.audio.addEventListener("timeupdate", () => this.emit("timeupdate"));
    this.audio.addEventListener("ended", () => this.emit("ended"));
    this.audio.addEventListener("play", () => this.emit("play"));
    this.audio.addEventListener("pause", () => this.emit("pause"));
    this.audio.addEventListener("error", () => this.emit("error"));
    this.audio.addEventListener("canplay", () => {
      if (this.pendingSeek > 0) {
        this.audio.currentTime = this.pendingSeek;
        this.pendingSeek = 0;
      }
    });
  }

  on(event: string, fn: Listener) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(fn);
    return () => this.listeners.get(event)?.delete(fn);
  }

  private emit(event: string) {
    this.listeners.get(event)?.forEach(fn => fn());
  }

  setSrc(blobUrl: string) {
    if (this.blobUrl) URL.revokeObjectURL(this.blobUrl);
    this.blobUrl = blobUrl;
    this.audio.src = blobUrl;
    this.audio.load();
  }

  play() {
    this.audio.play().catch(() => {});
  }

  pause() {
    this.audio.pause();
  }

  seek(seconds: number) {
    if (isFinite(seconds)) this.audio.currentTime = seconds;
  }

  seekWhenReady(seconds: number) {
    if (!isFinite(seconds) || seconds <= 0) return;
    if (this.audio.readyState >= 3) {
      this.audio.currentTime = seconds;
    } else {
      this.pendingSeek = seconds;
    }
  }

  setVolume(vol: number) {
    this.audio.volume = Math.max(0, Math.min(1, vol / 100));
  }

  get currentTime() { return Math.floor(this.audio.currentTime); }
  get isPlaying() { return !this.audio.paused; }
  get hasSrc() { return !!this.audio.src; }

  stop() {
    this.audio.pause();
    this.audio.src = "";
    this.pendingSeek = 0;
    if (this.blobUrl) {
      URL.revokeObjectURL(this.blobUrl);
      this.blobUrl = null;
    }
  }
}

export const audioEngine = new AudioEngine();
