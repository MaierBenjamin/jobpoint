import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService, UserProfile, AssignedJobInfo, PendingPaymentInfo } from '../../../services/admin.service';
import { AuthStateService } from '../../../auth-state.service';
import { Job } from '../../../services/job.service';

type TabType = 'assigned-jobs' | 'all-jobs' | 'users';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin.html',
  styleUrl: './admin.css',
})
export class AdminComponent implements OnInit {
  activeTab: TabType = 'assigned-jobs';
  assignedJobs: AssignedJobInfo[] = [];
  filteredAssignedJobs: AssignedJobInfo[] = [];
  pendingPayments: PendingPaymentInfo[] = [];
  allJobs: Job[] = [];
  filteredAllJobs: Job[] = [];
  allUsers: UserProfile[] = [];
  filteredAllUsers: UserProfile[] = [];
  errorMessage = '';
  successMessage = '';

  assignedJobsSearchQuery = '';
  allJobsSearchQuery = '';
  usersSearchQuery = '';

  showConfirmDelete = false;
  confirmDeleteType: 'user' | 'job' = 'user';
  confirmDeleteId = '';
  confirmDeleteName = '';

  showUserDetailsModal = false;
  selectedUser: UserProfile | null = null;

  showJobDetailsModal = false;
  selectedJob: AssignedJobInfo | null = null;

  constructor(
    private adminService: AdminService,
    private authState: AuthStateService
  ) {}

  private async withLoadingTimeout<T>(operation: Promise<T>, errorMessage: string): Promise<T | null> {
    this.errorMessage = '';

    try {
      return await Promise.race([
        operation,
        new Promise<null>((_, reject) =>
          setTimeout(() => reject(new Error('admin-load-timeout')), 5000)
        ),
      ]);
    } catch (error) {
      this.errorMessage = errorMessage;
      console.error(error);
      return null;
    }
  }

  ngOnInit(): void {
    this.loadAssignedJobs();
  }

  async loadAssignedJobs(): Promise<void> {
    const jobs = await this.withLoadingTimeout(
      this.adminService.getAssignedJobs(),
      'Vergebene Jobs konnten nicht geladen werden. Bitte pruefe Firestore-Regeln oder blockierte Requests.'
    );

    const pendingPayments = await this.withLoadingTimeout(
      this.adminService.getPendingPaymentConfirmations(),
      'Pending-Zahlungen konnten nicht geladen werden.'
    );

    if (jobs && pendingPayments) {
      this.assignedJobs = jobs;
      this.filteredAssignedJobs = jobs;
      this.assignedJobsSearchQuery = '';
      this.pendingPayments = pendingPayments;
      this.activeTab = 'assigned-jobs';
    }
  }

  async loadAllJobs(): Promise<void> {
    const jobs = await this.withLoadingTimeout(
      this.adminService.getAllJobs(),
      'Alle Jobs konnten nicht geladen werden. Bitte pruefe Firestore-Regeln oder blockierte Requests.'
    );

    if (jobs) {
      this.allJobs = jobs;
      this.filteredAllJobs = jobs;
      this.allJobsSearchQuery = '';
      this.activeTab = 'all-jobs';
    }
  }

  async loadAllUsers(): Promise<void> {
    const users = await this.withLoadingTimeout(
      this.adminService.getAllUsers(),
      'Alle User konnten nicht geladen werden. Bitte pruefe Firestore-Regeln oder blockierte Requests.'
    );

    if (users) {
      this.allUsers = users;
      this.filteredAllUsers = users;
      this.usersSearchQuery = '';
      this.activeTab = 'users';
    }
  }

  async showUserDetails(userId: string): Promise<void> {
    const user = await this.withLoadingTimeout(
      this.adminService.getUserProfile(userId),
      'User-Details konnten nicht geladen werden.'
    );

    if (user) {
      this.selectedUser = user;
      this.showUserDetailsModal = true;
    }
  }

  showJobDetails(job: AssignedJobInfo): void {
    this.selectedJob = job;
    this.showJobDetailsModal = true;
  }

  async makeUserAdmin(userId: string): Promise<void> {
    try {
      await this.adminService.makeUserAdmin(userId);
      this.successMessage = 'User wurde zum Admin ernannt';
      await this.loadAllUsers();
      setTimeout(() => (this.successMessage = ''), 3000);
    } catch (error) {
      this.errorMessage = 'Fehler beim Setzen des Admin-Status';
      console.error(error);
    }
  }

  async removeUserAdmin(userId: string): Promise<void> {
    try {
      await this.adminService.removeUserAdmin(userId);
      this.successMessage = 'Admin-Status wurde entfernt';
      await this.loadAllUsers();
      setTimeout(() => (this.successMessage = ''), 3000);
    } catch (error) {
      this.errorMessage = 'Fehler beim Entfernen des Admin-Status';
      console.error(error);
    }
  }

  openDeleteConfirmation(type: 'user' | 'job', id: string, name: string): void {
    this.confirmDeleteType = type;
    this.confirmDeleteId = id;
    this.confirmDeleteName = name;
    this.showConfirmDelete = true;
  }

  async confirmDelete(): Promise<void> {
    if (!this.confirmDeleteId) return;

    try {
      if (this.confirmDeleteType === 'user') {
        await this.adminService.deleteUser(this.confirmDeleteId);
        this.successMessage = `User "${this.confirmDeleteName}" wurde gelöscht`;
        await this.loadAllUsers();
      } else if (this.confirmDeleteType === 'job') {
        await this.adminService.deleteJob(this.confirmDeleteId);
        this.successMessage = `Job "${this.confirmDeleteName}" wurde gelöscht`;
        await this.loadAllJobs();
      }
      this.showConfirmDelete = false;
      setTimeout(() => (this.successMessage = ''), 3000);
    } catch (error) {
      this.errorMessage = `Fehler beim Löschen`;
      console.error(error);
    }
  }

