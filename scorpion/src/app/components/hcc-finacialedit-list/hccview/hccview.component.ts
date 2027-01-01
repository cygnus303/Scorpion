import { CommonModule } from '@angular/common';
import { Component, EventEmitter, OnDestroy, Output, TemplateRef, ViewChild } from '@angular/core';
import { NgSelectModule } from '@ng-select/ng-select';
import { BsDatepickerModule } from 'ngx-bootstrap/datepicker';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import { Subscription } from 'rxjs';
import { THCMasterService } from 'app/shared/services/thc-master.service';
import { LrViewComponent } from 'app/components/lr-list/lr-view/lr-view.component';

@Component({
  selector: 'app-hccview',
  standalone: true,
  imports: [CommonModule, NgSelectModule, BsDatepickerModule,LrViewComponent],
  templateUrl: './hccview.component.html',
  styleUrl: './hccview.component.scss'
})
export class HCCviewComponent implements OnDestroy {
  public modalRef?: BsModalRef;
  @ViewChild('TemplateRef', { static: true }) TemplateRef!: TemplateRef<any>;
   @ViewChild('LrViewComponent') LrViewComponent!: LrViewComponent;
  @Output() dataEmitter: EventEmitter<string> = new EventEmitter<string>();

  public summary: any = {};
  public dataList: any[] = [];
  public isLoading: boolean = false;
  private viewSub?: Subscription;
  private viewCache = new Map<string, { summary: any; data: any[] }>();

  constructor(
    private modalService: BsModalService,
    private thcMasterService: THCMasterService
  ) { }

  showPopup(row: any) {
    if (!row || this.isLoading) return;

    const cacheKey = `${row.HCNumber || ''}|${row.DocumentNo || ''}`;
    const cached = this.viewCache.get(cacheKey);
    if (cached) {
      this.summary = cached.summary;
      this.dataList = cached.data;
      this.openModal();
      return;
    }

    this.summary = { HCNumber: row.HCNumber, DocumentNo: row.DocumentNo };
    this.dataList = [];
    this.isLoading = true;
    this.openModal();

    const payload = {
      FilterJson: {
        HcNumber: row.HCNumber,
        DocumentNo: row.DocumentNo
      }
    };

    this.viewSub?.unsubscribe();
    this.viewSub = this.thcMasterService.getHCCViewDetail(payload).subscribe({
      next: (res: any) => {
        this.isLoading = false;
        if (res) {
          this.summary = res.summary || {};
          this.dataList = res.data || [];
          this.viewCache.set(cacheKey, { summary: this.summary, data: this.dataList });
        }
      },
      error: (err: any) => {
        this.isLoading = false;
        console.error('Error fetching HCC details', err);
      }
    });
  }

  private openModal() {
    if (this.modalRef) return;
    this.modalRef = this.modalService.show(this.TemplateRef, {
      class: 'modal-xl modal-dialog-centered hcc-view-modal-custom',
      backdrop: 'static',
      keyboard: false
    });
    this.modalRef.onHidden?.subscribe(() => {
      this.modalRef = undefined;
    });
  }

  clearCache() {
    this.viewCache.clear();
  }

  ngOnDestroy() {
    this.viewSub?.unsubscribe();
  }

  getTotalPkgs(): number {
    return this.dataList.reduce((acc, curr) => acc + (curr.PKG_Load || 0), 0);
  }

  getTotalWeight(): number {
    return this.dataList.reduce((acc, curr) => acc + (curr.CHRGWT_Load || 0), 0);
  }

   getHccAmount(): number {
    return this.dataList.reduce((acc, curr) => acc + (curr.HCAmt || 0), 0);
  }

  close() {
    if (this.modalRef) {
      this.modalRef.hide();
    }
  }

  printHccModal() {
    const printContent = document.querySelector('.hcc-view-modal-custom .modal-content');
    if (!printContent) return;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.left = '-9999px';
    iframe.style.top = '0';
    iframe.style.width = '100%';
    iframe.style.height = '0';
    iframe.style.border = 'none';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      return;
    }

    const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
      .map(style => style.outerHTML)
      .join('');

    const printedAt = new Date().toLocaleString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: true
    });
    const html = printContent.innerHTML.replace('Printed: —', `Printed: ${printedAt}`);

    doc.open();
    doc.write(`
      <html>
        <head>
          <base href="${document.baseURI}">
          <title>HCC Voucher - ${this.summary?.HCNumber || ''}</title>
          ${styles}
          <style>
             @page { margin: 0; }
             html, body {
                margin: 0 !important;
                padding: 0 !important;
                width: 100% !important;
                background: #ffffff !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
             }
             body { padding: 6mm !important; box-sizing: border-box !important; }
             @media print {
                * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; box-sizing: border-box !important; }
                html, body { margin: 0 !important; padding: 0 !important; width: 100% !important; background: #ffffff !important; }
                body { padding: 6mm !important; }
                .modal-header, .modal-footer, .modal-header-actions, .modal-footer-btns { display: none !important; }
                .modal-content, .modal-body {
                   overflow: visible !important;
                   max-height: none !important;
                   border: none !important;
                   border-radius: 0 !important;
                   box-shadow: none !important;
                   background: #ffffff !important;
                   width: 100% !important;
                   margin: 0 !important;
                   padding: 0 !important;
                }
                .print-only { display: flex !important; }
                .print-header { justify-content: space-between !important; align-items: flex-start !important; width: 100% !important; margin: 0 0 10px 0 !important; padding-bottom: 8px !important; border-bottom: 2px solid #c8102e !important; }
                .detail-card, .docket-card { width: 100% !important; margin: 0 0 10px 0 !important; box-shadow: none !important; }
                .detail-grid { display: grid !important; grid-template-columns: repeat(4, 1fr) !important; width: 100% !important; }
                .detail-item { padding: 6px 8px !important; }
                .detail-label { font-size: 8.5px !important; margin-bottom: 2px !important; }
                .detail-value { font-size: 10px !important; }
                .docket-tbl-wrap { overflow: visible !important; max-height: none !important; width: 100% !important; }
                .docket-tbl { width: 100% !important; table-layout: auto !important; border-collapse: collapse !important; }
                .docket-tbl th { white-space: nowrap !important; padding: 5px 6px !important; font-size: 9px !important; }
                .docket-tbl td { white-space: nowrap !important; padding: 5px 6px !important; font-size: 9px !important; }
                .docket-tbl th:nth-child(7), .docket-tbl td:nth-child(7) { white-space: normal !important; word-break: break-word !important; }
                .print-signatures { justify-content: space-between !important; width: 100% !important; margin: 28px 0 14px 0 !important; padding: 0 10px !important; gap: 40px !important; }
                .print-sign-box { flex: 1 !important; max-width: 220px !important; text-align: center !important; padding-top: 6px !important; border-top: 1px solid #334155 !important; font-size: 10px !important; font-weight: 700 !important; }
                .print-footer { justify-content: space-between !important; width: 100% !important; padding-top: 6px !important; border-top: 1px solid #cbd5e1 !important; font-size: 9px !important; color: #64748b !important; }
             }
          </style>
        </head>
        <body>
          <div class="modal-content">${html}</div>
        </body>
      </html>
    `);
    doc.close();

    iframe.onload = () => {
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => {
          if (document.body.contains(iframe)) {
            document.body.removeChild(iframe);
          }
        }, 1000);
      }, 400);
    };
  }

  closeHccModal() {
    this.close();
  }

  openLRView(row: any){
    this.LrViewComponent.showPopup(row);
  }
}
