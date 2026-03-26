import { inject } from '@angular/core';
import { ResolveFn, Router } from '@angular/router';
import { JobService, Job } from '../../../services/job.service';

export const jobDetailResolver: ResolveFn<Job | null> = async (route) => {
  const jobService = inject(JobService);
  const router = inject(Router);
  const id =
    route.paramMap.get('id') ||
    route.paramMap.get('jobId') ||
    route.params['id'] ||
    route.params['jobId'];

  if (!id) {
    console.warn('[JobDetailResolver] Keine ID in Route gefunden.');
    return null;
  }

  try {
    const job = await jobService.getJobById(id);
    if (!job) {
      console.warn(`[JobDetailResolver] Job nicht gefunden (ID=${id}).`);
      // optional: Better UX to redirect to job list when job is missing
      router.navigate(['/jobs']).catch(() => undefined);
      return null;
    }

    return job;
  } catch (error) {
    console.error('[JobDetailResolver] Fehler beim Laden des Jobs:', error);
    return null;
  }
};