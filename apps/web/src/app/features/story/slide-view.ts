import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import type { WrappedData } from '@spotless/wrapped-core';
import { I18n, TranslatePipe } from '../../core/i18n/i18n';
import { Artwork } from '../../ui/artwork';
import { CountUp } from '../../ui/count-up';
import { FitText } from '../../ui/fit-text';
import { Logo } from '../../ui/logo';
import { ThermalBg } from '../../ui/thermal-bg';
import { Slide } from './slides';
import { AgeQuiz } from './slides/age-quiz';
import { GenresSlide } from './slides/genres-slide';
import { CrateSlide } from './slides/crate-slide';
import { PackSlide } from './slides/pack-slide';
import { TimeMachineSlide } from './slides/time-machine-slide';
import { SummarySlide } from './slides/summary-slide';
import { StatusArt } from './slides/status-art';
import { PlaceSlide } from './slides/place-slide';

@Component({
  selector: 'sl-slide-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, Artwork, CountUp, FitText, Logo, ThermalBg, AgeQuiz, GenresSlide, CrateSlide, PackSlide, TimeMachineSlide, SummarySlide, StatusArt, PlaceSlide],
  templateUrl: './slide-view.html',
  styleUrl: './slide-view.scss',
})
export class SlideView {
  readonly slide = input.required<Slide>();
  readonly data = input.required<WrappedData>();
  readonly shareUrl = input<string | undefined>();
  readonly canDelete = input(false);
  readonly next = output<void>();
  readonly restart = output<void>();
  readonly deleteWrap = output<void>();

  protected readonly i18n = inject(I18n);

  protected readonly tierWord = computed(() => this.i18n.raw<string[]>('story.minutes.tiers')[this.data().minutesTier]);

  protected readonly firstWhen = computed(() => {
    const f = this.data().firstTrack;
    if (!f) return '';
    return this.i18n.t('story.first.when', {
      date: this.i18n.date(f.playedAt, { day: 'numeric', month: 'long' }),
      time: this.i18n.date(f.playedAt, { hour: '2-digit', minute: '2-digit' }),
    });
  });

  protected readonly statusName = computed(() => this.i18n.t(`story.status.names.${this.data().soundStatus.id}`));
  protected readonly statusStat = computed(() => {
    const st = this.data().soundStatus.stat;
    if (this.data().dataKind === 'declared') return this.i18n.t('story.declared');
    return this.i18n.t(`story.status.stats.${st.kind}`, { value: st.value, artist: st.artist });
  });

  protected readonly placeName = computed(() => {
    const p = this.data().listeningPlace;
    return p ? this.i18n.t(`story.place.names.${p.id}`) : '';
  });
  protected readonly placeBecause = computed(() => {
    const p = this.data().listeningPlace;
    if (!p) return '';
    const words = p.descriptors.map((d) => {
      const key = `story.place.descriptors.${d}`;
      const v = this.i18n.t(key);
      return v === key ? d : v;
    });
    const sep = this.i18n.lang() === 'es' ? ' y ' : ' and ';
    const d = words.length > 1 ? words.slice(0, -1).join(', ') + sep + words[words.length - 1] : words[0] ?? '';
    return this.i18n.t('story.place.because', { d });
  });

  /** Twin's country in the visitor's language (ISO code → "Chile" / "Reino Unido"). */
  protected readonly twinCountry = computed(() => {
    const twin = this.data().audioTwin;
    const code = twin?.countryCode ?? twin?.country;
    if (!code) return '';
    if (!/^[A-Z]{2}$/i.test(code)) return code;
    try {
      return new Intl.DisplayNames([this.i18n.locale()], { type: 'region' }).of(code.toUpperCase()) ?? code;
    } catch {
      return code;
    }
  });

  protected readonly listItems = computed(() => {
    const d = this.data();
    switch (this.slide().list) {
      case 'tracks':
        return d.topTracks.slice(0, 5).map((t) => ({ key: t.key, title: t.title, sub: t.artist, art: t.artworkUrl, round: false }));
      case 'albums':
        return d.topAlbums.slice(0, 5).map((a) => ({ key: a.key, title: a.title, sub: a.artist, art: a.artworkUrl, round: false }));
      case 'artists':
        return d.topArtists.slice(0, 5).map((a) => ({ key: a.key, title: a.name, sub: '', art: a.imageUrl, round: true }));
      default:
        return [];
    }
  });

  protected readonly listTitle = computed(() => {
    switch (this.slide().list) {
      case 'tracks':
        return this.i18n.t('story.songs.title');
      case 'albums':
        return this.i18n.t('story.albums.title');
      case 'artists':
        return this.i18n.t('story.artists.title');
      default:
        return '';
    }
  });

  protected readonly listHero = computed(() => this.listItems()[0]);
}
