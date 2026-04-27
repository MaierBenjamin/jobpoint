import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { JobService, Job } from '../../../services/job.service';

export const jobsResolver: ResolveFn<Job[]> = async () => {
  const jobService = inject(JobService);
  try {
    const jobs = await jobService.getAllJobs();
    return jobs.filter(job =>
      job.status !== 'completed' &&
      !(job.status === 'assigned' && job.paymentStatus === 'confirmed')
    );
  } catch {
    return [];
  }
};