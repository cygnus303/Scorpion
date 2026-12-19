import { DatePipe } from '@angular/common';
import { Component, ElementRef, ViewChild } from '@angular/core';
import { AbstractControl, FormArray, FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { generalMasterResponse, StatesFromPartyCodeRepsonse } from 'app/shared/models/general-master.model';
import { AirportListResponse, AllCityByLocationResponse, CustomerListResponse, DeliveryAgentsListResponse, DeliveryZoneResponse, FlightsListResponse, VehicleTypeListResponse } from 'app/shared/models/thc-master.model';
import { BasicDetailService } from 'app/shared/services/basic-detail.service';
import { ChallanService } from 'app/shared/services/challan.service';
import { CommonDateService } from 'app/shared/services/common-date.service';
import { DeliveryAgentService } from 'app/shared/services/delivery-agent.service';
import { DocketService } from 'app/shared/services/docket.service';
import { SweetAlertService } from 'app/shared/services/sweet-alert.service';
import { THCMasterService } from 'app/shared/services/thc-master.service';
import { VendorChargeHelperService } from 'app/shared/services/vendor-charge.service';
import { finalize, Subject, switchMap, tap } from 'rxjs';
import { Modal } from 'bootstrap';
import { ApiLoadingService } from 'app/shared/services/APILoading.service';
import { CommonService } from 'app/shared/services/common.service';
import { GeneralMasterService } from 'app/shared/services/general-master.service';
import { PrsArrivalDetailsService } from 'app/shared/services/prs-arrival-details.service';


@Component({
  selector: 'app-challan-list',
  standalone: false,
  templateUrl: './challan-list.component.html',
  styleUrl: './challan-list.component.scss'
})
export class ChallanListComponent {
  public selectedDigit: number = 10;
  public typeName: string = '';
  public today: Date = new Date();
  public vehicleNoList: any[] = [];
  public isInsuranceExpired: boolean = false;
  public isFitnessExpired: boolean = false;
  public isPermitExpired: boolean = false;
  public isLicenseExpired: boolean = false;
  public maxDobDate: Date = new Date(new Date().getFullYear() - 18, new Date().getMonth(), new Date().getDate());
  public lastFetchedVehicleNo: string | null = null;
  public vehicleTypeList: VehicleTypeListResponse[] = [];
  public routeNameList: StatesFromPartyCodeRepsonse[] = [];
  public fromCityList: AllCityByLocationResponse[] = [];
  public toCityList: AllCityByLocationResponse[] = [];
  public airportList: AirportListResponse[] = [];
  public airlineList: generalMasterResponse[] = [];
  public flightsList: FlightsListResponse[] = [];
  public customerList: CustomerListResponse[] = [];
  public notFromCityValue = 'Please enter at least 1 characters';
  public notCustomerListValue = 'Please enter at least 1 characters';
  public notToCityValue = 'Please enter at least 1 characters';
  public notApprovalValue = 'Please enter at least 3 characters';
  public previewUrl: string | ArrayBuffer | null = null;
  public contractAmtMsg: string = '';
  public contractExpiredMsg: string = '';
  public deliveryZoneData: DeliveryZoneResponse[] = [];
  public isLoadingMF = false;
  public selectedFileName: string | null = null;
  public isImageFile: boolean = false;
  public minDate: Date | undefined;
  public maxDate: Date | undefined;
  public actualDeptTime = '';
  public approvalList: CustomerListResponse[] = [];
  public israteDisabled = false;
  public isLoading = false;
  public isVehicleLoading: boolean = false;
  public deliveryAgentsList: DeliveryAgentsListResponse[] = [];
  isFilterApplied: boolean = false;
  public vendorTypeList: generalMasterResponse[] = [];
  public EwaybillForm!: FormGroup;
  public modalInstance: any;
  public hideBackButton: boolean = false;
  public isPatching: boolean = false;
  private avalablePRSSubject = new Subject<any>();
  private mfRouteSubject = new Subject<any>();

  @ViewChild('fileInput') fileInput!: ElementRef;
  constructor(
    public challanService: ChallanService,
    public docketService: DocketService,
    public basicDetailService: BasicDetailService,
    public sweetAlertService: SweetAlertService,
    private deliveryAgentService: DeliveryAgentService,
    public THCService: THCMasterService,
    private vendorChargeHelper: VendorChargeHelperService,
    private route: ActivatedRoute,
    public commonDateService: CommonDateService,
    private router: Router,
    private datePipe: DatePipe, public generalMasterService: GeneralMasterService,
    public apiLoading: ApiLoadingService, private commonService: CommonService, public prsArrivalDetailsService: PrsArrivalDetailsService
  ) { }

  ngOnInit() {
    const saved = localStorage.getItem("loginUserList");
    if (saved) {
      this.docketService.loginUserList = JSON.parse(saved);
      // this.docketService.loginUserList.LocationCode =  'KOL';
      this.docketService.Location = this.docketService.loginUserList.LocationCode;
      this.docketService.BaseUserCode = this.docketService.loginUserList.UserId;
      this.docketService.baseUsername = this.docketService.loginUserList.BaseUserName;
    }

    const type = this.docketService.loginUserList.Type;
    this.typeName = type === '3' ? 'DRS' : type === '1' ? 'THC' : type === '2' ? 'PRS' : '';

    this.route.queryParams.subscribe(params => {
      const fromPRSList = params['fromPRS'] === 'true';
      if (fromPRSList && (type === '1')) {
        this.hideBackButton = true;
      }
    });

    this.challanService.buildForm();
    this.headerVendor = null
    this.docketService.getTypeofMovementData();
    this.challanService.getRateTypeData();

    // Get vendor data and filter it for type '1'
    this.challanService.getVendtyData();
    this.basicDetailService.getGeneralMasterList('VENDTY', '', '').subscribe({
      next: (response) => {
        if (response.success) {
          this.challanService.vendtyData = response.data;

          if (this.docketService.loginUserList.Type === '1') {
            const allowedVendorCodes = ['19', 'XX1', 'XX5'];
            this.challanService.vendorTypeList = response.data.filter((x: any) => allowedVendorCodes.includes(x.codeId));
          } else {
            this.challanService.vendorTypeList = response.data;
          }
        }
      }
    });

    this.buildEwayBill();


    // this.challanService.getLocationData();
    if (this.docketService.loginUserList.Type === '1') {
      this.isFilterApplied = true;
      this.challanService.getChargesDetails();
      this.challanService.getLocationData();
      this.challanService.getRouteMode();
      this.challanService.getDepartmentReason();
      this.challanService.getTDSLedgerList();
      this.getApprovedByData();

      const allowedVendorCodes = ['04', 'XX1', 'XX5'];
      this.challanService.vendorTypeList = this.challanService.vendtyData.filter((x: any) => allowedVendorCodes.includes(x.codeId));

      this.challanService.challanForm.get('netAmount')?.valueChanges.subscribe(() => {
        this.challanService.challanForm.updateValueAndValidity({ onlySelf: false });
      });

      this.challanService.challanForm.get('advanceAmount')?.valueChanges.subscribe(() => {
        this.challanService.challanForm.updateValueAndValidity({ onlySelf: false });
      });

      this.challanService.challanForm.get('isEmpty')?.valueChanges.subscribe((isEmpty: boolean) => {
        const approvedByCtrl = this.challanService.challanForm.get('approvedBy');
        if (isEmpty) {
          approvedByCtrl?.setValidators([Validators.required]);
          this.challanService.challanForm.patchValue({ customerName: null, routeCode: null });
        } else {
          approvedByCtrl?.clearValidators();
          approvedByCtrl?.setValue(null);  // optional → reset field
        }
        approvedByCtrl?.updateValueAndValidity();
      });

      const dt = this.docketService.bsValue;
      this.actualDeptTime = this.formatTime(dt);
      this.challanDateAccess();
    }

    if (this.docketService.loginUserList.Type === '3') {
      this.getDeliveryZoneData();
    }

    // if(this.docketService.loginUserList.Type === '3' || this.docketService.loginUserList.Type === '2'){
    //   setTimeout(() => {
    //   this.filterListpatchValue();
    //   }, 400); 
    // }

    this.challanService.challanForm.get('vendorType')?.valueChanges.subscribe((vendorType) => {
      this.updateVehicleRequiredValidator();
      this.updateVehicleNoValidator(vendorType);
    });

    this.challanService.challanForm.get('vehicleNO')?.valueChanges.subscribe(() => {
      this.updateVehicleRequiredValidator();
    });

    this.updateVehicleRequiredValidator(); // initial call
    this.avalablePRSSubject
      .pipe(
        switchMap((payload) => {
          this.isLoading = true;

          return this.THCService
            .avalabledocketinPRS(payload)
            .pipe(
              finalize(() => {
                this.isLoading = false;
              })
            );
        })
      )
      .subscribe({
        next: (response: any) => {

          if (response && response.data && Array.isArray(response.data)) {
            const updatedData = response.data;
            const docketArray = this.challanService.avalabledocket;
            if (docketArray && docketArray.length > 0) {
              updatedData.forEach((item: any) => {
                const match = docketArray.controls.find(
                  (ctrl: any) => ctrl.value.DOCKNO === item.dockno && ctrl.value.DOCKSF === item.docksf
                );
                if (match) {
                  match.get('ContractAmount')?.setValue(item.contractAmount);
                  match.get('tDSOnAmount')?.setValue(item.contractAmount);
                  match.get('Message')?.setValue(item.message);

                }
              });
            } else {
              this.challanService.patchAvailableDockets(updatedData);
            }
            // filter chrgType
            const chrgTypeValue = this.challanService.filterList.chrgType;
            if (chrgTypeValue) {
              this.challanService.avalabledocket.controls.forEach((ctrl) => {
                ctrl.patchValue({
                  rateType: chrgTypeValue
                });
              });
            }
            this.updateTotalDockets();
          }
        },
        error: (err) => {
          this.sweetAlertService.error(err.error.message);
        }
      });

    this.mfRouteSubject.pipe(
      tap(() => this.isLoadingMF = true),
      switchMap((event: any) => {
        this.challanService.challanForm.patchValue({
          vendorCode: null,
          routeName: event.text
        });

        const payload = {
          location: event.value,
          isBCProcess: "N",
          thcDate: this.datePipe.transform(
            this.challanService.challanForm.value.tHCDate,
            'dd MMM yyyy'
          ),
          baseCompanyCode: this.docketService.loginUserList.Companycode
        };

        return this.THCService.getMFListFromRoute(payload).pipe(
          finalize(() => this.isLoadingMF = false)
        );
      })
    ).subscribe({
      next: (response: any) => {
        if (response) {
          const formArray = this.challanService.avalableForTHC;
          formArray.clear();

          const list = Array.isArray(response) ? response : (response?.data || []);
          for (let i = 0; i < list.length; i++) {
            formArray.push(this.challanService.buildMfGroup(list[i]));
          }
        }

        this.getContractDetail();
        this.getERDDate();
      },
      error: (err) => {
        console.error('Error fetching vehicle details:', err?.error?.message);
        this.sweetAlertService.error(err?.error?.message);
      }
    });
  }

  filterListpatchValue(event: any) {
    // this.route.queryParams.subscribe(params => {
    if (event) {
      this.challanService.filterList = event;
      this.isFilterApplied = true;
      this.challanService.buildForm();
      this.challanService.getLocationData();
      // Vendor Type specific filtering for DRS with DRSType 'Y' BA
      const deliveryAgentControl = this.challanService.challanForm.get('deliveryAgent');
      if (this.challanService.filterList.DRSType === 'Y') {
        this.getVehicleType('O');
        deliveryAgentControl?.setValidators([Validators.required]);
        deliveryAgentControl?.updateValueAndValidity();
        const allowedVendorCodes = ['04','19','XX1'];
        this.challanService.vendorTypeList = this.challanService.vendtyData.filter((x: any) => allowedVendorCodes.includes(x.codeId));
        this.getDeliveryAgents();
      } else {
        deliveryAgentControl?.clearValidators();
        deliveryAgentControl?.updateValueAndValidity();
        const allowedVendorCodes = ['XX1', '19', 'XX'];
        this.challanService.vendorTypeList = this.challanService.vendtyData.filter((x: any) => allowedVendorCodes.includes(x.codeId));
      }
      this.challanService.generatePRSfilter();

      // auto select Vendor Code
      const ChargedBy = this.challanService?.filterList?.loadingBycodeFor;
      if (ChargedBy === 'B' || ChargedBy == '04') {
        this.challanService.getChargesVendorsList('04');
      }
      if (ChargedBy === 'A' || ChargedBy == 'XX1') {
        this.challanService.getChargesVendorsList('XX1');
      }
      if (ChargedBy === 'M') {
        this.challanService.getChargesVendorsList('19');
      }
      if (ChargedBy === 'XX5' || ChargedBy === 'XX8') {
        this.challanService.branchWiseLoadingUnloading(this.challanService?.filterList?.loadingBycodeFor);
      }

      // vendorChargesCode required
      // if(this.docketService.loginUserList && this.challanService.filterList && this.docketService.loginUserList.Type !== '1' && this.challanService.filterList.loadingBy !== 'XX9'){
      //   this.challanService.challanForm.get('vendorChargesCode')?.setValidators([Validators.required]);
      //   this.challanService.challanForm.get('vendorChargesCode')?.updateValueAndValidity();
      // }else{
      //   this.challanService.challanForm.get('vendorChargesCode')?.clearValidators();
      //   this.challanService.challanForm.get('vendorChargesCode')?.setValue(null);
      //   this.challanService.challanForm.get('vendorChargesCode')?.updateValueAndValidity();
      // }
    } else {
      this.isFilterApplied = false;
    }
    // });
    if (this.docketService.loginUserList.Type !== '1') {
      this.avalabledocketinPRS();
    }
  }

  updateVehicleNoValidator(vendorType: string) {
    const requiredTypes = ['XX1', '04', '19', '05', 'XX5'];
    const vehicleControl = this.challanService.challanForm.get('vehicleNO');
    if (requiredTypes.includes(vendorType)) {
      vehicleControl?.setValidators([Validators.required]);
    } else {
      vehicleControl?.clearValidators();
      vehicleControl?.setValue(null); // optional
    }
    vehicleControl?.updateValueAndValidity();
  }

  clearZero(controlName: string) {
    const ctrl = this.challanService.challanForm.get(controlName);
    if (ctrl?.value === 0 || ctrl?.value === '0') {
      ctrl.setValue('');
    }
  }

  buildEwayBill() {
    this.EwaybillForm = new FormGroup({
      dockno: new FormControl(null),
      dockdt: new FormControl(null),
      eWayBillNo: new FormControl(null),
      eWayBillExpiredDate: new FormControl(null),
    })
  }

  // clearchargesZero(controlName: string) {
  //   const ctrl = this.challanService.challanForm.get('charges.' + controlName);
  //   if (!ctrl) return;
  //   const val = ctrl.value;
  //   if (val === 0 || val === '0' || val === '0.0' || val === '0.00') {
  //     ctrl.setValue('');
  //   }
  // }

  // setZeroIfEmpty(controlName: string) {
  //   const ctrl = this.challanService.challanForm.get('charges.' + controlName);
  //   if (!ctrl) return;
  //   const val = (ctrl.value || '').toString().trim();
  //   if (val === '' || val === null) {
  //     ctrl.setValue(0);
  //   }
  // }
  restoreIfEmpty(controlName: string) {
    const ctrl = this.challanService.challanForm.get(controlName);
    if (ctrl && (ctrl.value === '' || ctrl.value == null)) {
      ctrl.setValue(0);
    }
  }

  updateVehicleRequiredValidator() {
    const form = this.challanService.challanForm;
    const vendorType = form.get('vendorType')?.value;
    const vehicleNo = form.get('vehicleNO')?.value;
    const mktVehicleCtrl = form.get('mKTVehicleNo');
    if (vendorType === 'XX' || vehicleNo === 'O') {
      mktVehicleCtrl?.setValidators([Validators.required]);
    } else {
      mktVehicleCtrl?.clearValidators();
    }
    mktVehicleCtrl?.updateValueAndValidity();
  }

  formatTime(date: Date) {
    return new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(date));
  }

  challanDateAccess() {
    const payload = {
      moduleCode: '04',
      baseUserName: this.docketService.baseUsername
    };
    this.commonDateService.userDateSelection(payload).subscribe({
      next: (res: any) => {
        if (res && res.length > 0) {
          const rule = res[0];
          this.minDate = new Date(rule.min_Date);
          if (rule.backDate_Days && rule.backDate_Days > 0) {
            const today = new Date();
            this.minDate = new Date(today.setDate(today.getDate() - rule.backDate_Days));
          }
          this.maxDate = new Date();
        }
      }
    });
  }

  calculateBalanceAmount() {
    const netAmount = Number(this.challanService.challanForm.get('netAmount')?.value) || 0;
    const advanceAmount = Number(this.challanService.challanForm.get('advanceAmount')?.value) || 0;
    if (netAmount >= advanceAmount) {
      const balanceAmount = netAmount - advanceAmount;
      this.challanService.challanForm.patchValue({ balanceAmount });
    }
  }

  changeAmountApplicable(event: any) {
    this.challanService.challanForm.patchValue({ tDSOnAmount: event.target.value });
    this.challanService.calculateNetAmount()
  }

  onDocketSelectionChange(ctrl: AbstractControl) {
    if (ctrl.get('isSelected')?.value) {
      this.checkArrivalTime(ctrl);
      if (ctrl.get('isSelected')?.value) {
        this.getContractDetail(ctrl);
      }
    }
    this.updateTotalDockets();
  }

  checkArrivalTime(ctrl: AbstractControl) {
    const docket = ctrl.value;
    if (this.docketService.loginUserList.Type === '3') {
      const arrivalDateText = docket.Arrival_Date;
      const reasonValue = docket.subreasoncode;
      if (!arrivalDateText) {
        console.log("1 - No arrival date, allow check");
        return;
      }
      const arrivalDate = new Date(arrivalDateText);
      const currentDate = new Date();
      const diffHours = (currentDate.getTime() - arrivalDate.getTime()) / (1000 * 60 * 60);
      if (diffHours > 48) {
        if (!reasonValue || reasonValue.trim() === '') {
          this.sweetAlertService.info("Arrival time is more than 48 hours ahead. Please add reason.");
          ctrl.get('isSelected')?.setValue(false, { emitEvent: false });
          return;
        }
      }
    }
  }

  updateTotalDockets() {
    const docketArray = this.challanService.challanForm.get('avalabledocketinPRS') as FormArray;
    if (!docketArray) return;
    let totalAmount = 0;
    let selectedCount = 0;
    let totalWeight = 0;
    docketArray.controls.forEach(control => {
      const hasMessage = !!(control.get('Message')?.value || control.value?.Message);
      const isSelected = !!control.get('isSelected')?.value;
      if (!hasMessage && isSelected) {
        selectedCount++;
        totalAmount += Number(control.get('ContractAmount')?.value) || 0;
        totalWeight += Number(control.get('ACTUWT')?.value) || 0;
      }
    });

    this.challanService.updateTotalLoadingCharge();
    this.challanService.challanForm.patchValue({
      contractAmount: totalAmount.toFixed(2),
      totalDockets: selectedCount,
      tDSOnAmount: totalAmount,
      wtLoaded: totalWeight
    });
    const vehicleCapacity = this.challanService.challanForm.value.vehicleCapacity;
    const weightLoaded = totalWeight;
    if (vehicleCapacity && weightLoaded) {
      const utilization = (weightLoaded / (vehicleCapacity * 1000)) * 100;
      const roundedUtilization = Number(utilization.toFixed(2));
      this.challanService.challanForm.patchValue({
        vehicleCapacityUti: roundedUtilization
      });
    } else {
      this.challanService.challanForm.patchValue({
        vehicleCapacityUti: 0
      });
    }
    if ((this.challanService.challanForm.value.wtLoaded / 1000) > Number(vehicleCapacity)) {
      this.challanService.challanForm.patchValue({
        isOverLoad: true
      })
    } else {
      this.challanService.challanForm.patchValue({
        isOverLoad: false
      })
    }
    this.challanService.calculateNetAmount();
  }

  toggleSelectAll(event: Event) {
    const checked = (event.target as HTMLInputElement).checked;
    const docketArray = this.challanService.challanForm.get('avalabledocketinPRS') as FormArray;
    docketArray.controls.forEach(control => {
      const message = control.get('Message')?.value;
      if (message) {
        control.get('isSelected')?.setValue(false, { emitEvent: false });
      }
      else {
        control.get('isSelected')?.setValue(checked, { emitEvent: false });
      }
    });
    this.updateTotalDockets();
  }

  onChangeVehicleType(event: any) {
    this.getVehicleCapacity(event.typeCode);
    this.challanService.challanForm.patchValue({
      fTLType: event.fleet_Type
    })
    console.log(event);
    console.log(this.challanService.challanForm.get('vehicleType')?.value, 'vehicleType')
    console.log(this.challanService.challanForm.get('fTLType')?.value, 'fTLType')
  }


  getLoadingCharge(event: any) {
    this.challanService.challanForm.patchValue({
      VendName: event?.text
    })
    const data = {
      loadUnloadType: 'L',
      vendorCode: event?.value,
      typeModule: this.docketService.loginUserList.Type === "2" ? "P" : "D",
      chargeType: this.challanService?.filterList?.chrgType,
      brdc: this.docketService.loginUserList.LocationCode,
      loadingBy: this.challanService?.filterList?.loadingBycodeFor,
    };
    this.THCService.getLoadingCharge(data).subscribe({
      next: (response: any) => {
        if (this.challanService.filterList?.loadingBycodeFor === 'XX5') {
          if (response.isMonthly) {
            this.challanService.challanForm.patchValue({
              maxLimit: response.maxLimit,
              rate: response.rate,
              Loadingcharge: '0',
              IsMonthly: true
            })
            this.challanService.avalabledocket.controls.forEach((item: any, index) => {
              this.challanService.avalabledocket.controls[index].patchValue({
                rateType: response.rateType,
                NewRate: response.rate
              });
              this.israteDisabled = true;
            });
            console.log(this.challanService.challanForm.value.maxLimit)
          } else if (response && response.rate && response.rate > 0) {
            this.challanService.challanForm.patchValue({
              rate: response.rate,
              maxLimit: response.maxLimit,
            });
            this.challanService.avalabledocket.controls.forEach((item: any, index) => {
              this.challanService.avalabledocket.controls[index].patchValue({
                rateType: response.rateType,
                NewRate: response.rate
              });
              this.israteDisabled = true;
            });
            this.challanService.challanForm.get('rate')?.setErrors(null);
          } else {
            this.challanService.challanForm.patchValue({
              rate: null
            });
            this.israteDisabled = false;
            this.challanService.challanForm.get('vendorChargesCode')?.setErrors({ rateUnavailable: true });
          }
        }
      },
      error: (err) => {
        console.error('Error fetching loading charge:', err);
      }
    });
  }

  getContractDetail(ctrl?: AbstractControl) {
    this.contractAmtMsg = '';
    const docket = ctrl?.value;
    const payload = {
      thctype: this.docketService.loginUserList.Type,
      totalWeight: Number(this.challanService.challanForm.value.wtLoaded),
      weightAdjust: 0,
      isAllowAdhoc: false,
      isAdhoc: false,
      isAllowTAM: false,
      vendorCode: this.challanService.challanForm.value.vendorCode,
      routeCode: this.challanService.challanForm.value.routeCode || '',
      routeMODE: this.challanService.challanForm.value.routeType || '',
      ftL_Type: this.challanService.challanForm.value.fTLType || '',
      vehicle: this.challanService.challanForm.value.vehicleNO || '',
      from_City: this.challanService.challanForm.value.FROMCITY || '',
      to_City: this.challanService.challanForm.value.TOCITY || '',
      paybas: docket?.PayBas ? docket?.PayBas : this.challanService.avalabledocket.controls[0]?.value?.PayBas || '',
      dockno: docket?.DOCKNO ? docket?.DOCKNO : this.challanService.avalabledocket.controls[0]?.value?.DOCKNO || '',
    };
    if (payload.vendorCode !== "" && payload.vendorCode !== null && (payload.paybas === undefined || payload.paybas === "" || (this.docketService.loginUserList.Type === "2" && this.challanService.challanForm.value.vendorType === '04'))) {
      this.THCService.getContractData(payload).subscribe({
        next: (response: any) => {
          if (response && response.data) {
            this.handleContractResponse(response)
            if (!response.data.contractExpire && !response.data.ContractID && this.docketService.loginUserList.Type !== '2') {
              if (this.docketService.loginUserList.Type === '1') {
                this.challanService.challanForm.patchValue({
                  contractAmount: response.data.contractAmount
                });
                this.challanService.challanForm.patchValue({
                  tDSOnAmount: response.data.contractAmount
                });
                this.challanService.calculateNetAmount()
              }
              this.challanService.challanForm.patchValue({
                standardContractAmount: response.data.standardContractAmount
              })
            }
          }
        },
        error: (err) => {
          console.error('Error fetching contract details:', err.error.message);
        }
      });
    }
  }

  handleContractResponse(response: any) {
    const THCTYPE = this.docketService.loginUserList.Type?.toString(); // '1' | '2' | '3'
    const vendorType = this.challanService.challanForm.value.vendorType;
    const data = response?.data || {};
    const contractID = (data.contractID ?? '').toString();
    const contractExpire = !!data.contractExpire;
    this.contractAmtMsg = '';

    // if ((THCTYPE === '3' && vendorType === '04') || (THCTYPE === '1' && vendorType === 'XX1')) {
    //   this.contractAmtMsg = '';
    // }
    if (!contractExpire && contractID !== '' && THCTYPE !== '2') {
      this.contractAmtMsg = '';
    }
    else if (!contractExpire && contractID !== '' && THCTYPE === '2') {
      this.contractAmtMsg = '';
    }
    else if (contractID === '' && (((THCTYPE === '3' || THCTYPE === '2') && vendorType === '04') || (THCTYPE === '1' && vendorType === 'XX1'))) {
      this.contractAmtMsg = 'Vendor Contract not found';
    }
    else if (THCTYPE === '1' && vendorType === 'XX1') {
      this.contractAmtMsg = 'Vendor Contract has Expired.';
    } else {
      this.contractAmtMsg = '';
    }
  }

  get isAllSelected(): boolean {
    const validRows = this.challanService.avalabledocket.controls.filter((c: any) => !c.value.Message);
    return (
      validRows.length > 0 &&
      validRows.every((c: any) => c.get('isSelected').value)
    );
  }

  onDigitChange(digit: number) {
    this.selectedDigit = digit;
    this.challanService.challanForm.get('mKTVehicleNo')?.reset('');
  }


  validateVehicleNo() {
    const control = this.challanService.challanForm.get('mKTVehicleNo');
    if (!control) return;
    let value = (control.value || '').toUpperCase();
    let filtered = '';
    const patternMap: { [key: number]: RegExp[] } = {
      7: [/[A-Z]/, /[A-Z]/, /[A-Z]/, /\d/, /\d/, /\d/, /\d/], // GJ01A12
      8: [/[A-Z]/, /[A-Z]/, /\d/, /\d/, /\d/, /\d/, /\d/, /\d/], // GJ01AB12
      9: [/[A-Z]/, /[A-Z]/, /\d/, /\d/, /[A-Z]/, /\d/, /\d/, /\d/, /\d/], // GJ01AB123
      10: [/[A-Z]/, /[A-Z]/, /\d/, /\d/, /[A-Z]/, /[A-Z]/, /\d/, /\d/, /\d/, /\d/], // GJ01AB1234
      11: [/[A-Z]/, /[A-Z]/, /\d/, /\d/, /[A-Z]/, /[A-Z]/, /[A-Z]/, /\d/, /\d/, /\d/, /\d/] // GJ01ABC1234
    };
    const pattern = patternMap[this.selectedDigit];
    if (pattern) {
      for (let i = 0; i < value.length && i < pattern.length; i++) {
        const ch = value[i];
        if (pattern[i].test(ch)) filtered += ch;
      }
    } else {
      filtered = value.replace(/[^A-Z0-9]/g, '').slice(0, this.selectedDigit);
    }
    if (filtered.length > this.selectedDigit) {
      filtered = filtered.slice(0, this.selectedDigit);
    }
    control.setValue(filtered, { emitEvent: false });
    if (filtered.length === this.selectedDigit && filtered !== this.lastFetchedVehicleNo) {
      this.lastFetchedVehicleNo = filtered;
      if (filtered.startsWith('TS')) {
        this.challanService.challanForm.patchValue({
          eNGINENO: '',
          cHASISNO: '',
          rCBOOKNO: '',
          registrationDate: null,
          insuranceDate: null,
          fitnessDate: null
        });
      } else {
        this.getVehicleDetail(filtered);
      }
    }
  }

  vendorCodeName() {
    this.challanService.challanForm.patchValue({ vendorCode: null })
  }

  getVehicleDetail(vehicleNo: string) {
    const params = {
      vehNo: vehicleNo.toUpperCase(),
      baseUserName: this.docketService.loginUserList.BaseUserName
    };
    this.isVehicleLoading = true;
    this.deliveryAgentService.getVehicleDetail(params).subscribe({
      next: (response: any) => {
        this.isVehicleLoading = false;
        if (response) {
          this.challanService.challanForm.patchValue({
            eNGINENO: response.rc_eng_no || '',
            cHASISNO: response.rc_chasi_no || '',
            rCBOOKNO: response.rc_regn_no || '',
            registrationDate: response.rc_regn_dt ? new Date(response.rc_regn_dt) : null,
            // permitDate: response.rc_permit_valid_upto ? new Date(response.rc_permit_valid_upto) : null,
            insuranceDate: response.rc_insurance_upto ? new Date(response.rc_insurance_upto) : null,
            fitnessDate: response.rc_fit_upto ? new Date(response.rc_fit_upto) : null
          });
        }
      },
      error: (err) => {
        this.isVehicleLoading = false;
        if(this.challanService.challanForm.value.vendorType==='19'){
          this.challanService.challanForm.patchValue({
            eNGINENO: '',
            cHASISNO: '',
            rCBOOKNO: '',
            registrationDate: null,
            insuranceDate: null,
            fitnessDate: null
          });
        }else{
          this.challanService.challanForm.patchValue({
            mKTVehicleNo: '',
            eNGINENO: '',
            cHASISNO: '',
            rCBOOKNO: '',
            registrationDate: null,
            insuranceDate: null,
            fitnessDate: null
          });
        }
        this.sweetAlertService.error(err.error.message)
        console.error('Error fetching vehicle details:', err.error.message);
      }
    });
  }

  onChangeLicenceNumber(event?: any) {
    if (this.isPatching) { return }
    let dob = this.challanService.challanForm.value.d1_DOB;
    let licenseNo = this.challanService.challanForm.value.driver1Licence?.trim();
    if (event instanceof Date) {
      dob = event;
    }

    else if (event?.target) {
      licenseNo = event.target.value?.trim();
    }

    const licenseControl = this.challanService.challanForm.get('driver1Licence');

    if (!licenseControl || licenseControl.invalid || !dob || !licenseNo) {
      licenseControl?.markAsTouched();
      this.challanService.challanForm.get('d1_DOB')?.markAsTouched();
      return;
    }
    const payload = {
      vehicleNo: '', // not needed here
      licenseNo: licenseNo.toUpperCase(),
      dA_Code: null
    }
    this.deliveryAgentService.validationData(payload).subscribe({
      next: (response: any) => {
        if (response?.message === 'No duplicate found. You can proceed to save data.') {
          const params = {
            dlnumber: licenseNo.toUpperCase(),
            dob: dob ? `${dob.getFullYear()}-${String(dob.getMonth() + 1).padStart(2, '0')}-${String(dob.getDate()).padStart(2, '0')}` : '',
            baseUserName: this.docketService.loginUserList.BaseUserName
          };
          // this.deliveryAgentService.getLicenceDetail(params).subscribe({
          //   next: (response: any) => {
          //     if (response && response.data) {
          //       this.challanService.challanForm.patchValue({
          //         driver1Name: response.data.bioFullName ? response.data.bioFullName : '',
          //         driver1RTONo: response.data.omRtoFullname ? response.data.omRtoFullname : '',
          //         driver1LicenceValDate: response.data.validTillDate ? new Date(response.data.validTillDate) : null
          //       });
          //     }
          //   },
          //   error: (err) => {
          //     console.error('Error fetching license detail:', err);
          //     this.sweetAlertService.error(err.error.message)
          //   }
          // });
        } else {
          this.sweetAlertService.info(response.message);
          this.challanService.challanForm.patchValue({ driver1Licence: null });
        }
      }
    });
  }

  getTripSheetList(event: any) {
    this.challanService.challanForm.patchValue({ mKTVehicleNo: '' });

    if (event.value !== 'O') {
      this.getNewVehicleDetail(event.value)
    } else {
      this.challanService.challanForm.patchValue({
        vehicleType: '',
        fTLType: null,
        registrationDate: null,
        eNGINENO: '',
        cHASISNO: '',
        rCBOOKNO: '',
        // permitDate: null,
        insuranceDate: null,
        fitnessDate: null,
      });
      if (event.value === 'O') {
        this.getVehicleType(event.value)
      }
    }
    // this.checkPermitExpiry();
    this.checkInsuranceExpiry();
    this.checkFitnessExpiry();
    this.checkLicenseExpiry()
  }

  getVehicleCapacity(id: string) {
    this.THCService.getVahicleCapacity(id).subscribe({
      next: (response: any) => {
        if (response && response.data) {
          this.challanService.challanForm.patchValue({
            vehicleCapacity: response.data.capacity,
            // TDSAcccode:response.data.acccode
          })
        }
      },
    });
  }

  checkDateExpiry(dateValue: any): boolean {
    if (!dateValue) return false; // no message if empty
    const date = new Date(dateValue);
    date.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return date < today;
  }

  // checkPermitExpiry(event?:any) {
  //   const permit = event ? event: this.challanService.challanForm.value.permitDate;
  //   this.isPermitExpired = this.checkDateExpiry(permit);
  // }

  checkInsuranceExpiry(event?: any) {
    const insurance = event ? event : this.challanService.challanForm.value.insuranceDate;
    this.isInsuranceExpired = this.checkDateExpiry(insurance);
  }

  checkFitnessExpiry(event?: any) {
    const fitness = event ? event : this.challanService.challanForm.value.fitnessDate;
    this.isFitnessExpired = this.checkDateExpiry(fitness);
  }

  checkLicenseExpiry(event?: any) {
    const license = event ? event : this.challanService.challanForm.value.driver1LicenceValDate;
    this.isLicenseExpired = this.checkDateExpiry(license);
  }

  getPANnumberData(event: any) {
    // if(this.docketService.loginUserList.Type === '1'){
    //   var vendorName = this.prsArrivalDetailsService.branchWiseLoadingUnloadingList.find((x: any) => x.value === event)?.text;
    // }else{
    var vendorName = this.challanService.vendorsList.find((x: any) => x.vendor_Code === event)?.vendor_Name;
    // }
    if (vendorName) {
      const idx = vendorName.lastIndexOf(':');
      if (idx !== -1) vendorName = vendorName.substring(0, idx).trim();
    }
    this.challanService.challanForm.patchValue({
      vehicleType: null,
      vehicleNO: null,
      vendorName: vendorName || event
    })
    this.THCService.getPANnumber(event).subscribe({
      next: (response: any) => {
        if (response && response.data) {
          this.challanService.challanForm.patchValue({
            lorryOwnerPanNo: response.data[0]?.panno,
            PANNO: response.data[0]?.panno
          })
        }
      },
      error: (err) => {
        this.sweetAlertService.error(err.error.message)
      }
    });
    // this.getTDSDetailsFromVendor(event);
    this.getVehicleFromVendorList(event);
    if (this.challanService.challanForm.value.vendorType === 'XX4' || this.challanService.challanForm.value.vendorType === 'XX1') {
      this.GetVehicleTypesForChallanFromRouteVendType()
    } else {
      this.getVehicleType('O')
    }
    if (this.challanService.challanForm.value.vendorType === '04' || this.challanService.challanForm.value.vendorType === '19' || this.challanService.challanForm.value.vendorType === 'XX1') {
      this.avalabledocketinPRS(event);
    }
    this.getContractDetail()
  }

  getVehicleFromVendorList(vendor: string) {
    this.THCService.getvehicleDetailFromVendor(this.challanService.challanForm.value.vendorType, vendor).subscribe({
      next: (response: any) => {
        if (response && response.data) {
          this.vehicleNoList = response.data;
        }
      },
      error: (err) => {
        this.sweetAlertService.error(err.error.message)
      }
    });
  }

  getTDSDetailsFromVendor(vendorCode: string) {
    const payload = {
      venderCode: vendorCode
    }
    this.THCService.getTDSDetailsFromVendor(payload).subscribe({
      next: (response: any) => {
        if (response && response.data) {
          this.challanService.challanForm.patchValue({
            TDSAcccode: response.data.acccode,
            TDSPercent: response.data.tdsPercentage,
            isTDSEnabled: response.data.isTDSApplicable
          })
        }
      },
      error: (err) => {
        this.sweetAlertService.error(err.error.message)
      }
    });
  }

  onChangeCityListList() {
    this.toCityList = [];
    this.notToCityValue = 'Please enter at least 1 characters';
  }

  getCityList(event?: any, locCode?: any, type?: 'from' | 'to') {
    const searchText = event.term;
    if (!searchText || searchText.length < 1) {
      if (type === 'from') {
        this.fromCityList = [];
        this.notFromCityValue = 'Please enter at least 1 characters';
      } else {
        this.toCityList = [];
        this.notToCityValue = 'Please enter at least 1 characters';
      }
      return;
    }
    this.THCService.getAllCityByLocation(locCode, searchText).subscribe({
      next: (response: any) => {
        if (response) {
          if (type === 'from') {
            this.fromCityList = response;
            this.notFromCityValue = 'No matches found';
          } else {
            this.toCityList = response;
            this.notToCityValue = 'No matches found';
          }
        } else {
          if (type === 'from') {
            this.fromCityList = [];
            this.notFromCityValue = '';
          } else {
            this.toCityList = [];
            this.notToCityValue = '';
          }
        }
      },
      error: () => {
        if (type === 'from') {
          this.fromCityList = [];
          this.notFromCityValue = '';
        } else {
          this.toCityList = [];
          this.notToCityValue = '';
        }
      }
    });
  }

  resetCityDropdown(type: 'from' | 'to') {
    if (type === 'from') {
      this.fromCityList = [];
      this.notFromCityValue = 'Please enter at least 1 characters';
    } else {
      this.toCityList = [];
      this.notToCityValue = 'Please enter at least 1 characters';
    }
  }

  getNewVehicleDetail(vehicleNo: string) {
    this.THCService.getNewVehicleDetail(vehicleNo.toUpperCase()).subscribe({
      next: (response: any) => {
        if (response) {
          this.challanService.challanForm.patchValue({
            vehicleType: response.data.vehicle_Type,
            fTLType: response.data.ftltyPe,
            eNGINENO: response.data.engineNo || '',
            cHASISNO: response.data.chasisNo || '',
            rCBOOKNO: response.data.rcBookNo || '',
            registrationDate: response.data.registrationDt ? new Date(response.data.registrationDt) : null,
            // permitDate: response.data.vehprmdt ? new Date(response.data.vehprmdt) : null,
            insuranceDate: response.data.insuranceValDt ? new Date(response.data.insuranceValDt) : null,
            fitnessDate: response.data.fitnessValDt ? new Date(response.data.fitnessValDt) : null,
            openKM: response.data.startKM
          });
          this.getContractDetail();
          if (this.challanService.challanForm.value === 'XX4' || this.challanService.challanForm.value === 'XX1') {
            this.GetVehicleTypesForChallanFromRouteVendType()
          } else {
            this.getVehicleType(vehicleNo ? vehicleNo : 'O')
          }
          this.getVehicleCapacity(response.data.vehicle_Type)
        }
      },
      error: (err) => {
        console.error('Error fetching vehicle details:', err.error.message);
        this.sweetAlertService.error(err.error.message)
      }
    });
  }

  GetVehicleTypesForChallanFromRouteVendType() {
    const payload = {
      vehicleNo: this.challanService.challanForm.value.vehicleNO ? this.challanService.challanForm.value.vehicleNO : 'O',
      routeMode: this.challanService.challanForm.value.routeType ? this.challanService.challanForm.value.routeType : '',
      routeName: this.challanService.challanForm.value.routeCode ? this.challanService.challanForm.value.routeCode : '',
      vendorType: this.challanService.challanForm.value.vendorType ? this.challanService.challanForm.value.vendorType : '',
      vendorCode: this.challanService.challanForm.value.vendorCode ? this.challanService.challanForm.value.vendorCode : '',
      thcType: this.docketService.loginUserList.Type,
      baseLocationCode: this.docketService.loginUserList.LocationCode
    }
    if (this.challanService.challanForm.value.vehicleNO || this.challanService.challanForm.value.routeType || this.challanService.challanForm.value.routeCode ||
      this.challanService.challanForm.value.vendorType || this.challanService.challanForm.value.vendorCode) {
      this.THCService.getVehicleTypesForChallanFromRouteVendType(payload).subscribe({
        next: (response: any) => {
          if (response) {
            this.vehicleTypeList = response.data;
          }
        }
      });
    }
  }

  getVehicleType(vehicleNo: string) {
    this.THCService.getVehicleType(vehicleNo).subscribe({
      next: (response: any) => {
        if (response) {
          this.vehicleTypeList = response.data;
        }
      },
      error: (err) => {
        console.error('Error fetching vehicle details:', err.error.message);
        this.sweetAlertService.error(err.error.message)
      }
    });
  }

  formatDate(dateStr: string): string {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const day = String(date.getDate()).padStart(2, '0');
    const year = date.getFullYear();
    const months = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
    ];
    const month = months[date.getMonth()];
    return `${day} ${month} ${year}`;
  }

  avalabledocketinPRS(event?: any) {
    if (this.docketService.loginUserList.Type === '1') {
      return;
    }
    if (this.challanService.challanForm.value?.vendorType !== '04' && event) {
      return;
    }
    const data = this.challanService.filterList;
    const payload = {
      fromdt: this.formatDate(data?.dateRange[0]),
      todt: this.formatDate(data?.dateRange[1]),
      dttyp: data.dttyp ? data.dttyp : '',
      paybas: data.paybas ? data.paybas : 'ALL',
      trn: data.trnMod ? data.trnMod : 'ALL',
      bustyp: data.bustyp ? data.bustyp : 'ALL',
      status: this.challanService.challanForm.value?.vendorType === '04' ? 'B' : 'P',
      doctyp: this.docketService.loginUserList.Type === '2' ? "PRS" : "DRS",
      baseLocationCode: this.docketService.loginUserList.LocationCode,
      docketList: data.docketList ? data.docketList : '',
      alloted_To: this.challanService.challanForm.value?.vendorType === '04' ? this.challanService.challanForm.value.vendorCode : '',
      loadingBy: data.loadingBy,
      chrgType: data.chrgType ? data.chrgType : "ALL",
      odaType: data.odaType ? data.odaType : '',
      baseCompanyCode: this.docketService.loginUserList.Companycode,
      flag: data.flag,
    };

    this.avalablePRSSubject.next(payload);

  }

  getMFListFromRoute(event: any) {
    // this.challanService.challanForm.patchValue({
    //   vendorCode: null,
    //   routeName: event.text
    // })
    // const paylaod = {
    //   location: event.value,
    //   isBCProcess: "N",
    //   thcDate: this.datePipe.transform(this.challanService.challanForm.value.tHCDate, 'dd MMM yyyy'),
    //   baseCompanyCode: this.docketService.loginUserList.Companycode
    // }
    // this.isLoadingMF = true;
    // this.THCService.getMFListFromRoute(paylaod).pipe(finalize(() => { this.isLoadingMF = false; })).subscribe({next: (response: any) => {
    //     if (response) {
    //       const formArray = this.challanService.avalableForTHC;
    //       formArray.clear();
    //       const list = Array.isArray(response) ? response : (response?.data || []);
    //       for (let i = 0; i < list.length; i++) {
    //         formArray.push(this.challanService.buildMfGroup(list[i]));
    //       };
    //     }
    //   },
    //   error: (err) => {
    //     console.error('Error fetching vehicle details:', err.error.message);
    //     this.sweetAlertService.error(err.error.message)
    //   }
    // });
    // this.getContractDetail();
    // this.getERDDate()
    this.mfRouteSubject.next(event);
  }

  getERDDate() {
    const raw = this.challanService.challanForm.value.tHCDate;
    const formatted = this.datePipe.transform(raw, "dd MMMM yyyy hh:mm a");
    const payload = {
      routeCode: this.challanService.challanForm.value.routeCode,
      thcDate: formatted
    }
    this.THCService.getERDDate(payload).subscribe({
      next: (response: any) => {
        this.challanService.challanForm.patchValue({
          ERD: response.data.erD_DateTime
        })
      },
      error: (err) => {
        console.error('Error fetching vehicle details:', err.error.message);
      }
    });
  }

  updateTotalManifest(mfNo: string): void {

    this.getContractDetail();
    const totals = this.challanService.avalableForTHC.controls.reduce((acc, g) => {
      if (g.get('selected')?.value) {
        acc.totalManifests += 1;
        acc.totalWeight += Number(g.get('TOT_LOAD_ACTWT')?.value) || 0;
      }
      return acc;
    }, { totalManifests: 0, totalWeight: 0 });

    this.challanService.challanForm.patchValue({
      TotalManifest: totals.totalManifests,
      wtLoaded: totals.totalWeight,
    }, { emitEvent: false });

    const vehicleCapacity = this.challanService.challanForm.value.vehicleCapacity;
    const weightLoaded = this.challanService.challanForm.value.wtLoaded;
    if (vehicleCapacity && weightLoaded) {
      const utilization = (weightLoaded / (vehicleCapacity * 1000)) * 100;
      const roundedUtilization = Math.round(utilization * 100) / 100;

      this.challanService.challanForm.patchValue({
        vehicleCapacityUti: roundedUtilization
      });
    } else {
      this.challanService.challanForm.patchValue({
        vehicleCapacityUti: 0
      });
    }
    if (this.challanService.challanForm.value.wtLoaded > vehicleCapacity) {
      this.challanService.challanForm.patchValue({
        isOverLoad: true
      })
    }
  }

  getRoutesFromRouteType(event: any) {
    this.challanService.challanForm.patchValue({
      routeName: null,
      vendorType: null,
      vendorCode: null,
      routeCode: null
    })
    const paylaod = {
      routeType: event.codeId,
      isEmpty: 'N',
      locationCode: this.docketService.loginUserList.LocationCode
    }
    this.THCService.getRoutesFromRouteType(paylaod).subscribe({
      next: (response: any) => {
        if (response) {
          this.routeNameList = response
        }
      },
      error: (err) => {
        console.error('Error fetching vehicle details:', err.error.message);
        this.sweetAlertService.error(err.error.message)
      }
    });
    if (event.codeId === 'S') {
      this.getVehicleType('O')
    }
    if (event.codeId === 'A') {
      this.getAirportDetail()
      this.getAirlineList()
    }
  }

  getDAMobileNo(event: any) {
    const paylaod = {
      agentCode: event.userId
    }
    this.THCService.getDeliveryAgentMobileNo(paylaod).subscribe({
      next: (response: any) => {
        if (response) {
          if (response.data.counts !== 0) {
            this.sweetAlertService.info(`Please Clear this Agent Previous Assign DRS And MR Collection, Documents :${response.data.docList}!!`);
            this.challanService.challanForm.patchValue({
              deliveryAgent: null,
              deliveryAgentMoNo: null
            })
          } else {
            this.challanService.challanForm.patchValue({
              deliveryAgentMoNo: response.data.mobileNo
            })
          }
        }
      },
      error: (err) => {
        this.sweetAlertService.error(err.error.message)
      }
    });
  }

  getAirportDetail() {
    this.THCService.getAirport(this.docketService.loginUserList.LocationCode).subscribe({
      next: (response: any) => {
        if (response && response.data) {
          this.airportList = response.data
          this.challanService.challanForm.patchValue({
            airportCode: response.data[0]?.codeId
          });
        }
      },
      error: (err) => {
        console.error('Error fetching vehicle details:', err.error.message);
        this.sweetAlertService.error(err.error.message)
      }
    });
  }

  getAirlineList() {
    this.basicDetailService.getGeneralMasterList('ALN ', '', '').subscribe({
      next: (response) => {
        if (response.success) {
          this.airlineList = response.data;
        }
      },
    });
  }

  getFlights() {
    const payload = {
      airLine: this.challanService.challanForm.value.airLine,
      airport: this.challanService.challanForm.value.airportCode
    }
    if (!payload.airLine || !payload.airport) { return; }
    this.THCService.getFlights(payload).subscribe({
      next: (response: any) => {
        if (response && response.data) {
          this.flightsList = response.data
        }
      },
      error: (err) => {
        console.error('Error fetching vehicle details:', err.error.message);
        this.sweetAlertService.error(err.error.message)
      }
    });
  }

  onChangeFTLType(event: any) {
    const data = event.codeId ? event.codeId : event
    this.getVehicleCapacity(data);
  }

  getCustomerListForTHC(event?: any) {
    const searchText = event.term;
    if (!searchText || searchText.length < 1) {
      this.customerList = [];
      this.notCustomerListValue = 'Please enter at least 1 characters';
      return;
    }

    this.notCustomerListValue = 'Searching...';
    this.THCService.getCustomerListForTHC(searchText).subscribe({
      next: (response: any) => {
        if (response) {
          this.customerList = response;
          this.notCustomerListValue = 'No matches found';
        } else {
          this.customerList = [];
          this.notCustomerListValue = '';
        }
      },
      error: () => {
        this.customerList = [];
        this.notCustomerListValue = '';
      }
    });
  }

  resetCustomerDropdown() {
    this.customerList = [];
    this.notCustomerListValue = 'Please enter at least 1 characters';
  }

  getFlightSchTime() {
    const payload = {
      flightCode: this.challanService.challanForm.value.flightCode,
      airport: this.challanService.challanForm.value.airportCode
    }
    if (!payload.flightCode || !payload.airport) { return; }
    this.THCService.getFlightSchTime(payload).subscribe({
      next: (response: any) => {
        if (response) {
          this.challanService.challanForm.patchValue({ flightScheduleTime: response?.schTime })
        }
      },
      error: (err) => {
        this.sweetAlertService.error(err.error.message)
      }
    });
  }

  onFileSelected(event: any) {
    const file = event.target.files[0];
    if (!file) return;
    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'application/pdf', 'application/vnd.ms-excel', // .xls
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
    // Validate file type
    if (!allowedTypes.includes(file.type)) {
      this.sweetAlertService.error("Please upload a valid file (Image or PDF or Excel)");
      event.target.value = ''; // reset file input
      return;
    }
    this.challanService.selectedFile = file;
    this.selectedFileName = file.name;
    this.isImageFile = file.type.startsWith('image');
    if (this.isImageFile) {
      const reader = new FileReader();
      reader.onload = () => {
        this.previewUrl = reader.result as string;
      };
      reader.readAsDataURL(file);
    } else {
      this.previewUrl = null;
    }
    this.challanService.challanForm.patchValue({ loadingSlipAttachment: file });
  }

  triggerFileInput() { if (this.fileInput?.nativeElement) this.fileInput.nativeElement.click(); }

  removeAttachment() {
    this.challanService.selectedFile = null;
    this.previewUrl = null;
    this.selectedFileName = null;
    this.isImageFile = false;
    this.challanService.challanForm.patchValue({ loadingSlipAttachment: null });
  }

  getDeliveryZoneData() {
    this.THCService.getDeliveryDetail(this.docketService.loginUserList.LocationCode).subscribe({
      next: (response: any) => {
        if (response) {
          this.deliveryZoneData = response;
        }
      }
    });
  }

  getApprovedByData(event?: any) {
    const searchText = event?.term;
    if (!searchText || searchText.length < 3) {
      this.approvalList = [];
      this.notApprovalValue = 'Please enter at least 3 characters';
      return;   // IMPORTANT: stop the function here
    }
    const payload = {
      searchTerm: searchText
    }
    this.notApprovalValue = 'searching...'
    this.THCService.getUserList(payload).subscribe({
      next: (response: any) => {
        if (response) {
          this.approvalList = response;
          this.notApprovalValue = 'No matches found';
        } else {
          this.notApprovalValue = '';
        }
      },
    });
  }

  getDeliveryAgents() {
    this.THCService.getDeliveryAgents(this.docketService.loginUserList.LocationCode).subscribe({
      next: (response: any) => {
        if (response) {
          this.deliveryAgentsList = response.data;

        }
      }
    });
  }

  isFieldReadonly(): boolean {
    return (this.challanService.filterList?.DRSType === 'Y' && !!this.challanService.challanForm?.value?.deliveryAgent && this.challanService.isAgentSelected);
  }

  getDeliveryAgentByCodeList(code: any) {
    this.challanService.challanForm.patchValue({
      DeliveryAgentName: code.text
    });
    this.deliveryAgentService.getDeliveryAgentByCodeList(code.id).subscribe({
      next: (response) => {
        if (response && response.data) {
          if (!response.data.isnewda) {
            // this.getVehicleType('O');
            this.challanService.isAgentSelected = true;
            this.getPANnumberData(response.data.businessAssociateVendor);
            const exists = this.vehicleNoList?.some(
              (v: any) => v.value === response.data.vehicleNo
            );
            if (!exists && response.data.vehicleNo) {
              this.vehicleNoList = [
                ...this.vehicleNoList,
                { text: response.data.vehicleNo, value: response.data.vehicleNo }
              ];
            }
            this.isPatching = true;
            // Use setTimeout to avoid NG0100 error
            var vehicleType = this.vehicleTypeList.find((d => d.typeCode === response.data.fTlType));
            console.log(vehicleType, 'fTLType')
            console.log(response.data.fTlType, 'vehicleType')
            setTimeout(() => {
              let vendorName = response.data.businessAssociateVendor;
              if (response.data.businessAssociatecode) {
                const idx = response.data.businessAssociatecode.indexOf(':');
                if (idx !== -1) {
                  vendorName = response.data.businessAssociatecode.substring(idx + 1).trim();
                }
              }

              // 1 PATCH BASIC DATA IMMEDIATELY
              this.challanService.challanForm.patchValue({
                deliveryAgentMoNo: response.data.deliveryAgentMobile,
                vendorType: response.data.vendor_Type,
                vendorCode: response.data.businessAssociateVendor,
                vendorName: vendorName,
                vehicleNO: response.data.vehicleNo,
                fTLType: response.data.fTlType || '',
                vehicleType: response.data.vehicleType,
                eNGINENO: response.data.engineNo,
                cHASISNO: response.data.chassisNo,
                rCBOOKNO: response.data.rcBookNo,
                // permitDate:this.datePipe.transform(response.data.permitValidityDate, "dd MMMM yyyy"),
                fitnessDate: this.datePipe.transform(response.data.fitnessValidityDate, "dd MMMM yyyy"),
                insuranceDate: this.datePipe.transform(response.data.insuranceValidityDate, "dd MMMM yyyy"),
                driver1Licence: response.data.licenseNo,
                d1_DOB: this.datePipe.transform(response.data.dateOfBirth, "dd MMMM yyyy"),
                driver1RTONo: response.data.issueByRTO,
                driver1LicenceValDate: this.datePipe.transform(response.data.licenseValidityDate, "dd MMMM yyyy"),
                registrationDate: this.datePipe.transform(response.data.registrationDate, "dd MMMM yyyy"),
                driver1Name: response.data.driverName
              });
              if (response.data.vehicleType) {
                this.onChangeFTLType(response.data.vehicleType);
              }
              this.challanService.challanForm.patchValue({ ISNEWDA: false });
              this.isPatching = false;
              this.challanService.getVendorsList(response.data.vendor_Type);
              this.avalabledocketinPRS();
            }, 0);
          } else {
            this.challanService.challanForm.patchValue({ ISNEWDA: true });
            this.challanService.isAgentSelected = false;
            this.challanService.challanForm.patchValue({
              deliveryAgentMoNo: response.data.deliveryAgentMobile,
              vendorType: null,
              vendorCode: null,
              vendorName: null,
              vehicleNO: null,
              fTLType: null,
              eNGINENO: null,
              cHASISNO: null,
              rCBOOKNO: null,
              fitnessDate: null,
              // permitDate:null,
              insuranceDate: null,
              driver1Licence: null,
              d1_DOB: null,
              driver1RTONo: null,
              driver1LicenceValDate: null,
              registrationDate: null,
              driver1Name: null,
              vehicleType: null,
              vehicleCapacity: 0
            });
            this.isPatching = false;
          }
        }
      }
    });
  }



  getVehicleTypeCodeByName(ftlName: string): string | null {
    if (!ftlName) return null;

    const vehicleName = ftlName.split(':')[1]?.trim();
    const match = this.vehicleTypeList?.find(
      (v: any) => v.type_Name.toLowerCase() === vehicleName?.toLowerCase()
    );

    return match ? match.typeCode : null;
  }

  onChangeApprovalList() {
    this.approvalList = [];
    this.notApprovalValue = 'Please enter at least 3 characters';
  }

  onFocus(chargeCode: string) {
    const control = this.challanService.challanForm.get(chargeCode);
    if (control?.value === 0) {
      control.setValue(null);
    }
  }

  openPopup(item: any) {
    if (item.value.Message !== 'E-Way Bill Date Expired') {
      return;
    }
    this.getInvoiceDetail(item.value.DOCKNO)
    const modalElement = document.getElementById('showModal');
    if (modalElement) {
      this.modalInstance = new Modal(modalElement);
      this.modalInstance.show();
    }
  }

  getInvoiceDetail(docketNo: string) {
    this.THCService.getDocketInvoiceDetails(docketNo).subscribe({
      next: (response: any) => {
        if (response) {
          const data = response[0];

          this.EwaybillForm.patchValue({
            ...data,
            eWayBillExpiredDate: data.eWayBillExpiredDate
              ? new Date(data.eWayBillExpiredDate)
              : null
          });
        }
      },
      error: (err) => {
        this.sweetAlertService.error(err.error.message)
      }
    });
  }

  onSubmitEwayBillDetail() {
    const payload = {
      ...this.EwaybillForm.value,
      empCode: this.docketService.loginUserList.UserId
    }
    this.THCService.onSubmitEwaybill(payload).subscribe({
      next: (response: any) => {
        if (response.status) {
          this.sweetAlertService.success('E-Waybill Extended Successfully!!');
          if (this.modalInstance) {
            this.modalInstance.hide();
          }
          this.avalabledocketinPRS();
        }
      },
      error: (err) => {
        this.sweetAlertService.error(err.error.message)
      }
    });
  }

  rowVendorList: any[][] = [];
  headerVendorList: any[] = [];
  public headerVendor: any = null;

  onHeaderHccVendorTypeChange(event: any) {
    this.headerVendor = null;
    this.vendorChargeHelper.handleHeaderHccVendorTypeChange(
      event?.codeId || event,
      this.challanService.avalabledocket,
      this.rowVendorList,
      (list: any[]) => this.headerVendorList = list,
      undefined,
      undefined,
      undefined,
      undefined,
      'L'
    );

    const type = event?.codeId || event;
    this.challanService.avalabledocket.controls.forEach((group: any) => {
      group.get('NewRate')?.patchValue(0);
      const vendorCodeCtrl = group.get('luVendorCode');
      const rateTypeCtrl = group.get('rateType');
      if (type && type !== 'XX9') {
        vendorCodeCtrl?.setValidators([Validators.required]);
        rateTypeCtrl?.setValidators([Validators.required]);
      } else {
        vendorCodeCtrl?.clearValidators();
        rateTypeCtrl?.clearValidators();
      }
      vendorCodeCtrl?.updateValueAndValidity({ emitEvent: false });
      rateTypeCtrl?.updateValueAndValidity({ emitEvent: false });
    });
  }

  onHeaderVendorChange(event: any) {
    this.vendorChargeHelper.handleHeaderVendorChange(
      event?.value || event,
      this.challanService.avalabledocket,
      'luVendorCode',
      'L',
      this.challanService?.filterList?.chrgType || 'P',
      'rateType',
      'NewRate',
      'luVendorTyp'
    );
  }

  onHeaderRateTypeChange(event: any) {
    this.challanService.avalabledocket.controls.forEach((ctrl: any) => {
      if (ctrl.value.luVendorTyp !== 'XX5' && ctrl.value.luVendorTyp !== 'XX9') {
        ctrl.patchValue({ rateType: event?.codeId || event });
      }
    });
  }

  onHccVendorTypeChange(event: any, index: number) {
    this.vendorChargeHelper.handleRowVendorTypeChange(
      event?.codeId || event,
      index,
      this.challanService.avalabledocket,
      this.rowVendorList,
      undefined,
      undefined,
      undefined,
      undefined,
      'L'
    );

    const group = this.challanService.avalabledocket.at(index);
    group.get('NewRate')?.patchValue(0);
    const vendorCodeCtrl = group.get('luVendorCode');
    const rateTypeCtrl = group.get('rateType');
    const type = event?.codeId || event;
    if (type && type !== 'XX9') {
      vendorCodeCtrl?.setValidators([Validators.required]);
      rateTypeCtrl?.setValidators([Validators.required]);
    } else {
      vendorCodeCtrl?.clearValidators();
      rateTypeCtrl?.clearValidators();
    }
    vendorCodeCtrl?.updateValueAndValidity({ emitEvent: false });
    rateTypeCtrl?.updateValueAndValidity({ emitEvent: false });
  }

  onRowVendorChange(event: any, index: number) {
    this.vendorChargeHelper.handleRowVendorCodeChange(
      event?.value || event?.vendor_Code || event,
      index,
      this.challanService.avalabledocket,
      'L',
      this.challanService?.filterList?.chrgType || 'P',
      'rateType',
      'NewRate'
    );
  }

  onBack() {
    this.router.navigate(['Operation/THCList']);
  }
}
