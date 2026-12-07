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
import { environment } from 'environments/environment';
import { DepsDetailsComponent } from '../drs-generation-list/deps-details/deps-details.component';
import { UpdateGodownDeliveryComponent } from './update-godown-delivery/update-godown-delivery.component';
import { UpdateGodownBookingComponent } from './update-godown-booking/update-godown-booking.component';
import { GodownDeliveryViewComponent } from './godown-delivery-view/godown-delivery-view.component';

@Component({
  selector: 'app-godown-delivery-list',
  standalone: true,
  imports: [CommonModule,NgSelectModule, BsDatepickerModule, FormsModule,PaginationComponent, LrViewComponent,HCCDetailsComponent,
    DateRangePickerComponent,DepsDetailsComponent,UpdateGodownDeliveryComponent, UpdateGodownBookingComponent,GodownDeliveryViewComponent
  ],
  templateUrl: './godown-delivery-list.component.html',
  styleUrl: './godown-delivery-list.component.scss',
  providers: [BsModalService]
})
export class GodownDeliveryListComponent {
  @ViewChild('LrViewComponent') lrViewComponent!: LrViewComponent;
  @ViewChild('HCCDetailsComponent') HCCDetailsComponent!: HCCDetailsComponent;
  @ViewChild('DepsDetailsComponent') depsDetailsComponent!: DepsDetailsComponent;
  @ViewChild('UpdateGodownDeliveryComponent') updateGodownDeliveryComponent!: UpdateGodownDeliveryComponent;
  @ViewChild('UpdateGodownBookingComponent') updateGodownBookingComponent!: UpdateGodownBookingComponent;
  @ViewChild('GodownDeliveryViewComponent') godownDeliveryViewComponent!: GodownDeliveryViewComponent;
  
  public env = environment;
  public isLoading: boolean = false;
  public isCSVLoading: boolean = false;
  public listSubscription?: Subscription;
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

