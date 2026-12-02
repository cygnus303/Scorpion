import { CommonModule, DatePipe } from '@angular/common';
import { Component, EventEmitter, inject, Output, TemplateRef, ViewChild } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgSelectModule } from '@ng-select/ng-select';
import { BsDatepickerModule } from 'ngx-bootstrap/datepicker';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import { debounceTime, distinctUntilChanged, filter, Subject } from 'rxjs';
import Swal from 'sweetalert2';

import { EmailRegex } from 'app/shared/constants/common';
import { AssignToList, ComplaintGetUser, TicketAddressToResponse } from 'app/shared/models/complaint.model';
import { generalMasterResponse } from 'app/shared/models/general-master.model';
import { BasicDetailService } from 'app/shared/services/basic-detail.service';
import { ComplaintService } from 'app/shared/services/complaint.service';
import { DocketService } from 'app/shared/services/docket.service';
import { SweetAlertService } from 'app/shared/services/sweet-alert.service';
import { THCMasterService } from 'app/shared/services/thc-master.service';

@Component({
  selector: 'app-add-ticket',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, NgSelectModule, BsDatepickerModule],
  templateUrl: './add-ticket.html',
  styleUrl: './add-ticket.scss',
  providers: [DatePipe, BsModalService]
})
export class AddTicket {
  public ticketTypes: generalMasterResponse[] = [];
  public ticketSubTypes: generalMasterResponse[] = [];
  public enquirySubTypes: generalMasterResponse[] = [];
  public priorities: generalMasterResponse[] = [];
  public ticketSources: generalMasterResponse[] = [];
  public enquiryCategories: generalMasterResponse[] = [];
  public users: any[] = [];
  public ticketForm!: FormGroup;
  public escalationForm!: FormGroup;
  public docketNotFound = false;
  public emails: string[] = [];
  public escEmail: string[] = [];
  public emailInput: string = '';
  public emailError: boolean = false;
  public locations: TicketAddressToResponse[] = [];
  public userList?: ComplaintGetUser;
  public selectedFile: File | null = null;
  public assignToList: AssignToList[] = [];
  private docketNoSubject = new Subject<string>();
  public loading: boolean = false;
  public modalRef?: BsModalRef;
  public isLoading: boolean = false;
  public complaint: string = '';
  public minDate: Date = new Date();

  public modalService = inject(BsModalService);
  private docketService = inject(DocketService);
  private basicDetailService = inject(BasicDetailService);
  private thcMasterService = inject(THCMasterService);
  private sweetAlertService = inject(SweetAlertService);
  private complaintService = inject(ComplaintService);
  private datePipe = inject(DatePipe);

  @ViewChild('Templatepod') Templatepod!: TemplateRef<any>;
  @Output() dataEmitter: EventEmitter<string> = new EventEmitter<string>();

  constructor() {
    this.docketNoSubject
      .pipe(debounceTime(250), distinctUntilChanged(), filter(value => (value || '').trim().length >= 2))
      .subscribe(docketNo => {
        this.loading = true;
        this.onDocketNo(docketNo);
      });
  }

  private getLoggedUserId(): string {
    return (this.docketService.loginUserList?.UserId || this.docketService.BaseUserCode || '').toString();
  }

