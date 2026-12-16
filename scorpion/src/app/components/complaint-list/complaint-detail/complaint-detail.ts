import { CommonModule } from '@angular/common';
import { Component, inject, TemplateRef, ViewChild } from '@angular/core';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import { finalize, Observable } from 'rxjs';

import { DocDataDetail, EscalatedHistory, ReassignHistory, UpdateHistory } from 'app/shared/models/complaint.model';
import { ComplaintService } from 'app/shared/services/complaint.service';
import { DynamicDataService } from 'app/shared/services/dynamic-data.service';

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
  public reassignModalRef?: BsModalRef;

  public updateHistoryList: UpdateHistory[] = [];
  public escalatedHistory: EscalatedHistory[] = [];
  public reassignHistoryList: ReassignHistory[] = [];
  public complaintResponse: any = null;
  public docketNoList?: DocDataDetail;
  public isLoading: boolean = false;
  public isDocketLoading: boolean = false;
  public isUpdateHistoryLoading: boolean = false;
  public isEscalationLoading: boolean = false;
  public isReassignHistoryLoading: boolean = false;
  private pendingRequests: number = 0;

  public modalService = inject(BsModalService);
  public complaintService = inject(ComplaintService);
  private dynamicDataService = inject(DynamicDataService);

  @ViewChild('Templatepod') Templatepod!: TemplateRef<any>;
  @ViewChild('historyModalTemplate') historyModalTemplate!: TemplateRef<any>;
  @ViewChild('escalationModalTemplate') escalationModalTemplate!: TemplateRef<any>;
  @ViewChild('reassignModalTemplate') reassignModalTemplate!: TemplateRef<any>;

  private trackLoading<T>(obs$: Observable<T>): Observable<T> {
    this.pendingRequests++;
    this.isLoading = true;
    return obs$.pipe(
      finalize(() => {
        this.pendingRequests = Math.max(0, this.pendingRequests - 1);
        if (this.pendingRequests === 0) {
          this.isLoading = false;
        }
      })
    );
  }

  showPopupWithLoading(apiCall: () => any) {
    this.pendingRequests = 0;
    this.isLoading = true;
    this.isDocketLoading = false;
    this.isUpdateHistoryLoading = false;
    this.isEscalationLoading = false;
    this.isReassignHistoryLoading = false;
    this.complaintResponse = null;
    this.docketNoList = undefined;
    this.updateHistoryList = [];
    this.escalatedHistory = [];
    this.reassignHistoryList = [];

    this.modalRef = this.modalService.show(this.Templatepod, {
      class: 'modal-xl modal-dialog-centered custom-complaint-view-modal',
      backdrop: true
    });

    this.trackLoading(apiCall()).subscribe({
      next: (response: any) => {
        const data = response?.data || response;
        if (data) {
          this.complaintResponse = data;
          const inlineReassigns = data?.reassignHistory || data?.reassignedHistory || data?.reassignList;
          if (Array.isArray(inlineReassigns)) {
            this.reassignHistoryList = this.filterValidRows<ReassignHistory>(
              inlineReassigns.map((row: any) => this.normalizeReassignRow(row)),
              ['oldAssignedTo', 'newAssignedTo', 'reassignDate', 'entryBy', 'remarks']
            );
          }
          this.updateHistory(data?.complaintID);
          if (data?.documentNo) {
            this.onDocketNo(data.documentNo);
          }
        }
      },
      error: () => {
        this.pendingRequests = 0;
        this.isLoading = false;
        this.complaintResponse = null;
        this.onClose();
      }
    });
  }

  onClose() {
    this.pendingRequests = 0;
    this.isLoading = false;
    this.modalRef?.hide();
  }

  private filterValidRows<T>(rows: any, keys: string[]): T[] {
    if (!Array.isArray(rows)) return [];
    return rows.filter(row =>
      row && keys.some(k => {
        const val = row[k];
        return val !== null && val !== undefined && String(val).trim() !== '';
      })
    );
  }

  updateHistory(complaintID: any) {
    if (!complaintID) return;

    this.isUpdateHistoryLoading = true;
    this.trackLoading(this.complaintService.getupdateHistory(complaintID)).subscribe({
      next: (res: any) => {
        this.updateHistoryList = this.filterValidRows<UpdateHistory>(res?.data, [
          'updateBy',
          'updateDate',
          'updateRemark'
        ]);
        this.isUpdateHistoryLoading = false;
      },
      error: () => {
        this.updateHistoryList = [];
        this.isUpdateHistoryLoading = false;
      }
    });

    this.isEscalationLoading = true;
    this.trackLoading(this.complaintService.getEscalatedHistory(complaintID)).subscribe({
      next: (res: any) => {
        this.escalatedHistory = this.filterValidRows<EscalatedHistory>(res?.data, [
          'escalatedId',
          'escalatedTo',
          'escalatedEmail',
          'escalatedDate',
          'remark'
        ]);
        this.isEscalationLoading = false;
      },
      error: () => {
        this.escalatedHistory = [];
        this.isEscalationLoading = false;
      }
    });

    const reassignPayload = {
      FilterJson: {
        ReportId: '400',
        ComplaintId: complaintID
      }
    };

    this.isReassignHistoryLoading = true;
    this.trackLoading(this.dynamicDataService.getDynamicData(reassignPayload)).subscribe({
      next: (res: any) => {
        const list = Array.isArray(res?.Table1)
          ? res.Table1
          : (Array.isArray(res?.data?.Table1)
            ? res.data.Table1
            : (Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : [])));
        const normalized = list.map((row: any) => this.normalizeReassignRow(row));
        this.reassignHistoryList = this.filterValidRows<ReassignHistory>(normalized, [
          'oldAssignedTo',
          'newAssignedTo',
          'reassignDate',
          'entryBy',
          'remarks'
        ]);
        this.isReassignHistoryLoading = false;
      },
      error: () => {
        // Keep any inline reassign history from detail response
        this.isReassignHistoryLoading = false;
      }
    });
  }

  private normalizeReassignRow(row: any): ReassignHistory {
    return {
      ...row,
      oldAssignedTo: row?.oldAssignedTo || row?.OldAssignedTo || row?.previousAssignedTo || row?.PreviousAssignedTo || row?.fromUser || row?.FromUser || row?.OldUser || row?.oldUser || '',
      newAssignedTo: row?.newAssignedTo || row?.NewAssignedTo || row?.assignedTo || row?.AssignedTo || row?.toUser || row?.ToUser || row?.NewUser || row?.newUser || '',
      reassignDate: row?.reassignDate || row?.ReassignDate || row?.reassignDateTime || row?.ReassignDateTime || row?.entryDate || row?.EntryDate || '',
      reassignTime: row?.reassignTime || row?.ReassignTime || '',
      entryBy: row?.entryBy || row?.EntryBy || row?.reassignedBy || row?.ReassignedBy || row?.createdBy || row?.CreatedBy || '',
      remarks: row?.remarks || row?.Remarks || row?.remark || row?.Remark || ''
    };
  }

  onDocketNo(docketNo: any) {
    if (!docketNo) return;
    this.isDocketLoading = true;
    this.trackLoading(this.complaintService.getDocDataDetail(docketNo)).subscribe({
      next: (response: any) => {
        const data = response?.data || response;
        if (data) {
          this.docketNoList = data;
        }
        this.isDocketLoading = false;
      },
      error: () => {
        this.docketNoList = undefined;
        this.isDocketLoading = false;
      }
    });
  }

  openHistoryPopup(): void {
    this.historyModalRef = this.modalService.show(this.historyModalTemplate, {
      class: 'modal-lg modal-dialog-centered history-modal',
      backdrop: true,
      ignoreBackdropClick: false
    });
  }

  openEscalation(): void {
    this.escalationModalRef = this.modalService.show(this.escalationModalTemplate, {
      class: 'modal-lg modal-dialog-centered escalation-modal',
      backdrop: true,
      ignoreBackdropClick: false
    });
  }

  openReassignHistory(): void {
    this.reassignModalRef = this.modalService.show(this.reassignModalTemplate, {
      class: 'modal-lg modal-dialog-centered history-modal',
      backdrop: true,
      ignoreBackdropClick: false
    });
  }

  formatDisplayDate(dateVal: any): string {
    if (!dateVal) return '--';
    const str = String(dateVal).trim();
    if (!str || str === '-' || str === '—') return '--';

    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const dmyMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s.*)?$/.exec(str);
    if (dmyMatch) {
      const day = dmyMatch[1].padStart(2, '0');
      const monthIdx = Number(dmyMatch[2]) - 1;
      const year = dmyMatch[3];
      if (monthIdx >= 0 && monthIdx < 12) {
        return `${day} ${months[monthIdx]} ${year}`;
      }
    }

    const d = new Date(str);
    if (isNaN(d.getTime())) return str;
    return `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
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
