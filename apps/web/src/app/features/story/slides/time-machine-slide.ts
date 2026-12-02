import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import type { WrappedData } from '@spotless/wrapped-core';
import { I18n, TranslatePipe } from '../../../core/i18n/i18n';
import { Artwork } from '../../../ui/artwork';

const YEAR_COLORS = ['var(--coral)', 'var(--aqua)', 'var(--amber)', 'var(--lavender)', 'var(--lime)', 'var(--teal)'];

@Component({
  selector: 'sl-time-machine-slide',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, Artwork],
  host: { 'data-interactive': '', '[style.--year-color]': 'color()' },
  template: `
    <div class="wrap">
      <div class="chips" role="tablist">
        @for (y of years(); track y.year; let i = $index) {
          <button type="button" role="tab" class="chip" [class.on]="i === sel()" [attr.aria-selected]="i === sel()" (click)="sel.set(i)">
            {{ y.year }}
          </button>
        }
      </div>
      @if (year(); as y) {
        <div class="panel" [attr.data-y]="y.year">
          <h2 class="display big rise-in">{{ 'story.timeMachine.year' | t: { year: y.year } }}</h2>
          <p class="num mins rise-in" style="animation-delay: .1s">{{ i18n.number(y.minutes) }}</p>
          <p class="unit rise-in" style="animation-delay: .15s">{{ 'story.minutes.unit' | t }}</p>
          <div class="grid">
            @if (y.topArtist; as a) {
              <div class="cell rise-in" style="animation-delay: .25s">
                <sl-artwork class="art" [url]="a.imageUrl" [seed]="a.name" [round]="true" [alt]="a.name" />
                <span class="k">{{ 'story.timeMachine.topArtist' | t }}</span>
                <span class="v">{{ a.name }}</span>
              </div>
            }
            @if (y.topTrack; as t) {
              <div class="cell rise-in" style="animation-delay: .35s">
                <sl-artwork class="art" [url]="t.artworkUrl" [seed]="t.title" [alt]="t.title" />
                <span class="k">{{ 'story.timeMachine.topTrack' | t }}</span>
                <span class="v">{{ t.title }}</span>
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      color: var(--year-color);
    }
    .wrap {
      position: absolute;
      inset: 17cqh 8cqw 15cqh;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3cqh;
    }
    .chips {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      justify-content: center;
    }
    .chip {
      padding: 7px 14px;
      border-radius: 999px;
      border: 1.5px solid rgb(255 255 255 / 0.3);
      color: #fff;
      font-weight: 700;
      font-size: 13px;
      transition: background 0.3s, color 0.3s, border-color 0.3s;
    }
    .chip.on {
      background: var(--year-color);
      border-color: var(--year-color);
      color: #111;
    }
    .panel {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1cqh;
      width: 100%;
      text-align: center;
    }
    .big {
      font-size: clamp(22px, 8.6cqw, 44px);
    }
    .mins {
      margin: 1cqh 0 0;
      font-size: clamp(38px, 15cqw, 80px);
    }
    .unit {
      margin: 0;
      font-weight: 700;
      font-size: clamp(12px, 3.8cqw, 17px);
    }
    .grid {
      margin-top: 2cqh;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4cqw;
      width: 100%;
    }
    .cell {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .art {
      width: 26cqw;
    }
    .k {
      font-size: 11px;
      font-weight: 600;
      color: var(--ink-dim);
    }
    .v {
      font-family: var(--font-display);
      font-stretch: 120%;
      font-weight: 800;
      font-size: clamp(13px, 4cqw, 18px);
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
})
export class TimeMachineSlide {
  readonly data = input.required<WrappedData>();
  protected readonly i18n = inject(I18n);
  protected readonly years = computed(() => this.data().timeMachine);
  protected readonly sel = signal(0);
  protected readonly year = computed(() => this.years()[this.sel()]);
  protected readonly color = computed(() => YEAR_COLORS[this.sel() % YEAR_COLORS.length]);
}
