import { Routes } from '@angular/router';
import { authGuard } from './auth.guard';
import { adminGuard } from './admin.guard';
import { jobsResolver } from './scr/pages/all-jobs/jobs.resolver';
import { jobDetailResolver } from './scr/pages/job-detail/job-detail.resolver';
import { ChatResolver } from './scr/pages/chat/chat.resolver';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./scr/pages/login/login').then(m => m.LoginComponent),
  },
  {
    path: 'register',
    loadComponent: () => import('./scr/pages/register/register').then(m => m.RegisterComponent),
  },
  {
    path: 'dashboard',
    canActivate: [authGuard],
    loadComponent: () => import('./scr/pages/dashboard/dashboard').then(m => m.Dashboard),
  },
  {
    path: 'settings',
    canActivate: [authGuard],
    loadComponent: () => import('./scr/pages/settings/settings').then(m => m.Settings),
  },
  {
    path: 'chat/:roomId',
    canActivate: [authGuard],
    loadComponent: () => import('./scr/pages/chat/chat').then(m => m.Chat),
    resolve: {
      chatData: ChatResolver
    }
  },
  {
  path: 'jobs',
  canActivate: [],
  loadComponent: () =>
    import('./scr/pages/all-jobs/all-jobs').then(m => m.AllJobs),
  resolve: {
    jobs: jobsResolver
    }
  },
  {
    path: 'jobs/create',
    canActivate: [authGuard],
    loadComponent: () => import('./scr/pages/job-create/job-create').then(m => m.JobCreate),
  },
  {
    path: 'jobs/create/checkout-success',
    canActivate: [authGuard],
    loadComponent: () => import('./scr/pages/job-create-checkout-success/job-create-checkout-success').then(m => m.JobCreateCheckoutSuccess),
  },
 {
    path: 'jobs/:id/apply',
    canActivate: [authGuard],
    loadComponent: () => import('./scr/pages/job-apply/job-apply').then(m => m.JobApply),
  },
  {
  path: 'jobs/:id',
  loadComponent: () =>
    import('./scr/pages/job-detail/job-detail').then(m => m.JobDetail),
  resolve: {
    job: jobDetailResolver
  }
},
  {
    path: 'checkout/:jobId/:applicationId',
    canActivate: [authGuard],
    loadComponent: () => import('./scr/pages/checkout/checkout').then(m => m.Checkout),
  },
  {
    path: 'checkout-success',
    loadComponent: () => import('./scr/pages/checkout-success/checkout-success').then(m => m.CheckoutSuccess),
  },
  {
    path: 'admin',
    canActivate: [authGuard, adminGuard],
    loadComponent: () => import('./scr/pages/admin/admin').then(m => m.AdminComponent),
  },
  {
  path: 'ueber-uns',
  loadComponent: () =>
    import('./scr/pages/ueber-uns/ueber-uns').then(m => m.UeberUns),
},
  {
    path: 'kontakt',
    loadComponent: () => import('./scr/pages/kontakt/kontakt').then(m => m.Kontakt),
  },
  {
    path: 'datenschutz',
    loadComponent: () => import('./scr/pages/datenschutz/datenschutz').then(m => m.Datenschutz),
  },
  {
    path: 'agb',
    loadComponent: () => import('./scr/pages/agb/agb').then(m => m.Agb),
  },
  {
    path: 'tutorial',
    loadComponent: () => import('./scr/pages/tutorial/tutorial').then(m => m.Tutorial),
  },
  {
    path: 'unser-konzept',
    loadComponent: () => import('./scr/pages/unser-konzept/unser-konzept').then(m => m.UnserKonzept),
  },
  {
    path: '',
    loadComponent: () =>
      import('./scr/pages/home/home').then(m => m.HomeComponent),
  },
  { path: '**', redirectTo: '' }
];