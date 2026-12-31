import { CommonModule } from '@angular/common';
import { Component, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgSelectModule } from '@ng-select/ng-select';
import { PaginationComponent } from 'app/shared/components/pagination/pagination.component';
import { DocketService } from 'app/shared/services/docket.service';
import { BsDatepickerModule } from 'ngx-bootstrap/datepicker';
import { LrViewComponent } from '../lr-list/lr-view/lr-view.component';
import { BsModalService } from 'ngx-bootstrap/modal';
import { HCCDetailsComponent } from '../prs-generation-list/hcc-details/hcc-details.component';
import { DateRangePickerComponent } from 'app/shared/components/date-range-picker/date-range-picker.component';
import { debounceTime, Subject, Subscription } from 'rxjs';
import { DynamicDataService } from 'app/shared/services/dynamic-data.service';
import { ExportService } from 'app/shared/services/export.service';
import { THCMasterService } from 'app/shared/services/thc-master.service';
import { environment } from 'environments/environment';
import { DepsDetailsComponent } from '../drs-generation-list/deps-details/deps-details.component';
import { UpdateGodownDeliveryComponent } from './update-godown-delivery/update-godown-delivery.component';
import { UpdateGodownBookingComponent } from './update-godown-booking/update-godown-booking.component';
import { GodownDeliveryViewComponent } from './godown-delivery-view/godown-delivery-view.component';
import { HccViewComponent } from '../hcc-view/hcc-view.component';

@Component({
  selector: 'app-godown-delivery-list',
  standalone: true,
  imports: [CommonModule,NgSelectModule, BsDatepickerModule, FormsModule,PaginationComponent, LrViewComponent,HCCDetailsComponent,
    DateRangePickerComponent,DepsDetailsComponent,UpdateGodownDeliveryComponent, UpdateGodownBookingComponent,GodownDeliveryViewComponent,
    HccViewComponent
  ],
  templateUrl: './godown-delivery-list.component.html',
  styleUrl: './godown-delivery-list.component.scss',
  providers: [BsModalService]
})
export class GodownDeliveryListComponent {
  @ViewChild('LrViewComponent') lrViewComponent!: LrViewComponent;
  @ViewChild('HCCDetailsComponent') HCCDetailsComponent!: HCCDetailsComponent;
  @ViewChild('HccViewComponent') HccViewComponent!: HccViewComponent;
  @ViewChild('DepsDetailsComponent') depsDetailsComponent!: DepsDetailsComponent;
  @ViewChild('UpdateGodownDeliveryComponent') updateGodownDeliveryComponent!: UpdateGodownDeliveryComponent;
  @ViewChild('UpdateGodownBookingComponent') updateGodownBookingComponent!: UpdateGodownBookingComponent;
  @ViewChild('GodownDeliveryViewComponent') godownDeliveryViewComponent!: GodownDeliveryViewComponent;
  
  public env = environment;
  public isLoading: boolean = true;
  public isCSVLoading: boolean = false;
  public listSubscription?: Subscription;
  private exportSubscription?: Subscription;
  private fetchSubject = new Subject<void>();

  public isAllSelected: boolean = false;
  private selectedItemsMap = new Map<string, any>();

  public summaryData: any = {
    TotalLR: 0,
    PendingForGodownBooking: 0,
    PendingForDelivery: 0,
    Delivered: 0,
    GodownBooking: 0,
    PendingGBHCC: 0,
    GodownDelivery: 0,
    PendingGDHCC: 0
  };

  public godownDeliveryList: any[] = [];

  public minDate?: Date;

  public config = {
    fromDateStr: new Date(),
    toDateStr: new Date(),
    statusFilter: 'A',
    page: 1,
    pageSize: 10,
    totalRecords: 0,
    totalPages: 1,
    searchText: ''
  };

  constructor(
    public docketService: DocketService,
    private exportService: ExportService,
    public dynamicDataService: DynamicDataService,
    private thcMasterService: THCMasterService
  ) { }

  ngOnInit() {
    const saved = localStorage.getItem("loginUserList");
    if (saved) {
      this.docketService.loginUserList = JSON.parse(saved);
      this.docketService.Location = this.docketService.loginUserList.LocationCode;
      this.docketService.BaseUserCode = this.docketService.loginUserList.UserId;
      this.docketService.baseUsername = this.docketService.loginUserList.BaseUserName;
    }
    this.loadGodownMinDate();
    this.fetchSubject.pipe(debounceTime(300)).subscribe(() => {
      this.fetchLRList();
    });
    this.fetchLRList();
  }

