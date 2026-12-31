import { CommonModule } from '@angular/common';
import { Component, HostListener, ViewChild, TemplateRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { NgSelectModule } from '@ng-select/ng-select';
import { PaginationComponent } from 'app/shared/components/pagination/pagination.component';
import { DocketService } from 'app/shared/services/docket.service';
import { LrService } from 'app/shared/services/lr.service';
import { environment } from 'environments/environment';
import { BsDatepickerModule } from 'ngx-bootstrap/datepicker';
import { debounceTime, Subject, Subscription } from 'rxjs';
import { SweetAlertService } from 'app/shared/services/sweet-alert.service';
import { ExportService } from 'app/shared/services/export.service';
import { LrViewComponent } from './lr-view/lr-view.component';
import { MenuAccessService } from 'app/shared/services/menu-access.service';
import { DynamicDataService } from 'app/shared/services/dynamic-data.service';
import { BsModalService, BsModalRef } from 'ngx-bootstrap/modal';
import { BasicDetailService } from 'app/shared/services/basic-detail.service';
import { StickerPrintComponent } from './sticker-print/sticker-print.component';
import { LrPrintComponent } from './lr-print/lr-print.component';
import { DateRangePickerComponent } from 'app/shared/components/date-range-picker/date-range-picker.component';
import { EwaybillInvoiceModalComponent } from 'app/shared/components/ewaybill-invoice-modal/ewaybill-invoice-modal.component';

@Component({
  selector: 'app-lr-list',
  standalone: true,
  imports: [CommonModule, NgSelectModule, BsDatepickerModule, FormsModule, PaginationComponent, LrViewComponent, StickerPrintComponent, LrPrintComponent, EwaybillInvoiceModalComponent, DateRangePickerComponent],
  templateUrl: './lr-list.component.html',
  styleUrl: './lr-list.component.scss',
  providers: [BsModalService]
})
export class LrListComponent {
  public isLoading: boolean = true;
  public listSubscription?: Subscription;
  private exportSubscription?: Subscription;
  public LRData: any[] = [];
  private fetchSubject = new Subject<void>();
  public skeletonRows = [1, 2, 3, 4, 5, 6, 7, 8];
  public openActionRow: any = null;
  public actionMenuStyle: { top?: string; bottom?: string; right: string } = { right: '0px' };
  private actionMenuCloseTimer?: ReturnType<typeof setTimeout>;
  public summaryData: any;
  public env = environment;
  public isCSVLoading: boolean = false;
  public statusList = [
    { label: 'All Status', value: 'All' },
    { label: 'Pending for Quick Completion', value: 'pendingforQuickCompletion' },
    { label: 'At Booking Stock', value: 'booking' },
    { label: 'In Transit', value: 'inTransit' },
    { label: 'Delivered', value: 'delivered' },
    { label: 'At Delivery Stock', value: 'At Delivery Stock' }
  ];
  trackMenuItems = [
    { icon: '📊', label: 'Profit / Loss', type: 7 },
    { icon: '🔄', label: 'Operational Life Cycle', type: 3 },
    { icon: '💳', label: 'Financial Life Cycle', type: 4 },
    { icon: '📄', label: 'POD / PFM', type: 5 },
    { icon: '🕒', label: 'Time Tracking', type: 2 },
    { icon: '📝', label: 'View Summary', type: 1 },
    { icon: '📦', label: 'Loading/UnLoading', type: 11 },
    { icon: '🧭', label: 'On Map', type: null },
    { icon: '📅', label: 'Expected Delivery Date', type: null },
    { icon: '🚚', label: 'Movement', type: 6 },
    { icon: '👁', label: 'DEPS View', type: 17 },
    { icon: '📡', label: 'UBI Tracking', type: 18 },
  ];

  openTrackIndex: number | null = null;
  @ViewChild('LrViewComponent') LrViewComponent!: LrViewComponent;
  @ViewChild('StickerPrintComponent') StickerPrintComponent!: StickerPrintComponent;
  @ViewChild('LrPrintComponent') LrPrintComponent!: LrPrintComponent;
  @ViewChild('EwaybillInvoiceModalComponent') ewaybillInvoiceModal!: EwaybillInvoiceModalComponent;
  public selectedStickerLrItem: any;




  constructor(
    public docketService: DocketService,
    public lrService: LrService,
    private router: Router,
    private exportService: ExportService,
    private sweetAlertService: SweetAlertService,
    public menuAccessService: MenuAccessService,
    private dynamicDataService: DynamicDataService,
    private modalService: BsModalService,
    private basicDetailService: BasicDetailService
  ) { }

  ngOnInit() {
    const saved = localStorage.getItem("loginUserList");
    if (saved) {
      this.docketService.loginUserList = JSON.parse(saved);
      this.docketService.Location = this.docketService.loginUserList.LocationCode;
      // this.docketService.loginUserList.LocationCode = 'PIM'
      this.docketService.BaseUserCode = this.docketService.loginUserList.UserId;
      this.docketService.baseUsername = this.docketService.loginUserList.BaseUserName;
    }
    this.fetchSubject.pipe(debounceTime(300)).subscribe(() => {
      this.fetchLRList();
    });
    this.fetchLRList();
    this.menuAccessService.loadMenuPermissions('LR1');
  }

  ngOnDestroy() {
    this.listSubscription?.unsubscribe();
    this.exportSubscription?.unsubscribe();
    this.fetchSubject.complete();
    this.cancelCloseActionMenu();
  }
  public config = {
    fromDateStr: new Date(),
    toDateStr: new Date(),
    statusFilter: 'All',
    page: 1,
    pageSize: 10,
    totalRecords: 0,
    totalPages: 1,
    searchText: ''
  };

  getStatusClass(status: string): string {
    const map: Record<string, string> = {
      'pendingforQuickCompletion': 'chip-pending',
      'InTransit': 'chip-transit',
      'Booking': 'chip-booking',
      'Delivered': 'chip-delivery',
      'At Delivery Stock': 'chip-deliveryStock',
      'Cancelled': 'chip-danger'
    };
    return map[status] ?? 'chip-pending';
  }

  getStatusIcon(status: string): string {
    const icons: Record<string, string> = {
      'pendingforQuickCompletion': '⏳',
      'InTransit': '🚛',
      'Booking': '🏭',
      'Delivered': '🏬',
      'At Delivery Stock': '💰',
      'Cancelled': '🚫'
    };
    return icons[status] ?? '⏳';
  }

  getInitials(name: string): string {
    if (!name) return 'LR';
    const parts = name.trim().replace(/[^a-zA-Z0-9\s]/g, '').split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  getAvatarClass(seed: string): string {
    const classes = ['av-blue', 'av-indigo', 'av-emerald', 'av-amber', 'av-purple', 'av-teal'];
    let sum = 0;
    const str = seed || '';
    for (let i = 0; i < str.length; i++) sum += str.charCodeAt(i);
    return classes[sum % classes.length];
  }

  getDeliveryTypeClass(id: any): string {
    if (!id) return 'badge-default';
    const val = String(id).trim();
    switch (val) {
      case '1': return 'badge-godown-godown';
      case '2': return 'badge-godown-door';
      case '3': return 'badge-door-godown';
      case '4': return 'badge-door-door';
      default: return 'badge-default';
    }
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

  fetchLRList() {
    if (this.listSubscription) { this.listSubscription.unsubscribe(); }

    const payload = {
      fromDate: this.formatDateToISO(this.config.fromDateStr),
      toDate: this.formatDateToISO(this.config.toDateStr),
      locCode: this.docketService.loginUserList.LocationCode || null,
      statusFilter: this.config.statusFilter || 'All',
      pageNumber: this.config.page,
      pageSize: this.config.pageSize,
      isDownload: false,
      searchText: this.config.searchText || ''
    };

    this.isLoading = true;
    this.listSubscription = this.lrService.getLRList(payload).subscribe({
      next: (response: any) => {
        this.isLoading = false;
        this.handleApiResponse(response);
      },
      error: (err: any) => {
        this.isLoading = false;
        console.error('Error fetching PRS List', err);
        this.LRData = [];
      }
    });
  }

  onExcelDownload() {
    this.isCSVLoading = true;
    const params = {
      startDate: this.formatDateToISO(this.config.fromDateStr),
      endDate: this.formatDateToISO(this.config.toDateStr),
      locCode: this.docketService.loginUserList.LocationCode || '',
      statusFilter: this.config.statusFilter || 'All',
      searchText: this.config.searchText || ''
    };

    this.exportSubscription?.unsubscribe();
    this.exportSubscription = this.lrService.exportLRListing(params).subscribe({
      next: (response: any) => {
        this.isCSVLoading = false;
        if (response && response.data) {
          this.exportService.exportToCSV(response.data, `LR_List`);
        }
      },
      error: (err: any) => {
        this.isCSVLoading = false;
        console.error('Error downloading CSV', err);
      }
    });
  }

  private handleApiResponse(response: any) {
    if (response && response.data) {
      this.LRData = response.data;

      if (response.pagination) {
        this.config.totalRecords = response.pagination.totalRecords || this.LRData.length;
        this.config.totalPages = response.pagination.totalPages || 1;
        this.config.page = response.pagination.currentPage || 1;
        this.config.pageSize = response.pagination.pageSize || 50;
      }

      if (response.summary) {
        this.summaryData = response.summary;
      }
    } else {
      this.LRData = [];
      this.config.totalRecords = 0;
      this.config.totalPages = 1;
    }
  }

  get isHQTR(): boolean {
    return this.docketService.loginUserList?.LocationCode === 'HQTR';
  }

  onCancel(dockNo: string) {
    this.sweetAlertService.cancelWithReason(
      'Cancel LR',
      `LR ${dockNo}`,
      (reason: string) => {
        this.executeCancel(dockNo, reason);
      }
    );
  }

  executeCancel(dockNo: string, reason: string) {
    const payload = {
      dockNo: dockNo,
      reason: reason,
      userId: this.docketService.loginUserList.BaseUserName,
      baseLocationCode: this.docketService.loginUserList.LocationCode
    };

    this.lrService.cancelDocket(payload).subscribe({
      next: (res: any) => {
        if (res.success === true) {
          this.sweetAlertService.success(` ${dockNo} has been cancelled successfully.`);
          this.fetchData();
        } else {
          this.sweetAlertService.error(res?.message || 'Failed to cancel LR');
        }
      },
      error: (err: any) => {
        this.sweetAlertService.error(err?.error?.message || 'Failed to cancel LR');
      }
    });
  }

  setPage(p: number) {
    if (this.config.page === p) return;
    this.config.page = p;
    this.fetchLRList();
  }

  onSearchChange() {
    this.config.page = 1;
    this.isLoading = true;
    this.fetchSubject.next();
  }


  onDataUpdate() {
    this.apiCache.clear();
    this.fetchData();
  }

  fetchData() {
    this.config.page = 1;
    this.fetchLRList();
  }

  onDateRangeSelected(event: { fromDate: Date, toDate: Date, rangeType: string }) {
    this.config.fromDateStr = event.fromDate;
    this.config.toDateStr = event.toDate;
    this.fetchData();
  }

  filterByStatus(status: string) {
    this.config.statusFilter = status;
    this.fetchData();
  }

  openAddLR() {
    const saved = localStorage.getItem("loginUserList");
    if (saved) {
      let user = JSON.parse(saved);
      user.Type = '';
      this.docketService.loginUserList = user;
      localStorage.setItem("loginUserList", JSON.stringify(user));
    }
    this.router.navigate(['/docket'], { queryParams: { fromLR: 'true' } });
  }

  openEdit(dockno: string) {
    const saved = localStorage.getItem("loginUserList");
    if (saved) {
      let user = JSON.parse(saved);
      user.Type = '2';
      user.DocketNo = dockno;
      user.IsFromBillGeneration = "true";
      this.docketService.loginUserList = user;
      localStorage.setItem("loginUserList", JSON.stringify(user));
    }
    this.router.navigate(['/docketFinancialEdit'], { queryParams: { fromLR: 'true' } });
  }

  openQuick(dockno: string) {
    const saved = localStorage.getItem("loginUserList");
    if (saved) {
      let user = JSON.parse(saved);
      user.Type = '1';
      user.DocketNo = dockno;
      user.IsFromBillGeneration = "true";
      this.docketService.loginUserList = user;
      localStorage.setItem("loginUserList", JSON.stringify(user));
    }
    this.router.navigate(['/docketFinancialEdit'], { queryParams: { fromLR: 'true' } });
  }

  onView(row: any) {
    this.LrViewComponent.showPopup(row);
  }

  openTrack(dockno: string) {
    const url = `${this.env.liveUrl}Tracking/LRLifecycleTracker?DocketNo=${dockno}&DockSf=.&src=angular`;
    const popup = window.open('', 'popupWindow',
      'width=900,height=600,top=100,left=200,resizable=yes,scrollbars=yes'
    );

    if (popup) {
      popup.location.href = url;
    }
  }

  onTrackMenuClick(item: any, dockno: string) {
    this.openTrackIndex = null;

    if (item.label === 'On Map') {
      this.openPopup(`${this.env.liveUrl}Tracking/VehicleTrackingShowOnMap?Vehno=&src=angular`);
      return;
    }
    if (item.label === 'Expected Delivery Date') {
      this.openPopup(`${this.env.liveUrl}ViewPrint/Expected_Delivery_Date_Tracking_ViewPrint?Dockno=${dockno} expe deliv date&src=angular`);
      return;
    }

    this.openPopup(`${this.env.liveUrl}ViewPrint/Tracking?Type=${item.type}&DocketNo=${dockno}&DockSf=.&src=angular`);
  }

  openPopup(url: string) {
    const popup = window.open('', 'popupWindow',
      'width=900,height=600,top=100,left=200,resizable=yes,scrollbars=yes'
    );
    if (popup) popup.location.href = url;
  }


  openPrint(dockno: string) {
    const url = `${this.env.liveUrl}Operation/MultiDocketViewPrint?dockno=${dockno}&PrintType=5&src=angular`;
    const popup = window.open('', 'popupWindow',
      'width=900,height=600,top=100,left=200,resizable=yes,scrollbars=yes'
    );

    if (popup) {
      popup.location.href = url;
    }
  }


  getEwaybillData(lr: any) {
    this.ewaybillInvoiceModal.openModal(lr);
  }


  openStickerPrintModal(lr: any) {
    this.selectedStickerLrItem = lr;
    this.StickerPrintComponent.openModal(lr);
  }

  openLrPrintModal(lr: any) {
    this.LrPrintComponent.openModal(lr);
  }

  private setActionMenuPosition(target: HTMLElement, row: any) {
    const rect = target.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const rightPx = Math.max(8, window.innerWidth - rect.right);
    this.actionMenuStyle = spaceBelow < 260
      ? { bottom: `${window.innerHeight - rect.top + 4}px`, right: `${rightPx}px` }
      : { top: `${rect.bottom + 4}px`, right: `${rightPx}px` };
    this.openActionRow = row;
  }

  toggleActionMenu(event: MouseEvent, row: any) {
    event.stopPropagation();
    this.cancelCloseActionMenu();
    if (this.openActionRow === row) {
      this.openActionRow = null;
      return;
    }
    this.setActionMenuPosition(event.currentTarget as HTMLElement, row);
  }

  openActionMenuOnHover(event: MouseEvent, row: any) {
    this.cancelCloseActionMenu();
    this.setActionMenuPosition(event.currentTarget as HTMLElement, row);
  }

  scheduleCloseActionMenu() {
    this.cancelCloseActionMenu();
    this.actionMenuCloseTimer = setTimeout(() => {
      this.openActionRow = null;
    }, 180);
  }

  cancelCloseActionMenu() {
    if (this.actionMenuCloseTimer) {
      clearTimeout(this.actionMenuCloseTimer);
      this.actionMenuCloseTimer = undefined;
    }
  }

  @HostListener('document:click')
  @HostListener('window:scroll')
  @HostListener('window:resize')
  closeActionMenu() {
    this.cancelCloseActionMenu();
    this.openActionRow = null;
  }

}
