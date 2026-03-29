import { Injectable } from '@angular/core';
import {
  collection,
  deleteDoc,
  doc,
  Firestore,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { deleteUser, getAuth, updatePassword } from 'firebase/auth';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { getFirebaseDb } from '../firebase';
import { getFirebaseStorage } from '../firebase';
import { Job, JobApplication } from './job.service';

export interface UserDocument {
  name: string;
  url: string;
  storagePath?: string;
  size?: number;
  contentType?: string;
  uploadedAt?: string;
}

export interface UserProfile {
  id?: string;
  uid?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  phoneE164?: string;
  phoneVerified?: boolean;
  phoneVerifiedAt?: any;
  age?: number;
  qualifications?: string;
  aboutMe?: string;
  isCompany?: boolean;
  companyName?: string;
  profileImageUrl?: string;
  documents?: UserDocument[];
  isAdmin?: boolean;
  createdAt?: any;
  lastLogin?: any;
}

export interface AssignedJobInfo extends Job {
  assignedToProfile?: UserProfile;
  createdByProfile?: UserProfile;
  selectedApplication?: JobApplication;
}

export interface PendingPaymentInfo extends AssignedJobInfo {
  selectedApplication: JobApplication;
}

function withTimeout<T>(promise: Promise<T>, ms = 4000): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), ms)),
  ]);
}

@Injectable({ providedIn: 'root' })
export class AdminService {
  private get db(): Firestore {
    return getFirebaseDb();
  }

  async isUserAdmin(userId: string): Promise<boolean> {
    try {
      const userRef = doc(this.db, 'users', userId);
      const userSnap = await withTimeout(getDoc(userRef));

      if (!userSnap.exists()) {
        return false;
      }

      return (userSnap.data() as UserProfile)?.isAdmin === true;
    } catch (error) {
      console.error('Fehler beim Prüfen von Admin-Status:', error);
      return false;
    }
  }

