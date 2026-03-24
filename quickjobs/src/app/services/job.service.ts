import { Injectable } from '@angular/core';
import {
  collection,
  deleteDoc,
  doc,
  Firestore,
  getDoc,
  getDocs,
  query,
  where,
} from 'firebase/firestore';
import { getFirebaseDb } from '../firebase';

export interface Job {
  id?: string;
  title: string;
  description: string;
  category: string;
  location: string;
  budget: number;
  status: string;
  createdAt?: any;
  createdBy?: string;
  assignedAt?: any;
}

@Injectable({ providedIn: 'root' })
export class JobService {
  private get db(): Firestore {
    return getFirebaseDb();
  }

  async getAllJobs(): Promise<Job[]> {
    const jobsCollection = collection(this.db, 'jobs');
    const snapshot = await getDocs(jobsCollection);

    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as Job));
  }

  async getJobsByCategory(category: string): Promise<Job[]> {
    const jobsCollection = collection(this.db, 'jobs');
    const q = query(jobsCollection, where('category', '==', category));
    const snapshot = await getDocs(q);

    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as Job));
  }

  async getJobsByCreator(userId: string): Promise<Job[]> {
    const jobsCollection = collection(this.db, 'jobs');
    const q = query(jobsCollection, where('createdBy', '==', userId));
    const snapshot = await getDocs(q);

    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as Job));
  }

  async getActiveJobsForUser(userId: string): Promise<Job[]> {
    const activeJobsCollection = collection(this.db, 'users', userId, 'activeJobs');
    const snapshot = await getDocs(activeJobsCollection);
    const jobs = await Promise.all(snapshot.docs.map(async (activeJobDoc) => {
      const jobDocRef = doc(this.db, 'jobs', activeJobDoc.id);
      const jobSnapshot = await getDoc(jobDocRef);

      if (!jobSnapshot.exists()) {
        await deleteDoc(activeJobDoc.ref);
        return null;
      }

      return {
        id: activeJobDoc.id,
        ...activeJobDoc.data()
      } as Job;
    }));

    return jobs.filter((job): job is Job => job !== null);
  }

  async getJobById(id: string): Promise<Job | null> {
    const jobDocRef = doc(this.db, 'jobs', id);
    const jobSnap = await getDoc(jobDocRef);

    if (jobSnap.exists()) {
      return { id: jobSnap.id, ...jobSnap.data() } as Job;
    }

    return null;
  }

  async deleteJob(id: string): Promise<void> {
    const jobDocRef = doc(this.db, 'jobs', id);
    await deleteDoc(jobDocRef);
  }
}