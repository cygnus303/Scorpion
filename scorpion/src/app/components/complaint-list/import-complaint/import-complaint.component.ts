import { CommonModule } from '@angular/common';
import { Component, EventEmitter, inject, Output, TemplateRef, ViewChild } from '@angular/core';
import { saveAs } from 'file-saver';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import * as XLSX from 'xlsx';

import { ComplaintService } from 'app/shared/services/complaint.service';
import { DocketService } from 'app/shared/services/docket.service';
import { SweetAlertService } from 'app/shared/services/sweet-alert.service';

export interface ImportStatusItem {
  type?: string;
  success?: boolean;
  data?: {
    Status?: number;
    Message?: string;
    Id?: string;
    id?: string;
    ComplaintCode?: string;
  };
}

@Component({
  selector: 'app-import-complaint',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './import-complaint.component.html',
  styleUrl: './import-complaint.component.scss',
  providers: [BsModalService]
})
export class ImportComplaintComponent {
  @ViewChild('ImportTemplate') importTemplate!: TemplateRef<any>;
  @Output() dataEmitter = new EventEmitter<void>();

  private modalService = inject(BsModalService);
  private complaintService = inject(ComplaintService);
  private docketService = inject(DocketService);
  private sweetAlertService = inject(SweetAlertService);

  public modalRef?: BsModalRef;
  public selectedFile: File | null = null;
  public isDragOver: boolean = false;
  public isImportLoading: boolean = false;
  public isTemplateLoading: boolean = false;

  public statusItems: ImportStatusItem[] = [];
  public errorRecordsRaw: any[] = [];
  public errorRecordsTable: Record<string, any>[] = [];
  public errorColumns: string[] = [];
  public totalErrorCount: number = 0;
  public apiErrorMessage: string = '';

  private readonly validExcelTypes = [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'text/csv',
    'application/vnd.ms-excel.sheet.binary.macroEnabled.12',
    'application/vnd.ms-excel.sheet.macroEnabled.12',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.template',
    'application/vnd.ms-excel.template.macroEnabled.12'
  ];

  private readonly columnLabels: Record<string, string> = {
    DocketNo: 'Docket No',
    ErrorMessage: 'Error Message',
    TicketAddressTo: 'Ticket Address To',
    TicketSource: 'Ticket Source',
    TicketDate: 'Ticket Date',
    TicketType: 'Ticket Type',
    TicketSubType: 'Ticket Sub Type',
    TicketPriority: 'Ticket Priority',
    Description: 'Description',
    AssignedTo: 'Assigned To',
    CustomerEmailId: 'Customer Email',
    UserID: 'User ID',
    CreatedDate: 'Created Date'
  };

  openModal(): void {
    this.resetState();
    this.modalRef = this.modalService.show(this.importTemplate, {
      class: 'modal-dialog-centered import-modal-dialog',
      backdrop: 'static',
      keyboard: false
    });
  }

  closeModal(): void {
    this.resetState();
    this.modalRef?.hide();
  }

  private resetState(): void {
    this.selectedFile = null;
    this.isDragOver = false;
    this.isImportLoading = false;
    this.statusItems = [];
    this.errorRecordsRaw = [];
    this.errorRecordsTable = [];
    this.errorColumns = [];
    this.totalErrorCount = 0;
    this.apiErrorMessage = '';
    this.modalRef?.setClass('modal-dialog-centered import-modal-dialog');
  }