  ngOnDestroy() {
    this.listSubscription?.unsubscribe();
    this.exportSubscription?.unsubscribe();
    this.fetchSubject.complete();
  }

  private loadGodownMinDate() {
    this.thcMasterService.getGeneralMasterDetail('GDDTPICK').subscribe({
      next: (response: any) => {
        if (response?.success && Array.isArray(response?.data) && response.data.length > 0) {
          const activeRecord = response.data.find((x: any) => x.statusCode === 'Y');
          if (activeRecord?.codeId) {
            const parsedDate = this.parseMinDate(activeRecord.codeId);
            if (parsedDate) {
              this.minDate = parsedDate;
            }
          }
        }
      },
      error: (err: any) => {
        console.error('Error fetching GDDTPICK minDate master', err);
      }
    });
  }

  private parseMinDate(raw: any): Date | undefined {
    const value = (raw || '').toString().trim();
    if (/^\d{8}$/.test(value)) {
      const year = Number(value.slice(0, 4));
      const month = Number(value.slice(4, 6)) - 1;
      const day = Number(value.slice(6, 8));
      const dt = new Date(year, month, day);
      if (!isNaN(dt.getTime())) {
        return dt;
      }
    }
    const fallback = new Date(value);
    return !isNaN(fallback.getTime()) ? fallback : undefined;
  }

  fetchLRList() {
    if (this.listSubscription) {
      this.listSubscription.unsubscribe();
    }

    const payload = {
      "FilterJson": {
        "ReportId": "396",
        "FromDate": this.formatDateToISO(this.config.fromDateStr),
        "ToDate": this.formatDateToISO(this.config.toDateStr),
        "BRCD": this.docketService.loginUserList?.LocationCode || null,
        "Status": this.config.statusFilter || 'A',
        "PageNo": this.config.page,
        "PageSize": this.config.pageSize,
        "IsDownload": false,
        "DockNo": this.config.searchText || ''
      }
    };

    this.isLoading = true;
    this.listSubscription = this.dynamicDataService.getDynamicData(payload).subscribe({
      next: (response: any) => {
        this.isLoading = false;
        this.handleApiResponse(response);
      },
      error: (err: any) => {
        this.isLoading = false;
        console.error('Error fetching Godown Delivery List', err);
        this.godownDeliveryList = [];
        this.config.totalRecords = 0;
        this.config.totalPages = 1;
      }
    });
  }

  fetchData() {
    this.config.page = 1;
    this.fetchLRList();
  }

  private handleApiResponse(response: any) {
    if (response?.Table1) {
      // 1. Bind Table1 (Summary Data)
      if (response.Table1.length > 0) {
        this.summaryData = response.Table1[0];
      } else {
        this.summaryData = {
          TotalLR: 0,
          PendingForGodownBooking: 0,
          PendingForDelivery: 0,
          Delivered: 0,
          GodownBooking: 0,
          PendingGBHCC: 0,
          GodownDelivery: 0,
          PendingGDHCC: 0
        };
      }

      // 2. Bind Table2 (LR Grid Data)
      if (response.Table2 && response.Table2.length > 0) {
        this.godownDeliveryList = response.Table2.map((item: any) => {
          const key = this.getItemSelectionKey(item);
          const isSelected = !!(key && this.selectedItemsMap.has(key));
          if (isSelected) {
            this.selectedItemsMap.set(key, { ...item, isSelected: true });
          }
          return {
            ...item,
            isSelected
          };
        });

        if (this.godownDeliveryList.length > 0 && this.godownDeliveryList[0].TotalRecords !== undefined) {
          this.config.totalRecords = this.godownDeliveryList[0].TotalRecords;
        } else {
          this.config.totalRecords = this.godownDeliveryList.length;
        }
        this.config.totalPages = Math.ceil(this.config.totalRecords / this.config.pageSize) || 1;
      } else {
        this.godownDeliveryList = [];
        this.config.totalRecords = 0;
        this.config.totalPages = 1;
      }
    } else {
      this.godownDeliveryList = [];
      this.summaryData = {
        TotalLR: 0,
        PendingForGodownBooking: 0,
        PendingForDelivery: 0,
        Delivered: 0,
        GodownBooking: 0,
        PendingGBHCC: 0,
        GodownDelivery: 0,
        PendingGDHCC: 0
      };
      this.config.totalRecords = 0;
      this.config.totalPages = 1;
    }

    this.checkIfAllSelected();
  }