  showPopupAddTicket(apiCall?: () => any) {
    this.isLoading = true;
    this.modalRef = this.modalService.show(this.Templatepod, {
      class: 'modal-lg modal-dialog-centered modal-width',
      backdrop: 'static',
      keyboard: false
    });

    this.buildForm();
    this.getTicketTypes();
    this.getEnquiryCategories();
    this.getticketSources();
    this.getPriorities();
    this.getUsers();
    this.createEscalationForm();
    this.getLocations();

    if (apiCall) {
      apiCall().subscribe({
        next: (response: any) => {
          const complaintRes = response?.data || response;
          this.getComplaintGetUser();
          if (complaintRes) {
            this.isLoading = false;
            if (complaintRes.documentNo) {
              this.loading = true;
              this.onDocketNo(complaintRes.documentNo);
            }
            const customerEmail = complaintRes.customerEmail
              ? complaintRes.customerEmail.split(';').map((email: string) => email.trim()).filter(Boolean)
              : [];

            if (this.complaint !== 'Escalation') {
              this.getAssignTo(complaintRes?.ticketAddressToId);
            } else {
              this.getAssignTo('');
            }
            if (complaintRes.type) {
              this.getTicketSubTypes(complaintRes.type);
            }

            this.ticketForm.patchValue({
              userID: complaintRes.userID,
              moduleType: complaintRes.moduleType,
              docketNo: complaintRes.documentNo,
              complaintId: complaintRes.complaintID,
              source: complaintRes.source?.toString() ?? null,
              priority: complaintRes.priority?.toString() ?? null,
              description: complaintRes.description,
              type: complaintRes.type?.toString() ?? null,
              subType: complaintRes.subType?.toString() ?? null,
              complaintDate: complaintRes.compalaintDate || this.minDate,
              updateDate: new Date(),
              assignedToId: complaintRes?.assignToId,
              remarks: complaintRes.remarks,
              ticketAddressTo: complaintRes.ticketAddressToId,
              customerID: complaintRes.customerID
            });

            if (this.complaint === 'Update') {
              this.ticketForm.get('updateRemarks')?.setValidators([Validators.required]);
            } else {
              this.ticketForm.get('updateRemarks')?.clearValidators();
            }
            this.ticketForm.get('updateRemarks')?.updateValueAndValidity();

            this.emails = [...customerEmail];
            this.createEscalationForm(complaintRes);
          } else {
            this.isLoading = false;
            this.buildForm();
          }
        },
        error: () => {
          this.isLoading = false;
          this.onClose();
        }
      });
    } else {
      this.getComplaintGetUser();
      this.isLoading = false;
    }
  }

  onClose() {
    this.emails = [];
    this.ticketForm.reset();
    this.buildForm();
    this.modalRef?.hide();
    if (this.userList) {
      this.ticketForm.patchValue({
        managerName: this.userList.complaintManagerName,
        managerId: this.userList.complaintManagerID,
        userName: this.userList.userName,
        userID: this.userList.userId
      });
    }
  }

  onEscalationClose() {
    this.escalationForm.reset();
    this.createEscalationForm();
    this.escEmail = [];
    this.emails = [];
    this.modalRef?.hide();
  }

  buildForm(): void {
    this.docketNoSubject.next('');
    this.minDate = new Date();
    const assignedTo = this.getLoggedUserId();
    this.ticketForm = new FormGroup({
      userID: new FormControl(assignedTo),
      docketNo: new FormControl('', [Validators.required]),
      origin: new FormControl(''),
      userName: new FormControl(assignedTo),
      docDate: new FormControl(''),
      destination: new FormControl(''),
      managerId: new FormControl(''),
      EDD: new FormControl(''),
      ticketAddressTo: new FormControl(null, Validators.required),
      managerName: new FormControl(''),
      billingParty: new FormControl(''),
      currentStatus: new FormControl(''),
      source: new FormControl(null, [Validators.required]),
      priority: new FormControl(null, [Validators.required]),
      complaintDate: new FormControl(this.minDate, [Validators.required]),
      description: new FormControl('', [Validators.required]),
      type: new FormControl(null, [Validators.required]),
      customerEmail: new FormControl(''),
      subType: new FormControl(null, [Validators.required]),
      browse: new FormControl(''),
      updateDate: new FormControl(new Date()),
      updateRemarks: new FormControl(''),
      assignedToId: new FormControl([], [Validators.required]),
      complaintId: new FormControl(''),
      remarks: new FormControl(''),
      closeBy: new FormControl(assignedTo),
      closeRemark: new FormControl(''),
      customerID: new FormControl(''),
      closureDate: new FormControl(new Date()),
      currentLocation: new FormControl(''),
      moduleType: new FormControl(null, this.complaint === 'Add' ? Validators.required : [])
    });

    this.ticketForm.get('complaintDate')?.valueChanges.subscribe(() => this.checkTicketCategory());
    this.ticketForm.get('EDD')?.valueChanges.subscribe(() => this.checkTicketCategory());
  }

  moduleTypeChanges() {
    this.ticketForm.patchValue({
      subType: null,
      type: null
    });
  }

  checkTicketCategory() {
    const eddStr = this.ticketForm.get('EDD')?.value;
    const tktDate = this.ticketForm.get('complaintDate')?.value;

    if (eddStr && tktDate) {
      const edd = new Date(eddStr);
      let ticketDate: Date;
      if (tktDate instanceof Date) {
        ticketDate = tktDate;
      } else if (tktDate && typeof tktDate === 'object' && tktDate.year) {
        ticketDate = new Date(tktDate.year, tktDate.month - 1, tktDate.day);
      } else {
        ticketDate = new Date(tktDate);
      }

      if (!isNaN(edd.getTime()) && !isNaN(ticketDate.getTime())) {
        edd.setHours(0, 0, 0, 0);
        ticketDate.setHours(0, 0, 0, 0);
        this.ticketForm.get('moduleType')?.setValue(ticketDate > edd ? 'C' : 'E');
      }
    }
  }