  async getAllUsers(): Promise<UserProfile[]> {
    try {
      const usersCollection = collection(this.db, 'users');
      const snapshot = await withTimeout(getDocs(usersCollection));

      return snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as UserProfile));
    } catch (error) {
      console.error('Fehler beim Abrufen aller User:', error);
      return [];
    }
  }

  async getUserProfile(userId: string): Promise<UserProfile | null> {
    try {
      const userRef = doc(this.db, 'users', userId);
      const userSnap = await withTimeout(getDoc(userRef));

      if (!userSnap.exists()) {
        return null;
      }

      return { id: userSnap.id, ...userSnap.data() } as UserProfile;
    } catch (error) {
      console.error('Fehler beim Abrufen des User-Profils:', error);
      return null;
    }
  }

  async makeUserAdmin(userId: string): Promise<void> {
    try {
      const userRef = doc(this.db, 'users', userId);
      await updateDoc(userRef, { isAdmin: true });
    } catch (error) {
      console.error('Fehler beim Setzen von Admin-Status:', error);
      throw error;
    }
  }

  async removeUserAdmin(userId: string): Promise<void> {
    try {
      const userRef = doc(this.db, 'users', userId);
      await updateDoc(userRef, { isAdmin: false });
    } catch (error) {
      console.error('Fehler beim Entfernen von Admin-Status:', error);
      throw error;
    }
  }

  async deleteUser(userId: string): Promise<void> {
    try {
      const batch = writeBatch(this.db);

      const userRef = doc(this.db, 'users', userId);
      batch.delete(userRef);

      const userJobsRef = collection(this.db, 'jobs');
      const userJobsQuery = query(userJobsRef, where('createdBy', '==', userId));
      const jobsSnapshot = await withTimeout(getDocs(userJobsQuery));
      jobsSnapshot.docs.forEach(job => {
        batch.delete(job.ref);
      });

      const allJobsRef = collection(this.db, 'jobs');
      const allJobsSnapshot = await withTimeout(getDocs(allJobsRef));

      for (const jobDoc of allJobsSnapshot.docs) {
        const applicationsRef = collection(this.db, 'jobs', jobDoc.id, 'applications');
        const appQuery = query(applicationsRef, where('applicantId', '==', userId));
        const appsSnapshot = await withTimeout(getDocs(appQuery));
        appsSnapshot.docs.forEach(app => {
          batch.delete(app.ref);
        });
      }

      await batch.commit();

      try {
        const currentUser = getAuth().currentUser;
        if (currentUser && currentUser.uid === userId) {
          await deleteUser(currentUser);
        }
      } catch (authError) {
        console.warn('Konnte Auth-User nicht löschen (evtl. Berechtigungen):', authError);
      }
    } catch (error) {
      console.error('Fehler beim Löschen des Users:', error);
      throw error;
    }
  }

  async deleteUserData(userId: string, fieldsToDelete: string[]): Promise<void> {
    try {
      const userRef = doc(this.db, 'users', userId);
      const updateData: Record<string, null> = {};

      fieldsToDelete.forEach(field => {
        updateData[field] = null;
      });

      await updateDoc(userRef, updateData);
    } catch (error) {
      console.error('Fehler beim Löschen von User-Daten:', error);
      throw error;
    }
  }

  async updateUserProfileData(userId: string, updates: Partial<UserProfile>): Promise<void> {
    const userRef = doc(this.db, 'users', userId);
    await updateDoc(userRef, updates as Record<string, unknown>);
  }

  private sanitizeFileName(name: string): string {
    const cleaned = String(name || '')
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');

    return cleaned || `dokument-${Date.now()}.dat`;
  }

  async uploadUserDocumentsAsAdmin(userId: string, files: File[]): Promise<UserDocument[]> {
    if (!files.length) {
      return [];
    }

    const storage = getFirebaseStorage();
    const uploadedAt = new Date().toISOString();

    const uploadedDocuments = await Promise.all(
      files.map(async (file, index) => {
        const storagePath = `users/${userId}/documents/${Date.now()}-${index}-${this.sanitizeFileName(file.name)}`;
        const documentRef = ref(storage, storagePath);

        await uploadBytes(documentRef, file, {
          contentType: file.type || 'application/octet-stream',
          cacheControl: 'private,max-age=3600',
        });

        const url = await getDownloadURL(documentRef);

        return {
          name: file.name,
          url,
          storagePath,
          size: file.size,
          contentType: file.type || 'application/octet-stream',
          uploadedAt,
        } satisfies UserDocument;
      })
    );

    return uploadedDocuments;
  }

  async deleteUserDocumentFromStorage(storagePath: string): Promise<void> {
    const normalizedPath = String(storagePath || '').trim();
    if (!normalizedPath) {
      return;
    }

    const storage = getFirebaseStorage();
    const fileRef = ref(storage, normalizedPath);
    await deleteObject(fileRef);
  }

  async saveUserDocuments(userId: string, documents: UserDocument[]): Promise<void> {
    const userRef = doc(this.db, 'users', userId);
    await updateDoc(userRef, { documents });
  }

  async getAssignedJobs(): Promise<AssignedJobInfo[]> {
    try {
      const jobsCollection = collection(this.db, 'jobs');
      const snapshot = await withTimeout(getDocs(jobsCollection));
      const assignedJobs = await Promise.all(
        snapshot.docs
          .map(jobDoc => ({ id: jobDoc.id, ...(jobDoc.data() as Job) } as AssignedJobInfo))
          .filter(job => !!job.assignedTo)
          .map(async (job) => {
            const [createdByProfile, assignedToProfile, selectedApplication] = await Promise.all([
              job.createdBy ? this.getUserProfile(job.createdBy) : Promise.resolve(null),
              job.assignedTo ? this.getUserProfile(job.assignedTo) : Promise.resolve(null),
              this.getSelectedApplicationForJob(job.id || ''),
            ]);

            return {
              ...job,
              ...(createdByProfile ? { createdByProfile } : {}),
              ...(assignedToProfile ? { assignedToProfile } : {}),
              ...(selectedApplication ? { selectedApplication } : {}),
            };
          })
      );

      return assignedJobs.sort((left, right) => {
        const leftValue = left.assignedAt?.toMillis?.() ?? left.assignedAt?.seconds ?? 0;
        const rightValue = right.assignedAt?.toMillis?.() ?? right.assignedAt?.seconds ?? 0;
        return rightValue - leftValue;
      });
    } catch (error) {
      console.error('Fehler beim Abrufen vergebener Jobs:', error);
      return [];
    }
  }

  async getAllJobs(): Promise<Job[]> {
    try {
      const jobsCollection = collection(this.db, 'jobs');
      const q = query(jobsCollection, orderBy('createdAt', 'desc'));
      const snapshot = await withTimeout(getDocs(q));

      return snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as Job));
    } catch (error) {
      console.error('Fehler beim Abrufen aller Jobs:', error);
      return [];
    }
  }

  async deleteJob(jobId: string): Promise<void> {
    try {
      const batch = writeBatch(this.db);

      const jobRef = doc(this.db, 'jobs', jobId);
      batch.delete(jobRef);

      const applicationsRef = collection(this.db, 'jobs', jobId, 'applications');
      const appsSnapshot = await withTimeout(getDocs(applicationsRef));
      appsSnapshot.docs.forEach(app => {
        batch.delete(app.ref);
      });

      await batch.commit();
    } catch (error) {
      console.error('Fehler beim Löschen des Jobs:', error);
      throw error;
    }
  }

  async markJobAsContactEstablished(jobId: string): Promise<void> {
    try {
      const jobRef = doc(this.db, 'jobs', jobId);
      await updateDoc(jobRef, {
        status: 'contact-established',
        contactEstablishedAt: new Date(),
      });
    } catch (error) {
      console.error('Fehler beim Markieren als Kontakt hergestellt:', error);
      throw error;
    }
  }

  async markJobAsCompleted(jobId: string): Promise<void> {
    try {
      const jobRef = doc(this.db, 'jobs', jobId);
      await updateDoc(jobRef, {
        status: 'completed',
        completedAt: new Date(),
      });
    } catch (error) {
      console.error('Fehler beim Markieren als Abgeschlossen:', error);
      throw error;
    }
  }

  async getPendingPaymentConfirmations(): Promise<PendingPaymentInfo[]> {
    const jobs = await this.getAssignedJobs();

    return jobs
      .filter((job): job is PendingPaymentInfo => job.paymentStatus === 'pending' && !!job.selectedApplication)
      .sort((left, right) => {
        const leftValue = left.paymentRequestedAt?.toMillis?.() ?? left.paymentRequestedAt?.seconds ?? 0;
        const rightValue = right.paymentRequestedAt?.toMillis?.() ?? right.paymentRequestedAt?.seconds ?? 0;
        return rightValue - leftValue;
      });
  }

  async confirmPayment(jobId: string): Promise<void> {
    const jobRef = doc(this.db, 'jobs', jobId);
    await updateDoc(jobRef, {
      paymentStatus: 'confirmed',
      paymentConfirmedAt: serverTimestamp(),
    });
  }

  async getSelectedApplicationForJob(jobId: string): Promise<JobApplication | null> {
    try {
      const applicationsRef = collection(this.db, 'jobs', jobId, 'applications');
      const q = query(applicationsRef, where('status', '==', 'selected'));
      const snapshot = await withTimeout(getDocs(q));

      if (snapshot.empty) {
        return null;
      }

      return { id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as JobApplication;
    } catch (error) {
      console.error('Fehler beim Abrufen der Bewerbung:', error);
      return null;
    }
  }
}
