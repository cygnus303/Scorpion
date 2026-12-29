import { Component, EventEmitter, Output, TemplateRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import { DynamicDataService } from 'app/shared/services/dynamic-data.service';

@Component({
  selector: 'app-godown-delivery-view',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './godown-delivery-view.component.html',
  styleUrl: './godown-delivery-view.component.scss',
  providers: [BsModalService]
})
export class GodownDeliveryViewComponent {
  @ViewChild('gdViewTemplate', { static: true }) gdViewTemplate!: TemplateRef<any>;
  @Output() docketClick = new EventEmitter<string>();

  modalRef?: BsModalRef;
  public gdNo: string = '';
  public headerDetails: any = null;
  public docketList: any[] = [];
  public selectedDocket: any = null;
  public isLoading: boolean = false;

  constructor(
    private modalService: BsModalService,
    private dynamicDataService: DynamicDataService
  ) {}

  get isGB(): boolean {
    if (this.headerDetails?.DocumentType) {
      return String(this.headerDetails.DocumentType).trim().toUpperCase() === 'GB';
    }
    const doc = String(this.gdNo || this.headerDetails?.DocumentNo || '').toUpperCase();
    return doc.startsWith('GHB') || doc.startsWith('GB') || (!!this.headerDetails?.GBNo && (!this.headerDetails?.GDNo || this.headerDetails.GDNo === 'N/A'));
  }

  get documentNoValue(): string {
    if (this.isGB) {
      return this.headerDetails?.GBNo || this.headerDetails?.DocumentNo || this.gdNo || '-';
    }
    return (this.headerDetails?.GDNo && this.headerDetails.GDNo !== 'N/A' ? this.headerDetails.GDNo : this.headerDetails?.DocumentNo) || this.gdNo || '-';
  }

  get locationDisplay(): string {
    const parts = String(this.headerDetails?.OrgDest || '').split('-').map(p => p.trim());
    if (this.isGB) {
      const code = parts[0] || this.headerDetails?.OrgCode || '';
      const name = this.headerDetails?.OrgName || '';
      if (code && name) return `${code} : ${name}`;
      return code || name || this.headerDetails?.DeliveryGodown || '-';
    }
    const code = this.headerDetails?.DeliveryGodown || this.headerDetails?.ReassignedLocation || parts[1] || '';
    const name = this.headerDetails?.DestName || '';
    if (code && name) return `${code} : ${name}`;
    return code || name || '-';
  }

  get generatedByDisplay(): string {
    const val = (this.headerDetails?.DocGeneratedBy || this.headerDetails?.GeneratedBy || '').toString().trim();
    return val && val !== ':' && val !== '-' && val !== '—' ? val : '—';
  }

  get hasHCC(): boolean {
    const hcNo = this.headerDetails?.HCNumber;
    return !!(hcNo && hcNo !== 'N/A' && hcNo !== '-' && hcNo !== '—');
  }

  get hccStatusBadgeClass(): string {
    const status = (this.headerDetails?.HCCStatus || '').toString().toLowerCase();
    if (!status || status === 'not generated' || status === 'n/a') return 'pill-neutral';
    if (status.includes('cancel') || status.includes('reject')) return 'pill-danger';
    if (status.includes('approv') || status.includes('generat')) return 'pill-green';
    return 'pill-warning';
  }

  isPartialDelivery(doc: any): boolean {
    if (this.isGB) return false;
    const total = Number(doc?.Pkgs) || 0;
    const del = Number(doc?.DelPkgs);
    return total > 0 && !isNaN(del) && del < total;
  }

  getDocPkgs(doc: any): number {
    return this.isGB ? (Number(doc?.Pkgs) || 0) : (Number(doc?.DelPkgs ?? doc?.Pkgs) || 0);
  }

  getDocWeight(doc: any): number {
    return this.isGB ? (Number(doc?.Weight) || 0) : (Number(doc?.DelWeight ?? doc?.Weight) || 0);
  }

  openModal(data: any) {
    this.gdNo = data;
    this.headerDetails = null;
    this.docketList = [];
    this.selectedDocket = null;
    this.isLoading = true;

    this.modalRef = this.modalService.show(this.gdViewTemplate, {
      class: 'modal-xl modal-dialog-centered custom-gd-view-modal',
      backdrop: true
    });

    this.fetchGDDetails(this.gdNo);
  }

  closeModal() {
    this.modalRef?.hide();
  }

  selectDocket(docket: any) {
    this.selectedDocket = docket;
  }

  onDocketClick(docketNo: string) {
    if (docketNo && docketNo !== '—' && docketNo !== 'N/A') {
      this.closeModal();
      this.docketClick.emit(docketNo);
    }
  }

  print() {
    const printContent = document.querySelector('.gd-print-sheet');
    if (!printContent) return;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.left = '-9999px';
    iframe.style.top = '0';
    iframe.style.width = '100%';
    iframe.style.height = 'auto';
    iframe.style.border = 'none';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) return;

    const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
      .map(style => style.outerHTML)
      .join('');

    doc.open();
    doc.write(`
      <html>
        <head>
          <base href="${document.baseURI}">
          <title>${this.isGB ? 'Godown Booking HCC Details' : 'Godown Delivery HCC Details'} — ${this.documentNoValue}</title>
          ${styles}
          <style>
             @page { margin: 0; }
             @media print {
                html, body {
                  width: 100% !important;
                  height: auto !important;
                  min-width: 0 !important;
                  max-width: 100% !important;
                  padding: 0 !important;
                  margin: 0 !important;
                  background: #ffffff !important;
                  overflow: visible !important;
                  -webkit-print-color-adjust: exact !important;
                  print-color-adjust: exact !important;
                }
                .gd-print-sheet { box-shadow: none !important; border: none !important; border-radius: 0 !important; height: auto !important; max-height: none !important; overflow: hidden !important; display: block !important; width: 100% !important; min-width: 0 !important; max-width: 100% !important; margin: 0 !important; }
                .godown-view-body { overflow: visible !important; max-height: none !important; }
                .dockets-table-wrap { overflow: hidden !important; max-height: none !important; width: 100% !important; }
                .no-print { display: none !important; }
             }
          </style>
        </head>
        <body>
          ${printContent.outerHTML}
        </body>
      </html>
    `);
    doc.close();

    iframe.contentWindow?.focus();
    setTimeout(() => {
      iframe.contentWindow?.print();
      document.body.removeChild(iframe);
    }, 500);
  }

  private fetchGDDetails(gdNo: string) {
    const payload = {
      FilterJson: {
        ReportId: '393',
        DocNo: gdNo
      }
    };

    this.isLoading = true;
    this.dynamicDataService.getDynamicData(payload).subscribe({
      next: (response: any) => {
        this.isLoading = false;
        this.headerDetails = response?.Table1?.[0] || null;
        this.docketList = response?.Table2 || [];
        this.selectedDocket = this.docketList[0] || null;
      },
      error: (err: any) => {
        this.isLoading = false;
        console.error('Error fetching GD details from API:', err);
      }
    });
  }
}
