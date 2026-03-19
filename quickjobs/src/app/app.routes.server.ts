import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  { path: 'dashboard', renderMode: RenderMode.Client },
  { path: 'profile', renderMode: RenderMode.Client },
  { path: 'chat/:roomId', renderMode: RenderMode.Client },
  { path: 'jobs/create', renderMode: RenderMode.Client },
  { path: 'settings', renderMode: RenderMode.Client },
  { path: 'jobs/:id', renderMode: RenderMode.Client },
  { path: 'jobs', renderMode: RenderMode.Client },
  { path: 'login', renderMode: RenderMode.Server },
  { path: 'register', renderMode: RenderMode.Server },
  { path: '**', renderMode: RenderMode.Server }
];
