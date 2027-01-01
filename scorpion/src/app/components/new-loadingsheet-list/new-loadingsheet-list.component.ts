import { Component, HostListener, ViewChild } from '@angular/core';
import { DocketService } from 'app/shared/services/docket.service';
import { ExportService } from 'app/shared/services/export.service';
import { LoadingSheetApiService } from 'app/shared/services/loading-sheet-api.service';
import { MenuAccessService } from 'app/shared/services/menu-access.service';
import { SweetAlertService } from 'app/shared/services/sweet-alert.service';
import { environment } from 'environments/environment';
import { debounceTime, Subject, Subscription } from 'rxjs';
import { HccViewComponent } from '../hcc-view/hcc-view.component';
import { HCCDetailsComponent } from '../prs-generation-list/hcc-details/hcc-details.component';
import { PaginationComponent } from 'app/shared/components/pagination/pagination.component';
import { BsDatepickerModule } from 'ngx-bootstrap/datepicker';
import { CommonModule } from '@angular/common';
import { NgSelectModule } from '@ng-select/ng-select';
import { FormsModule } from '@angular/forms';
import Swal from 'sweetalert2';
import { DateRangePickerComponent } from 'app/shared/components/date-range-picker/date-range-picker.component';
import { BsModalService } from 'ngx-bootstrap/modal';
import { LSUpdateNewPopupComponent } from '../new-loadingsheet-popup/new-loadingsheet-popup.component';


@Component({
  selector: 'app-new-loadingsheet-list',
  standalone: true,
  imports: [CommonModule, NgSelectModule, BsDatepickerModule, FormsModule, PaginationComponent, HCCDetailsComponent, LSUpdateNewPopupComponent, HccViewComponent, DateRangePickerComponent],
   providers: [BsModalService],
  templateUrl: './new-loadingsheet-list.component.html',
  styleUrl: './new-loadingsheet-list.component.scss'
})
export class NewLoadingsheetListComponent {
 public env = environment;
  public isLoading: boolean = true;
  public isCSVLoading: boolean = false;
  public listSubscription?: Subscription;
  private fetchSubject = new Subject<void>();
  public skeletonRows = [1, 2, 3, 4, 5, 6, 7, 8];
  @ViewChild('HccViewComponent') HccViewComponent!: HccViewComponent;
  @ViewChild('HCCDetailsComponent') HCCDetailsComponent!: HCCDetailsComponent;
  @ViewChild('LSUpdatePopupComponent') LSUpdatePopupComponent!: LSUpdateNewPopupComponent;

  public copiedLsNo: string = '';
  private copyTimer?: ReturnType<typeof setTimeout>;
  public loadingSheetData: any[] = [];
  public summaryData: any = {
    totalLS: 0,
    generated: 0,
    mfGenerated: 0,
    hccGenerated: 0,
    cancelled: 0
  };

  statusList = [
    { value: 'all', label: 'All Status' },
    { value: 'Generated', label: 'Generated' },
    { value: 'MF Generated', label: 'MF Generated' },
    { value: 'Cancelled', label: 'Cancelled' },
    // { value: 'HCC Generated', label: 'HCC Generated' },
  ];

  public isLsTypeOpen: boolean = false;
  lsTypeList: { value: string; label: string }[] = [
    { value: 'all', label: 'All Types' },
    { value: 'AIR', label: 'AIR' },
    { value: 'FTL', label: 'FTL' },
    { value: 'FTL COLD', label: 'FTL COLD' },
    { value: 'LTL', label: 'LTL' },
    { value: 'LTL - SAMPLE', label: 'LTL - SAMPLE' },
    { value: 'LTL - AIR', label: 'LTL - AIR' },
    { value: 'LTL - AIR - SAMPLE', label: 'LTL - AIR - SAMPLE' },
    { value: 'LTL - FTL', label: 'LTL - FTL' }
  ];

  public config = {
    fromDateStr: new Date(),
    toDateStr: new Date(),
    page: 1,
    pageSize: 10,
    totalRecords: 0,
    totalPages: 1,
    searchText: '',
    statusFilter: 'all',
    lsType: 'all'
  };

