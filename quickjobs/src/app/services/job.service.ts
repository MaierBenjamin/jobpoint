import { Injectable } from '@angular/core';
import { collection, getDocs, query, where, Firestore, doc, getDoc } from 'firebase/firestore';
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

  async getJobById(id: string): Promise<Job | null> {
    const jobDocRef = doc(this.db, 'jobs', id);
    const jobSnap = await getDoc(jobDocRef);

    if (jobSnap.exists()) {
      return { id: jobSnap.id, ...jobSnap.data() } as Job;
    }

    return null;
  }
}