  async deleteUserData(userId: string, fieldName: string): Promise<void> {
    if (!confirm(`Sind Sie sicher, dass Sie ${fieldName} löschen möchten?`)) {
      return;
    }

    try {
      const fieldKey = fieldName.toLowerCase() === 'email' ? 'email' : fieldName.toLowerCase();
      await this.adminService.deleteUserData(userId, [fieldKey]);
      this.successMessage = `${fieldName} wurde gelöscht`;
      if (this.selectedUser) {
        const updated = await this.adminService.getUserProfile(userId);
        if (updated) {
          this.selectedUser = updated;
        }
      }
      setTimeout(() => (this.successMessage = ''), 3000);
    } catch (error) {
      this.errorMessage = `Fehler beim Löschen von ${fieldName}`;
      console.error(error);
    }
  }

  async markAsContactEstablished(jobId: string, jobTitle: string): Promise<void> {
    if (!confirm(`Soll dieser Job als "Kontakt hergestellt" markiert werden?`)) {
      return;
    }

    try {
      await this.adminService.markJobAsContactEstablished(jobId);
      this.successMessage = `Job "${jobTitle}" wurde als Kontakt hergestellt markiert`;
      await this.loadAssignedJobs();
      this.showJobDetailsModal = false;
      setTimeout(() => (this.successMessage = ''), 3000);
    } catch (error) {
      this.errorMessage = 'Fehler beim Markieren des Jobs';
      console.error(error);
    }
  }

  async markAsCompleted(jobId: string, jobTitle: string): Promise<void> {
    if (!confirm(`Soll dieser Job als "Abgeschlossen" markiert werden?`)) {
      return;
    }

    try {
      await this.adminService.markJobAsCompleted(jobId);
      this.successMessage = `Job "${jobTitle}" wurde als abgeschlossen markiert`;
      await this.loadAssignedJobs();
      this.showJobDetailsModal = false;
      setTimeout(() => (this.successMessage = ''), 3000);
    } catch (error) {
      this.errorMessage = 'Fehler beim Markieren des Jobs';
      console.error(error);
    }
  }

  async confirmPayment(jobId: string, jobTitle: string): Promise<void> {
    if (!confirm(`Zahlung fuer "${jobTitle}" bestaetigen und Kontaktdaten freigeben?`)) {
      return;
    }

    try {
      await this.adminService.confirmPayment(jobId);
      this.successMessage = `Zahlung fuer "${jobTitle}" wurde bestaetigt`;
      await this.loadAssignedJobs();
      setTimeout(() => (this.successMessage = ''), 3000);
    } catch (error) {
      this.errorMessage = 'Fehler beim Bestaetigen der Zahlung';
      console.error(error);
    }
  }

  paymentStatusLabel(status?: string): string {
    if (status === 'confirmed') return 'Bezahlt / bestaetigt';
    if (status === 'pending') return 'Wartet auf Bestaetigung';
    if (status === 'not_started') return 'Noch nicht eingereicht';
    return status || '-';
  }

  formatDate(date: any): string {
    if (!date) return '-';
    if (date.toDate) {
      return new Date(date.toDate()).toLocaleDateString('de-DE', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    if (date instanceof Date) {
      return date.toLocaleDateString('de-DE', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    return '-';
  }

  closeModals(): void {
    this.showUserDetailsModal = false;
    this.showJobDetailsModal = false;
    this.showConfirmDelete = false;
  }

  filterAssignedJobs(): void {
    const query = this.assignedJobsSearchQuery.toLowerCase();
    this.filteredAssignedJobs = this.assignedJobs.filter(job => {
      const titleMatch = job.title?.toLowerCase().includes(query);
      const creatorMatch = 
        job.createdByProfile?.firstName?.toLowerCase().includes(query) ||
        job.createdByProfile?.lastName?.toLowerCase().includes(query) ||
        job.createdByProfile?.email?.toLowerCase().includes(query);
      const applicantMatch =
        job.assignedToProfile?.firstName?.toLowerCase().includes(query) ||
        job.assignedToProfile?.lastName?.toLowerCase().includes(query) ||
        job.assignedToProfile?.email?.toLowerCase().includes(query);
      return titleMatch || creatorMatch || applicantMatch;
    });
  }

  filterAllJobs(): void {
    const query = this.allJobsSearchQuery.toLowerCase();
    this.filteredAllJobs = this.allJobs.filter(job => {
      const titleMatch = job.title?.toLowerCase().includes(query);
      const creatorMatch = job.createdBy?.toLowerCase().includes(query);
      const statusMatch = job.status?.toLowerCase().includes(query);
      return titleMatch || creatorMatch || statusMatch;
    });
  }

  filterAllUsers(): void {
    const query = this.usersSearchQuery.toLowerCase();
    this.filteredAllUsers = this.allUsers.filter(user => {
      const nameMatch = 
        user.firstName?.toLowerCase().includes(query) ||
        user.lastName?.toLowerCase().includes(query);
      const emailMatch = user.email?.toLowerCase().includes(query);
      const phoneMatch = user.phone?.toLowerCase().includes(query);
      return nameMatch || emailMatch || phoneMatch;
    });
  }

  getInitials(user: UserProfile | undefined): string {
    if (!user) return '?';
    const first = user.firstName?.charAt(0) || '';
    const last = user.lastName?.charAt(0) || '';
    return (first + last).toUpperCase() || '?';
  }
}