  triggerBrowse(fileInput: HTMLInputElement): void {
    if (this.isImportLoading) return;
    fileInput.click();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      this.handleFileSelection(file);
    }
    input.value = '';
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (!this.isImportLoading) {
      this.isDragOver = true;
    }
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = false;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = false;
    if (this.isImportLoading) return;
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      this.handleFileSelection(file);
    }
  }

  private handleFileSelection(file: File): void {
    const hasValidExt = /\.(xlsx|xls|csv|xlsm|xlsb|xltx|xltm)$/i.test(file.name);
    if (!this.validExcelTypes.includes(file.type) && !hasValidExt) {
      this.sweetAlertService.error('Please upload a valid excel file (XLSX, XLS, or CSV).');
      return;
    }

    this.selectedFile = file;
    this.uploadAndImport();
  }

  clearSelectedFile(event: Event): void {
    event.stopPropagation();
    if (this.isImportLoading) return;
    this.selectedFile = null;
  }

  formatFileSize(bytes: number): string {
    if (!bytes) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  getColumnLabel(key: string): string {
    return this.columnLabels[key] || key;
  }

  uploadAndImport(): void {
    if (!this.selectedFile || this.isImportLoading) return;

    const formData = new FormData();
    formData.append('file', this.selectedFile);

    const params = {
      userID: this.docketService.loginUserList?.UserId || '',
      FlagType: 'I'
    };

    this.isImportLoading = true;
    this.statusItems = [];
    this.errorRecordsRaw = [];
    this.errorRecordsTable = [];
    this.errorColumns = [];
    this.totalErrorCount = 0;
    this.apiErrorMessage = '';
    this.modalRef?.setClass('modal-dialog-centered import-modal-dialog');

    this.complaintService.importComplaint(params, formData).subscribe({
      next: (response: any) => {
        this.isImportLoading = false;

        if (response?.success) {
          const items = Array.isArray(response.data) ? response.data : [];
          this.statusItems = items.filter((item: any) => item?.type === 'Status');

          const errorRecordObj = items.find((item: any) => item?.type === 'ErrorRecords');
          const rawErrors = Array.isArray(errorRecordObj?.errorRecords) ? errorRecordObj.errorRecords : [];

          if (rawErrors.length > 0) {
            this.errorRecordsRaw = rawErrors;
            this.errorRecordsTable = rawErrors.map(({ IsValid, ComStatus, UserID, CreatedDate, ...rest }: any) => rest);
            this.errorColumns = this.buildOrderedColumns(this.errorRecordsTable);
            this.totalErrorCount = Number(errorRecordObj?.totalErrorCount) || rawErrors.length;
            this.modalRef?.setClass('modal-dialog-centered import-modal-dialog import-modal-wide');
            this.downloadInvalidComplaintExcel(rawErrors);
          } else {
            this.modalRef?.setClass('modal-dialog-centered import-modal-dialog');
          }

          const successStatusItems = this.statusItems.filter(
            s => s?.data?.Message || s?.data?.Id || s?.data?.id
          );
          if (successStatusItems.length > 0) {
            this.dataEmitter.emit();
            const createdIds = successStatusItems
              .map(s => s?.data?.Id || s?.data?.id)
              .filter(Boolean)
              .join(', ');
            const statusMessages = successStatusItems
              .map(s => s?.data?.Message)
              .filter(Boolean)
              .join('<br/>');
            const alertContent = createdIds
              ? `<div class="fw-bold mb-1">ID : ${createdIds}</div><div>${statusMessages || 'Complaint imported successfully.'}</div>`
              : (statusMessages || 'Complaint imported successfully.');

            this.sweetAlertService.success(alertContent).then(() => {
              if (rawErrors.length === 0) {
                this.closeModal();
              }
            });
          }
        } else {
          this.apiErrorMessage = response?.error?.message || response?.message || 'Import failed.';
        }
      },
      error: (error: any) => {
        this.isImportLoading = false;
        this.apiErrorMessage = error?.error?.message || error?.message || 'An error occurred during import.';
      }
    });
  }

  private buildOrderedColumns(rows: Record<string, any>[]): string[] {
    if (!rows.length) return [];
    const allKeys = Array.from(new Set(rows.flatMap(r => Object.keys(r))));
    const priorityOrder = ['DocketNo', 'ErrorMessage'];
    const prioritized = priorityOrder.filter(k => allKeys.includes(k));
    const remaining = allKeys.filter(k => !priorityOrder.includes(k));
    return [...prioritized, ...remaining];
  }

  downloadInvalidComplaintExcel(invalidLeads: any[] = this.errorRecordsRaw): void {
    if (!invalidLeads || invalidLeads.length === 0) return;
    const cleanedData = invalidLeads.map(({ IsValid, ComStatus, ...rest }) => rest);
    if (cleanedData.length === 0) return;

    const worksheet: XLSX.WorkSheet = XLSX.utils.json_to_sheet(cleanedData);
    worksheet['!cols'] = Object.keys(cleanedData[0]).map(() => ({ wch: 22 }));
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

  downloadSampleImport(): void {
    if (this.isTemplateLoading) return;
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
      error: (err: any) => {
        this.isTemplateLoading = false;
        this.sweetAlertService.error(err?.error?.message || 'Failed to download template.');
      }
    });
  }
}
