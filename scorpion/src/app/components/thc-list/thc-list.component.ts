import { CommonModule } from '@angular/common';
import { Component, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { NgSelectModule } from '@ng-select/ng-select';
import { PaginationComponent } from 'app/shared/components/pagination/pagination.component';
import { DocketService } from 'app/shared/services/docket.service';
import { BsDatepickerModule } from 'ngx-bootstrap/datepicker';
import { debounceTime, Subscription } from 'rxjs';
import { ThcEditComponent } from '../thc-edit/thc-edit.component';
import { BsModalService } from 'ngx-bootstrap/modal';
import { PRSDRSApiService } from 'app/shared/services/prsdrs-api.service';
import { ExportService } from 'app/shared/services/export.service';
import { environment } from 'environments/environment';
import { SweetAlertService } from 'app/shared/services/sweet-alert.service';
import { ThcEmptyVehiclePopupComponent } from './thc-empty-vehicle-popup/thc-empty-vehicle-popup.component';
import { AddThcPopupComponent } from './add-thc-popup/add-thc-popup.component';
import { MfViewComponent } from './mf-view/mf-view.component';
import { HccViewComponent } from '../hcc-view/hcc-view.component';
import { DateRangePickerComponent } from 'app/shared/components/date-range-picker/date-range-picker.component';
import { MenuAccessService } from 'app/shared/services/menu-access.service';
import { HistoryCategory, OpsFinanceHistoryModalComponent } from 'app/shared/components/ops-finance-history-modal/ops-finance-history-modal.component';


@Component({
  selector: 'app-thc-list',
  standalone: true,
  imports: [NgSelectModule, CommonModule, ReactiveFormsModule, BsDatepickerModule, PaginationComponent, ThcEditComponent, ThcEmptyVehiclePopupComponent, AddThcPopupComponent, MfViewComponent, HccViewComponent, DateRangePickerComponent, OpsFinanceHistoryModalComponent],
  providers: [BsModalService],
  templateUrl: './thc-list.component.html',
  styleUrl: './thc-list.component.scss'
})
export class ThcListComponent {
  public isLoading: boolean = false;
  public summaryData: any;
  public THCFilterForm !: FormGroup;
  private listSubscription?: Subscription;
  public isdownload: boolean = false;
  public mfData: any;
  public env = environment;
  public requestCache = new Map<string, any>();
  @ViewChild('ThcEditComponent') ThcEditComponent!: ThcEditComponent;
  @ViewChild('HccViewComponent') HccViewComponent!: HccViewComponent;
  @ViewChild('ThcPopupComponent') ThcPopupComponent!: AddThcPopupComponent;
  @ViewChild('MfViewComponent') MfViewComponent!: MfViewComponent;
  @ViewChild('ThcEmptyVehiclePopupComponent') ThcEmptyVehiclePopupComponent!: ThcEmptyVehiclePopupComponent;
  @ViewChild('OpsFinanceHistoryModal') opsFinanceHistoryModal!: OpsFinanceHistoryModalComponent;

  public selectedMfs: any[] = [];
  public modeData = [
    { value: 'All', label: 'All Status', color: 'all', bg: 'var(--muted)', count: 0 },
    { value: 'S', label: 'Road Cargo' },
    { value: 'A', label: 'Air' }
  ]


  public pagination = {
    page: 1,
    pageSize: 10,
    totalRecords: 0,
    totalPages: 0,
  };
  statusList = [
    { value: 'All', label: 'All Status', color: 'all', bg: 'var(--muted)', count: 0 },
    { value: 'MFPENDING', label: 'MFPENDING', color: 'MFPENDING', bg: 'var(--info)', count: 0 },
    { value: 'Departed', label: 'Departed', color: 'departed', bg: 'var(--teal)', count: 0 },
    { value: 'Completed Journey', label: 'Completed Journey', color: 'completed-journey', bg: 'var(--orange)', count: 0 },
    { value: 'Cancelled', label: 'Cancelled', color: 'cancelled', bg: 'var(--red)', count: 0 },
    { value: 'Billed', label: 'Billed', color: 'billed', bg: 'var(--accent-hover)', count: 0 },
  ];
  public thcData: any;

  constructor(private fb: FormBuilder, private docketService: DocketService, private router: Router,
    public PRSDRSApiService: PRSDRSApiService, private exportService: ExportService, private sweetAlertService: SweetAlertService,public menuAccessService: MenuAccessService) { }


  ngOnInit() {
    const saved = localStorage.getItem("loginUserList");
    if (saved) {
      this.docketService.loginUserList = JSON.parse(saved);
      this.docketService.Location = this.docketService.loginUserList.LocationCode;
      // this.docketService.loginUserList.LocationCode = 'PIM'
      this.docketService.BaseUserCode = this.docketService.loginUserList.UserId;
      this.docketService.baseUsername = this.docketService.loginUserList.BaseUserName;
    }
    this.buildFilterForm();
    this.fetchData()

     this.menuAccessService.loadMenuPermissions('THC1');
  }


  buildFilterForm() {
    this.THCFilterForm = this.fb.group({
      fromDate: [new Date()],
      toDate: [new Date()],
      statusFilter: ['All'],
      mode: ['All'],
      searchText: ['']
    });

    this.THCFilterForm.valueChanges.pipe(
      debounceTime(300)
    ).subscribe(() => {
      this.fetchData()
    });
  }

  fetchData() {
    this.pagination.page = 1;
    // this.selectedMfs = []; // REMOVED: Do not reset selection on search/fetch
    this.getTHCDetail();
  }

  onDateRangeSelected(event: { fromDate: Date, toDate: Date, rangeType: string }) {
    this.THCFilterForm.patchValue({
      fromDate: event.fromDate,
      toDate: event.toDate
    });
  }

  getStatusClass(status: string): string {
    switch (status) {
      case 'Billed':
        return 's-billed';   // yellow

      case 'Completed Journey':
        return 's-hcc'; // green/teal

      case 'Departed':
        return 's-gen'; // blue/orange

      case 'Cancelled':
        return 's-canc'; // red

      default:
        return '';
    }
  }

    THCPDCBillView(bill_Url: string) {
    if (!bill_Url) {
      return;
    }
    const url = `${this.env.liveUrl}${bill_Url}`;
    const popup = window.open('', 'popupWindow',
      'width=900,height=600,top=100,left=200,resizable=yes,scrollbars=yes'
    );

    if (popup) {
      popup.location.href = url;
    }
  }

  openTHC() {
    const saved = localStorage.getItem("loginUserList");
    if (saved) {
      let user = JSON.parse(saved);
      user.Type = '1';
      this.docketService.loginUserList = user;
      localStorage.setItem("loginUserList", JSON.stringify(user));
    }
    this.router.navigate(['Operation/ChallanList'], { queryParams: { fromPRS: 'true' } });
  }

  openEditPopup(data: any) {
    this.ThcEditComponent.showPopup(data);
  }

  formatDate(date: any): string {
    const d = new Date(date);
    const year = d.getFullYear();
    const month = ('0' + (d.getMonth() + 1)).slice(-2);
    const day = ('0' + d.getDate()).slice(-2);
    return `${year}-${month}-${day}T00:00:00.000Z`;
  }

  getTHCDetail() {
    if (this.listSubscription) {
      this.listSubscription.unsubscribe();
    }
    const payload = {
      locCode: this.docketService.loginUserList.LocationCode || null,
      fromDate: this.formatDate(this.THCFilterForm.value.fromDate),
      toDate: this.formatDate(this.THCFilterForm.value.toDate),
      searchText: this.THCFilterForm.value.searchText,
      statusFilter: this.THCFilterForm.value.statusFilter,
      mode: this.THCFilterForm.value.mode,
      pageNumber: this.pagination.page,
      pageSize: this.pagination.pageSize,
      isDownload: false
    }
    this.isLoading = true;
    this.listSubscription = this.PRSDRSApiService.getTHCList(payload).subscribe({
      next: (response: any) => {
        if (response) {
          this.thcData = response.data;
          this.mfData = response.mfData;
          this.pagination.totalRecords = response.pagination.totalRecords;
          this.pagination.totalPages = response.pagination.totalPages;
          this.summaryData = response.summary;
          this.isLoading = false;
        }
      }, error: (err) => {
        console.error(err);
        this.isLoading = false;
      }
    })
  }
  refreshFilter() {
    this.buildFilterForm();
    this.fetchData()
  }

  get isHQTR(): boolean {
    return this.docketService.loginUserList?.LocationCode === 'HQTR';
  }

  isHccValid(hcc: any): boolean {
    if (!hcc) return false;
    if (hcc === 'NO HCC' || hcc === 'NOHCC' || hcc === '0' || hcc === 0) return false;
    if (!isNaN(hcc) && Number(hcc) <= 0) return false;
    return true;
  }

  getMfTypeClass(lsType: string): string {
    if (!lsType) return 'type-default';
    // Generate a CSS class name dynamically based on the text (e.g. "LTL AIR" -> "type-ltl-air")
    return `type-${lsType.toString().toLowerCase().trim().replace(/[^a-z0-9]/g, '-')}`;
  }

  getBaseService(lsType: string): string {
    if (!lsType) return '';
    // Dynamically guess the base service by splitting on hyphens or spaces
    const parts = lsType.toString().split(/[- ]+/);
    if (parts.length >= 3) {
      return `${parts[0]}-${parts[1]}`; // e.g. LTL-FTL-COLD -> LTL-FTL
    } else if (parts.length === 2) {
      return parts[0]; // e.g. LTL-AIR -> LTL
    }
    return lsType; // e.g. LTL -> LTL
  }

  downloadExcel() {
    this.isdownload = true;
    const payload = {
      locCode: this.docketService.loginUserList.LocationCode,
      fromDate: this.formatDate(this.THCFilterForm.value.fromDate),
      toDate: this.formatDate(this.THCFilterForm.value.toDate),
      searchText: this.THCFilterForm.value.searchText,
      statusFilter: this.THCFilterForm.value.statusFilter,
      pageNumber: this.pagination.page,
      pageSize: this.pagination.pageSize,
      isDownload: true
    }
    this.listSubscription = this.PRSDRSApiService.getTHCList(payload).subscribe({
      next: (response: any) => {
        this.isdownload = false;
        if (response) {
          if (this.isThcListing && response.data && response.data.length > 0) {
            this.exportService.exportToExcel(response.data, `THC_Export`);
          } else if (!this.isThcListing && response.mfData && response.mfData.length > 0) {
            this.exportService.exportToExcel(response.mfData, `MF_Export`);
          } else {
            this.sweetAlertService.info('No data available to download.');
          }
        }
      },
      error: (err: any) => {
        this.isdownload = false;
        console.error('Error downloading Excel', err);
      }
    });
  }

  filterByStatus(status: string) {
    this.THCFilterForm.patchValue({ statusFilter: status }, { emitEvent: false });
    this.fetchData();
  }

  openMFView(MFNO: string) {
    const url = `${this.env.liveUrl}ViewPrint/ViewMF?MFNO=${MFNO}&src=angular`;
    const popup = window.open('', 'popupWindow',
      'width=900,height=600,top=100,left=200,resizable=yes,scrollbars=yes'
    );
    if (popup) {
      popup.location.href = url;
    }
  }

  onView(data: any) {
    const url = `${this.env.liveUrl}ViewPrint/ViewChallan?DocumentNo=${data?.thcNo}&src=angular`;
    const popup = window.open('', 'popupWindow',
      'width=900,height=600,top=100,left=200,resizable=yes,scrollbars=yes'
    );
    if (popup) {
      popup.location.href = url;
    }
  }

  openHCCModal(hccNo: string) {
    const url = `${this.env.liveUrl}Tracking/TripAllView?LsNO=${hccNo}&VPType=LoadingUnloading&src=angular`;
    const popup = window.open('', 'popupWindow',
      'width=900,height=600,top=100,left=200,resizable=yes,scrollbars=yes'
    );
    if (popup) {
      popup.location.href = url;
    }
  }

  openThcView(thcNo: string) {
    const url = `${this.env.liveUrl}ViewPrint/ViewChallan?DocumentNo=${thcNo}&src=angular`;
    const popup = window.open('', 'popupWindow',
      'width=900,height=600,top=100,left=200,resizable=yes,scrollbars=yes'
    );
    if (popup) {
      popup.location.href = url;
    }
  }

  onCancel(thcNo: string) {
    this.sweetAlertService.cancel(`Are You Sure You Want to Cancel ${thcNo}?`, () => {
      this.onCancelTHC(thcNo);
    });
  }

  onCancelTHC(thcNo: any) {
    this.isLoading = true;
    this.sweetAlertService.showLoading('Cancelling...', `Please wait while THC ${thcNo} is being cancelled...`);
    const payload = {
      thcno: thcNo,
      userName: this.docketService.baseUsername
    };
    this.PRSDRSApiService.CancelTHC(payload).subscribe({
      next: (response: any) => {
        if (response) {
          this.sweetAlertService.success(`THC ${thcNo} has been cancelled successfully.`);
          this.fetchData();
        } else {
          this.isLoading = false;
          this.sweetAlertService.error('Failed to cancel THC.');
        }
      },
      error: (err: any) => {
        console.error('Error cancelling THC', err);
        this.isLoading = false;
        const errorMsg = err?.error?.message || err?.message || 'Error occurred while cancelling THC.';
        this.sweetAlertService.error(errorMsg);
      }
    });
  }

  setPage(p: number) {
    if (this.pagination.page === p) return;
    this.pagination.page = p;
    this.getTHCDetail();
  }

  openEmptyVehicle() {
    this.ThcEmptyVehiclePopupComponent.showPopup();
  }

  openTHCPopup(type: string) {
    if (this.selectedMfs && this.selectedMfs.length > 1) {
      const isAirMode = this.selectedMfs[0].routE_MODE?.toUpperCase() === 'AIR';
      if (isAirMode) {
        const firstDest = this.selectedMfs[0].toBH_CODE;
        const hasDifferentDest = this.selectedMfs.some(mf => mf.toBH_CODE !== firstDest);
        if (hasDifferentDest) {
          const msg = `In Air Route multi hopping not allowed. All selected AIR MFs must have the same Next Stop destination.`;
          this.sweetAlertService.info(msg);
          return;
        }
      }
    }
    this.ThcPopupComponent.showPopup(type, this.selectedMfs);
  }

  toggleMfSelection(data: any, event: any) {
    const isChecked = event.target.checked;
    if (isChecked) {
      if (this.selectedMfs.length > 0) {
        const firstMode = this.selectedMfs[0].routE_MODE;
        const firstLsType = this.selectedMfs[0].lsType;

        if (firstLsType !== data.lsType) {
          const typeDisplay = firstLsType ? firstLsType.toUpperCase() : 'UNKNOWN';
          const msg = `MF Type mismatch!! You have already selected ${typeDisplay} type MF(s). Please select MFs of the same MF Type only.`;
          this.sweetAlertService.info(msg);
          if (event && event.target) {
            event.target.checked = false;
          }
          return;
        }

        if (firstMode !== data.routE_MODE) {
          const modeDisplay = firstMode ? firstMode.toUpperCase() : 'UNKNOWN';
          const msg = `Transport Mode mismatch!! You have already selected ${modeDisplay} mode MF(s). Please select MFs of the same Transport Mode only.`;
          this.sweetAlertService.info(msg);
          if (event && event.target) {
            event.target.checked = false;
          }
          return;
        }
      }
      this.selectedMfs.push(data);
    } else {
      this.selectedMfs = this.selectedMfs.filter(mf => mf.tcno !== data.tcno);
    }
  }

  clearSelection() {
    this.selectedMfs = [];
  }

  isMfSelected(data: any): boolean {
    return this.selectedMfs.some(mf => mf.tcno === data.tcno);
  }

  isCheckboxDisabled(data: any): boolean {
    if (this.selectedMfs.length > 0) {
      const firstLsType = this.selectedMfs[0].lsType;
      const firstMode = this.selectedMfs[0].routE_MODE;
      if (firstLsType !== data.lsType || firstMode !== data.routE_MODE) {
        return true;
      }
    }
    return false;
  }

  get isThcListing(): boolean {
    return (this.THCFilterForm.get('statusFilter')?.value !== 'MFPENDING');
  }

  openMFPopup(thcNo: string) {
    this.MfViewComponent.showPopup(thcNo);
  }

  openHccPopup(data: any, chargeType: string) {
    this.HccViewComponent.showPopup(data, chargeType, 'M', 'T');
  }

  openHistoryModal(data: any, historyType: HistoryCategory) {
    this.opsFinanceHistoryModal.showPopup('THC', historyType, data?.thcNo || '');
  }

  refreshData() {
    this.requestCache.clear();
    this.fetchData();
  }
}
