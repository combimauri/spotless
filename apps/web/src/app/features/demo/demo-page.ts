import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import type { ListeningPlaceId, WrappedData } from '@spotless/wrapped-core';
import { demoWrapped } from '../../core/demo-data';
import { PLACE_SCENES } from '../story/slides/place-scenes';
import { StoryPlayer } from '../story/story-player';

/** Example Wrapped with fictional data. `?slide=N` jumps to a slide; `?place=<id>` swaps the listening place (visual QA). */
@Component({
  selector: 'sl-demo-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StoryPlayer],
  template: `<sl-story-player [data]="data()" [startAt]="start()" (exit)="leave()" />`,
})
export class DemoPage {
  /** Bound from the query string via withComponentInputBinding(). */
  readonly slide = input<string>();
  readonly place = input<string>();
  private readonly base = demoWrapped();
  protected readonly data = computed<WrappedData>(() => {
    const id = this.place() as ListeningPlaceId | undefined;
    return id && id in PLACE_SCENES ? { ...this.base, listeningPlace: { id, descriptors: this.base.listeningPlace?.descriptors ?? [] } } : this.base;
  });
  protected readonly start = computed(() => Number(this.slide() ?? 0) || 0);
  private readonly router = inject(Router);

  protected leave() {
    this.router.navigate(['/']);
  }
}
