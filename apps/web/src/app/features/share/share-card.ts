import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { normalizePlaceId } from '@spotless/wrapped-core';
import type { WrappedData } from '@spotless/wrapped-core';
import { I18n, TranslatePipe } from '../../core/i18n/i18n';
import { Artwork } from '../../ui/artwork';
import { Logo } from '../../ui/logo';
import { ThermalBg, ThermalPalette } from '../../ui/thermal-bg';

export type CardVariant = 'year' | 'moments' | 'identity';

const VARIANT: Record<CardVariant, { accent: string; palette: ThermalPalette }> = {
  year: { accent: '#f7948b', palette: 'coral' },
  moments: { accent: '#a1a2f7', palette: 'violet' },
  identity: { accent: '#cded74', palette: 'lime' },
};

/** 9:16 summary card, designed to be exported at 1080×1920. */
@Component({
  selector: 'sl-share-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, Artwork, Logo, ThermalBg],
  host: { '[style.--accent]': 'style().accent', class: 'grain' },
  template: `
    @let d = data();
    <div class="top">
      <sl-thermal-bg mode="full" [palette]="style().palette" [seed]="seed()" [capturable]="true" [quality]="0.5" [paused]="paused()" />
      @switch (variant()) {
        @case ('year') {
          <sl-artwork class="photo square" [url]="d.topArtists[0]?.imageUrl" [seed]="d.topArtists[0]?.key ?? 'a'" />
        }
        @case ('moments') {
          <div class="collage">
            <sl-artwork class="c c1" [url]="d.topArtists[0]?.imageUrl" [seed]="d.topArtists[0]?.key ?? 'a'" />
            <sl-artwork class="c c2" [url]="d.topTracks[0]?.artworkUrl" [seed]="d.topTracks[0]?.key ?? 't'" />
            <sl-artwork class="c c3" [url]="d.topAlbums[0]?.artworkUrl" [seed]="d.topAlbums[0]?.key ?? 'al'" />
            <sl-artwork class="c c4" [url]="d.topTracks[1]?.artworkUrl" [seed]="d.topTracks[1]?.key ?? 't2'" />
          </div>
        }
        @case ('identity') {
          <sl-artwork class="photo round" [round]="true" [url]="d.topArtists[0]?.imageUrl" [seed]="d.topArtists[0]?.key ?? 'a'" />
        }
      }
      <div class="fade"></div>
    </div>

    <div class="body">
      @switch (variant()) {
        @case ('year') {
          <div class="cols">
            <div>
              <p class="k">{{ 'story.summary.topArtists' | t }}</p>
              <ol>
                @for (a of d.topArtists.slice(0, 5); track a.key; let i = $index) {
                  <li><span>{{ i + 1 }}</span>{{ a.name }}</li>
                }
              </ol>
            </div>
            <div>
              <p class="k">{{ 'story.summary.topSongs' | t }}</p>
              <ol>
                @for (t of d.topTracks.slice(0, 5); track t.key; let i = $index) {
                  <li><span>{{ i + 1 }}</span>{{ t.title }}</li>
                }
              </ol>
            </div>
          </div>
          <div class="cols">
            <div>
              <p class="k">{{ 'story.summary.minutes' | t }}</p>
              <p class="big">{{ i18n.number(d.minutesListened) }}</p>
            </div>
            <div>
              <p class="k">{{ 'story.summary.topGenre' | t }}</p>
              <p class="big" [class.long]="(d.topGenres[0]?.name?.length ?? 0) > 9">{{ d.topGenres[0]?.name ?? '—' }}</p>
            </div>
          </div>
        }
        @case ('moments') {
          <div class="cols">
            <div>
              <p class="k">{{ 'story.summary.topArtist' | t }}</p>
              <p class="mid">{{ d.topArtists[0]?.name }}</p>
              @if (d.dataKind === 'measured' && d.topArtists[0]) {
                <p class="s">{{ i18n.number(d.topArtists[0].minutes) }} {{ 'common.minutes' | t }}</p>
              }
            </div>
            <div>
              <p class="k">{{ 'story.summary.topSong' | t }}</p>
              <p class="mid">{{ d.topTracks[0]?.title }}</p>
              @if (d.dataKind === 'measured' && d.topTracks[0]) {
                <p class="s">{{ 'common.streams' | t: { n: d.topTracks[0].plays } }}</p>
              }
            </div>
          </div>
          <div class="cols">
            <div>
              <p class="k">{{ 'story.summary.topAlbum' | t }}</p>
              <p class="mid">{{ d.topAlbums[0]?.title ?? '—' }}</p>
              @if (d.dataKind === 'measured' && d.topAlbums[0]) {
                <p class="s">{{ i18n.number(d.topAlbums[0].minutes) }} {{ 'common.minutes' | t }}</p>
              }
            </div>
            <div>
              <p class="k">{{ 'story.summary.topGenre' | t }}</p>
              <p class="mid">{{ d.topGenres[0]?.name ?? '—' }}</p>
            </div>
          </div>
        }
        @case ('identity') {
          <div class="cols">
            <div>
              <p class="k">{{ 'story.summary.age' | t }}</p>
              <p class="big">{{ d.listeningAge?.age ?? '—' }}</p>
            </div>
            <div>
              <p class="k">{{ 'story.summary.status' | t }}</p>
              <p class="big">{{ statusName() }}</p>
            </div>
          </div>
          @if (placeName()) {
            <div>
              <p class="k">{{ 'story.summary.place' | t }}</p>
              <p class="big place">{{ placeName() }}</p>
            </div>
          }
        }
      }
    </div>

    <footer>
      <sl-logo [size]="22" />
      <span class="url">{{ footerText() }}</span>
    </footer>
  `,
  styleUrl: './share-card.scss',
})
export class ShareCard {
  readonly data = input.required<WrappedData>();
  readonly variant = input<CardVariant>('year');
  readonly paused = input(false);
  protected readonly i18n = inject(I18n);

  protected readonly style = computed(() => VARIANT[this.variant()]);
  protected readonly seed = computed(() => ({ year: 1, moments: 2, identity: 3 })[this.variant()]);
  protected readonly statusName = computed(() => this.i18n.t(`story.status.names.${this.data().soundStatus.id}`));
  protected readonly placeName = computed(() => {
    const p = this.data().listeningPlace;
    return p ? this.i18n.t(`story.place.names.${normalizePlaceId(p.id)}`) : '';
  });
  protected readonly footerText = computed(() => `${location.host.toUpperCase().replace(/^WWW\./, '')}`);
}
