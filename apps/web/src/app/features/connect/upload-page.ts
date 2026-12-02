import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormField, form, maxLength } from '@angular/forms/signals';
import { Generator } from '../../core/generator';
import { TranslatePipe } from '../../core/i18n/i18n';
import { PageShell } from '../../ui/page-shell';

@Component({
  selector: 'sl-upload-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageShell, TranslatePipe, FormField],
  template: `
    <sl-page-shell palette="coral">
      <h1 class="display title rise-in">{{ 'upload.title' | t }}</h1>
      <p class="lead rise-in">{{ 'upload.lead' | t }}</p>

      <label class="name rise-in">
        <span>{{ 'manual.name' | t }}</span>
        <input [formField]="f.name" autocomplete="given-name" />
      </label>

      <label
        class="drop rise-in"
        [class.over]="over()"
        (dragover)="$event.preventDefault(); over.set(true)"
        (dragleave)="over.set(false)"
        (drop)="onDrop($event)"
      >
        <input type="file" multiple accept=".zip,.csv,.json,.html,.xlsx,.tsv,.txt" (change)="onPick($event)" class="sr-only" />
        <span class="icon" aria-hidden="true">⇪</span>
        <span class="display big">{{ 'upload.drop' | t }}</span>
        <span class="pill pill-ghost">{{ 'upload.pick' | t }}</span>
      </label>

      <h2 class="display h2">{{ 'upload.guides' | t }}</h2>
      <div class="guides">
        @for (g of guides; track g) {
          <details>
            <summary>{{ 'upload.guide.' + g + '.t' | t }}</summary>
            <p>{{ 'upload.guide.' + g + '.d' | t }}</p>
          </details>
        }
      </div>
    </sl-page-shell>
  `,
  styles: `
    .title { font-size: clamp(28px, 7vw, 44px); }
    .lead { color: var(--ink-dim); margin: 12px 0 22px; line-height: 1.5; }
    .name {
      display: flex; flex-direction: column; gap: 6px; margin-bottom: 14px;
      span { font-size: 13px; color: var(--ink-dim); font-weight: 600; }
      input {
        height: 48px; padding: 0 16px; border-radius: 14px; color: #fff; font: inherit; font-weight: 600;
        background: rgb(255 255 255 / 0.07); border: 1px solid rgb(255 255 255 / 0.14); outline: 0;
        &:focus { border-color: var(--coral); }
      }
    }
    .drop {
      display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 40px 20px;
      border-radius: 22px; border: 2px dashed color-mix(in srgb, var(--coral) 60%, transparent);
      background: rgb(31 31 31 / 0.6); backdrop-filter: blur(14px); cursor: pointer; text-align: center;
      transition: background 0.2s, border-color 0.2s;
      &.over, &:hover { background: color-mix(in srgb, var(--coral) 12%, rgb(31 31 31 / 0.6)); border-color: var(--coral); }
    }
    .icon { font-size: 40px; color: var(--coral); }
    .big { font-size: 20px; color: var(--coral); }
    .h2 { font-size: 20px; margin: 36px 0 14px; }
    .guides { display: flex; flex-direction: column; gap: 10px; }
    details {
      padding: 14px 18px; border-radius: 14px; background: rgb(255 255 255 / 0.05); border: 1px solid rgb(255 255 255 / 0.08);
      summary { cursor: pointer; font-weight: 700; }
      p { margin: 10px 0 0; color: var(--ink-dim); line-height: 1.5; font-size: 14px; }
    }
  `,
})
export class UploadPage {
  private readonly generator = inject(Generator);
  protected readonly over = signal(false);
  protected readonly model = signal({ name: '' });
  protected readonly f = form(this.model, (p) => maxLength(p.name, 40));
  protected readonly guides = ['apple', 'youtube', 'deezer', 'other'];

  protected onDrop(e: DragEvent) {
    e.preventDefault();
    this.over.set(false);
    const files = [...(e.dataTransfer?.files ?? [])];
    if (files.length) this.start(files);
  }

  protected onPick(e: Event) {
    const files = [...((e.target as HTMLInputElement).files ?? [])];
    if (files.length) this.start(files);
  }

  private start(files: File[]) {
    this.generator.fromFiles(files, this.model().name);
  }
}