  public config = {
    fromDateStr: new Date(new Date().setDate(new Date().getDate() - 30)),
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
    public dynamicDataService: DynamicDataService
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
      this.fetchLRList();
    });
    this.fetchData();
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
    this.fetchSubject.next();
  }

  private handleApiResponse(response: any) {
    if (response.Table1) {
      // 1. Bind Table1 (Summary Data)
      if (response.Table1  && response.Table1.length > 0) {
        this.summaryData = response.Table1[0];
      } else {
       this.summaryData={}
      }

      // 2. Bind Table2 (LR Grid Data)
      if (response.Table2 && response.Table1.length > 0) {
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
    this.fetchData();
  }

  setPage(page: number) {
    this.config.page = page;
    this.fetchLRList();
  }

  // =========================================================================
  // 1. Action eligibility logic for an individual docket
  // =========================================================================
  getActions(item: any) {
    if (!item) return { canUpdate: false, canGBHCC: false, canGDHCC: false, canUpdateGB: false };

    if (this.isNumberListTab) {
      const canHcc = !!item.DocNo && item.IsHCCPending === true;
      return {
        canUpdateGB: false,
        canUpdate: false,
        canGBHCC: this.isGBTab && canHcc,
        canGDHCC: this.isGDTab && canHcc
      };
    }

    // Check existence of document numbers
    const hasGB = !!(item.GBNo && item.GBNo !== '—' && item.GBNo !== '-' && item.GBNo !== 'Not Generated' && item.GBNo !== 'N/A');
    const hasGD = !!(item.GDNo && item.GDNo !== '—' && item.GDNo !== '-');
    const hasGBHCC = !!(item.GBHCCNo && item.GBHCCNo !== '—' && item.GBHCCNo !== '-');
    const hasGDHCC = !!(item.GDHCCNo && item.GDHCCNo !== '—' && item.GDHCCNo !== '-');

    // 1. Status must be Pending ('P')
    const statusCode = (item.StatusCode || '').toString().trim().toUpperCase();
    const isPending = statusCode === 'P';

    // 2. ReassignedLocation and Login Location must match
    const loginLoc = (this.docketService.loginUserList?.LocationCode || this.docketService.Location || '').toString().trim().toUpperCase();
    const reassignedLoc = (item.ReassignedLocation || '').toString().trim().toUpperCase();
    const isLocationMatch = !loginLoc || (reassignedLoc === loginLoc);
    const isallowDrs= (item.IsAllowDelivery===true)

    // 3. PkpDelTypeCode must NOT be "2" (and PkpDelType is not Godown-Door)
    const pkpCode = (item.PkpDelTypeCode !== undefined ? item.PkpDelTypeCode : '').toString().trim();
    const isNotCode2 = pkpCode !== '2' && item.PkpDelType !== 'Godown-Door';

    // Godown Booking eligibility: Godown-Door or Godown to Godown without GB No.
    const isGBType = item.PkpDelType === 'Godown-Door' || item.PkpDelType === 'Godown to Godown' || pkpCode === '1' || pkpCode === '2';
    const orgCode = (item.OrgCode || item.orgncd || '').toString().trim().toUpperCase();
    const isOrgMatch = !loginLoc || (orgCode === loginLoc) || (item.IsOriginBranch === true);

    // Destination matching for GD HCC: DestCode / ReassignedLocation == Login Location
    const destCode = (item.DestCode || item.destcd || '').toString().trim().toUpperCase();
    const isDestMatch = !loginLoc || (destCode === loginLoc) || (reassignedLoc === loginLoc) || (item.IsDeliveryBranch === true);

    return {
      // Update Godown Booking: Godown-Door / Godown to Godown without GB No.
      canUpdateGB: isGBType && !hasGB && isOrgMatch,

      // Update Godown Delivery: No GD No, Status is 'P', ReassignedLocation == Login Location, PkpDelTypeCode != '2'
      canUpdate: !hasGD && isPending && isLocationMatch && isNotCode2 && isallowDrs,

      // Rule: GB HCC (GB No exists and GB HCC No is not yet generated)
      canGBHCC: hasGB && !hasGBHCC && (this.isGBTab || isOrgMatch),

      // Rule: GD HCC (GD No exists and GD HCC No is not yet generated)
      canGDHCC: hasGD && !hasGDHCC && (this.isGDTab || isDestMatch)
    };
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
  // 2. Action buttons enable/disable logic based on selected dockets
  // =========================================================================
  get isUpdateGBEnabled(): boolean {
    if (this.isNumberListTab || this.isDeliveredTab || this.isPendingGDTab) return false;
    const selected = this.getSelectedItems();
    return selected.length > 0 && selected.every(item => this.getActions(item).canUpdateGB);
  }

  get isUpdateGDEnabled(): boolean {
    if (this.isNumberListTab || this.isDeliveredTab || this.isPendingGBTab) return false;
    const selected = this.getSelectedItems();
    return selected.length > 0 && selected.every(item => this.getActions(item).canUpdate);
  }

  get isGBHCCEnabled(): boolean {
    if (!this.isGBTab) return false;
    const selected = this.getSelectedItems();
    return selected.length > 0 && selected.every(item => this.getActions(item).canGBHCC);
  }

  get isGDHCCEnabled(): boolean {
    if (!this.isGDTab) return false;
    const selected = this.getSelectedItems();
    return selected.length > 0 && selected.every(item => this.getActions(item).canGDHCC);
  }

  // =========================================================================
  // 3. Row checkbox disabled logic
  // =========================================================================
  isCheckboxDisabled(item: any): boolean {
    if (this.isDeliveredTab) return true;
    const actions = this.getActions(item);

    if (this.isGBTab) {
      return !actions.canGBHCC;
    }
    if (this.isGDTab) {
      return !actions.canGDHCC;
    }
    if (this.isPendingGBTab) {
      return !actions.canUpdateGB;
    }
    if (this.isPendingGDTab) {
      return !actions.canUpdate;
    }

    // Total LR tab (A): Update GB & Update GD actions exist here
    if (!actions.canUpdate && !actions.canUpdateGB) {
      return true;
    }

    const selected = this.getSelectedItems();
    if (selected.length === 0 || item.isSelected) {
      return false;
    }

    const matchGBUpd = this.isUpdateGBEnabled && actions.canUpdateGB;
    const matchUpdate = this.isUpdateGDEnabled && actions.canUpdate;

    return !(matchGBUpd || matchUpdate);
  }

  // =========================================================================
  // 4. Checkbox Selection Helpers (Persisted across pagination)
  // =========================================================================
  private getItemSelectionKey(item: any): string {
    return (this.isNumberListTab ? (item?.DocNo || item?.GBNo || item?.GDNo) : item?.LRNumber || '').toString().trim();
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

  get availableActionsList(): string[] {
    const acts: string[] = [];
    if (this.isUpdateGBEnabled) acts.push('Update Godown Booking');
    if (this.isGBHCCEnabled) acts.push('GB HCC');
    if (this.isUpdateGDEnabled) acts.push('Update Godown Delivery');
    if (this.isGDHCCEnabled) acts.push('GD HCC');
    return acts;
  }

  get availableActionsText(): string {
    return this.availableActionsList.join(', ');
  }

  get isHeaderCheckboxDisabled(): boolean {
    return !this.godownDeliveryList || this.godownDeliveryList.length === 0 || !this.godownDeliveryList.some(item => !this.isCheckboxDisabled(item));
  }

  // Update Godown Booking Action
  openUpdateGodownBooking() {
    const selected = this.getSelectedItems();
    if (selected.length === 0) {
      if (this.godownDeliveryList.length > 0) {
        const eligible = this.godownDeliveryList.filter(item => this.getActions(item).canUpdateGB);
        if (eligible.length > 0 && this.updateGodownBookingComponent) {
          this.updateGodownBookingComponent.showPopup([eligible[0]]);
          return;
        }
      }
      alert('Please select at least one docket eligible for Godown Booking.');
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
      if (this.godownDeliveryList.length > 0) {
        if (this.updateGodownDeliveryComponent) {
          this.updateGodownDeliveryComponent.showPopup([this.godownDeliveryList[0]]);
        }
      } else {
        alert('Please select at least one docket.');
        return;
      }
    } else {
      if (this.updateGodownDeliveryComponent) {
        this.updateGodownDeliveryComponent.showPopup(selected);
      }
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

  private mapSelectedToHccDockets(selected: any[], type: 'GB' | 'GD') {
    return selected.map(item => ({
      ...item,
      dockno: item.DocNo,
      dockdt: item.DocDate,
      LRDateText: item.DocDateText,
      lrdate: item.DocDateText,
      orgncd: item.LocationCode,
      destcd: item.LocationCode,
      pkgsno: item.Pkgs,
      actuwt: item.Wt,
      gbNo: type === 'GB' ? item.DocNo : '',
      gdNo: type === 'GD' ? item.DocNo : '',
      documentNo: item.DocNo
    }));
  }

  openSelectedGBHCC() {
    const selected = this.getSelectedItems();
    if (selected.length === 0) {
      alert('Please select at least one GB No.');
      return;
    }
    this.openHCCModal(this.mapSelectedToHccDockets(selected, 'GB'));
  }

  openSelectedGDHCC() {
    const selected = this.getSelectedItems();
    if (selected.length === 0) {
      alert('Please select at least one GD No.');
      return;
    }
    this.openGDHCCModal(this.mapSelectedToHccDockets(selected, 'GD'));
  }


  // View Modals
  onView(dockno: string) {
    if (dockno && this.lrViewComponent) {
      this.lrViewComponent.showPopup(dockno);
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
    if (!type === null) return 'badge-default';

    // If item object is passed directly
    if (typeof type === 'object') {
      const code = (type?.PkpDelTypeCode).toString().trim();
      if (code) return this.getPickupDeliveryTypeClass(code);
      const rawText = (type?.PkpDelType ).toString().trim();
      return this.getPickupDeliveryTypeClass(rawText);
    }

    const val = type.toString().trim();
    switch (val) {
      case '1':
        return 'badge-godown-godown';
      case '2':
        return 'badge-godown-door';
      case '3':
        return 'badge-door-godown';
      case '4':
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
    this.listSubscription = this.dynamicDataService.getDynamicData(payload).subscribe({
      next: (response: any) => {
        this.isCSVLoading = false;
        if (response.Table1 && response.Table1.length >0) {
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
