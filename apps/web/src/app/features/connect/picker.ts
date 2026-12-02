import { ChangeDetectionStrategy, Component, inject, input, model, signal } from '@angular/core';
import { Api, SearchType } from '../../core/api';
import { TranslatePipe } from '../../core/i18n/i18n';
import { Artwork } from '../../ui/artwork';

export interface Picked {
  id: string;
  title: string;
  sub?: string;
  image?: string;
  previewUrl?: string;
  releaseYear?: number;
}

/** Search-as-you-type picker for up to `max` ordered items (artists / tracks / albums). */
@Component({
  selector: 'sl-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, Artwork],
  template: `
    <ol class="picked">
      @for (p of value(); track p.id; let i = $index) {
        <li>
          <span class="n">{{ i + 1 }}</span>
          <sl-artwork class="art" [url]="p.image" [seed]="p.id" [round]="type() === 'artist'" />
          <span class="meta"><b>{{ p.title }}</b>@if (p.sub) {<small>{{ p.sub }}</small>}</span>
          <button type="button" class="x" (click)="remove(i)" [attr.aria-label]="'common.close' | t">×</button>
        </li>
      }
    </ol>
    @if (value().length < max()) {
      <div class="search">
        <input
          type="search"
          [placeholder]="'manual.search' | t"
          [value]="q()"
          (input)="onInput($any($event.target).value)"
          autocomplete="off"
        />
        @if (results().length) {
          <ul class="results">
            @for (r of results(); track r.id) {
              <li>
                <button type="button" (click)="add(r)">
                  <sl-artwork class="art" [url]="r.image" [seed]="r.id" [round]="type() === 'artist'" />
                  <span class="meta"><b>{{ r.title }}</b>@if (r.sub) {<small>{{ r.sub }}</small>}</span>
                </button>
              </li>
            }
          </ul>
        }
      </div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 8px; }
    ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
    li { display: flex; align-items: center; gap: 10px; }
    .picked li { padding: 6px 8px; border-radius: 12px; background: rgb(255 255 255 / 0.06); }
    .n { width: 18px; text-align: center; font-weight: 800; color: var(--accent); }
    .art { width: 38px; flex: none; }
    .meta { display: flex; flex-direction: column; min-width: 0; flex: 1; text-align: left; }
    .meta b, .meta small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .meta small { color: var(--ink-dim); font-size: 12px; }
    .x { width: 30px; height: 30px; border-radius: 50%; font-size: 20px; color: var(--ink-dim); }
    .search { position: relative; }
    input {
      width: 100%; height: 46px; padding: 0 14px; border-radius: 12px; color: #fff; font: inherit;
      background: rgb(255 255 255 / 0.07); border: 1px solid rgb(255 255 255 / 0.14); outline: 0;
      &:focus { border-color: var(--accent); }
    }
    .results {
      list-style: none; margin: 6px 0 0; padding: 6px; border-radius: 14px; background: #2a2a2a;
      box-shadow: 0 20px 50px rgb(0 0 0 / 0.5); position: absolute; left: 0; right: 0; z-index: 10;
      button { width: 100%; display: flex; align-items: center; gap: 10px; padding: 6px; border-radius: 10px; }
      button:hover, button:focus-visible { background: rgb(255 255 255 / 0.08); }
    }
  `,
})
export class Picker {
  readonly type = input.required<SearchType>();
  readonly max = input(5);
  readonly value = model<Picked[]>([]);

  private readonly api = inject(Api);
  protected readonly q = signal('');
  protected readonly results = signal<Picked[]>([]);
  private timer?: ReturnType<typeof setTimeout>;
  private seq = 0;

  protected onInput(v: string) {
    this.q.set(v);
    clearTimeout(this.timer);
    if (v.trim().length < 2) {
      this.results.set([]);
      return;
    }
    this.timer = setTimeout(() => this.search(v.trim()), 250);
  }

  private async search(q: string) {
    const mine = ++this.seq;
    try {
      const type = this.type();
      let items: Picked[];
      if (type === 'artist') {
        items = (await this.api.search('artist', q)).map((r) => ({ id: `a${r.id}`, title: r.name, image: r.imageUrl }));
      } else if (type === 'track') {
        items = (await this.api.search('track', q)).map((r) => ({
          id: `t${r.id}`,
          title: r.title,
          sub: r.artist,
          image: r.artworkUrl,
          previewUrl: r.previewUrl,
          releaseYear: r.releaseYear,
        }));
      } else {
        items = (await this.api.search('album', q)).map((r) => ({ id: `al${r.id}`, title: r.title, sub: r.artist, image: r.artworkUrl }));
      }
      if (mine === this.seq) this.results.set(items.filter((i) => !this.value().some((v) => v.id === i.id)));
    } catch {
      if (mine === this.seq) this.results.set([]);
    }
  }

  protected add(p: Picked) {
    this.value.update((v) => [...v, p].slice(0, this.max()));
    this.q.set('');
    this.results.set([]);
  }

  protected remove(i: number) {
    this.value.update((v) => v.filter((_, idx) => idx !== i));
  }
}
