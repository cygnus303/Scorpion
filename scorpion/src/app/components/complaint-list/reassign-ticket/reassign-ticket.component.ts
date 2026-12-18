import { CommonModule, DatePipe } from '@angular/common';
import { Component, EventEmitter, inject, Output, TemplateRef, ViewChild } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgSelectModule } from '@ng-select/ng-select';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';

import { ComplaintService } from 'app/shared/services/complaint.service';
import { DocketService } from 'app/shared/services/docket.service';
import { SweetAlertService } from 'app/shared/services/sweet-alert.service';
import { DynamicDataService } from 'app/shared/services/dynamic-data.service';

export interface ReassignUserOption {
  userId: string;
  userName: string;
  displayLabel: string;
  emailId?: string;
}

@Component({
  selector: 'app-reassign-ticket',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, NgSelectModule],
  templateUrl: './reassign-ticket.component.html',
  styleUrl: './reassign-ticket.component.scss',
  providers: [DatePipe, BsModalService]
})
export class ReassignTicketComponent {
  @ViewChild('ReassignTemplate') reassignTemplate!: TemplateRef<any>;
  @Output() dataEmitter = new EventEmitter<void>();

  private modalService = inject(BsModalService);
  private complaintService = inject(ComplaintService);
  private docketService = inject(DocketService);
  private sweetAlertService = inject(SweetAlertService);
  private datePipe = inject(DatePipe);
  private dynamicDataService = inject(DynamicDataService);

  public modalRef?: BsModalRef;
  public reassignForm!: FormGroup;
  public complaintData: any = null;
  public userList: ReassignUserOption[] = [];
  public isUsersLoading: boolean = false;
  public isSubmitting: boolean = false;
  public isSubmitted: boolean = false;
  public reassignTimestamp: Date = new Date();

  get currentAssignedText(): string {
    if (!this.complaintData) return '—';
    const id = (this.complaintData.assignToId || this.complaintData.assignedToId || '').toString().trim();
    const name = (this.complaintData.assignedTo || '').toString().trim();
    if (id && name) return `${id} - ${name}`;
    return id || name || '—';
  }

  get formattedComplaintDate(): string {
    if (!this.complaintData) return '—';
    const raw = (this.complaintData.ticketDate || this.complaintData.compalaintDate || '').toString().trim();
    if (!raw || raw === '-' || raw === '—') return '—';

    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s.*)?$/.exec(raw);
    if (dmyMatch) {
      const day = dmyMatch[1].padStart(2, '0');
      const monthIdx = Number(dmyMatch[2]) - 1;
      const year = dmyMatch[3];
      if (monthIdx >= 0 && monthIdx < 12) {
        return `${day} ${months[monthIdx]} ${year}`;
      }
    }

    const d = new Date(raw);
    if (!isNaN(d.getTime())) {
      return this.datePipe.transform(d, 'dd MMM yyyy') || raw;
    }
    return raw;
  }

  get formattedReassignTimestamp(): string {
    return this.datePipe.transform(this.reassignTimestamp, 'dd MMM yyyy, HH:mm') || '—';
  }

  openModal(complaint: any) {
    this.complaintData = complaint || {};
    this.isSubmitted = false;
    this.isSubmitting = false;
    this.reassignTimestamp = new Date();

    this.reassignForm = new FormGroup({
      assignedToId: new FormControl(null, [Validators.required]),
      remarks: new FormControl('')
    });

    this.modalRef = this.modalService.show(this.reassignTemplate, {
      class: 'modal-dialog-centered reassign-modal-dialog',
      backdrop: 'static',
      keyboard: false
    });

    this.getUsers();
  }

  closeModal() {
    this.modalRef?.hide();
    this.isSubmitted = false;
    this.isSubmitting = false;
  }

  getUsers() {
    this.isUsersLoading = true;
    const payload = {
      FilterJson: {
        ReportId: 401,
        LocCode: this.docketService.loginUserList.LocationCode
      }
    };
    this.dynamicDataService.getDynamicData(payload).subscribe({
      next: (res: any) => {
        this.isUsersLoading = false;
        if (res && res.Table1 && res.Table1.length > 0) {
          this.userList = res.Table1.map((u: any) => ({
            ...u,
            displayLabel: `${u.UserId}: ${u.Name}`
          }));
        } else {
          this.userList = [];
        }
      },
      error: (err) => {
        this.isUsersLoading = false;
        console.error('Error loading users for reassign', err);
      }
    });
  }

  onSubmitReassign() {
    this.isSubmitted = true;
    if (this.reassignForm.invalid) {
      this.reassignForm.markAllAsTouched();
      return;
    }

    const formVal = this.reassignForm.value;
    const now = new Date();
    this.reassignTimestamp = now;

    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const reassignDateIso = `${year}-${month}-${day}T00:00:00.000Z`;
    const reassignTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const entryBy = (
      this.docketService.loginUserList?.UserId ||
      this.docketService.BaseUserCode ||
      this.docketService.loginUserList?.BaseUserName ||
      ''
    ).toString();

    const payload = {
      complaintId: (this.complaintData?.complaintID || this.complaintData?.complaintId || '').toString(),
      newAssignedTo: (formVal.assignedToId || '').toString(),
      reassignDate: reassignDateIso,
      reassignTime: reassignTime,
      remarks: (formVal.remarks || '').trim(),
      entryBy: entryBy
    };

    this.isSubmitting = true;
    this.complaintService.reassignTicket(payload).subscribe({
      next: (response: any) => {
        this.isSubmitting = false;
        if (response?.status === 1) {
          this.sweetAlertService.success(response?.message || 'Ticket reassigned successfully.');
          this.dataEmitter.emit();
          this.closeModal();
        } else {
          this.sweetAlertService.error(response?.error?.message || response?.message || 'Failed to reassign ticket.');
        }
      },
      error: (err: any) => {
        this.isSubmitting = false;
        this.sweetAlertService.error(err?.error?.message || err?.message || 'Failed to reassign ticket.');
      }
    });
  }
}
