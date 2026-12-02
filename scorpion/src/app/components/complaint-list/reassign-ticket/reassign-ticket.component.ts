import { CommonModule, DatePipe } from '@angular/common';
import { Component, EventEmitter, inject, Output, TemplateRef, ViewChild } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgSelectModule } from '@ng-select/ng-select';
import { BsDatepickerModule } from 'ngx-bootstrap/datepicker';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';

import { ComplaintService } from 'app/shared/services/complaint.service';
import { DocketService } from 'app/shared/services/docket.service';
import { SweetAlertService } from 'app/shared/services/sweet-alert.service';
import { THCMasterService } from 'app/shared/services/thc-master.service';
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
  imports: [CommonModule, FormsModule, ReactiveFormsModule, NgSelectModule, BsDatepickerModule],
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

  public modalRef?: BsModalRef;
  public reassignForm!: FormGroup;
  public complaintData: any = null;
  public userList: ReassignUserOption[] = [];
  public isUsersLoading: boolean = false;
  public isSubmitting: boolean = false;
  public isSubmitted: boolean = false;

  public hours: string[] = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
  public minutes: string[] = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

  public datePickerConfig = {
    containerClass: 'theme-dark-blue',
    dateInputFormat: 'DD/MM/YYYY',
    showWeekNumbers: false
  };


    constructor(private dynamicDataService: DynamicDataService) {}
  
  get currentAssignedText(): string {
    if (!this.complaintData) return '—';
    const id = (this.complaintData.assignToId || this.complaintData.assignedToId || '').toString().trim();
    const name = (this.complaintData.assignedTo || '').toString().trim();
    if (id && name) return `${id} - ${name}`;
    return id || name || '—';
  }

  get formattedComplaintDate(): string {
    if (!this.complaintData) return '—';
    return this.complaintData.ticketDate || this.complaintData.compalaintDate || '—';
  }

  openModal(complaint: any) {
    this.complaintData = complaint || {};
    this.isSubmitted = false;
    this.isSubmitting = false;

    const now = new Date();
    this.reassignForm = new FormGroup({
      reassignDate: new FormControl(now, [Validators.required]),
      reassignHour: new FormControl(String(now.getHours()).padStart(2, '0'), [Validators.required]),
      reassignMinute: new FormControl(String(now.getMinutes()).padStart(2, '0'), [Validators.required]),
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
        "FilterJson": {
          "ReportId": 401,
          "LocCode": this.docketService.loginUserList.LocationCode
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
          console.error("Error checking bounced cheque", err);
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
    const baseDate = formVal.reassignDate ? new Date(formVal.reassignDate) : new Date();
    const year = baseDate.getFullYear();
    const month = String(baseDate.getMonth() + 1).padStart(2, '0');
    const day = String(baseDate.getDate()).padStart(2, '0');
    const reassignDateIso = `${year}-${month}-${day}T00:00:00.000Z`;
    const reassignTime = `${formVal.reassignHour}:${formVal.reassignMinute}`;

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
