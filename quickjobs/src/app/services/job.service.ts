import { Injectable } from '@angular/core';
import { collection, getDocs, query, where, Firestore } from 'firebase/firestore';
import { getFirebaseDb } from '../firebase';

export interface Job {
  id?: string;
  title: string;
  description: string;
  img: string;
  category: string;
  salary?: number;
  createdAt?: Date;
  userId?: string;
}

@Injectable({ providedIn: 'root' })
export class JobService {
  private db: Firestore = getFirebaseDb();

  async getAllJobs(): Promise<Job[]> {
    try {
      const jobsCollection = collection(this.db, 'jobs');
      const snapshot = await getDocs(jobsCollection);
      return snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as Job));
    } catch (error) {
      console.error('Error fetching jobs:', error);
      return [];
    }
  }

  async getJobsByCategory(category: string): Promise<Job[]> {
    try {
      const jobsCollection = collection(this.db, 'jobs');
      const q = query(jobsCollection, where('category', '==', category));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as Job));
    } catch (error) {
      console.error('Error fetching jobs by category:', error);
      return [];
    }
  }
}