import { Injectable } from '@angular/core';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  Firestore,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  where,
} from 'firebase/firestore';
import { FirebaseError } from 'firebase/app';
import emailjs from '@emailjs/browser';
import { getFirebaseDb } from '../firebase';
import { environment } from '../../environments/environment';

export interface JobRating {
  points: number;
  reason: string;
  fromUserId: string;
  createdAt?: any;
}

export interface Job {
  id?: string;
  title: string;
  description: string;
  serviceNeededAt?: string;
  qualifications?: string;
  category: string;
  location: string;
  budget: number;
  status: string;
  createdAt?: any;
  createdBy?: string;
  createdByName?: string;
  createdByIsCompany?: boolean;
  assignedTo?: string;
  assignedApplicantName?: string;
  assignedAt?: any;
  selectedApplicationId?: string;
  paymentStatus?: 'not_started' | 'pending' | 'confirmed';
  paymentRequestedAt?: any;
  paymentConfirmedAt?: any;
  completedAt?: any;
  ratedByEmployer?: boolean;
  ratedByEmployee?: boolean;
  employerRating?: JobRating;
  employeeRating?: JobRating;
  isUrgent?: boolean;
  urgentFeeChf?: number;
}

export interface JobApplication {
  id?: string;
  jobId: string;
  applicantId: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone?: string;
  applicantProfileImageUrl?: string;
  applicantAge?: number;
  applicantQualifications?: string;
  applicantAboutMe?: string;
  motivation: string;
  status: 'pending' | 'selected' | 'rejected';
  createdAt?: any;
  selectedAt?: any;
}

type UserProfileData = {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  profileImageUrl?: string;
  age?: number;
  qualifications?: string;
  aboutMe?: string;
};

@Injectable({ providedIn: 'root' })
export class JobService {
  private get db(): Firestore {
    return getFirebaseDb();
  }

  private withTimeout<T>(promise: Promise<T>, ms = 8000): Promise<T> {
    return Promise.race([
      promise,
      new Promise<T>((_, reject) =>
        setTimeout(() => reject(new Error('Firestore-Anfrage hat zu lange gedauert. Bitte Seite neu laden.')), ms)
      ),
    ]);
  }

  private async getUserProfile(userId: string): Promise<UserProfileData> {
    const userRef = doc(this.db, 'users', userId);
    const userSnap = await this.withTimeout(getDoc(userRef));

    if (!userSnap.exists()) {
      return {};
    }

    return userSnap.data() as UserProfileData;
  }

  private async createUserNotification(
    userId: string,
    title: string,
    message: string,
    type: string,
    meta?: Record<string, string>,
  ): Promise<void> {
    await addDoc(collection(this.db, 'users', userId, 'notifications'), {
      title,
      message,
      type,
      meta: meta ?? {},
      read: false,
      createdAt: serverTimestamp(),
    });
  }

  private async sendNewApplicationEmail(
    job: Job,
    applicant: {
      applicantName: string;
      applicantEmail: string;
      applicantPhone?: string;
      applicantProfileImageUrl?: string;
      applicantAge?: number;
      applicantQualifications?: string;
      applicantAboutMe?: string;
      motivation: string;
      createdAtText: string;
    },
  ): Promise<void> {
    if (!job.createdBy) {
      return;
    }

    const ownerProfile = await this.getUserProfile(job.createdBy);
    const toEmail = String(ownerProfile.email || '').trim();

    if (!toEmail) {
      return;
    }

    const cfg = environment.contact;
    const safe = (value?: string | number) => String(value ?? '').trim() || '-';

    const message = [
      `Neue Bewerbung für: ${safe(job.title)}`,
      '',
      'Bewerber-Infos (wie im Dashboard sichtbar):',
      `Name: ${safe(applicant.applicantName)}`,
      `Profilbild: ${safe(applicant.applicantProfileImageUrl)}`,
      `Alter: ${safe(applicant.applicantAge)}`,
      `Qualifikationen: ${safe(applicant.applicantQualifications)}`,
      `Über mich: ${safe(applicant.applicantAboutMe)}`,
      `Motivationsschreiben: ${safe(applicant.motivation)}`,
      `Eingegangen am: ${safe(applicant.createdAtText)}`,
    ].join('\n');

    await emailjs.send(
      cfg.serviceId,
      cfg.templateId,
      {
        to_email: toEmail,
        from_name: 'Jobpoint Bewerbung',
        from_email: cfg.recipientEmail || 'no-reply@jobpoint.local',
        reply_to: cfg.recipientEmail || 'no-reply@jobpoint.local',
        subject: `Neue Bewerbung: ${safe(job.title)}`,
        name: applicant.applicantName,
        message,
        time: applicant.createdAtText,
      },
      {
        publicKey: cfg.publicKey,
        limitRate: {
          throttle: 1000,
        },
      },
    );
  }

