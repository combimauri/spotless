import { Injectable, signal } from '@angular/core';

export interface NowPlaying {
  url: string;
  title: string;
  artist: string;
}

/**
 * Plays 30-second previews behind the stories with soft crossfades.
 * Browsers only allow audio after a user gesture: call `unlock()` from a click.
 */
@Injectable({ providedIn: 'root' })
export class AudioPlayer {
  readonly muted = signal(false);
  readonly current = signal<NowPlaying | null>(null);
  readonly playing = signal(false);

  private el: HTMLAudioElement | null = null;
  private unlocked = false;
  /** Paused because the page went out of view: play again when it comes back. */
  private suspended = false;
  private fadeTimer = 0;
  private readonly volume = 0.85;

  /** Call from any user gesture (tap/click/key): browsers only allow audio after one. */
  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    const a = this.ensure();
    if (this.current() && a.src) {
      // a song was queued before the first gesture: start it now
      a.muted = this.muted();
      a.play()
        .then(() => {
          this.playing.set(true);
          this.fadeTo(this.volume, 700);
        })
        .catch(() => this.playing.set(false));
      return;
    }
    // tiny silent play to satisfy autoplay policies
    a.muted = true;
    a.play().catch(() => undefined).finally(() => (a.muted = this.muted()));
  }

  toggleMute() {
    this.muted.update((m) => !m);
    if (this.el) this.el.muted = this.muted();
  }

  /** Play a track (no-op if it's already the current one). */
  play(track: NowPlaying | null | undefined) {
    if (!track?.url) {
      this.stop();
      return;
    }
    if (this.current()?.url === track.url && this.playing()) return;
    this.suspended = false;
    const a = this.ensure();
    this.fadeTo(0, 250, () => {
      a.src = track.url;
      a.currentTime = 0;
      a.muted = this.muted();
      this.current.set(track);
      if (!this.unlocked) return;
      a.play()
        .then(() => {
          this.playing.set(true);
          this.fadeTo(this.volume, 700);
        })
        .catch(() => this.playing.set(false));
    });
  }

  stop() {
    this.suspended = false;
    if (!this.el) return;
    this.fadeTo(0, 300, () => {
      this.el?.pause();
      this.playing.set(false);
      this.current.set(null);
    });
  }

  /**
   * Pause right away, keeping the current song (page hidden, app in the background).
   * No fade: hidden pages don't run animation frames, so a fade would never finish.
   */
  suspend() {
    const a = this.el;
    if (!a) return;
    cancelAnimationFrame(this.fadeTimer);
    if (!a.paused || this.playing()) this.suspended = true;
    a.pause();
    a.volume = 0;
    this.playing.set(false);
  }

  /** Pick up where `suspend()` left off. */
  resume() {
    const a = this.el;
    if (!this.suspended || !a || !this.current() || !this.unlocked) return;
    this.suspended = false;
    a.muted = this.muted();
    a.play()
      .then(() => {
        this.playing.set(true);
        this.fadeTo(this.volume, 500);
      })
      .catch(() => this.playing.set(false));
  }

  private ensure(): HTMLAudioElement {
    if (!this.el) {
      this.el = new Audio();
      this.el.loop = true;
      this.el.preload = 'auto';
      this.el.volume = 0;
      this.el.addEventListener('ended', () => this.playing.set(false));
    }
    return this.el;
  }

  private fadeTo(target: number, ms: number, done?: () => void) {
    const a = this.ensure();
    cancelAnimationFrame(this.fadeTimer);
    const from = a.volume;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      a.volume = Math.max(0, Math.min(1, from + (target - from) * k));
      if (k < 1) this.fadeTimer = requestAnimationFrame(step);
      else done?.();
    };
    if (a.paused && target === 0) {
      a.volume = 0;
      done?.();
      return;
    }
    this.fadeTimer = requestAnimationFrame(step);
  }
}
