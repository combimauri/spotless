import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormField, form, max, maxLength, min } from '@angular/forms/signals';
import { Generator } from '../../core/generator';
import { TranslatePipe } from '../../core/i18n/i18n';
import { PageShell } from '../../ui/page-shell';
import { Picked, Picker } from './picker';

@Component({
  selector: 'sl-manual-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageShell, TranslatePipe, Picker, FormField],
  host: { style: '--accent: var(--lavender)' },
  template: `
    <sl-page-shell palette="lavender">
      <h1 class="display title rise-in">{{ 'manual.title' | t: { year: year } }}</h1>
      <p class="lead rise-in">{{ 'manual.lead' | t }}</p>

      <div class="block">
        <label class="lbl" for="name">{{ 'manual.name' | t }}</label>
        <input id="name" class="text" [formField]="f.name" autocomplete="given-name" />
      </div>
      <div class="block">
        <h2 class="lbl">{{ 'manual.artists' | t }}</h2>
        <sl-picker type="artist" [(value)]="artists" />
      </div>
      <div class="block">
        <h2 class="lbl">{{ 'manual.tracks' | t }}</h2>
        <sl-picker type="track" [(value)]="tracks" />
      </div>
      <div class="block">
        <h2 class="lbl">{{ 'manual.albums' | t }}</h2>
        <sl-picker type="album" [(value)]="albums" />
      </div>
      <div class="block">
        <label class="lbl" for="hours">{{ 'manual.hours' | t }}</label>
        <div class="range">
          <input id="hours" type="range" step="0.5" [formField]="f.hours" />
          <span class="val">{{ 'manual.hoursValue' | t: { n: model().hours } }}</span>
        </div>
      </div>

      @if (!canSubmit()) {
        <p class="note">{{ 'manual.needOne' | t }}</p>
      }
      <button class="pill pill-accent big" type="button" [disabled]="!canSubmit()" (click)="create()">{{ 'manual.submit' | t }}</button>
    </sl-page-shell>
  `,
  styles: `
    .title { font-size: clamp(28px, 7vw, 44px); }
    .lead { color: var(--ink-dim); margin: 12px 0 24px; line-height: 1.5; }
    .block { margin-bottom: 22px; display: flex; flex-direction: column; gap: 8px; }
    .lbl { margin: 0; font-size: 14px; font-weight: 700; color: var(--lavender); }
    .text {
      height: 46px; padding: 0 14px; border-radius: 12px; color: #fff; font: inherit; font-weight: 600;
      background: rgb(255 255 255 / 0.07); border: 1px solid rgb(255 255 255 / 0.14); outline: 0;
      &:focus { border-color: var(--lavender); }
    }
    .range { display: flex; align-items: center; gap: 14px; }
    input[type='range'] { flex: 1; accent-color: var(--lavender); }
    .val { min-width: 70px; font-weight: 800; }
    .note { color: var(--ink-faint); font-size: 13px; }
    .big { width: 100%; height: 54px; font-size: 16px; }
  `,
})
export class ManualPage {
  private readonly generator = inject(Generator);
  protected readonly year = new Date().getFullYear();
  protected readonly model = signal({ name: '', hours: 2 });
  protected readonly f = form(this.model, (p) => {
    maxLength(p.name, 40);
    min(p.hours, 0);
    max(p.hours, 16);
  });
  protected readonly artists = signal<Picked[]>([]);
  protected readonly tracks = signal<Picked[]>([]);
  protected readonly albums = signal<Picked[]>([]);
  protected readonly canSubmit = computed(() => this.artists().length > 0 && this.tracks().length > 0);

  protected create() {
    const m = this.model();
    this.generator.fromManual({
      year: this.year,
      displayName: m.name.trim() || undefined,
      hoursPerDay: m.hours,
      artists: this.artists().map((a) => ({ name: a.title, imageUrl: a.image })),
      tracks: this.tracks().map((t) => ({
        title: t.title,
        artist: t.sub ?? '',
        artworkUrl: t.image,
        previewUrl: t.previewUrl,
        releaseYear: t.releaseYear,
      })),
      albums: this.albums().map((a) => ({ title: a.title, artist: a.sub ?? '', artworkUrl: a.image })),
    });
  }
}