  formatDateToISO(dateVal: any): string | null {
    if (!dateVal) return null;
    const d = new Date(dateVal);
    const year = d.getFullYear();
    const month = ('0' + (d.getMonth() + 1)).slice(-2);
    const day = ('0' + d.getDate()).slice(-2);
    return `${year}-${month}-${day}T00:00:00.000Z`;
  }

  filterByStatus(status: string) {
    this.clearSelection();
    this.config.statusFilter = status;
    this.fetchData();
  }

  onDateRangeSelected(event: any) {
    if (event) {
      this.config.fromDateStr = event.fromDate;
      this.config.toDateStr = event.toDate;
      this.fetchData();
    }
  }

  onSearchChange() {
    this.config.page = 1;
    this.isLoading = true;
    this.fetchSubject.next();
  }

  setPage(page: number) {
    this.config.page = page;
    this.fetchLRList();
  }

  // =========================================================================
  // Tab Identifier Getters
  // =========================================================================
  get isTotalLRTab(): boolean {
    return !this.config.statusFilter || this.config.statusFilter === 'A';
  }

  get isPendingGBTab(): boolean {
    return this.config.statusFilter === 'B';
  }

  get isPendingGDTab(): boolean {
    return this.config.statusFilter === 'P';
  }

  get isCompactDocketTab(): boolean {
    return this.isPendingGBTab || this.isPendingGDTab;
  }

  get isGBTab(): boolean {
    return this.config.statusFilter === 'GB';
  }

  get isGDTab(): boolean {
    return this.config.statusFilter === 'GD';
  }

  get isNumberListTab(): boolean {
    return this.isGBTab || this.isGDTab;
  }

  get isDeliveredTab(): boolean {
    return this.config.statusFilter === 'D';
  }

  get activeTabTitle(): string {
    switch (this.config.statusFilter) {
      case 'B': return 'Pending for Godown Booking';
      case 'P': return 'Pending for Delivery';
      case 'D': return 'Delivered';
      case 'GB': return 'Godown Booking';
      case 'GD': return 'Godown Delivery';
      default: return 'Total LR';
    }
  }

  getNumberParties(item: any): { lines: string[]; extra: number } {
    const raw = (item?.BillingParty || '').toString().trim();
    if (!raw) return { lines: ['—'], extra: 0 };
    const parts = raw.split(/\s*[,|\n]\s*/).filter((p: string) => p.length > 0);
    if (parts.length <= 2) {
      return { lines: parts, extra: 0 };
    }
    return { lines: parts.slice(0, 2), extra: parts.length - 2 };
  }

  getPickupTypes(item: any): string[] {
    const raw = (item?.PkpDelType || '').toString().trim();
    if (!raw) return [];
    return raw.split(/\s*,\s*/).filter((p: string) => p.length > 0);
  }

  // =========================================================================
  // Button & Checkbox Conditions (Tab-by-Tab)
  // =========================================================================
  private hasGBNo(item: any): boolean {
    const gb = (item?.GBNo || '').toString().trim();
    return !!(gb && gb !== '—' && gb !== '-');
  }

  private isPendingGDEligible(item: any): boolean {
    const loginLoc = this.getLoginLocation();
    const reassignedLoc = (item?.ReassignedLocation || '').toString().trim().toUpperCase();
    const pkpCode = (item?.PkpDelTypeCode ?? '').toString().trim();
    return item?.IsAllowDelivery === true && !item?.GDNo && pkpCode !== '2' && !!loginLoc && reassignedLoc === loginLoc;
  }

  private getLoginLocation(): string {
    return (this.docketService.loginUserList?.LocationCode || this.docketService.Location || '').toString().trim().toUpperCase();
  }
  
  private isGBEligible(item: any): boolean {
    const loginLoc = this.getLoginLocation();
    const orgCode = (item?.OrgCode || '').toString().trim().toUpperCase();
    const pkpCode = (item?.PkpDelTypeCode ?? '').toString().trim();
    return !!loginLoc && orgCode === loginLoc && !this.hasGBNo(item) && (pkpCode === '1' || pkpCode === '2');
  }

