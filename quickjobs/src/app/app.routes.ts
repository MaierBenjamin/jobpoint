import { Routes } from '@angular/router';

export const routes: Routes = [

  {
    path: 'login',
    loadComponent: () =>
      import('./scr/pages/login/login').then(m => m.LoginComponent),
  },
  {
    path: 'register',
    loadComponent: () =>
      import('./scr/pages/register/register').then(m => m.RegisterComponent),
  },

  {
    path: 'dashboard',
    loadComponent: () =>
      import('./scr/pages/dashboard/dashboard').then(m => m.Dashboard),
  },
  {
    path: 'profile',
    loadComponent: () =>
      import('./scr/pages/profile/profile').then(m => m.Profile),
  },
  {
    path: 'settings',
    loadComponent: () =>
      import('./scr/pages/settings/settings').then(m => m.Settings),
  },
  {
    path: 'chat',
    loadComponent: () =>
      import('./scr/pages/chat/chat').then(m => m.Chat),
  },

  {
    path: 'jobs',
    loadComponent: () =>
      import('./scr/pages/all-jobs/all-jobs').then(m => m.AllJobs),
  },
  {
    path: 'jobs/create',
    loadComponent: () =>
      import('./scr/pages/job-create/job-create').then(m => m.JobCreate),
  },
  {
    path: 'jobs/:id',
    loadComponent: () =>
      import('./scr/pages/job-detail/job-detail').then(m => m.JobDetail),
  },
  {
    path: 'jobs/:id/apply',
    loadComponent: () =>
      import('./scr/pages/job-apply/job-apply').then(m => m.JobApply),
  },

  {
    path: 'test',
    loadComponent: () =>
      import('./scr/pages/test/test').then(m => m.Test),
  },

  {
    path: 'ueber-uns',
    loadComponent: () =>
      import('./scr/pages/ueber-uns/ueber-uns').then(m => m.UeberUns),
  },  

    {
    path: 'kontakt',
    loadComponent: () =>
      import('./scr/pages/kontakt/kontakt').then(m => m.Kontakt),
  },  

    {
    path: 'datenschutz',
    loadComponent: () =>
      import('./scr/pages/datenschutz/datenschutz').then(m => m.Datenschutz),
  },  

      {
    path: 'agb',
    loadComponent: () =>
      import('./scr/pages/agb/agb').then(m => m.Agb),
  },  

  {
    path: '',
    loadComponent: () =>
      import('./scr/pages/home/home').then(m => m.HomeComponent),
  },

  { path: '**', redirectTo: '' }

];