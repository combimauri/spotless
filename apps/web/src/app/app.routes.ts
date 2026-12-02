import { Route } from '@angular/router';

export const appRoutes: Route[] = [
  { path: '', loadComponent: () => import('./features/home/home-page').then((m) => m.HomePage) },
  { path: 'start', loadComponent: () => import('./features/connect/connect-page').then((m) => m.ConnectPage) },
  { path: 'start/playlist', loadComponent: () => import('./features/connect/playlist-page').then((m) => m.PlaylistPage) },
  { path: 'start/upload', loadComponent: () => import('./features/connect/upload-page').then((m) => m.UploadPage) },
  { path: 'start/manual', loadComponent: () => import('./features/connect/manual-page').then((m) => m.ManualPage) },
  { path: 'generating', loadComponent: () => import('./features/generating/generating-page').then((m) => m.GeneratingPage) },
  { path: 'wrapped', loadComponent: () => import('./features/wrapped/wrapped-page').then((m) => m.WrappedPage) },
  { path: 'w/:slug', loadComponent: () => import('./features/wrapped/wrapped-page').then((m) => m.WrappedPage) },
  { path: 'me', loadComponent: () => import('./features/me/me-page').then((m) => m.MePage) },
  { path: 'demo', loadComponent: () => import('./features/demo/demo-page').then((m) => m.DemoPage) },
  { path: '**', redirectTo: '' },
];
