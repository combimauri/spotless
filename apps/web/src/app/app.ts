import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CookieNotice } from './ui/cookie-notice';
import { Toast } from './ui/toast';

@Component({
  selector: 'sl-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, CookieNotice, Toast],
  template: `<router-outlet /><sl-cookie-notice /><sl-toast />`,
})
export class App {}
