import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import type { RankedTrack, WrappedData } from '@spotless/wrapped-core';
import { AudioPlayer } from '../../../core/audio-player';
import { TranslatePipe } from '../../../core/i18n/i18n';
import { FitText } from '../../../ui/fit-text';

@Component({
  selector: 'sl-genres-slide',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, FitText],
  template: `
    <div class="wrap">
      <h2 class="display title rise-in">{{ 'story.genres.title' | t }}</h2>
      <ol>
        @for (g of genres(); track g.name; let i = $index) {
          <li class="rise-in" [style.animation-delay]="0.1 + i * 0.08 + 's'">
            <button type="button" class="row" [class.active]="active() === i" (click)="select(i)">
              <span class="rank">{{ i + 1 }}</span>
              <span class="name">
                <span class="display g" slFitText>{{ g.name }}</span>
                @if (active() === i) {
                  <span class="tap fade-in">{{ 'story.genres.tap' | t }}</span>
                }
              </span>
              <span class="icon" aria-hidden="true">
                @if (active() === i && audio.playing()) {
                  <span class="bars"><i></i><i></i><i></i></span>
                } @else {
                  <svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z" fill="currentColor" /></svg>
                }
              </span>
            </button>
          </li>
        }
      </ol>
    </div>
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
    }
    .wrap {
      position: absolute;
      inset: 15cqh 7cqw 14cqh;
      display: flex;
      flex-direction: column;
      gap: 2cqh;
    }
    .title {
      text-align: center;
      font-size: clamp(16px, 5.2cqw, 26px);
      padding-bottom: 1.6cqh;
      border-bottom: 1px solid color-mix(in srgb, var(--accent) 45%, transparent);
    }
    ol {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      border-bottom: 1px solid color-mix(in srgb, var(--accent) 45%, transparent);
    }
    .row {
      width: 100%;
      display: grid;
      grid-template-columns: 7cqw 1fr 8cqw;
      align-items: center;
      gap: 2cqw;
      padding: 1.9cqh 0;
      text-align: left;
      color: var(--accent);
      transition: color 0.3s;
    }
    .row.active {
      color: #fff;
    }
    .rank {
      font-size: clamp(14px, 4.4cqw, 20px);
      font-weight: 600;
      text-align: center;
    }
    .name {
      display: flex;
      flex-direction: column;
      gap: 0.4cqh;
      min-width: 0;
    }
    .g {
      font-size: clamp(18px, 7cqw, 34px);
      line-height: 1;
      overflow-wrap: normal;
      min-width: 0;
    }
    .tap {
      font-size: clamp(10px, 2.9cqw, 13px);
      font-weight: 500;
      color: var(--ink-dim);
    }
    .icon {
      display: grid;
      place-items: center;
      svg {
        width: 5cqw;
        height: 5cqw;
        max-width: 22px;
        max-height: 22px;
      }
    }
    .bars {
      display: inline-flex;
      align-items: flex-end;
      gap: 2px;
      height: 18px;
      i {
        width: 4px;
        background: currentColor;
        animation: eq 0.9s ease-in-out infinite;
      }
      i:nth-child(2) { animation-delay: -0.3s; }
      i:nth-child(3) { animation-delay: -0.6s; }
    }
    @keyframes eq {
      0%, 100% { height: 30%; }
      50% { height: 100%; }
    }
  `,
})
export class GenresSlide {
  readonly data = input.required<WrappedData>();
  protected readonly audio = inject(AudioPlayer);
  protected readonly active = signal(0);
  protected readonly genres = computed(() => this.data().topGenres.slice(0, 5));

  constructor() {
    queueMicrotask(() => this.select(0));
  }

  /** Position inside each genre's song list (tapping the active genre advances it). */
  private readonly cursor = new Map<string, number>();

  protected select(i: number) {
    const g = this.genres()[i];
    if (!g) return;
    const pool = this.tracksFor(g.name, g.sampleTrackKey);
    if (!pool.length) {
      this.active.set(i);
      return;
    }
    // Same genre tapped again → next song of that genre ("tap to switch songs").
    const current = this.cursor.get(g.name) ?? -1;
    const next = this.active() === i && current >= 0 ? (current + 1) % pool.length : Math.max(0, current);
    this.cursor.set(g.name, next);
    this.active.set(i);
    const track = pool[next];
    if (track.previewUrl) this.audio.play({ url: track.previewUrl, title: track.title, artist: track.artist });
  }

  /** Songs to rotate through for a genre: its sample, songs by artists of that genre, then the rest. */
  private tracksFor(genre: string, sampleKey?: string): RankedTrack[] {
    const d = this.data();
    const name = genre.toLowerCase();
    const artistGenres = new Map(d.topArtists.map((a) => [a.name.toLowerCase(), a.genres.map((x) => x.toLowerCase())]));
    const playable = d.topTracks.filter((t) => !!t.previewUrl);
    const sample = playable.find((t) => t.key === sampleKey);
    const inGenre = playable.filter((t) => artistGenres.get(t.artist.toLowerCase())?.includes(name));
    const ordered = [sample, ...inGenre, ...playable].filter((t): t is RankedTrack => !!t);
    return [...new Map(ordered.map((t) => [t.key, t])).values()];
  }
}
