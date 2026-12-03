import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgSelectModule } from '@ng-select/ng-select';
import { BsDatepickerModule } from 'ngx-bootstrap/datepicker';
import { PaginationComponent } from 'app/shared/components/pagination/pagination.component';
import { Subject, Subscription, debounceTime } from 'rxjs';
import { PFMapiService } from 'app/shared/services/pfmapi.service';
import { DocketService } from 'app/shared/services/docket.service';
import { ExportService } from 'app/shared/services/export.service';
import { PRSArrivalComponent } from './prsarrival/prsarrival.component';
import { SweetAlertService } from 'app/shared/services/sweet-alert.service';
import { PRSDRSApiService } from 'app/shared/services/prsdrs-api.service';

import { Router } from '@angular/router';
import { HCCDetailsComponent } from './hcc-details/hcc-details.component';
import { BsModalService } from 'ngx-bootstrap/modal';
import { environment } from 'environments/environment';
import { PRSDRSEditComponent } from './prsdrs-edit/prsdrs-edit.component';
import { HccViewComponent } from '../hcc-view/hcc-view.component';
import { MenuAccessService } from 'app/shared/services/menu-access.service';
import { DynamicDataService } from 'app/shared/services/dynamic-data.service';
import { DateRangePickerComponent } from 'app/shared/components/date-range-picker/date-range-picker.component';
import { HistoryCategory, OpsFinanceHistoryModalComponent } from 'app/shared/components/ops-finance-history-modal/ops-finance-history-modal.component';

@Component({
  selector: 'app-prs-generation-list',
  standalone: true,
  imports: [CommonModule, NgSelectModule, BsDatepickerModule, FormsModule, PaginationComponent, PRSArrivalComponent, HCCDetailsComponent, PRSDRSEditComponent, HccViewComponent, DateRangePickerComponent, OpsFinanceHistoryModalComponent],
  templateUrl: './prs-generation-list.component.html',
  styleUrl: './prs-generation-list.component.scss',
  providers: [PFMapiService, BsModalService]
})
export class PRSGenerationListComponent implements OnInit, OnDestroy {
  @ViewChild('PRSArrivalComponent') PRSArrivalComponent!: PRSArrivalComponent;
  @ViewChild('HCCDetailsComponent') HCCDetailsComponent!: HCCDetailsComponent;
  @ViewChild('HccViewComponent') HccViewComponent!: HccViewComponent;
  @ViewChild('OpsFinanceHistoryModal') opsFinanceHistoryModal!: OpsFinanceHistoryModalComponent;

  public env = environment;
  @ViewChild('PRSDRSEditComponent') PRSDRSEditComponent!: PRSDRSEditComponent;

  public listSubscription?: Subscription;
  private fetchSubject = new Subject<void>();
  public isLoading: boolean = false;
  public isCSVLoading: boolean = false;

  public summaryData: any = {
    total_PRS: 0,
    pending_for_Arrival: 0,
    prs_Billed: 0,
    cancelled: 0,
    total_PRS_Arrived: 0
  };

  public requestCache = new Map<string, any>();

  refreshData() {
    this.requestCache.clear();
    this.fetchData();
  }

  statusList = [
    { label: 'All Status', value: 'All' },
    { label: 'Pending for Arrival', value: 'Generated' },
    { label: 'Total PRS Arrived', value: 'Arrived' },
    { label: 'PRS Billed', value: 'Billed' },
    { label: 'Cancelled', value: 'Cancelled' },
  ];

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

  public prsData: any[] = [];

