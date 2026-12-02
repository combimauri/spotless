import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import type { WrappedData } from '@spotless/wrapped-core';
import { TranslatePipe } from '../../../core/i18n/i18n';

type Guess = 'younger' | 'same' | 'older';

@Component({
  selector: 'sl-age-quiz',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { 'data-interactive': '' },
  template: `
    <div class="wrap">
      <p class="display last rise-in">{{ 'story.age.lastYear' | t: { age: data().listeningAge?.previousAge } }}</p>
      <p class="q rise-in" style="animation-delay: 0.2s">{{ 'story.age.question' | t }}</p>
      <div class="options">
        @for (o of options; track o; let i = $index) {
          <button
            type="button"
            class="pill opt rise-in"
            [style.animation-delay]="0.35 + i * 0.08 + 's'"
            [class.picked]="guess() === o"
            [class.correct]="guess() && o === answer()"
            [class.dim]="guess() && o !== answer() && guess() !== o"
            [disabled]="!!guess()"
            (click)="pick(o)"
          >
            {{ 'story.age.' + o | t }}
          </button>
        }
      </div>
      @if (guess()) {
        <p class="display verdict pop-in">{{ (guess() === answer() ? 'story.age.right' : 'story.age.wrong') | t }}</p>
      }
    </div>
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
    }
    .wrap {
      position: absolute;
      inset: 14cqh 9cqw 16cqh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2.4cqh;
      text-align: center;
    }
    .last {
      font-size: clamp(18px, 6.6cqw, 34px);
      text-wrap: balance;
    }
    .q {
      margin: 0;
      font-weight: 600;
      font-size: clamp(13px, 4cqw, 18px);
    }
    .options {
      display: flex;
      flex-direction: column;
      gap: 1.4cqh;
      width: min(70cqw, 300px);
    }
    .opt {
      width: 100%;
      height: 6.4cqh;
      min-height: 42px;
      font-size: clamp(14px, 4.2cqw, 18px);
      transition:
        background 0.3s,
        color 0.3s,
        opacity 0.3s,
        transform 0.2s;
    }
    .opt[disabled] {
      opacity: 1;
    }
    .opt.correct {
      background: var(--accent);
      color: #111;
    }
    .opt.picked:not(.correct) {
      background: #3a3a3a;
      color: #fff;
    }
    .opt.dim {
      opacity: 0.35;
    }
    .verdict {
      font-size: clamp(20px, 7cqw, 36px);
    }
  `,
})
export class AgeQuiz {
  readonly data = input.required<WrappedData>();
  readonly done = output<void>();
  protected readonly options: Guess[] = ['younger', 'same', 'older'];
  protected readonly guess = signal<Guess | null>(null);

  protected readonly answer = computed<Guess>(() => {
    const a = this.data().listeningAge;
    if (!a?.previousAge) return 'same';
    if (a.age < a.previousAge) return 'younger';
    if (a.age > a.previousAge) return 'older';
    return 'same';
  });

  protected pick(g: Guess) {
    this.guess.set(g);
    setTimeout(() => this.done.emit(), 1700);
  }
}