  private getGBDisabledReason(item: any): string {
    if (this.hasGBNo(item)) return 'GB No. already generated';
    const pkpCode = (item?.PkpDelTypeCode ?? '').toString().trim();
    if (pkpCode !== '1' && pkpCode !== '2') return 'Not applicable for this Pickup / Delivery Type';
    return `Only origin branch (${item?.OrgCode || '—'}) can update Godown Booking`;
  }

  private getGDDisabledReason(item: any): string {
    if (item?.GDNo) return 'GD No. already generated';
    const pkpCode = (item?.PkpDelTypeCode ?? '').toString().trim();
    if (pkpCode === '2') return 'Not applicable for Godown-Door (door delivery via DRS)';
    const loginLoc = this.getLoginLocation();
    const reassignedLoc = (item?.ReassignedLocation || '').toString().trim().toUpperCase();
    if (!loginLoc || reassignedLoc !== loginLoc) {
      return `Only delivery branch (${item?.ReassignedLocation || '—'}) can update Godown Delivery`;
    }
    if (item?.IsAllowDelivery !== true) return 'Delivery not allowed for this docket';
    return '';
  }

  private isNumberHccEligible(item: any): boolean {
    const loginLoc = this.getLoginLocation();
    const itemLoc = (item?.LocationCode || '').toString().trim().toUpperCase();
    return !!item?.DocNo && Number(item?.PendingHCCCount || 0) > 0 && !!loginLoc && itemLoc === loginLoc;
  }

  get isUpdateGBEnabled(): boolean {
    if (this.isTotalLRTab || this.isPendingGBTab) {
      const selected = this.getSelectedItems();
      return selected.length > 0 && selected.every(item => this.isGBEligible(item));
    }
    return false;
  }

  get isUpdateGDEnabled(): boolean {
    if (this.isTotalLRTab || this.isPendingGDTab) {
      const selected = this.getSelectedItems();
      return selected.length > 0 && selected.every(item => this.isPendingGDEligible(item));
    }
    return false;
  }

  get isGBHCCEnabled(): boolean {
    if (!this.isGBTab) return false;
    const selected = this.getSelectedItems();
    return selected.length > 0 && selected.every(item => this.isNumberHccEligible(item));
  }

  get isGDHCCEnabled(): boolean {
    if (!this.isGDTab) return false;
    const selected = this.getSelectedItems();
    return selected.length > 0 && selected.every(item => this.isNumberHccEligible(item));
  }

  isCheckboxDisabled(item: any): boolean {
    if (this.isDeliveredTab) return true;
    if (this.isPendingGBTab) return !this.isGBEligible(item);
    if (this.isPendingGDTab) return !this.isPendingGDEligible(item);
    if (this.isTotalLRTab) {
      const canGB = this.isGBEligible(item);
      const canGD = this.isPendingGDEligible(item);
      return !canGB && !canGD;
    }
    if (this.isGBTab || this.isGDTab) {
      if (!this.isNumberHccEligible(item)) return true;
      return this.getSelectedItems().length > 0 && !item.isSelected;
    }
    return false;
  }

  getCheckboxTooltip(item: any): string {
    if (this.isDeliveredTab) return 'Already Delivered';
    if (this.isPendingGBTab && !this.isGBEligible(item)) {
      return this.getGBDisabledReason(item);
    }
    if (this.isPendingGDTab && !this.isPendingGDEligible(item)) {
      return this.getGDDisabledReason(item);
    }
    if (this.isTotalLRTab && !this.isGBEligible(item) && !this.isPendingGDEligible(item)) {
      return this.hasGBNo(item) ? this.getGDDisabledReason(item) : this.getGBDisabledReason(item);
    }
    if (this.isGBTab || this.isGDTab) {
      const label = this.isGBTab ? 'GB' : 'GD';
      if (!item?.DocNo) return `${label} No. not generated`;
      if (Number(item?.PendingHCCCount || 0) <= 0) return `${label} HCC already generated`;
      const loginLoc = this.getLoginLocation();
      const itemLoc = (item?.LocationCode || '').toString().trim().toUpperCase();
      if (!loginLoc || itemLoc !== loginLoc) {
        return `Only branch (${item?.LocationCode || '—'}) can update ${label} HCC`;
      }
      if (this.getSelectedItems().length > 0 && !item.isSelected) {
        return `Only 1 ${label} No. can be selected at a time`;
      }
    }
    return '';
  }

