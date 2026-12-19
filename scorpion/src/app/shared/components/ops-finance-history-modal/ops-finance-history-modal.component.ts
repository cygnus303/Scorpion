import { CommonModule } from '@angular/common';
import { Component, TemplateRef, ViewChild, inject } from '@angular/core';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import { finalize } from 'rxjs';
import { DynamicDataService } from 'app/shared/services/dynamic-data.service';

export type HistoryDocType = 'PRS' | 'DRS' | 'THC';
export type HistoryCategory = 'OPS' | 'FINANCE';

export interface HistoryAuditRow {
  stage: string;
  byLabel: string;
  byValues: string[];
  dateLabel: string;
  dateValues: string[];
}

export interface HistoryAuditRecord {
  rows: HistoryAuditRow[];
  remarks: string;
}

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
  copiedDocNo = false;
  private copyTimer?: ReturnType<typeof setTimeout>;

  opsRecords: HistoryAuditRecord[] = [];
  financeRecords: HistoryAuditRecord[] = [];
  isOpsLoading = false;
  isFinanceLoading = false;
  private isOpsLoaded = false;
  private isFinanceLoaded = false;

  showPopup(docType: HistoryDocType, docNo: string, defaultTab: HistoryCategory = 'OPS'): void {
    this.docType = docType;
    this.activeTab = defaultTab;
    this.docNo = docNo || '-';
    this.copiedDocNo = false;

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

  copyDocNo(): void {
    if (!this.docNo || this.docNo === '-') return;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(this.docNo).then(() => {
        this.copiedDocNo = true;
        clearTimeout(this.copyTimer);
        this.copyTimer = setTimeout(() => {
          this.copiedDocNo = false;
        }, 1600);
      });
    }
  }

  get currentRecords(): HistoryAuditRecord[] {
    return this.activeTab === 'FINANCE' ? this.financeRecords : this.opsRecords;
  }

  get isLoading(): boolean {
    return this.activeTab === 'FINANCE' ? this.isFinanceLoading : this.isOpsLoading;
  }

  get totalStages(): number {
    return this.currentRecords.reduce((sum, r) => sum + r.rows.length, 0);
  }

  get totalCompleted(): number {
    return this.currentRecords.reduce(
      (sum, r) => sum + r.rows.filter((row) => this.isRowCompleted(row)).length,
      0
    );
  }

  readonly ringCircumference = 2 * Math.PI * 13;

  get progressRingOffset(): number {
    if (this.totalStages === 0) return this.ringCircumference;
    const ratio = this.totalCompleted / this.totalStages;
    return this.ringCircumference * (1 - ratio);
  }

  isRowCompleted(item: HistoryAuditRow): boolean {
    return item.byValues.some((v) => v && v !== '-') || item.dateValues.some((v) => v && v !== '-');
  }

  isRowCancelled(item: HistoryAuditRow): boolean {
    return this.isRowCompleted(item) && item.stage.toLowerCase().includes('cancel');
  }

  getRowStatus(item: HistoryAuditRow): 'cancelled' | 'edited' | 'done' | 'pending' {
    if (!this.isRowCompleted(item)) return 'pending';
    if (this.isRowCancelled(item)) return 'cancelled';
    if (item.stage.toLowerCase().includes('edit')) return 'edited';
    return 'done';
  }

  getRowStatusLabel(item: HistoryAuditRow): string {
    const status = this.getRowStatus(item);
    if (status === 'cancelled') return 'Cancelled';
    if (status === 'edited') return 'Modified';
    if (status === 'done') return 'Done';
    return 'Pending';
  }

  getRowIcon(item: HistoryAuditRow): string {
    const status = this.getRowStatus(item);
    if (status === 'cancelled') return 'fa-times';
    if (status === 'edited') return 'fa-edit';
    return 'fa-check';
  }

  getActorDisplay(value: string): { code: string; name: string } {
    if (!value || value === '-') return { code: '', name: '-' };
    const idx = value.indexOf(' - ');
    if (idx > 0) {
      const code = value.slice(0, idx).trim();
      const name = value.slice(idx + 3).trim();
      if (code.toLowerCase() === name.toLowerCase()) {
        return { code: '', name };
      }
      return { code, name };
    }
    return { code: '', name: value.trim() };
  }

  getInitials(value: string): string {
    const { name } = this.getActorDisplay(value);
    if (!name || name === '-') return '?';
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  getPairedEntries(item: HistoryAuditRow): { by: string; date: string }[] {
    const len = Math.max(item.byValues.length, item.dateValues.length, 1);
    const pairs: { by: string; date: string }[] = [];
    for (let i = 0; i < len; i++) {
      pairs.push({
        by: item.byValues[i] ?? '-',
        date: item.dateValues[i] ?? '-',
      });
    }
    return pairs;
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
    clearTimeout(this.copyTimer);
    this.copiedDocNo = false;
    this.modalRef?.hide();
  }
}