  async getAllJobs(): Promise<Job[]> {
    const jobsCollection = collection(this.db, 'jobs');
    const snapshot = await this.withTimeout(getDocs(jobsCollection));

    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as Job));
  }

  async getJobsByCategory(category: string): Promise<Job[]> {
    const jobsCollection = collection(this.db, 'jobs');
    const q = query(jobsCollection, where('category', '==', category));
    const snapshot = await this.withTimeout(getDocs(q));

    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as Job));
  }

  async getJobsByCreator(userId: string): Promise<Job[]> {
    const jobsCollection = collection(this.db, 'jobs');
    const q = query(jobsCollection, where('createdBy', '==', userId));
    const snapshot = await this.withTimeout(getDocs(q));

    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as Job));
  }

  async getAssignedJobsForUser(userId: string): Promise<Job[]> {
    const jobsCollection = collection(this.db, 'jobs');
    const q = query(jobsCollection, where('assignedTo', '==', userId));
    const snapshot = await this.withTimeout(getDocs(q));

    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as Job));
  }

  async getActiveJobsForUser(userId: string): Promise<Job[]> {
    const activeJobsCollection = collection(this.db, 'users', userId, 'activeJobs');
    const snapshot = await this.withTimeout(getDocs(activeJobsCollection));
    const jobs = await Promise.all(snapshot.docs.map(async (activeJobDoc) => {
      const jobDocRef = doc(this.db, 'jobs', activeJobDoc.id);
      const jobSnapshot = await getDoc(jobDocRef);

      if (!jobSnapshot.exists()) {
        await deleteDoc(activeJobDoc.ref).catch(() => undefined);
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
    const jobSnap = await this.withTimeout(getDoc(jobDocRef));

    if (jobSnap.exists()) {
      return { id: jobSnap.id, ...jobSnap.data() } as Job;
    }

    return null;
  }

  async hasAppliedToJob(jobId: string, applicantId: string): Promise<boolean> {
    const applicationsRef = collection(this.db, 'jobs', jobId, 'applications');
    const q = query(applicationsRef, where('applicantId', '==', applicantId));

    try {
      const snapshot = await this.withTimeout(getDocs(q));
      return !snapshot.empty;
    } catch {
      return false;
    }
  }

  async submitApplication(
    job: Job,
    applicantId: string,
    motivation: string,
    fallbackProfile: {
      displayName?: string | null;
      email?: string | null;
      phone?: string | null;
      photoURL?: string | null;
    },
  ): Promise<void> {
    if (!job.id) {
      throw new Error('Job-ID fehlt.');
    }

    if (job.createdBy === applicantId) {
      throw new Error('Du kannst dich nicht auf deinen eigenen Job bewerben.');
    }

    const profile = await this.getUserProfile(applicantId);
    const fullName = [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim();
    const applicantName = fullName || fallbackProfile.displayName?.trim() || 'Unbekannt';
    const applicantEmail = (profile.email || fallbackProfile.email || '').trim();
    const applicantPhone = (profile.phone || fallbackProfile.phone || '').trim();
    const applicantProfileImageUrl = (profile.profileImageUrl || fallbackProfile.photoURL || '').trim();
    const applicantAge = profile.age;
    const applicantQualifications = (profile.qualifications || '').trim();
    const applicantAboutMe = (profile.aboutMe || '').trim();

    try {
      const alreadyApplied = await this.hasAppliedToJob(job.id, applicantId);
      if (alreadyApplied) {
        throw new Error('Du hast dich bereits auf diesen Job beworben.');
      }

      await addDoc(collection(this.db, 'jobs', job.id, 'applications'), {
        jobId: job.id,
        applicantId,
        applicantName,
        applicantEmail,
        applicantPhone,
        applicantProfileImageUrl,
        applicantAge,
        applicantQualifications,
        applicantAboutMe,
        motivation: motivation.trim(),
        status: 'pending',
        createdAt: serverTimestamp(),
      } satisfies Omit<JobApplication, 'id' | 'createdAt' | 'selectedAt'> & {
        createdAt: any;
      });
    } catch (e: unknown) {
      if (e instanceof FirebaseError) {
        if (e.code === 'permission-denied') {
          throw new Error('Bewerbung nicht erlaubt. Bitte Firestore Rules fuer jobs/{jobId}/applications pruefen.');
        }

        if (e.code === 'failed-precondition') {
          throw new Error('Bewerbung konnte nicht gespeichert werden. Es fehlt vermutlich ein Firestore-Index.');
        }

        const message = String(e.message || '');
        if (message.includes('ERR_BLOCKED_BY_CLIENT')) {
          throw new Error('Bewerbung konnte nicht gesendet werden, weil ein Browser-Blocker Firestore blockiert.');
        }
      }

      throw e;
    }

    this.sendNewApplicationEmail(job, {
      applicantName,
      applicantEmail,
      applicantPhone,
      applicantProfileImageUrl,
      applicantAge,
      applicantQualifications,
      applicantAboutMe,
      motivation: motivation.trim(),
      createdAtText: new Date().toLocaleString('de-CH'),
    }).catch(() => undefined);

    if (job.createdBy) {
      this.createUserNotification(
        job.createdBy,
        'Neue Bewerbung',
        `${applicantName} hat sich auf "${job.title}" beworben.`,
        'application:new',
        { jobId: job.id },
      ).catch(() => undefined);
    }
  }

  async getApplicationsForJob(jobId: string): Promise<JobApplication[]> {
    const applicationsRef = collection(this.db, 'jobs', jobId, 'applications');
    let snapshot;

    try {
      const q = query(applicationsRef, orderBy('createdAt', 'desc'));
      snapshot = await getDocs(q);
    } catch {
      snapshot = await getDocs(applicationsRef);
    }

    return snapshot.docs.map((applicationDoc) => ({
      id: applicationDoc.id,
      ...applicationDoc.data(),
    } as JobApplication));
  }

  async assignApplicant(job: Job, application: JobApplication, employerId: string): Promise<void> {
    if (!job.id || !application.id) {
      throw new Error('Job oder Bewerbung ist unvollständig.');
    }

    if (job.createdBy && job.createdBy !== employerId) {
      throw new Error('Nur der Ersteller darf Bewerber auswählen.');
    }

    const jobRef = doc(this.db, 'jobs', job.id);
    const jobSnapshot = await getDoc(jobRef);

    if (!jobSnapshot.exists()) {
      throw new Error('Der Job wurde bereits gelöscht.');
    }

    const persistedJob = jobSnapshot.data() as Job;

    if (persistedJob.status === 'assigned' && persistedJob.paymentStatus === 'confirmed') {
      throw new Error('Dieser Job wurde bereits bezahlt und bestätigt.');
    }

    const applicationsRef = collection(this.db, 'jobs', job.id, 'applications');
    const applicationsSnapshot = await getDocs(applicationsRef);
    const batch = writeBatch(this.db);

    batch.update(jobRef, {
      status: 'assigned',
      assignedTo: application.applicantId,
      assignedApplicantName: application.applicantName,
      assignedAt: serverTimestamp(),
      selectedApplicationId: application.id,
      paymentStatus: 'not_started',
      paymentRequestedAt: null,
      paymentConfirmedAt: null,
    });

    applicationsSnapshot.docs.forEach((applicationDoc) => {
      if (applicationDoc.id === application.id) {
        batch.update(applicationDoc.ref, {
          status: 'selected',
          selectedAt: serverTimestamp(),
        });
      } else {
        batch.update(applicationDoc.ref, {
          status: 'pending',
        });
      }
    });

    await batch.commit();

    await Promise.allSettled([
      this.createUserNotification(
        employerId,
        'Bewerber ausgewählt',
        `Du hast ${application.applicantName} für "${persistedJob.title}" ausgewählt.`,
        'application:assigned',
        { jobId: job.id, applicantId: application.applicantId },
      ),
      this.createUserNotification(
        application.applicantId,
        'Du wurdest ausgewählt',
        `Du wurdest für den Job "${persistedJob.title}" ausgewählt.`,
        'application:selected',
        { jobId: job.id },
      ),
    ]);
  }

  async markPaymentPending(jobId: string, applicationId: string, employerId: string): Promise<void> {
    const jobRef = doc(this.db, 'jobs', jobId);
    const snapshot = await getDoc(jobRef);

    if (!snapshot.exists()) {
      throw new Error('Der Job existiert nicht mehr.');
    }

    const job = snapshot.data() as Job;

    if (job.createdBy && job.createdBy !== employerId) {
      throw new Error('Nur der Auftraggeber darf die Zahlung bestätigen.');
    }

    if (job.selectedApplicationId && job.selectedApplicationId !== applicationId) {
      throw new Error('Diese Bewerbung ist nicht als ausgewählt gespeichert.');
    }

    await updateDoc(jobRef, {
      paymentStatus: 'pending',
      paymentRequestedAt: serverTimestamp(),
    });

    if (job.assignedTo) {
      await this.createUserNotification(
        job.assignedTo,
        'Zahlung eingereicht',
        `Der Auftraggeber hat die Zahlung für "${job.title}" eingereicht. Wir prüfen jetzt die Freigabe.`,
        'payment:pending',
        { jobId },
      ).catch(() => undefined);
    }
  }

  async markPaymentConfirmed(jobId: string, applicationId: string, employerId: string): Promise<void> {
    const jobRef = doc(this.db, 'jobs', jobId);
    const snapshot = await getDoc(jobRef);

    if (!snapshot.exists()) {
      throw new Error('Der Job existiert nicht mehr.');
    }

    const job = snapshot.data() as Job;

    if (job.createdBy && job.createdBy !== employerId) {
      throw new Error('Nur der Auftraggeber darf die Zahlung bestätigen.');
    }

    if (job.selectedApplicationId && job.selectedApplicationId !== applicationId) {
      throw new Error('Diese Bewerbung ist nicht als ausgewählt gespeichert.');
    }

    await updateDoc(jobRef, {
      paymentStatus: 'confirmed',
      paymentRequestedAt: serverTimestamp(),
      paymentConfirmedAt: serverTimestamp(),
    });

    if (job.assignedTo) {
      await this.createUserNotification(
        job.assignedTo,
        'Zahlung bestätigt',
        `Die Zahlung für "${job.title}" wurde erfolgreich bestätigt.`,
        'payment:confirmed',
        { jobId },
      ).catch(() => undefined);
    }
  }

  async cancelPayment(jobId: string, employerId: string): Promise<void> {
    const jobRef = doc(this.db, 'jobs', jobId);
    const snapshot = await getDoc(jobRef);

    if (!snapshot.exists()) {
      throw new Error('Der Job existiert nicht mehr.');
    }

    const job = snapshot.data() as Job;

    if (job.createdBy && job.createdBy !== employerId) {
      throw new Error('Nur der Auftraggeber darf die Zahlung abbrechen.');
    }

    if (job.paymentStatus === 'confirmed') {
      throw new Error('Eine bestätigte Zahlung kann nicht abgebrochen werden.');
    }

    const applicationsRef = collection(this.db, 'jobs', jobId, 'applications');
    const applicationsSnapshot = await getDocs(applicationsRef);
    const batch = writeBatch(this.db);

    batch.update(jobRef, {
      status: 'open',
      assignedTo: null,
      assignedApplicantName: null,
      assignedAt: null,
      selectedApplicationId: null,
      paymentStatus: 'not_started',
      paymentRequestedAt: null,
      paymentConfirmedAt: null,
    });

    applicationsSnapshot.docs.forEach((applicationDoc) => {
      batch.update(applicationDoc.ref, {
        status: 'pending',
        selectedAt: null,
      });
    });

    await batch.commit();
  }

  async deleteJob(id: string): Promise<void> {
    const jobDocRef = doc(this.db, 'jobs', id);
    await deleteDoc(jobDocRef);
  }

  async submitRating(
    jobId: string,
    fromUserId: string,
    toUserId: string,
    role: 'employer' | 'employee',
    points: number,
    reason: string,
  ): Promise<void> {
    if (points < 1 || points > 10) {
      throw new Error('Bewertung muss zwischen 1 und 10 liegen.');
    }

    if (reason.trim().length < 10) {
      throw new Error('Begründung muss mindestens 10 Zeichen lang sein.');
    }

    const jobRef = doc(this.db, 'jobs', jobId);
    const userRef = doc(this.db, 'users', toUserId);
    const ratingField = role === 'employer' ? 'employerRating' : 'employeeRating';
    const ratedFlag = role === 'employer' ? 'ratedByEmployer' : 'ratedByEmployee';

    await runTransaction(this.db, async (tx) => {
      const userSnap = await tx.get(userRef);
      const userData = userSnap.data() || {};
      const currentCount: number = userData['ratingCount'] || 0;
      const currentAvg: number = userData['avgRating'] || 0;
      const newCount = currentCount + 1;
      const newAvg = parseFloat(((currentAvg * currentCount + points) / newCount).toFixed(2));

      tx.update(jobRef, {
        [ratingField]: { points, reason: reason.trim(), fromUserId, createdAt: serverTimestamp() },
        [ratedFlag]: true,
      });

      tx.update(userRef, {
        ratingCount: newCount,
        avgRating: newAvg,
      });
    });
  }

  async getUserPublicProfile(userId: string): Promise<{ avgRating?: number; ratingCount?: number; completedJobsCount?: number; firstName?: string; lastName?: string } | null> {
    try {
      const userRef = doc(this.db, 'users', userId);
      const snap = await this.withTimeout(getDoc(userRef));
      if (!snap.exists()) return null;
      const d = snap.data();
      return {
        avgRating: d['avgRating'],
        ratingCount: d['ratingCount'],
        completedJobsCount: d['completedJobsCount'],
        firstName: d['firstName'],
        lastName: d['lastName'],
      };
    } catch {
      return null;
    }
  }
}