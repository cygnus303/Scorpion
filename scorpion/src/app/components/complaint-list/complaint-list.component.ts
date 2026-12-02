import { CommonModule } from '@angular/common';
import { Component, inject, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgSelectModule } from '@ng-select/ng-select';
import { debounceTime, Subject, Subscription, takeUntil } from 'rxjs';
import { ComplaintResponse } from 'app/shared/models/complaint.model';
import { CommonService } from 'app/shared/services/common.service';
import { ComplaintService } from 'app/shared/services/complaint.service';
import { DocketService } from 'app/shared/services/docket.service';
import { ExportService } from 'app/shared/services/export.service';
import { SweetAlertService } from 'app/shared/services/sweet-alert.service';
import { DateRangePickerComponent } from 'app/shared/components/date-range-picker/date-range-picker.component';
import { PaginationComponent } from 'app/shared/components/pagination/pagination.component';
import { AddTicket } from './add-ticket/add-ticket';
import { ComplaintDetail } from './complaint-detail/complaint-detail';
import { ImportComplaintComponent } from './import-complaint/import-complaint.component';
import { ReassignTicketComponent } from './reassign-ticket/reassign-ticket.component';

@Component({
  selector: 'app-complaint-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    NgSelectModule,
    PaginationComponent,
    DateRangePickerComponent,
    AddTicket,
    ComplaintDetail,
    ImportComplaintComponent,
    ReassignTicketComponent
  ],
  templateUrl: './complaint-list.component.html',
  styleUrl: './complaint-list.component.scss'
})
export class ComplaintListComponent implements OnInit, OnDestroy {
  public complaints: ComplaintResponse[] = [];
  public isExportLoading: boolean = false;
  public isLoading: boolean = false;
  public selectedTab: number = 0;
  public compliantCard: any;

  public summaryData = {
    total: 0,
    newCount: 0,
    updatedCount: 0,
    escalatedCount: 0,
    closedCount: 0
  };

  public statusList = [
    { label: 'All Status', value: '' },
    { label: 'New', value: 'New' },
    { label: 'Updated', value: 'Updated' },
    { label: 'Escalated', value: 'Escalated' },
    { label: 'Closed', value: 'Closed' }
  ];

  public config = {
    fromDateStr: new Date(),
    toDateStr: new Date(),
    statusFilter: '',
    page: 1,
    pageSize: 10,
    totalRecords: 0,
    totalPages: 1,
    searchText: ''
  };

  @ViewChild('ComplaintDetail') ComplaintDetail!: ComplaintDetail;
  @ViewChild('AddTicket') AddTicket!: AddTicket;
  @ViewChild('ReassignTicket') ReassignTicket!: ReassignTicketComponent;
  @ViewChild('ImportComplaint') ImportComplaint!: ImportComplaintComponent;

  private sweetAlertService = inject(SweetAlertService);
  public complaintService = inject(ComplaintService);
  public docketService = inject(DocketService);
  public commonService = inject(CommonService);
  private exportService = inject(ExportService);
  private destroy$ = new Subject<void>();
  private fetchSubject = new Subject<void>();
  private complaintSubscription?: Subscription;

  constructor() {}

  ngOnInit(): void {
    const saved = localStorage.getItem('loginUserList');
    if (saved) {
      this.docketService.loginUserList = JSON.parse(saved);
      this.docketService.Location = this.docketService.loginUserList.LocationCode;
      this.docketService.BaseUserCode = this.docketService.loginUserList.UserId;
      this.docketService.baseUsername = this.docketService.loginUserList.BaseUserName;
    }

    this.fetchSubject.pipe(debounceTime(300), takeUntil(this.destroy$)).subscribe(() => {
      this.getComplaintList(this.config.page);
      this.getCompliantCard();

    });

    this.fetchData();
  }

   formatToGMT = (dateStr: string, isEndDate = false): string => {
    if (!dateStr) return '';
    let date: Date;
    if (dateStr.includes('/')) {
      const [day, month, year] = dateStr.split('/');
      // ✅ UTC ma directly banavo
      date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    } else {
      date = new Date(dateStr);
    }
    if (isNaN(date.getTime())) {
      console.error('Invalid date:', dateStr);
      return '';
    }
    if (isEndDate) {
      date.setUTCHours(23, 59, 59, 0);
    } else {
      date.setUTCHours(0, 0, 0, 0);
    }
    return date.toUTCString();
  };

  ngOnDestroy(): void {
    if (this.complaintSubscription) {
      this.complaintSubscription.unsubscribe();
    }
    this.fetchSubject.complete();
    this.destroy$.next();
    this.destroy$.complete();
  }

  refreshData() {
    this.fetchData();
  }

  fetchData() {
    this.config.page = 1;
    this.fetchSubject.next();
  }

  onDateRangeSelected(event: { fromDate: Date; toDate: Date; rangeType: string }) {
    this.config.fromDateStr = event.fromDate;
    this.config.toDateStr = event.toDate;
    this.fetchData();
  }

  setPage(p: number) {
    if (this.config.page === p) return;
    this.config.page = p;
    this.getComplaintList(p);
  }

  onSearchChange() {
    this.config.page = 1;
    this.fetchSubject.next();
  }