  get isHeaderCheckboxDisabled(): boolean {
    if (this.isDeliveredTab || this.isGBTab || this.isGDTab) return true;
    if (this.isTotalLRTab || this.isPendingGBTab || this.isPendingGDTab) {
      return !this.godownDeliveryList || this.godownDeliveryList.length === 0 || !this.godownDeliveryList.some(item => !this.isCheckboxDisabled(item));
    }
    return false;
  }

  // =========================================================================
  // Selection Map & Checkbox Handlers
  // =========================================================================
  private getItemSelectionKey(item: any): string {
    return ((this.isNumberListTab ? item?.DocNo : item?.LRNumber) || '').toString().trim();
  }

  onRowSelectionChange(item: any) {
    const key = this.getItemSelectionKey(item);
    if (key) {
      if (item.isSelected) {
        this.selectedItemsMap.set(key, { ...item, isSelected: true });
      } else {
        this.selectedItemsMap.delete(key);
      }
    }
    this.checkIfAllSelected();
  }

  toggleSelectAll() {
    if (this.isAllSelected) {
      this.godownDeliveryList.forEach(item => {
        item.isSelected = false;
        const key = this.getItemSelectionKey(item);
        if (key) this.selectedItemsMap.delete(key);
      });
      this.checkIfAllSelected();
      return;
    }
    const eligible = this.godownDeliveryList.filter(item => !this.isCheckboxDisabled(item));
    eligible.forEach(item => {
      item.isSelected = true;
      const key = this.getItemSelectionKey(item);
      if (key) this.selectedItemsMap.set(key, { ...item, isSelected: true });
    });
    this.checkIfAllSelected();
  }

  checkIfAllSelected() {
    const selectable = this.godownDeliveryList.filter(item => !this.isCheckboxDisabled(item) || item.isSelected);
    this.isAllSelected = selectable.length > 0 && selectable.every(item => item.isSelected);
  }

  clearSelection() {
    this.isAllSelected = false;
    this.selectedItemsMap.clear();
    this.godownDeliveryList.forEach(item => item.isSelected = false);
  }

  getSelectedItems(): any[] {
    return Array.from(this.selectedItemsMap.values());
  }

  get selectedItem(): any {
    const selected = this.getSelectedItems();
    return selected.length > 0 ? selected[0] : null;
  }

  get item(): any {
    return this.selectedItem || {};
  }

  get selectedCount(): number {
    return this.getSelectedItems().length;
  }

  // Update Godown Booking Action
  openUpdateGodownBooking() {
    const selected = this.getSelectedItems();
    if (selected.length === 0) {
      alert('Please select at least one docket.');
      return;
    }
    if (this.updateGodownBookingComponent) {
      this.updateGodownBookingComponent.showPopup(selected);
    }
  }

  onBookingUpdated(event: any) {
    console.log('Godown Booking updated:', event);
    this.clearSelection();
    this.fetchData();
  }

  // Update Godown Delivery Modal
  openUpdateGodownDelivery() {
    const selected = this.getSelectedItems();
    if (selected.length === 0) {
      alert('Please select at least one docket.');
      return;
    }
    if (this.updateGodownDeliveryComponent) {
      this.updateGodownDeliveryComponent.showPopup(selected);
    }
  }

  onDeliveryUpdated(updatedDockets: any) {
    console.log('Godown Delivery updated:', updatedDockets);
    this.clearSelection();
    this.fetchData();
  }

  onHccCompleted() {
    this.clearSelection();
    this.fetchData();
  }

  openDepsDetails(data: any) {
    if (this.depsDetailsComponent) {
      this.depsDetailsComponent.showPopup(data);
    }
  } 

  openSelectedGBHCC() {
    const selected = this.getSelectedItems();
    if (selected.length === 0) {
      alert('Please select one GB No.');
      return;
    }
    this.openHCCModal(selected[0]);
  }

  openSelectedGDHCC() {
    const selected = this.getSelectedItems();
    if (selected.length === 0) {
      alert('Please select one GD No.');
      return;
    }
    this.openGDHCCModal(selected[0]);
  }


  // View Modals
  onView(dockno: string) {
    if (dockno && this.lrViewComponent) {
      this.lrViewComponent.showPopup(dockno);
    }
  }

