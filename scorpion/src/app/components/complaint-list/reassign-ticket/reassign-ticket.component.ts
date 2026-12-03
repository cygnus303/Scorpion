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
  public minDate: Date = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());

  public datePickerConfig: any = {
    containerClass: 'theme-dark-blue reassign-dp',
    dateInputFormat: 'DD MMM YYYY',
    showWeekNumbers: false,
    minDate: this.minDate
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
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    this.minDate = today;
    this.datePickerConfig = {
      ...this.datePickerConfig,
      minDate: today
    };

    this.reassignForm = new FormGroup({
      reassignDate: new FormControl(now, [Validators.required]),
      reassignHour: new FormControl(String(now.getHours()).padStart(2, '0'), [Validators.required]),
      reassignMinute: new FormControl(String(now.getMinutes()).padStart(2, '0'), [Validators.required]),
      assignedToId: new FormControl(null, [Validators.required]),
      remarks: new FormControl('')
    });

    this.reassignForm.get('reassignDate')?.valueChanges.subscribe((val) => {
      if (val) {
        const picked = new Date(val);
        const pickedDay = new Date(picked.getFullYear(), picked.getMonth(), picked.getDate());
        if (!isNaN(pickedDay.getTime()) && pickedDay < this.minDate) {
          this.reassignForm.patchValue({ reassignDate: new Date() }, { emitEvent: false });
        }
      }
      this.clampTimeToNow();
    });
    this.reassignForm.get('reassignHour')?.valueChanges.subscribe(() => this.clampTimeToNow());

    this.modalRef = this.modalService.show(this.reassignTemplate, {
      class: 'modal-dialog-centered reassign-modal-dialog',
      backdrop: 'static',
      keyboard: false
    });

    this.getUsers();
  }

  private isSelectedDateToday(): boolean {
    const val = this.reassignForm?.get('reassignDate')?.value;
    if (!val) return false;
    const selected = new Date(val);
    if (isNaN(selected.getTime())) return false;
    const now = new Date();
    return (
      selected.getFullYear() === now.getFullYear() &&
      selected.getMonth() === now.getMonth() &&
      selected.getDate() === now.getDate()
    );
  }

  isHourDisabled(hourStr: string): boolean {
    if (!this.isSelectedDateToday()) return false;
    return Number(hourStr) < new Date().getHours();
  }

  isMinuteDisabled(minuteStr: string): boolean {
    if (!this.isSelectedDateToday()) return false;
    const now = new Date();
    const selectedHour = Number(this.reassignForm?.get('reassignHour')?.value);
    if (selectedHour > now.getHours()) return false;
    if (selectedHour < now.getHours()) return true;
    return Number(minuteStr) < now.getMinutes();
  }

  private clampTimeToNow(): void {
    if (!this.reassignForm || !this.isSelectedDateToday()) return;
    const now = new Date();
    const curHour = now.getHours();
    const curMinute = now.getMinutes();
    const selHour = Number(this.reassignForm.get('reassignHour')?.value);
    const selMinute = Number(this.reassignForm.get('reassignMinute')?.value);

    if (isNaN(selHour) || selHour < curHour) {
      this.reassignForm.patchValue(
        {
          reassignHour: String(curHour).padStart(2, '0'),
          reassignMinute: String(curMinute).padStart(2, '0')
        },
        { emitEvent: false }
      );
    } else if (selHour === curHour && (isNaN(selMinute) || selMinute < curMinute)) {
      this.reassignForm.patchValue(
        { reassignMinute: String(curMinute).padStart(2, '0') },
        { emitEvent: false }
      );
    }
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
    const selectedDateTime = new Date(
      baseDate.getFullYear(),
      baseDate.getMonth(),
      baseDate.getDate(),
      Number(formVal.reassignHour),
      Number(formVal.reassignMinute),
      0,
      0
    );
    const now = new Date();
    const currentMinuteStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes(), 0, 0);
    if (selectedDateTime < currentMinuteStart) {
      this.clampTimeToNow();
      this.sweetAlertService.warning('Past date and time cannot be selected.');
      return;
    }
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
