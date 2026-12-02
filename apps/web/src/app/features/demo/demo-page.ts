import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { demoWrapped } from '../../core/demo-data';
import { StoryPlayer } from '../story/story-player';

/** Example Wrapped with fictional data. `?slide=N` jumps to a slide. */
@Component({
  selector: 'sl-demo-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StoryPlayer],
  template: `<sl-story-player [data]="data" [startAt]="start()" (exit)="leave()" />`,
})
export class DemoPage {
  /** Bound from the query string via withComponentInputBinding(). */
  readonly slide = input<string>();
  protected readonly data = demoWrapped();
  protected readonly start = computed(() => Number(this.slide() ?? 0) || 0);
  private readonly router = inject(Router);

  protected leave() {
    this.router.navigate(['/start']);
  }
}
