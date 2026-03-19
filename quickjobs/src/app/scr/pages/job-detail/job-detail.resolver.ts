import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { JobService, Job } from '../../../services/job.service';

export const jobDetailResolver: ResolveFn<Job | null> = async (route) => {
  const jobService = inject(JobService);
  const id = route.paramMap.get('id');

  if (!id) return null;

  try {
    return await jobService.getJobById(id);
  } catch {
    return null;
  }
};