  isHccValid(hcc: any): boolean {
    if (!hcc) return false;
    if (hcc === 'NO HCC' || hcc === 'NOHCC' || hcc === '0' || hcc === 0) return false;
    if (!isNaN(hcc) && Number(hcc) <= 0) return false;
    return true;
  }

  openHccView(data: any, chargeType: string, docType: string) {
    if (this.HccViewComponent) {
      this.HccViewComponent.showPopup(data, chargeType, docType);
    }
  }

   onViewHCC(documentNo: any, hccNo: any) {
    const url = `${this.env.liveUrl}ViewPrint/ViewHCC?DocumentNo=${documentNo}&HCNo=${hccNo}&src=angular`;
    const popup = window.open('', 'popupWindow',
      'width=900,height=600,top=100,left=200,resizable=yes,scrollbars=yes'
    );

    if (popup) {
      popup.location.href = url;
    }
  }

  // onGBNo(item: any) {
  //   const gb = item.GBNo || item.gbNo;
  //   if (this.gbViewComponent && gb) {
  //     this.gbViewComponent.openModal(gb);
  //   }
  // }

  onGBGDNoView(item: any) {
    if (this.godownDeliveryViewComponent) {
      this.godownDeliveryViewComponent.openModal(item);
    }
  }

openHCCModal(lr: any) {
    if (this.HCCDetailsComponent) {
      this.HCCDetailsComponent.showPopup(lr, 'G', 'GB');
    }
  }

  openGDHCCModal(lr: any) {
    if (this.HCCDetailsComponent) {
      this.HCCDetailsComponent.showPopup(lr, 'G', 'GD');
    }
  }

  getPickupDeliveryTypeClass(type: any): string {
    if (type === null || type === undefined) return 'badge-default';

    // If item object is passed directly
    if (typeof type === 'object') {
      const code = (type?.PkpDelTypeCode ?? '').toString().trim();
      if (code) return this.getPickupDeliveryTypeClass(code);
      const rawText = (type?.PkpDelType ?? '').toString().trim();
      return this.getPickupDeliveryTypeClass(rawText);
    }

    const val = type.toString().trim().toLowerCase().replace(/\s+/g, ' ');
    switch (val) {
      case '1':
      case 'godown to godown':
      case 'godown-godown':
        return 'badge-godown-godown';
      case '2':
      case 'godown to door':
      case 'godown-door':
        return 'badge-godown-door';
      case '3':
      case 'door to godown':
      case 'door-godown':
        return 'badge-door-godown';
      case '4':
      case 'door to door':
      case 'door-door':
        return 'badge-door-door';
    }
    return 'badge-default';
  }

  getStatusClass(status: string): string {
    if (!status) return 'chip-pending';
    // if (s.includes('part')) return 'chip-part';
    if (status === 'P') return 'chip-pending';
    if (status === 'D') return 'chip-delivery';
    if ( status === 'T') return 'chip-transit';
    return 'chip-pending';
  }

  getHccStatusClass(status: string): string {
    if (!status) return 'hcc-status-pending';
    const s = status.toLowerCase();
    if (s.includes('pending')) return 'hcc-status-pending';
    if (s.includes('approved') || s.includes('approve') || s.includes('generated')) return 'hcc-status-approved';
    if (s.includes('reject')) return 'hcc-status-rejected';
    return 'hcc-status-pending';
  }

   onExcelDownload() {
    this.isCSVLoading = true;
    const payload = {
      "FilterJson": {
        "ReportId": "396",
        "FromDate": this.formatDateToISO(this.config.fromDateStr),
        "ToDate": this.formatDateToISO(this.config.toDateStr),
        "BRCD": this.docketService.loginUserList?.LocationCode || null,
        "Status": this.config.statusFilter || 'A',
        "PageNo": this.config.page,
        "PageSize": this.config.pageSize,
        "IsDownload": true,
        "DockNo": this.config.searchText || ''
      }
    };
    this.exportSubscription?.unsubscribe();
    this.exportSubscription = this.dynamicDataService.getDynamicData(payload).subscribe({
      next: (response: any) => {
        this.isCSVLoading = false;
        if (response?.Table1 && response.Table1.length > 0) {
          this.exportService.exportToCSV(response.Table1, `Godown_Delivery_List`);
        }
      },
      error: (err: any) => {
        this.isCSVLoading = false;
        console.error('Error downloading CSV', err);
      }
    });
  }
}