  filterByStatus(status: string) {
    this.config.statusFilter = status;
    this.fetchData();
  }

  
  getCompliantCard() {
    const params = {
      startDate: this.formatToGMT(this.formatDateDDMMYYYY(this.config.fromDateStr)),
      endDate: this.formatToGMT(this.formatDateDDMMYYYY(this.config.toDateStr)),
      userId: this.docketService.loginUserList?.UserId
    };

    this.complaintService.getCompalintCounteData(params).subscribe({
      next: (response) => {
        if (response.success) {
          this.compliantCard = response.data[0];
        }
        this.isExportLoading = false;
      },
      error: () => {
      }
    });
  }


  formatDateDDMMYYYY(dateVal: any): string {
    if (!dateVal) return '';
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return String(dateVal);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  }

  getComplaintList(page: number = this.config.page) {
    this.config.page = page;
    const data = {
      Page: this.config.page.toString(),
      PageSize: this.config.pageSize.toString(),
      SearchFilter: this.config.searchText || '',
      startDate: this.formatDateDDMMYYYY(this.config.fromDateStr),
      endDate: this.formatDateDDMMYYYY(this.config.toDateStr),
      userId: this.docketService.loginUserList?.UserId,
      export: false,
      complaintStatus: this.config.statusFilter || '',
      AssignFilter: this.selectedTab
    };

    if (this.complaintSubscription) {
      this.complaintSubscription.unsubscribe();
    }
    this.isLoading = true;
    this.complaintSubscription = this.complaintService.getComplaintList(data).subscribe({
      next: (response: any) => {
        if (response) {
          this.complaints = response.data || [];
          this.config.totalRecords = Number(response.totalCount) || this.complaints.length || 0;
          this.config.totalPages = Math.ceil(this.config.totalRecords / this.config.pageSize) || 1;
          this.updateSummaryCounts(response);
        } else {
          this.complaints = [];
          this.config.totalRecords = 0;
          this.config.totalPages = 1;
        }
        this.isLoading = false;
      },
      error: (response: any) => {
        this.sweetAlertService.error(response?.error?.Error?.Message || 'Failed to load complaints.');
        this.complaints = [];
        this.config.totalRecords = 0;
        this.config.totalPages = 1;
        this.isLoading = false;
      }
    });
  }

  private updateSummaryCounts(response: any) {
    const summary = response?.summary;
    if (summary) {
      this.summaryData = {
        total: Number(summary.total ?? response.totalCount ?? this.complaints.length) || 0,
        newCount: Number(summary.newCount ?? summary.new ?? 0) || 0,
        updatedCount: Number(summary.updatedCount ?? summary.updated ?? 0) || 0,
        escalatedCount: Number(summary.escalatedCount ?? summary.escalated ?? 0) || 0,
        closedCount: Number(summary.closedCount ?? summary.closed ?? 0) || 0
      };
      return;
    }

    const list = this.complaints || [];
    this.summaryData = {
      total: Number(response?.totalCount) || list.length,
      newCount: list.filter(c => c.compaintStatus === 'New' || c.compaintStatus === 'Open').length,
      updatedCount: list.filter(c => c.compaintStatus === 'Updated' || c.compaintStatus === 'In Progress').length,
      escalatedCount: list.filter(c => c.compaintStatus === 'Escalated').length,
      closedCount: list.filter(c => c.compaintStatus === 'Closed' || c.compaintStatus === 'Resolved').length
    };
  }

  getStatusClass(status: string): string {
    switch (status) {
      case 'New':
      case 'Open':
        return 's-new';
      case 'Updated':
      case 'In Progress':
        return 's-updated';
      case 'Escalated':
        return 's-escalated';
      case 'Closed':
      case 'Resolved':
        return 's-closed';
      default:
        return 's-default';
    }
  }

  openAddTicketModal(type: string, id?: string) {
    if (type === 'Reassign' && id) {
      const row = this.complaints.find(c => c.complaintID === id) || { complaintID: id };
      this.openReassignModal(row);
      return;
    }
    if (!this.AddTicket) return;
    if (id) {
      // For Edit/Close/Escalation - set complaint type and fetch data
      this.AddTicket.complaint = type;
      this.AddTicket.showPopupAddTicket(() => {
        return this.complaintService.getComplaintDetails(id, this.docketService.loginUserList?.UserId);
      });
    } else {
      // For New Ticket - set as Add mode with no API call
      this.AddTicket.complaint = type;
      this.AddTicket.showPopupAddTicket();
    }
  }

  openReassignModal(complaint: any) {
    if (!this.ReassignTicket || !complaint) return;
    this.ReassignTicket.openModal(complaint);
  }

  viewModal(id: any) {
    if (!this.ComplaintDetail || !id) return;
    this.ComplaintDetail.showPopupWithLoading(() => {
      return this.complaintService.getComplaintDetails(id, this.docketService.loginUserList?.UserId);
    });
  }

  exportComplaints() {
    const startDate = this.formatDateDDMMYYYY(this.config.fromDateStr);
    const endDate = this.formatDateDDMMYYYY(this.config.toDateStr);
    const filters: any = {
      complaintStatus: this.config.statusFilter || ''
    };
    this.isExportLoading = true;
    this.complaintService.getComplaintListexport(this.docketService.loginUserList?.UserId, startDate, endDate, filters).subscribe({
      next: (response) => {
        if (response && response.data) {
          this.exportService.exportToExcel(response.data, 'Complaint_List');
        }
        this.isExportLoading = false;
      },
      error: () => {
        this.isExportLoading = false;
      }
    });
  }

  onDataEmitter() {
    this.fetchData();
      this.getCompliantCard();
  }

  openImportModal() {
    this.ImportComplaint?.openModal();
  }
}
