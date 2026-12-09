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

  opsRecords: { rows: any[]; remarks: string }[] = [];
  financeRecords: { rows: any[]; remarks: string }[] = [];
  isOpsLoading = false;
  isFinanceLoading = false;
  private isOpsLoaded = false;
  private isFinanceLoaded = false;

  showPopup(docType: HistoryDocType, docNo: string, defaultTab: HistoryCategory = 'OPS'): void {
    this.docType = docType;
    this.activeTab = defaultTab;
    this.docNo = docNo || '-';

    this.opsRecords = [];
    this.financeRecords = [];
    this.isOpsLoaded = false;
    this.isFinanceLoaded = false;

    this.modalRef = this.modalService.show(this.historyModal, {
      class: 'modal-dialog-centered modal-lg history-modal-dialog',
      ignoreBackdropClick: false,
    });

    this.getHistoryData(defaultTab, docNo);
  }

  switchTab(tab: HistoryCategory): void {
    this.activeTab = tab;

    if (tab === 'OPS' && !this.isOpsLoaded && !this.isOpsLoading) {
      this.getHistoryData('OPS', this.docNo);
    }
    if (tab === 'FINANCE' && !this.isFinanceLoaded && !this.isFinanceLoading) {
      this.getHistoryData('FINANCE', this.docNo);
    }
  }

  get currentRecords(): { rows: any[]; remarks: string }[] {
    return this.activeTab === 'FINANCE' ? this.financeRecords : this.opsRecords;
  }

  get isLoading(): boolean {
    return this.activeTab === 'FINANCE' ? this.isFinanceLoading : this.isOpsLoading;
  }

  private getHistoryData(historyType: HistoryCategory, docNo: string): void {
    const payload = {
      FilterJson: {
        ReportId: 402,
        DocumentNo: docNo === '-' ? '' : docNo || '',
        HistoryType: historyType === 'FINANCE' ? 'Finance' : 'Operation',
      },
    };

    if (historyType === 'FINANCE') {
      this.isFinanceLoading = true;
    } else {
      this.isOpsLoading = true;
    }

    this.dynamicDataService
      .getDynamicData(payload)
      .pipe(
        finalize(() => {
          if (historyType === 'FINANCE') {
            this.isFinanceLoading = false;
            this.isFinanceLoaded = true;
          } else {
            this.isOpsLoading = false;
            this.isOpsLoaded = true;
          }
        })
      )
      .subscribe({
        next: (res: any) => {
          const parsed =
            res && res.Table1 && res.Table1.length > 0
              ? res.Table1.map((row: any) => {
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
                      byValues: this.splitValues(row[byKey]),
                      dateLabel: dateKey || '-',
                      dateValues: dateKey ? this.splitValues(row[dateKey]) : ['-'],
                    });
                  }

                  return {
                    rows,
                    remarks: row['Remarks'] || '-',
                  };
                })
              : [];

          if (historyType === 'FINANCE') {
            this.financeRecords = parsed;
          } else {
            this.opsRecords = parsed;
          }
        },
        error: () => {
          if (historyType === 'FINANCE') {
            this.financeRecords = [];
          } else {
            this.opsRecords = [];
          }
        },
      });
  }

  private splitValues(value: any): string[] {
    if (!value) return ['-'];
    const parts = value
      .toString()
      .split('|')
      .map((v: string) => v.trim())
      .filter((v: string) => v.length > 0);
    return parts.length > 0 ? parts : ['-'];
  }

  closeModal(): void {
    this.modalRef?.hide();
  }
}
