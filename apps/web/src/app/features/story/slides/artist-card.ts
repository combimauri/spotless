import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import type { ArtistCard } from '@spotless/wrapped-core';
import { I18n, TranslatePipe } from '../../../core/i18n/i18n';
import { Artwork } from '../../../ui/artwork';
import { FitText } from '../../../ui/fit-text';

/** One collectible artist card: holographic front with the photo, stats on the back. Fills its host. */
@Component({
  selector: 'sl-artist-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, Artwork, FitText],
  template: `
    @let c = card();
    <span class="card" [class.flipped]="flipped()">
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
  `,
  styles: `
    :host {
      display: block;
      perspective: 1200px;
      container-type: inline-size;
    }

    .card {
      position: relative;
      display: block;
      width: 100%;
      height: 100%;
      transform-style: preserve-3d;
      transition: transform 0.7s var(--ease-out);

      &.flipped {
        transform: rotateY(180deg);
      }
    }

    .foil {
      position: absolute;
      inset: 0;
      border-radius: inherit;
      background:
        linear-gradient(115deg, transparent 20%, rgb(255 255 255 / 0.55) 30%, transparent 40%),
        conic-gradient(from 120deg at 30% 30%, #a1a2f7, #aff4f6, #cded74, #f7948b, #a1a2f7, #4fc5cc, #a1a2f7);
      background-size:
        250% 250%,
        100% 100%;
      opacity: 0.95;
      animation: foil 4s ease-in-out infinite;
      pointer-events: none;
    }
    @keyframes foil {
      0%,
      100% {
        background-position:
          0% 0%,
          0 0;
      }
      50% {
        background-position:
          100% 100%,
          0 0;
      }
    }

    /* sizes below are relative to the card's own width (cqw of this host) */
    .face {
      position: absolute;
      inset: 0;
      border-radius: 6cqw;
      overflow: hidden;
      backface-visibility: hidden;
      -webkit-backface-visibility: hidden;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 8cqw 6.5cqw;
      color: #14122e;
      box-shadow: 0 26px 60px rgb(0 0 0 / 0.55);

      > *:not(.foil) {
        position: relative;
      }
    }

    /*
     * Hide the face turned away from you, switching halfway through the flip (when the card
     * is edge-on). backface-visibility alone is enough on screen, but the share capture
     * (html-to-image) ignores it and would paint the mirrored back over the front.
     */
    .face {
      transition: visibility 0s linear 0.35s;
    }
    .card:not(.flipped) .back,
    .card.flipped .front {
      visibility: hidden;
    }

    .back {
      transform: rotateY(180deg);
      justify-content: center;
      gap: 5cqw;
    }

    .rank-badge {
      align-self: flex-start;
      font-size: clamp(10px, 6.5cqw, 18px);
      background: #14122e;
      color: #fff;
      padding: 1.2cqw 2.6cqw;
      border-radius: 2cqw;
    }

    .photo {
      width: 70%;
      margin-top: 2cqw;
      border: 3px solid rgb(255 255 255 / 0.85);
    }

    .name {
      margin-top: auto;
      text-align: center;
      font-size: clamp(16px, 15.5cqw, 48px);
      overflow-wrap: normal;

      &.small {
        margin-top: 0;
        font-size: clamp(14px, 11.3cqw, 34px);
      }
    }

    .power {
      display: flex;
      align-items: baseline;
      gap: 2.4cqw;
      margin-top: 2cqw;
      padding: 1.2cqw 3.2cqw;
      border-radius: 999px;
      background: rgb(20 18 46 / 0.85);
      color: #fff;

      .power-label {
        font-size: clamp(7px, 2.9cqw, 10px);
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
      }
      .power-num {
        font-size: clamp(11px, 5.2cqw, 16px);
        color: var(--lime);
      }
    }

    dl {
      margin: 0;
      width: 100%;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 3.2cqw;

      div {
        background: rgb(20 18 46 / 0.82);
        color: #fff;
        border-radius: 3.2cqw;
        padding: 2.6cqw 3.2cqw;
        text-align: left;
        min-width: 0;
      }
      .wide {
        grid-column: 1 / -1;
      }
      dt {
        font-size: clamp(7px, 2.9cqw, 10px);
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        opacity: 0.7;
      }
      dd {
        margin: 2px 0 0;
        font-family: var(--font-display);
        font-stretch: 120%;
        font-weight: 800;
        font-size: clamp(10px, 5.4cqw, 16px);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
    }
  `,
})
export class ArtistCardView {
  readonly card = input.required<ArtistCard>();
  readonly flipped = input(false);
  protected readonly i18n = inject(I18n);
}
