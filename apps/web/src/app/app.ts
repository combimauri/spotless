import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CookieNotice } from './ui/cookie-notice';

@Component({
  selector: 'sl-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, CookieNotice],
  template: `<router-outlet /><sl-cookie-notice />`,
})
export class App {}