  constructor(
    private loadingSheetApiService: LoadingSheetApiService,
    private docketService: DocketService,
    private exportService: ExportService,
    private sweetAlertService: SweetAlertService,
    public menuAccessService: MenuAccessService
  ) { }

  ngOnInit() {
    const saved = localStorage.getItem("loginUserList");
    if (saved) {
      this.docketService.loginUserList = JSON.parse(saved);
      this.docketService.Location = this.docketService.loginUserList.LocationCode;
      this.docketService.BaseUserCode = this.docketService.loginUserList.UserId;
      this.docketService.baseUsername = this.docketService.loginUserList.BaseUserName;
    }

    this.fetchSubject.pipe(debounceTime(300)).subscribe(() => {
      this.fetchLoadingSheetList();
    });

    this.fetchLoadingSheetList();
    this.menuAccessService.loadMenuPermissions('LS1');
  }

  getLsTypeDotColor(val: string): string {
    const v = (val || '').toUpperCase().trim();
    if (v === 'ALL') return '#64748b';
    if (v.includes('COLD')) return '#0891b2';
    if (v.includes('SAMPLE')) return '#d97706';
    if (v.includes('AIR')) return '#7e22ce';
    if (v === 'FTL') return '#16a34a';
    if (v.includes('FTL')) return '#2563eb';
    if (v.includes('LTL')) return '#0284c7';
    return '#475569';
  }

  toggleLsTypeMenu(event: MouseEvent) {
    event.stopPropagation();
    this.isLsTypeOpen = !this.isLsTypeOpen;
  }

  selectLsType(value: string) {
    this.config.lsType = value;
    this.isLsTypeOpen = false;
    this.onODAChange();
  }

  @HostListener('document:click')
  closeLsTypeMenu() {
    this.isLsTypeOpen = false;
  }

  fetchData() {
    this.config.page = 1;
    this.fetchLoadingSheetList();
  }

  onDateRangeSelected(event: { fromDate: Date, toDate: Date, rangeType: string }) {
    this.config.fromDateStr = event.fromDate;
    this.config.toDateStr = event.toDate;
    this.fetchData();
  }

  setPage(p: number) {
    if (this.config.page === p) return;
    this.config.page = p;
    this.fetchLoadingSheetList();
  }

  onSearchChange() {
    this.config.page = 1;
    this.isLoading = true;
    this.fetchSubject.next();
  }

  onODAChange() {
    this.fetchData();
  }

  filterByStatus(status: string) {
    this.config.statusFilter = status;
    this.fetchData();
  }

  getStatusClass(status: string): string {
    switch (status) {
      case 'Generated': return 's-gen';
      case 'MF Generated': return 's-billed';
      case 'HCC Generated': return 's-hcc';
      case 'Cancelled': return 's-canc';
      default: return '';
    }
  }

  isHccOpen(hcc: any): boolean {
    if (hcc === null || hcc === undefined || hcc === '') return false;
    if (hcc === 'NO HCC' || hcc === 'NOHCC') return false;
    
    if (!isNaN(hcc)) {
      return Number(hcc) === 0;
    }
    
    return true;
  }

  onDataUpdate() {
    this.apiCache.clear();
    this.fetchData();
  }

  private apiCache = new Map<string, any>();

 formatDateToISO(dateVal: any): string | null {
    if (!dateVal) return null;
    const d = new Date(dateVal);
    const year = d.getFullYear();
    const month = ('0' + (d.getMonth() + 1)).slice(-2);
    const day = ('0' + d.getDate()).slice(-2);
    return `${year}-${month}-${day}T00:00:00.000Z`;
  }

  fetchLoadingSheetList() {
    if (this.listSubscription) {
      this.listSubscription.unsubscribe();
    }

    const payload = {
      fromDate: this.formatDateToISO(this.config.fromDateStr),
      toDate: this.formatDateToISO(this.config.toDateStr),
      locCode: this.docketService.loginUserList.LocationCode,
      statusFilter: this.config.statusFilter,
      lsType: this.config.lsType,
      pageNumber: this.config.page,
      pageSize: this.config.pageSize,
      searchText: this.config.searchText || null,
      isDownload: false
    };

    this.isLoading = true;

    this.listSubscription = this.loadingSheetApiService.getLoadingSheetListing(payload).subscribe({
      next: (response: any) => {
        this.isLoading = false;
        this.handleApiResponse(response);
      },
      error: (err: any) => {
        this.isLoading = false;
        console.error('Error fetching Loading Sheet List', err);
        this.loadingSheetData = [];
      }
    });
  }

