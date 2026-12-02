import { CommonModule } from '@angular/common';
import { Component, inject, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgSelectModule } from '@ng-select/ng-select';
import { saveAs } from 'file-saver';
import * as XLSX from 'xlsx';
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
    ReassignTicketComponent
  ],
  templateUrl: './complaint-list.component.html',
  styleUrl: './complaint-list.component.scss'
})
export class ComplaintListComponent implements OnInit, OnDestroy {
  public complaints: ComplaintResponse[] = [];
  public isExportLoading: boolean = false;
  public isTemplateLoading: boolean = false;
  public isImportLoading: boolean = false;
  public isLoading: boolean = false;
  public selectedTab: number = 0;
  public compliantCard: any;

  public selectedFile: File | null = null;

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
      startDate: this.formatToGMT(this.commonService.globalFilters.startDate),
      endDate: this.formatToGMT(this.commonService.globalFilters.endDate),
      userId: this.docketService.loginUserList.UserId
    }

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

  downloadSampleImport(event: any) {
    event.preventDefault();
       this.isTemplateLoading = true;
    this.complaintService.downloadSampleComplaint(this.docketService.loginUserList?.UserId).subscribe({
      next: (response: Blob) => {
        this.isTemplateLoading = false;
        const blob = new Blob([response], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });
        const url = window.URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = 'ComplaintImport.xlsx';
        anchor.click();
        window.URL.revokeObjectURL(url);
      },
      error: (response: any) => {
        this.isTemplateLoading = false;
        this.sweetAlertService.error(response);
        this.commonService.updateLoader(false);
      }
    });
  }

  triggerFileInput(event: Event) {
    event.preventDefault();
    const fileInput = document.getElementById('fileInput') as HTMLInputElement | null;
    fileInput?.click();
  }

  onFileChange(event: any) {
    const fileInput = event.target as HTMLInputElement;
    const file = fileInput.files?.[0];

    if (file) {
      const validExcelTypes = [
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-excel',
        'text/csv',
        'application/vnd.ms-excel.sheet.binary.macroEnabled.12',
        'application/vnd.ms-excel.sheet.macroEnabled.12',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.template',
        'application/vnd.ms-excel.template.macroEnabled.12'
      ];
      const hasValidExt = /\.(xlsx|xls|csv|xlsm|xlsb|xltx|xltm)$/i.test(file.name);
      if (validExcelTypes.includes(file.type) || hasValidExt) {
        this.selectedFile = file;
        const formData = new FormData();
        formData.append('file', file);
        this.importComplaints(formData);
      } else {
        this.sweetAlertService.error('Please upload a valid excel file (XLSX, XLS, or CSV).');
        this.selectedFile = null;
      }
      fileInput.value = '';
    }
  }

  importComplaints(dataToSubmit: any): void {
    this.isImportLoading = true;
    this.commonService.updateLoader(true);
    const params = {
      userID: this.docketService.loginUserList?.UserId,
      FlagType: 'I'
    };

    this.complaintService.importComplaint(params, dataToSubmit).subscribe({
      next: (response) => {
        this.isImportLoading = false;
        this.commonService.updateLoader(false);

        if (response.success) {
          const statusObj = response.data.find((item: any) => item.type === 'Status');
          const errorRecordObj = response.data.find((item: any) => item.type === 'ErrorRecords');
          if (statusObj?.data?.Message) {
            this.sweetAlertService.success(statusObj.data.Message);
          }
          if (errorRecordObj?.errorRecords?.length) {
            this.downloadInvalidComplaintExcel(errorRecordObj.errorRecords);
          }
          this.fetchData();
        } else {
          this.sweetAlertService.error((response as any).error?.message || 'Import failed.');
        }
      },
      error: (error: any) => {
        this.isImportLoading = false;
        this.sweetAlertService.error(error.message || 'An error occurred during import.');
        this.commonService.updateLoader(false);
      }
    });
  }

  downloadInvalidComplaintExcel(invalidLeads: any[]): void {
    if (!invalidLeads || invalidLeads.length === 0) return;
    const cleanedData = invalidLeads.map(({ IsValid, ComStatus, ...rest }) => rest);
    if (cleanedData.length === 0) return;
    const worksheet: XLSX.WorkSheet = XLSX.utils.json_to_sheet(cleanedData);
    worksheet['!cols'] = Object.keys(cleanedData[0]).map(() => ({ wch: 20 }));
    const workbook: XLSX.WorkBook = {
      Sheets: { 'Invalid Complaints': worksheet },
      SheetNames: ['Invalid Complaints']
    };

    const excelBuffer: any = XLSX.write(workbook, {
      bookType: 'xlsx',
      type: 'array',
      cellStyles: false
    });

    const blob: Blob = new Blob([excelBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });

    saveAs(blob, `Invalid_Complaints_${new Date().toISOString().slice(0, 10)}.xlsx`);
  }
}
