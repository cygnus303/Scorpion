import { CommonModule } from '@angular/common';
import { Component, inject, TemplateRef, ViewChild } from '@angular/core';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';

import { DocDataDetail, EscalatedHistory, ReassignHistory, UpdateHistory } from 'app/shared/models/complaint.model';
import { ComplaintService } from 'app/shared/services/complaint.service';

@Component({
  selector: 'app-complaint-detail',
  standalone: true,
  imports: [CommonModule],
  providers: [BsModalService],
  templateUrl: './complaint-detail.html',
  styleUrl: './complaint-detail.scss'
})
export class ComplaintDetail {
  public modalRef?: BsModalRef;
  public historyModalRef?: BsModalRef;
  public escalationModalRef?: BsModalRef;

  public updateHistoryList: UpdateHistory[] = [];
  public escalatedHistory: EscalatedHistory[] = [];
  public reassignHistoryList: ReassignHistory[] = [];
  public complaintResponse: any = null;
  public docketNoList?: DocDataDetail;
  public isLoading: boolean = false;
  public activeSectionTab: 'overview' | 'updates' | 'escalations' | 'reassigns' = 'overview';

  public modalService = inject(BsModalService);
  public complaintService = inject(ComplaintService);

  @ViewChild('Templatepod') Templatepod!: TemplateRef<any>;
  @ViewChild('historyModalTemplate') historyModalTemplate!: TemplateRef<any>;
  @ViewChild('escalationModalTemplate') escalationModalTemplate!: TemplateRef<any>;

  showPopupWithLoading(apiCall: () => any) {
    this.isLoading = true;
    this.complaintResponse = null;
    this.docketNoList = undefined;
    this.updateHistoryList = [];
    this.escalatedHistory = [];
    this.reassignHistoryList = [];
    this.activeSectionTab = 'overview';

    this.modalRef = this.modalService.show(this.Templatepod, {
      class: 'modal-lg modal-dialog-centered custom-complaint-view-modal',
      backdrop: true
    });

    apiCall().subscribe({
      next: (response: any) => {
        const data = response?.data || response;
        if (data) {
          this.isLoading = false;
          this.complaintResponse = data;
          const inlineReassigns = data?.reassignHistory || data?.reassignedHistory || data?.reassignList;
          if (Array.isArray(inlineReassigns)) {
            this.reassignHistoryList = inlineReassigns;
          }
          this.updateHistory(data?.complaintID);
          if (data?.documentNo) {
            this.onDocketNo(data.documentNo);
          }
        } else {
          this.isLoading = false;
        }
      },
      error: () => {
        this.isLoading = false;
        this.complaintResponse = null;
        this.onClose();
      }
    });
  }

  onClose() {
    this.modalRef?.hide();
  }

  updateHistory(complaintID: any) {
    if (!complaintID) return;

    this.complaintService.getupdateHistory(complaintID).subscribe({
      next: (res: any) => {
        this.updateHistoryList = Array.isArray(res?.data) ? res.data : [];
      },
      error: () => {
        this.updateHistoryList = [];
      }
    });

    this.complaintService.getEscalatedHistory(complaintID).subscribe({
      next: (res: any) => {
        this.escalatedHistory = Array.isArray(res?.data) ? res.data : [];
      },
      error: () => {
        this.escalatedHistory = [];
      }
    });

    this.complaintService.getReassignHistory(complaintID).subscribe({
      next: (res: any) => {
        const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
        if (list.length > 0 || this.reassignHistoryList.length === 0) {
          this.reassignHistoryList = list;
        }
      },
      error: () => {
        // Keep any inline reassign history from detail response
      }
    });
  }

  onDocketNo(docketNo: any) {
    if (!docketNo) return;
    this.complaintService.getDocDataDetail(docketNo).subscribe({
      next: (response: any) => {
        const data = response?.data || response;
        if (data) {
          this.docketNoList = data;
        }
      },
      error: () => {
        this.docketNoList = undefined;
      }
    });
  }

  openHistoryPopup(): void {
    this.historyModalRef = this.modalService.show(this.historyModalTemplate, {
      class: 'modal-xl modal-dialog-centered history-modal',
      backdrop: true,
      ignoreBackdropClick: false
    });
  }

  openEscalation(): void {
    this.escalationModalRef = this.modalService.show(this.escalationModalTemplate, {
      class: 'modal-xl modal-dialog-centered escalation-modal',
      backdrop: true,
      ignoreBackdropClick: false
    });
  }

  getStatusBadgeClass(status: string): string {
    const s = (status || '').trim().toLowerCase();
    if (s === 'closed' || s === 'resolved') return 'status-closed';
    if (s === 'escalated') return 'status-escalated';
    if (s === 'updated' || s === 'in progress') return 'status-updated';
    return 'status-new';
  }

  getPriorityBadgeClass(priority: string): string {
    const p = (priority || '').trim().toLowerCase();
    if (p.includes('high') || p.includes('urgent') || p.includes('critical')) return 'priority-high';
    if (p.includes('medium')) return 'priority-medium';
    return 'priority-normal';
  }
}
