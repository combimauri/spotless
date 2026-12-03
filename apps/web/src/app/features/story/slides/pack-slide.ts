import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import type { ArtistCard, WrappedData } from '@spotless/wrapped-core';
import { AudioPlayer } from '../../../core/audio-player';
import { I18n, TranslatePipe } from '../../../core/i18n/i18n';
import { Artwork } from '../../../ui/artwork';
import { FitText } from '../../../ui/fit-text';

/**
 * Sealed holographic pack -> tear open -> five collectible artist cards
 * (#5 to #1). Tap a card to flip it and see its stats; tap again for the next.
 */
@Component({
  selector: 'sl-pack-slide',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, Artwork, FitText],
  template: `
    <div class="wrap">
      @if (!opened()) {
        <button type="button" class="pack pop-in" [class.tearing]="tearing()" (click)="open()" [attr.aria-label]="'story.artists.packHint' | t">
          <span class="foil"></span>
          <span class="pack-top"></span>
          <span class="pack-title display" slFitText>{{ 'story.artists.packTitle' | t }}</span>
          <span class="pack-year">SPOTLESS · {{ data().year }}</span>
        </button>
        <p class="hint fade-in" style="animation-delay: .6s">{{ 'story.artists.packHint' | t }}</p>
      } @else {
        @if (card(); as c) {
          <button type="button" class="card-scene" (click)="tapCard()" [attr.data-k]="c.artistKey">
            <span class="card" [class.flipped]="flipped()" animate.enter="deal-in">
              <!-- front -->
              <span class="face front">
                <span class="foil"></span>
                <span class="rank-badge display">#{{ c.rank }}</span>
                <sl-artwork class="photo" [url]="c.imageUrl" [seed]="c.artistKey" [round]="true" [alt]="c.name" />
                <span class="name display-condensed" slFitText>{{ c.name }}</span>
                <span class="power">
                  <span class="power-label">{{ 'story.artists.power' | t }}</span>
                  <span class="power-num num">{{ c.power }}</span>
                </span>
              </span>
              <!-- back -->
              <span class="face back">
                <span class="foil"></span>
                <span class="name display-condensed small" slFitText>{{ c.name }}</span>
                <dl>
                  @if (c.firstPlayedAt) {
                    <div><dt>{{ 'story.artists.since' | t }}</dt><dd>{{ i18n.date(c.firstPlayedAt, { month: 'short', year: 'numeric' }) }}</dd></div>
                  }
                  @if (c.topTrack.title) {
                    <div class="wide"><dt>{{ 'story.artists.topTrack' | t }}</dt><dd>{{ c.topTrack.title }}</dd></div>
                  }
                  @if (c.distinctTracks) {
                    <div><dt>{{ 'story.artists.tracks' | t }}</dt><dd>{{ c.distinctTracks }}</dd></div>
                  }
                  @if (c.days) {
                    <div><dt>{{ 'story.artists.days' | t }}</dt><dd>{{ c.days }}</dd></div>
                  }
                  @if (c.minutes) {
                    <div><dt>{{ 'story.artists.minutes' | t }}</dt><dd>{{ i18n.number(c.minutes) }}</dd></div>
                  }
                  <div><dt>{{ 'story.artists.power' | t }}</dt><dd>{{ c.power }}/1000</dd></div>
                </dl>
              </span>
            </span>
          </button>
          <div class="dots" aria-hidden="true">
            @for (x of order(); track x.artistKey; let i = $index) {
              <i [class.on]="i <= pos()"></i>
            }
          </div>
          <p class="hint">{{ 'story.artists.flipHint' | t }}</p>
        }
      }
    </div>
  `,
  styleUrl: './pack-slide.scss',
})
export class PackSlide {
  readonly data = input.required<WrappedData>();
  /** Tapped after the last card was flipped: move on to the next story. */
  readonly done = output<void>();
  protected readonly i18n = inject(I18n);
  private readonly audio = inject(AudioPlayer);

  protected readonly order = computed<ArtistCard[]>(() => [...this.data().artistCards].reverse());
  protected readonly opened = signal(false);
  protected readonly tearing = signal(false);
  protected readonly pos = signal(0);
  protected readonly flipped = signal(false);
  protected readonly card = computed(() => this.order()[this.pos()]);

  protected open() {
    this.tearing.set(true);
    setTimeout(() => {
      this.opened.set(true);
      this.playCard();
    }, 650);
  }

  protected tapCard() {
    if (!this.flipped()) {
      this.flipped.set(true);
      return;
    }
    if (this.pos() < this.order().length - 1) {
      this.flipped.set(false);
      this.pos.update((p) => p + 1);
      this.playCard();
    } else {
      this.done.emit();
    }
  }

  private playCard() {
    const c = this.card();
    if (c?.topTrack.previewUrl) this.audio.play({ url: c.topTrack.previewUrl, title: c.topTrack.title, artist: c.name });
  }
}