  createEscalationForm(data?: any) {
    const assignedTo = this.getLoggedUserId();
    const existingEmails = data?.escEmailId
      ? data.escEmailId.split(';').map((email: string) => email.trim()).filter(Boolean)
      : [];

    this.escalationForm = new FormGroup({
      complaintId: new FormControl(data?.complaintID || ''),
      docketNo: new FormControl(data?.documentNo || ''),
      type: new FormControl(data?.type?.toString() ?? null),
      description: new FormControl(data?.description || ''),
      assigned: new FormControl(data?.assignToId || null),
      status: new FormControl(data?.compaintStatus || ''),
      priority: new FormControl(data?.priority?.toString() ?? null),
      escalatedTo: new FormControl(data?.escalationTo ? data.escalationTo.split(',') : [], [Validators.required]),
      escalatedEmail: new FormControl(''),
      escalatedDate: new FormControl(new Date(), [Validators.required]),
      escalatedRemarks: new FormControl('', [Validators.required]),
      documents: new FormControl(''),
      userID: new FormControl(assignedTo)
    });
    this.escEmail = [...existingEmails];
  }

  onKeyUp(event: KeyboardEvent) {
    if (event.key === ';') {
      this.addEmail();
    }
  }

  onEscKeyUp(event: KeyboardEvent) {
    if (event.key === ';') {
      this.addEscEmail();
    }
  }

  addEmail() {
    const raw = this.ticketForm.value.customerEmail || '';
    const emailList = raw.split(';').map((e: string) => e.trim()).filter(Boolean);

    emailList.forEach((email: string) => {
      if (EmailRegex.test(email) && !this.emails.includes(email)) {
        this.emails.push(email);
        this.emailError = false;
      } else {
        this.emailError = true;
      }
    });

    this.ticketForm.get('customerEmail')?.setValue('');
  }

  addEscEmail() {
    const raw = this.escalationForm.value.escalatedEmail || '';
    const emailList = raw.split(';').map((e: string) => e.trim()).filter(Boolean);

    emailList.forEach((email: string) => {
      if (EmailRegex.test(email) && !this.escEmail.includes(email)) {
        this.escEmail.push(email);
        this.emailError = false;
      } else {
        this.emailError = true;
      }
    });

    this.escalationForm.get('escalatedEmail')?.setValue('');
  }

  removeEmail(index: number) {
    this.emails.splice(index, 1);
  }

  removeEscEmail(index: number) {
    this.escEmail.splice(index, 1);
  }

  onAssignToList(event: any) {
    if (event && event.length) {
      const emailIds = event.map((user: any) => user.emailId).filter(Boolean);
      this.escEmail = [];
      emailIds.forEach((email: string) => {
        if (EmailRegex.test(email) && !this.escEmail.includes(email)) {
          this.escEmail.push(email);
          this.emailError = false;
        }
      });
    } else {
      this.escEmail = [];
    }
  }

  onDocketNoChange(event: any) {
    const docketNo = event.target.value;
    this.docketNoSubject.next(docketNo);
  }