    isHccValid(hcc: any): boolean {
    if (!hcc) return false;
    if (hcc === 'NO HCC' || hcc === 'NOHCC' || hcc === '0' || hcc === 0) return false;
    if (!isNaN(hcc) && Number(hcc) <= 0) return false;
    return true;
  }

  private handleApiResponse(response: any) {
    if (response && response.data) {
      this.loadingSheetData = response.data;
      if (response.pagination) {
        this.config.totalRecords = response.pagination.totalRecords;
        this.config.totalPages = response.pagination.totalPages;
      }
      if (response.summary) {
        this.summaryData = response.summary;
      }
    } else {
      this.loadingSheetData = [];
      this.config.totalRecords = 0;
      this.config.totalPages = 1;
    }
  }

  downloadXLS() {
    if (this.isCSVLoading) return;
    this.isCSVLoading = true;

    const payload = {
      fromDate: this.formatDateToISO(this.config.fromDateStr),
      toDate: this.formatDateToISO(this.config.toDateStr),
      locCode: this.docketService.loginUserList.LocationCode,
      statusFilter: this.config.statusFilter,
      lsType: this.config.lsType,
      pageNumber: this.config.page,
      pageSize: this.config.pageSize,
      searchText: this.config.searchText || null,
      isDownload: true
    };

    this.loadingSheetApiService.getLoadingSheetListing(payload).subscribe({
      next: (response: any) => {
        this.isCSVLoading = false;
        if (response && response.data) {
          const exportData = response.data.map((item: any) => ({
            'LS No.': item.lsNo,
            'LS Date': new Date(item.lsDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
            'LS Type': item.lsType,
            'Total Dockets': item.totalDockets,
            'MF No.': item.mfNo || '-',
            'Loading HCC No.': item.loadingHCCNo || '-',
            'Status': item.status,
            'Entry By':item.enteryBy,
            'Cancelled By':item.cancelledBy,
            'Cancelled Date':item.cancelDate,
            'Updated By':item.updatedBy,
            'Updated Date':item.updatedDate,
          }));
          this.exportService.exportToExcel(exportData, `Loading_Sheet_Listing`);
        }
      },
      error: () => {
        this.isCSVLoading = false;
      }
    });
  }

  openHHCDetails(data: any) {
    this.HCCDetailsComponent.showPopup(data, 'M');
  }

  openLSUpdatePopup(data: any, type: string) {
    this.LSUpdatePopupComponent.openModal(data, type);
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent) {
    const isModalOpen =
      document.body.classList.contains('modal-open') ||
      !!document.querySelector('.modal.show') ||
      Swal.isVisible();
    if (isModalOpen) return;

    const targetTag = (event.target as HTMLElement)?.tagName;
    const isTyping = targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT';
    const key = event.key.toLowerCase();

    const isAltN = event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && key === 'n';
    const isF2 = !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.key === 'F2';

    if (isAltN || (isF2 && !isTyping)) {
      if (this.isHQTR || !this.menuAccessService.hasPermission('Add')) return;
      event.preventDefault();
      event.stopPropagation();
      this.openLSUpdatePopup('', 'LS');
      return;
    }

    const isAltX = event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && key === 'x';
    const isF9 = !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.key === 'F9';

    if (isAltX || (isF9 && !isTyping)) {
      if (!this.menuAccessService.hasPermission('Download') || this.isCSVLoading) return;
      event.preventDefault();
      event.stopPropagation();
      this.downloadXLS();
    }
  }

  copyLsNo(event: MouseEvent, lsNo: string) {
    event.stopPropagation();
    if (!lsNo) return;
    const onCopied = () => {
      this.copiedLsNo = lsNo;
      if (this.copyTimer) clearTimeout(this.copyTimer);
      this.copyTimer = setTimeout(() => this.copiedLsNo = '', 1500);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(lsNo).then(onCopied).catch(() => this.fallbackCopy(lsNo, onCopied));
    } else {
      this.fallbackCopy(lsNo, onCopied);
    }
  }

  private fallbackCopy(text: string, done: () => void) {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    try { document.execCommand('copy'); done(); } finally { document.body.removeChild(el); }
  }

  openView(lsNo: string) {
    const url = `${this.env.liveUrl}ViewPrint/ViewLS?ChallanNo=${lsNo}&src=angular`;
    const popup = window.open('', 'popupWindow',
      'width=900,height=600,top=100,left=200,resizable=yes,scrollbars=yes'
    );

    if (popup) {
      popup.location.href = url;
    }
  }

    get isHQTR(): boolean {
    return this.docketService.loginUserList?.LocationCode === 'HQTR';
  }

  openHccView(data: any, chargeType: string) {
    this.HccViewComponent.showPopup(data, chargeType, 'M');
  }

  openMfNoView(mfNo: string) {
    const url = `${this.env.liveUrl}ViewPrint/ViewMF?MFNO=${mfNo}&src=angular`;
    const popup = window.open('', 'popupWindow',
      'width=900,height=600,top=100,left=200,resizable=yes,scrollbars=yes'
    );

    if (popup) {
      popup.location.href = url;
    }
  }

  openLoadingUnloadingView(data: string) {
    const url = `${this.env.liveUrl}Tracking/TripAllView?LsNO=${data}&VPType=LoadingUnloading`;
    const popup = window.open('', 'popupWindow',
      'width=900,height=600,top=100,left=200,resizable=yes,scrollbars=yes'
    );

    if (popup) {
      popup.location.href = url;
    }
  }

  cancelLoadingSheet(lsNo: string) {
    Swal.fire({
      title: `Cancel Loading Sheet ${lsNo}`,
      html: `
        <div class="text-start">
          <p>Are you sure you want to cancel this Loading Sheet?</p>
          <label for="remark" class="form-label">Remark:</label>
          <textarea id="remark" class="form-control-textarea" placeholder="Enter cancellation remark..." rows="3" ></textarea>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Yes, cancel!',
      cancelButtonText: 'No',
      confirmButtonColor: '#d33',
      cancelButtonColor: '#6c757d',
      width: '450px',
      customClass: {
        popup: 'glassy-info-popup',
        title: 'glassy-info-title',
        htmlContainer: 'glassy-info-body',
        confirmButton: 'glassy-info-btn',
        cancelButton: 'glassy-info-btn',
        icon: 'glassy-info-icon'
      },
      preConfirm: () => {
        const remark = (document.getElementById('remark') as HTMLTextAreaElement).value;
        if (!remark || remark.trim() === '') {
          Swal.showValidationMessage('Please enter a remark');
          return false;
        }
        return remark.trim();
      }
    }).then((result) => {
      if (result.isConfirmed && result.value) {
        const payload = {
          lSclnList: [
            {
              lsNo: lsNo,
              remark: result.value,
              isChecked: true
            }
          ],
          baseUserName: this.docketService.loginUserList?.BaseUserName
        };

        this.loadingSheetApiService.loadingSheetCancellationSubmit(payload).subscribe({
          next: (response: any) => {
            if (response) {
              this.sweetAlertService.success(`Loading Sheet ${response.lsNo} ${response.message}`);
              this.onDataUpdate(); // Refresh the list
            } else {
              this.sweetAlertService.error('Failed to cancel Loading Sheet');
            }
          },
          error: (err: any) => {
            console.error('Error cancelling Loading Sheet', err);
            this.sweetAlertService.error('Error occurred while cancelling Loading Sheet');
          }
        });
      }
    });
  }

  ngOnDestroy() {
    if (this.copyTimer) clearTimeout(this.copyTimer);
    if (this.listSubscription) {
      this.listSubscription.unsubscribe();
    }
    this.fetchSubject.complete();
  }
}
