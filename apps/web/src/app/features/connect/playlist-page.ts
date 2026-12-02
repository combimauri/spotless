import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormField, form, max, maxLength, min, pattern, required, submit } from '@angular/forms/signals';
import { Generator } from '../../core/generator';
import { TranslatePipe } from '../../core/i18n/i18n';
import { PageShell } from '../../ui/page-shell';

/** YouTube Music / YouTube (?list=…), Apple Music (/playlist/pl.…), Deezer (/playlist/123, link.deezer.com). */
const PLAYLIST_URL =
  /^https?:\/\/(?:(?:music|www|m)\.)?(?:youtube\.com\/.*[?&]list=[\w-]{10,}|music\.apple\.com\/[a-z]{2}\/playlist\/.*pl\.[\w.-]+|(?:www\.)?deezer\.com\/(?:[a-z]{2}\/)?playlist\/\d+|link\.deezer\.com\/\S+|deezer\.page\.link\/\S+)/i;

@Component({
  selector: 'sl-playlist-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageShell, TranslatePipe, FormField],
  template: `
    <sl-page-shell palette="lime">
      <h1 class="display title rise-in">{{ 'playlist.title' | t }}</h1>
      <p class="lead rise-in">{{ 'playlist.lead' | t }}</p>

      <form class="rise-in" (submit)="onSubmit($event)" novalidate>
        <label class="lbl" for="url">{{ 'playlist.url' | t }}</label>
        <input
          id="url"
          class="text url"
          type="url"
          inputmode="url"
          autocomplete="off"
          spellcheck="false"
          [formField]="f.url"
          [placeholder]="'playlist.placeholder' | t"
        />
        @if (f.url().touched() && f.url().invalid()) {
          <p class="err">{{ 'playlist.invalid' | t }}</p>
        }

        <label class="lbl" for="name">{{ 'manual.name' | t }}</label>
        <input id="name" class="text" [formField]="f.name" autocomplete="given-name" />

        <label class="lbl" for="hours">{{ 'manual.hours' | t }}</label>
        <div class="range">
          <input id="hours" type="range" step="0.5" [formField]="f.hours" />
          <span class="val">{{ 'manual.hoursValue' | t: { n: model().hours } }}</span>
        </div>
        <p class="note">{{ 'playlist.note' | t }}</p>

        <button class="pill pill-accent big" type="submit">{{ 'playlist.submit' | t }}</button>
      </form>

      <h2 class="display h2">{{ 'playlist.howTitle' | t }}</h2>
      <div class="guides">
        @for (g of guides; track g) {
          <details [open]="g === 'youtube'">
            <summary>{{ 'playlist.how.' + g + '.t' | t }}</summary>
            <p>{{ 'playlist.how.' + g + '.d' | t: { year: year } }}</p>
          </details>
        }
      </div>
    </sl-page-shell>
  `,
  styles: `
    .title { font-size: clamp(28px, 7vw, 44px); }
    .lead { color: var(--ink-dim); margin: 12px 0 24px; line-height: 1.5; }
    form { display: flex; flex-direction: column; gap: 8px; }
    .lbl { margin-top: 10px; font-size: 13px; font-weight: 700; color: var(--lime); }
    .text {
      height: 52px; padding: 0 16px; border-radius: 14px; color: #fff; font: inherit; font-weight: 600; min-width: 0;
      background: rgb(255 255 255 / 0.07); border: 1px solid rgb(255 255 255 / 0.14); outline: 0;
      &:focus { border-color: var(--lime); }
    }
    .url { font-size: 14px; }
    .err { margin: 0; color: var(--coral); font-size: 13px; }
    .range { display: flex; align-items: center; gap: 14px; }
    input[type='range'] { flex: 1; accent-color: var(--lime); }
    .val { min-width: 70px; font-weight: 800; }
    .note { margin: 4px 0 10px; color: var(--ink-faint); font-size: 12.5px; line-height: 1.5; }
    .big { height: 54px; font-size: 16px; }
    .h2 { font-size: 20px; margin: 36px 0 14px; }
    .guides { display: flex; flex-direction: column; gap: 10px; }
    details {
      padding: 14px 18px; border-radius: 14px; background: rgb(255 255 255 / 0.05); border: 1px solid rgb(255 255 255 / 0.08);
      summary { cursor: pointer; font-weight: 700; }
      p { margin: 10px 0 0; color: var(--ink-dim); line-height: 1.5; font-size: 14px; }
    }
  `,
})
export class PlaylistPage {
  private readonly generator = inject(Generator);
  protected readonly year = new Date().getFullYear();
  protected readonly guides = ['youtube', 'apple', 'deezer'];
  protected readonly model = signal({ url: '', name: '', hours: 2 });
  protected readonly f = form(this.model, (p) => {
    required(p.url);
    pattern(p.url, PLAYLIST_URL);
    maxLength(p.name, 40);
    min(p.hours, 0);
    max(p.hours, 16);
  });

  protected onSubmit(e: Event) {
    e.preventDefault();
    submit(this.f, async () => {
      const m = this.model();
      await this.generator.fromPlaylist(m.url.trim(), m.name, m.hours);
    });
  }
}