  onDocketNo(docketNo: string) {
    this.loading = true;
    this.complaintService.getDocDataDetail(docketNo).subscribe({
      next: (response: any) => {
        const res = response?.data || response;
        if (res) {
          this.ticketForm.patchValue({
            origin: res.origin,
            destination: res.destination,
            docDate: res.documentDate,
            EDD: res.edd,
            billingParty: res.customerName,
            currentStatus: res.currentStatus,
            currentLocation: res.currentLocation
          });
        }
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  getLocations() {
    this.complaintService.getTicketAddressTo().subscribe({
      next: (response: any) => {
        const rows = response?.data || response || [];
        if (Array.isArray(rows)) {
          this.locations = rows.map((loc: any) => ({
            locCode: loc.locCode,
            locName: `${loc.locCode}: ${loc.locName}`
          }));
        }
      },
      error: (err: any) => {
        this.sweetAlertService.error(err?.error?.message || 'Failed to load locations.');
      }
    });
  }

  getAssignTo(locCode: string) {
    this.ticketForm.patchValue({ assignedToId: null });
    this.complaintService.getAssignTo(locCode || '').subscribe({
      next: (response: any) => {
        const rows = response?.data || response || [];
        if (Array.isArray(rows)) {
          this.assignToList = rows.map((user: any) => ({
            userId: user.userId,
            userName: `${user.userId}: ${user.userName}`,
            emailId: user.emailId
          }));
        }
      },
      error: (err: any) => {
        this.sweetAlertService.error(err?.error?.message || 'Failed to load assignees.');
      }
    });
  }

  getComplaintGetUser() {
    this.complaintService.getComplaintGetUser(this.getLoggedUserId()).subscribe({
      next: (response: any) => {
        if (response?.success && response.data) {
          this.userList = response.data;
          this.ticketForm.patchValue({
            managerName: this.userList?.complaintManagerName,
            managerId: this.userList?.complaintManagerID,
            userName: this.userList?.userName,
            userID: this.userList?.userId
          });
        }
      },
      error: (err: any) => {
        if (err?.error?.message) {
          this.sweetAlertService.error(err.error.message);
        }
      }
    });
  }

  success(message: string, id: string): Promise<any> {
    return Swal.fire({
      title: `ID : ${id}`,
      html: `<div>${message}</div>`,
      icon: 'success',
      iconColor: '#7066e0'
    });
  }

  onSubmitTicket() {
    if (!this.ticketForm.valid) {
      this.ticketForm.markAllAsTouched();
      return;
    }

    this.isLoading = true;
    if (this.complaint === 'Update') {
      const {
        customerID, closeDate, closeRemark, closureDate, docketNo, complaintDate,
        currentLocation, customerEmail, document, documentNo, priority, assignedToId,
        source, subType, type, closeBy, billingParty, browse, currentStatus,
        destination, docDate, EDD, managerId, managerName, origin, userName,
        ...update
      } = this.ticketForm.value;
      update.documentNo = this.ticketForm.value.docketNo;
      update.assignedToId = this.ticketForm.value.assignedToId;
      update.CustomerEmail = this.emails.join(';');
      update.updateDate = this.datePipe.transform(this.ticketForm.value.updateDate, 'dd/MM/yyyy') || '';
      update.document = 'docket';
      this.updateTicket(update);
    } else if (this.complaint === 'Add') {
      const {
        customerID, closeDate, closeRemark, closureDate, userID, subType, type,
        docketNo, source, priority, description, customerEmail, closeBy, browse,
        assignedToId, remarks, complaintId, updateRemarks, updateDate, billingParty,
        destination, docDate, EDD, managerId, managerName, origin, userName,
        ...data
      } = this.ticketForm.value;
      data.DocumentNo = this.ticketForm.value.docketNo;
      data.Document = this.ticketForm.value.browse;
      data.AssignedTo = this.ticketForm.value.assignedToId;
      data.CustomerEmail = this.emails.join(';');
      data.Description = this.ticketForm.value.description;
      data.Priority = this.ticketForm.value.priority;
      data.Source = this.ticketForm.value.source;
      data.SubType = this.ticketForm.value.subType;
      data.Type = this.ticketForm.value.type;
      data.UserID = this.ticketForm.value.userID;
      data.moduleType = this.ticketForm.getRawValue().moduleType;

      const tktDate = this.ticketForm.value.complaintDate;
      let ticketDate: Date | null = null;
      if (tktDate instanceof Date) {
        ticketDate = tktDate;
      } else if (tktDate && typeof tktDate === 'object' && tktDate.year) {
        ticketDate = new Date(tktDate.year, tktDate.month - 1, tktDate.day);
      } else if (tktDate) {
        ticketDate = new Date(tktDate);
      }
      data.complaintDate = ticketDate ? this.datePipe.transform(ticketDate, 'yyyy-MM-dd') : null;
      this.addTicket(data);
    } else if (this.complaint === 'Close') {
      const close = {
        ComplaintID: this.ticketForm.value.complaintId,
        CloseBy: this.ticketForm.value.closeBy,
        CloseRemark: this.ticketForm.value.closeRemark,
        CustomerEmail: this.emails.join(';')
      };
      this.closeTicket(close);
    }
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.selectedFile = input.files[0];
    }
  }

  addTicket(dataToSubmit: any) {
    this.complaintService.addComplaint(dataToSubmit).subscribe({
      next: (response: any) => {
        if (response?.success) {
          this.success(response.data?.message || 'Ticket created successfully.', response.data?.id || '');
          this.dataEmitter.emit();
          this.onClose();
        } else {
          this.sweetAlertService.error(response?.error?.message || 'Failed to create ticket.');
        }
        this.isLoading = false;
      },
      error: (err: any) => {
        this.sweetAlertService.error(err?.error?.message || 'Failed to create ticket.');
        this.isLoading = false;
      }
    });
  }

  closeTicket(dataToSubmit: any) {
    this.complaintService.closeTicket(dataToSubmit).subscribe({
      next: (response: any) => {
        if (response?.success) {
          this.sweetAlertService.success(response.data?.message || 'Ticket closed successfully.');
          this.dataEmitter.emit();
          this.onClose();
        } else {
          this.sweetAlertService.error(response?.error?.message || 'Failed to close ticket.');
        }
        this.isLoading = false;
      },
      error: (err: any) => {
        this.sweetAlertService.error(err?.error?.message || 'Failed to close ticket.');
        this.isLoading = false;
      }
    });
  }

  updateTicket(dataToSubmit: any): void {
    this.complaintService.updateComplaint(this.ticketForm.value.complaintId, dataToSubmit).subscribe({
      next: (response: any) => {
        if (response?.success) {
          this.success(response.data?.message || 'Ticket updated successfully.', response.data?.id || '');
          this.dataEmitter.emit();
          this.onClose();
        } else {
          this.sweetAlertService.error(response?.error?.message || 'Failed to update ticket.');
        }
        this.isLoading = false;
      },
      error: (err: any) => {
        this.sweetAlertService.error(err?.error?.message || 'Failed to update ticket.');
        this.isLoading = false;
      }
    });
  }

  escalationTicket() {
    const { priority, status, assigned, description, type, docketNo, ...data } = this.escalationForm.value;
    data.escalatedEmail = this.escEmail.join(';');
    data.escalatedTo = (this.escalationForm.value.escalatedTo || []).join(',');
    data.escalatedDate = this.datePipe.transform(this.escalationForm.value.escalatedDate, 'dd/MM/yyyy') || '';
    this.isLoading = true;
    this.complaintService.AddEscTktComplaint(data).subscribe({
      next: (response: any) => {
        if (response?.success) {
          this.success(response.data?.message || 'Ticket escalated successfully.', response.data?.id || '');
          this.dataEmitter.emit();
          this.onEscalationClose();
        } else {
          this.sweetAlertService.error(response?.error?.message || 'Failed to escalate ticket.');
        }
        this.isLoading = false;
      },
      error: (err: any) => {
        this.sweetAlertService.error(err?.error?.message || 'Failed to escalate ticket.');
        this.isLoading = false;
      }
    });
  }

  getTicketTypes(searchText: string | null = null) {
    this.basicDetailService.getGeneralMasterList('CMPLNTYPE', searchText || '', '').subscribe({
      next: (response: any) => {
        if (response?.data) {
          this.ticketTypes = response.data;
        }
      },
      error: () => {}
    });
  }

  getEnquiryCategories(searchText: string | null = null) {
    this.basicDetailService.getGeneralMasterList('ENQCAT', searchText || '', '').subscribe({
      next: (response: any) => {
        if (response?.data) {
          this.enquiryCategories = response.data;
        }
      },
      error: () => {}
    });
  }

  getTicketSubTypes(event: any) {
    this.ticketForm.patchValue({ subType: null });
    this.complaintService.getTicketSubType(event).subscribe({
      next: (response: any) => {
        if (response?.data) {
          this.ticketSubTypes = response.data;
        }
      },
      error: () => {}
    });
  }

  getEnquirySubType(event: any) {
    this.ticketForm.patchValue({ subType: null });
    this.complaintService.getEnquirySubType(event).subscribe({
      next: (response: any) => {
        if (response?.data) {
          this.enquirySubTypes = response.data;
        }
      },
      error: () => {}
    });
  }

  getPriorities(searchText: string | null = null) {
    this.basicDetailService.getGeneralMasterList('PRIORITY', searchText || '', '').subscribe({
      next: (response: any) => {
        if (response?.data) {
          this.priorities = response.data;
        }
      },
      error: () => {}
    });
  }

  getticketSources(searchText: string | null = null) {
    this.basicDetailService.getGeneralMasterList('LEADSRC', searchText || '', '').subscribe({
      next: (response: any) => {
        if (response?.data) {
          this.ticketSources = response.data;
        }
      },
      error: () => {}
    });
  }

  getUsers() {
    this.thcMasterService.getUserList({ searchTerm: '' }).subscribe({
      next: (response: any) => {
        if (response) {
          this.users = Array.isArray(response?.data) ? response.data : (Array.isArray(response) ? response : []);
        }
      },
      error: () => {}
    });
  }
}
