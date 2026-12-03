import { CommonModule } from '@angular/common';
import { Component, TemplateRef, ViewChild, inject } from '@angular/core';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import { finalize } from 'rxjs';
import { DynamicDataService } from 'app/shared/services/dynamic-data.service';

export type HistoryDocType = 'PRS' | 'DRS' | 'THC';
export type HistoryCategory = 'OPS' | 'FINANCE';

@Component({
  selector: 'app-ops-finance-history-modal',
  standalone: true,
  imports: [CommonModule],
  providers: [BsModalService],
  templateUrl: './ops-finance-history-modal.component.html',
  styleUrl: './ops-finance-history-modal.component.scss',
})
export class OpsFinanceHistoryModalComponent {
  @ViewChild('historyModal') historyModal!: TemplateRef<any>;

  private modalService = inject(BsModalService);
  private dynamicDataService = inject(DynamicDataService);

  modalRef?: BsModalRef;
  docType: HistoryDocType = 'PRS';
  activeTab: HistoryCategory = 'OPS';
  docNo = '';
  historyRecords: { rows: any[]; remarks: string }[] = [];
  isLoading = false;

  showPopup(docType: HistoryDocType, historyType: HistoryCategory, docNo: string): void {
    this.docType = docType;
    this.activeTab = historyType;
    this.docNo = docNo || '-';
    this.historyRecords = [];

    this.modalRef = this.modalService.show(this.historyModal, {
      class: 'modal-dialog-centered modal-lg history-modal-dialog',
      ignoreBackdropClick: false,
    });

    this.getHistoryData(historyType, docNo);
  }

  private getHistoryData(historyType: HistoryCategory, docNo: string): void {
    const payload = {
      FilterJson: {
        ReportId: 402,
        DocumentNo: docNo || '',
        HistoryType: historyType === 'FINANCE' ? 'Finance' : 'Operation',
      },
    };

    this.isLoading = true;
    this.dynamicDataService
      .getDynamicData(payload)
      .pipe(finalize(() => (this.isLoading = false)))
      .subscribe({
        next: (res: any) => {
          if (res && res.Table1 && res.Table1.length > 0) {
            this.historyRecords = res.Table1.map((row: any) => {
              const keys = Object.keys(row).filter(
                (k) => k !== 'Document Type' && k !== 'Document No' && k !== 'Remarks'
              );

              const rows: any[] = [];
              for (let i = 0; i < keys.length; i += 2) {
                const byKey = keys[i];
                const dateKey = keys[i + 1];
                rows.push({
                  stage: byKey.endsWith(' By') ? byKey.slice(0, -3) : byKey,
                  byLabel: byKey,
                  byValue: row[byKey] || '-',
                  dateLabel: dateKey || '-',
                  dateValue: dateKey ? row[dateKey] || '-' : '-',
                });
              }

              return {
                rows,
                remarks: row['Remarks'] || '-',
              };
            });
          } else {
            this.historyRecords = [];
          }
        },
        error: () => {
          this.historyRecords = [];
        },
      });
  }

  closeModal(): void {
    this.modalRef?.hide();
  }
}