  constructor(
    public PFMapiService: PFMapiService,
    public docketService: DocketService,
    public exportService: ExportService,
    private sweetAlertService: SweetAlertService,
    private prsdrsApiService: PRSDRSApiService,
    private router: Router,
    public menuAccessService: MenuAccessService,
    public dynamicDataService:DynamicDataService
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
      this.fetchPRSList();
    });

    this.fetchData();
    this.menuAccessService.loadMenuPermissions('PR1');
  }

  public recordOptions = [
    { label: '5', value: 5 },
    { label: '10', value: 10 },
    { label: '15', value: 15 },
    { label: '20', value: 20 },
    { label: 'All', value: 100000 }
  ];

  onPageSizeChange() {
    this.config.page = 1;
    this.refreshData();
  }

  get isHQTR(): boolean {
    return this.docketService.loginUserList?.LocationCode === 'HQTR';
  }

  fetchData() {
    this.config.page = 1;
    this.fetchSubject.next();
  }

  onDateRangeSelected(event: { fromDate: Date, toDate: Date, rangeType: string }) {
    this.config.fromDateStr = event.fromDate;
    this.config.toDateStr = event.toDate;
    this.fetchData();
  }

  setPage(p: number) {
    if (this.config.page === p) return;
    this.config.page = p;
    this.fetchPRSList();
  }

  onSearchChange() {
    this.config.page = 1;
    this.fetchSubject.next();
  }

  formatDateToISO(dateVal: any): string | null {
    if (!dateVal) return null;
    const d = new Date(dateVal);
    const year = d.getFullYear();
    const month = ('0' + (d.getMonth() + 1)).slice(-2);
    const day = ('0' + d.getDate()).slice(-2);
    return `${year}-${month}-${day}T00:00:00.000Z`;
  }

  fetchPRSList() {
    if (this.listSubscription) { this.listSubscription.unsubscribe(); }
    this.isLoading = true;
    const payload = {
      fromDate: this.formatDateToISO(this.config.fromDateStr),
      toDate: this.formatDateToISO(this.config.toDateStr),
      locCode: this.docketService.loginUserList.LocationCode || null,
      statusFilter: this.config.statusFilter || 'All',
      pageNumber: this.config.page,
      pageSize: this.config.pageSize,
      isDownload: 0,
      searchText: this.config.searchText || null
    };

    this.listSubscription = this.PFMapiService.GetPrsList(payload).subscribe({
      next: (response: any) => {
        this.isLoading = false;
        this.handleResponse(response);
      },
      error: (err: any) => {
        this.isLoading = false;
        console.error('Error fetching PRS List', err);
        this.prsData = [];
      }
    });
  }

  handleResponse(response: any) {
    if (response && response.data) {
      this.prsData = response.data;
      if (response.pagination) {
        this.config.totalRecords = response.pagination.totalRecords || this.prsData.length;
        this.config.totalPages = response.pagination.totalPages || 1;
        this.config.page = response.pagination.currentPage || 1;
        this.config.pageSize = response.pagination.pageSize || 50;
      }
      if (response.summary) {
        this.summaryData = response.summary;
      }
    } else {
      this.prsData = [];
      this.config.totalRecords = 0;
      this.config.totalPages = 1;
    }
  }

  filterByStatus(status: string) {
    this.config.statusFilter = status;
    this.fetchData();
  }

  downloadCSV() {
    this.isCSVLoading = true;
    const payload = {
      "FilterJson": {
         ReportId: "670",
         fromDate:  this.formatDateToISO(this.config.fromDateStr),
         toDate:this.formatDateToISO(this.config.toDateStr),
         locCode: this.docketService.loginUserList.LocationCode || null,
         statusFilter: this.config.statusFilter || 'All',
         searchText: this.config.searchText || null
       }
    };

    this.listSubscription = this.dynamicDataService.getDynamicData(payload).subscribe({
      next: (response: any) => {
        this.isCSVLoading = false;
        if (response && response.Table1) {
          this.exportService.exportToCSV(response.Table1, `PRS_List`);
        }
      },
      error: (err: any) => {
        this.isCSVLoading = false;
        console.error('Error downloading CSV', err);
      }
    });
  }

  ngOnDestroy() {
    if (this.listSubscription) { this.listSubscription.unsubscribe(); }
    this.fetchSubject.complete();
  }

  getStatusClass(status: string): string {
    switch (status) {
      case 'Generated': return 's-gen';
      case 'Billed': return 's-billed';
      case 'HCC Generated': return 's-hcc';
      case 'Cancelled': return 's-canc';
      case 'Loading HCC': return 's-loading-hcc';
      case 'Unloading HCC': return 's-Unloading-hcc';
      case 'Arrived': return 's-arrived';
      default: return '';
    }
  }

  isHccValid(hcc: any): boolean {
    if (!hcc) return false;
    if (hcc === 'NO HCC' || hcc === 'NOHCC' || hcc === '0' || hcc === 0) return false;
    if (!isNaN(hcc) && Number(hcc) <= 0) return false;
    return true;
  }

  isHccOpen(hcc: any): boolean {
    if (hcc === null || hcc === undefined || hcc === '') return false;
    if (hcc === 'NO HCC' || hcc === 'NOHCC') return false;

    if (!isNaN(hcc)) {
      return Number(hcc) === 0;
    }

    return true;
  }

  openAddPRSDRS() {
    const saved = localStorage.getItem("loginUserList");
    if (saved) {
      let user = JSON.parse(saved);
      user.Type = '2';
      this.docketService.loginUserList = user;
      localStorage.setItem("loginUserList", JSON.stringify(user));
    }
    this.router.navigate(['Operation/ChallanList'], { queryParams: { fromPRS: 'true' } });
  }

  openPRSArrival(row: any) {
    this.PRSArrivalComponent.showPopup(row);
  }

  openHHCDetails(data: any) {
    this.HCCDetailsComponent.showPopup(data, 'P');
  }

  openHccView(data: any, chargeType: string) {
    this.HccViewComponent.showPopup(data, chargeType, 'P');
  }

  openPRSDRSEdit(data: any, flag: string) {
    this.PRSDRSEditComponent.showPopup(data, flag);
  }

  openHistoryModal(row: any, historyType: HistoryCategory) {
    this.opsFinanceHistoryModal.showPopup('PRS', historyType, row?.pdcno || '');
  }

  onCancel(prsNo: string) {
    this.sweetAlertService.cancel(`Are You Sure You Want to Cancel ${prsNo}?`, () => {
      this.onCancelDrs(prsNo);
    });
  }

  onCancelDrs(prsNo: string) {
    const payload = {
      baseUserName: this.docketService.loginUserList?.BaseUserName,
      filterType: "P",
      pdcno: prsNo
    }
    this.prsdrsApiService.onCancelDRS(payload).subscribe({
      next: (response: any) => {
        if (response) {
          this.sweetAlertService.success(`PRS ${prsNo} has been cancelled successfully.`);
          this.refreshData();
        }
      },
      error: (err) => {
        console.error(err);
      }
    });
  }

  openHCCModal(hccNo: string) {
    const url = `${this.env.liveUrl}ViewPrint/LoadingUnloadingViewPrint?LsNO=${hccNo}&src=angular`;
    const popup = window.open('', 'popupWindow',
      'width=900,height=600,top=100,left=200,resizable=yes,scrollbars=yes'
    );

    if (popup) {
      popup.location.href = url;
    }
  }

  openView(pdcNo: string) {
    const url = `${this.env.liveUrl}ViewPrint/ViewPRS?DocumentNo=${pdcNo}&src=angular`;
    const popup = window.open('', 'popupWindow',
      'width=900,height=600,top=100,left=200,resizable=yes,scrollbars=yes'
    );

    if (popup) {
      popup.location.href = url;
    }
  }
}
