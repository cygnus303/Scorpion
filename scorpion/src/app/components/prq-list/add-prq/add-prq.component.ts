import { CommonModule ,DatePipe} from '@angular/common';
import { Component, EventEmitter, Output, TemplateRef, ViewChild } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgSelectModule } from '@ng-select/ng-select';
import { BasicDetailService } from 'app/shared/services/basic-detail.service';
import { DocketService } from 'app/shared/services/docket.service';
import { DynamicDataService } from 'app/shared/services/dynamic-data.service';
import { LoadingSheetApiService } from 'app/shared/services/loading-sheet-api.service';
import { PrqService } from 'app/shared/services/prq.service';
import { SweetAlertService } from 'app/shared/services/sweet-alert.service';
import { BsDatepickerModule } from 'ngx-bootstrap/datepicker';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import { debounceTime, Subject } from 'rxjs';

@Component({
  selector: 'app-add-prq',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, NgSelectModule, BsDatepickerModule, CommonModule],
  providers: [BsModalService],
  templateUrl: './add-prq.component.html',
  styleUrl: './add-prq.component.scss'
})
export class AddPrqComponent {
  @ViewChild('Templatepod', { static: true }) Templatepod!: TemplateRef<any>;
  public modalRef!: BsModalRef;
  public branchList :any;
  public PRQType: string = '';
  public transportModes: any[] = [];
  public coldChainCategories: any[] = [
    { name: 'Chiller', value: 'Chiller' },
    { name: 'Refer', value: 'Refer' }
  ];

  public emailData: any[] = [];
  public customerData: any[] = [];
  public isCustomerLoading: boolean = false;
  public isEmailLoading: boolean = false;
  public isPincodeLoading: boolean = false;
  public isDestPincodeLoading: boolean = false;
  public customerNotFoundText: string = 'Please enter 3 more characters';
  public emailNotFoundText: string = 'Please enter 3 more characters';
  public pincodeNotFoundText: string = 'Please enter 2 more characters';
  public destPincodeNotFoundText: string = 'Please enter 2 more characters';
  public consignorPincodeData: any[] = [];
  public isConsignorPincodeLoading: boolean = false;
  public consignorPincodeSearchSubject: Subject<string> = new Subject<string>();
  public consignorPincodeNotFoundText: string = 'Please enter 2 more characters';
  public consigneePincodeData: any[] = [];
  public isConsigneePincodeLoading: boolean = false;
  public consigneePincodeSearchSubject: Subject<string> = new Subject<string>();
  public consigneePincodeNotFoundText: string = 'Please enter 2 more characters';
  public searchSubject: Subject<string> = new Subject<string>();
  public customerSearchSubject: Subject<string> = new Subject<string>();
  public pincodeSearchSubject: Subject<string> = new Subject<string>();
  public destPincodeSearchSubject: Subject<string> = new Subject<string>();
  public prqForm!: FormGroup;
  public pincodeData: any[] = [];
  public destPincodeData: any[] = [];
  public fleetTypeData: any[] = [];
  public serviceData: any[] = [];
  public PRQNo: any;
  public minDate = new Date();
  public vehicleCountList = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, text: (i + 1).toString() }));
  public isSubmitting: boolean = false;
  public branchSearchSubject: Subject<string> = new Subject<string>();
  public isBranchLoading: boolean = false;
  public allPaybaseData: any[] = [];
  public paybaseData: any[] = [];
  public allowedPaybasList: any = null;
  public contractErrorMsg: string = '';
  public isODARateMapped: boolean = true;
  public odaValidationMessage: string = '';
  @Output() dataEmitter: EventEmitter<string> = new EventEmitter<string>();

  constructor(
    private modalService: BsModalService,
    private sweetAlertService: SweetAlertService,
    public docketService: DocketService,
    private prqService: PrqService,
    private basicDetailService: BasicDetailService,
    private dynamicDataService: DynamicDataService,
    private loadingSheetApiService: LoadingSheetApiService,
    private datePipe:DatePipe
  ) { }

  ngOnInit(): void {
    const saved = localStorage.getItem("loginUserList");
    if (saved) {
      this.docketService.loginUserList = JSON.parse(saved);
      this.docketService.Location = this.docketService.loginUserList.LocationCode;
      this.docketService.BaseUserCode = this.docketService.loginUserList.UserId;
      this.docketService.baseUsername = this.docketService.loginUserList.BaseUserName;
    }
    this.initForm();
    // Branch Search Subscription
    this.branchSearchSubject.pipe(debounceTime(400)).subscribe((term: any) => {
      if (typeof term === 'string' && term.trim()) {
        this.getLocations(term);
      }
    });
    this.getBillingTypeData();

    // Customer Search Subscription
    this.customerSearchSubject.pipe(debounceTime(400)).subscribe((term: string) => {
      if (term?.trim() && term.length >= 3) {
        this.isCustomerLoading = true;
        this.prqService.getCustomerList(term).subscribe({
          next: (res: any) => {
            this.customerData = res?.data || [];
            this.isCustomerLoading = false;
          },
          error: () => {
            this.customerData = [];
            this.isCustomerLoading = false;
          }
        });
      } else {
        this.customerData = [];
        this.isCustomerLoading = false;
      }
    });

    // Pickup Pincode Search Subscription
    this.pincodeSearchSubject.pipe(debounceTime(400)).subscribe((term: string) => {
      if (term?.trim() && term.length >= 3) {
        this.getPincodeData(term, 'pickup');
      } else {
        this.pincodeData = [];
        this.pincodeNotFoundText = 'Please enter 3 more characters';
      }
    });

    // Destination Pincode Search Subscription
    this.destPincodeSearchSubject.pipe(debounceTime(400)).subscribe((term: string) => {
      if (term?.trim() && term.length >= 3) {
        this.getPincodeData(term, 'delivery');
      } else {
        this.destPincodeData = [];
        this.destPincodeNotFoundText = 'Please enter 3 more characters';
      }
    });

    // Consignor Pincode Search Subscription
    this.consignorPincodeSearchSubject.pipe(debounceTime(400)).subscribe((term: string) => {
      if (term?.trim() && term.length >= 2) {
        this.getPincodeData(term, 'consignor');
      } else {
        const currentVal = this.prqForm.get('consignorPin')?.value;
        const currentItem = this.consignorPincodeData.find((d: any) => d.Value === currentVal);
        this.consignorPincodeData = currentItem ? [currentItem] : [];
        this.consignorPincodeNotFoundText = 'Please enter 3 more characters';
      }
    });

    // Consignee Pincode Search Subscription
    this.consigneePincodeSearchSubject.pipe(debounceTime(400)).subscribe((term: string) => {
      if (term?.trim() && term.length >= 2) {
        this.getPincodeData(term, 'consignee');
      } else {
        const currentVal = this.prqForm.get('consigneePin')?.value;
        const currentItem = this.consigneePincodeData.find((d: any) => d.Value === currentVal);
        this.consigneePincodeData = currentItem ? [currentItem] : [];
        this.consigneePincodeNotFoundText = 'Please enter 3 more characters';
      }
    });
  }

  getPincodeData(term: string, type: 'pickup' | 'delivery' | 'consignor' | 'consignee') {
    const payload = {
      "FilterJson": {
        "ReportId": "223",
        "Prefix": term
      }
    };

    if (type === 'pickup') {
      this.isPincodeLoading = true;
      this.pincodeNotFoundText = 'Loading...';
    } else if (type === 'delivery') {
      this.isDestPincodeLoading = true;
      this.destPincodeNotFoundText = 'Loading...';
    } else if (type === 'consignor') {
      this.isConsignorPincodeLoading = true;
      this.consignorPincodeNotFoundText = 'Loading...';
    } else if (type === 'consignee') {
      this.isConsigneePincodeLoading = true;
      this.consigneePincodeNotFoundText = 'Loading...';
    }

    this.dynamicDataService.getDynamicData(payload).subscribe({
      next: (res: any) => {
        const data = res.Table1 || [];
        if (type === 'pickup') {
          this.pincodeData = data;
          this.isPincodeLoading = false;
          if (data.length === 0) this.pincodeNotFoundText = 'No pincode found';
        } else if (type === 'delivery') {
          this.destPincodeData = data;
          this.isDestPincodeLoading = false;
          if (data.length === 0) this.destPincodeNotFoundText = 'No pincode found';
        } else if (type === 'consignor') {
          const currentVal = this.prqForm.get('consignorPin')?.value;
          const currentItem = this.consignorPincodeData.find((d: any) => d.Value === currentVal);
          this.consignorPincodeData = data;
          if (currentItem && !this.consignorPincodeData.some((d: any) => d.Value === currentVal)) {
            this.consignorPincodeData = [currentItem, ...this.consignorPincodeData];
          }
          this.isConsignorPincodeLoading = false;
          if (data.length === 0) this.consignorPincodeNotFoundText = 'No pincode found';
        } else if (type === 'consignee') {
          const currentVal = this.prqForm.get('consigneePin')?.value;
          const currentItem = this.consigneePincodeData.find((d: any) => d.Value === currentVal);
          this.consigneePincodeData = data;
          if (currentItem && !this.consigneePincodeData.some((d: any) => d.Value === currentVal)) {
            this.consigneePincodeData = [currentItem, ...this.consigneePincodeData];
          }
          this.isConsigneePincodeLoading = false;
          if (data.length === 0) this.consigneePincodeNotFoundText = 'No pincode found';
        }
      },
      error: () => {
        if (type === 'pickup') {
          this.pincodeData = [];
          this.isPincodeLoading = false;
          this.pincodeNotFoundText = 'Error fetching data';
        } else if (type === 'delivery') {
          this.destPincodeData = [];
          this.isDestPincodeLoading = false;
          this.destPincodeNotFoundText = 'Error fetching data';
        } else if (type === 'consignor') {
          this.consignorPincodeData = [];
          this.isConsignorPincodeLoading = false;
          this.consignorPincodeNotFoundText = 'Error fetching data';
        } else if (type === 'consignee') {
          this.consigneePincodeData = [];
          this.isConsigneePincodeLoading = false;
          this.consigneePincodeNotFoundText = 'Error fetching data';
        }
      }
    });
  }

  getLocations(term: string) {
    this.isBranchLoading = true;
    this.loadingSheetApiService.getLocationList(term).subscribe({
      next: (response: any) => {
        if (response && response.success) {
          this.branchList = response.data.map((item: any) => ({
            locCode: item.id,
            locName: `${item.id}: ${item.text}`,
          }));
        } else {
          this.branchList = [];
        }
        this.isBranchLoading = false;
      },
      error: () => {
        this.branchList = [];
        this.isBranchLoading = false;
      }
    });
  }

  getBillingTypeData() {
    this.basicDetailService.getGeneralMasterList('PAYTYP', null, null).subscribe({
      next: (response) => {
        if (response.success) {
          this.allPaybaseData = response.data || [];
          if (this.allowedPaybasList) {
            this.filterPaybase(this.allowedPaybasList);
          } else {
            this.paybaseData = response.data || [];
          }
        }
      }
    });
  }

  showPopup(prqNo?: string) {
    this.PRQNo = prqNo;
    this.initForm();
    // this.getContract();
    this.getFleetType()
    this.modalRef = this.modalService.show(this.Templatepod, {
      backdrop: 'static',
      class: 'modal-lg modal-dialog-centered'
    });
    if (prqNo) {
      this.editPRQ(prqNo);
    }
  }

  rebuildForm() {
    const ewayBill = this.prqForm.get('ewayBill')?.value;
    const serviceType = this.prqForm.get('service_Type')?.value;

    this.initForm();

    this.prqForm.patchValue({
      ewayBill: ewayBill,
      service_Type: serviceType
    });

    this.customerData = [];
    this.pincodeData = [];
    this.destPincodeData = [];
    this.allowedPaybasList = null;
    this.contractErrorMsg = '';
    this.isODARateMapped = true;
    this.odaValidationMessage = '';
    this.paybaseData = [...this.allPaybaseData];
  }

  initForm() {
    const now = new Date();
    const currentTime = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

    this.prqForm = new FormGroup({
      indentNo: new FormControl(null),
      groupCode: new FormControl(null),
      customerCode: new FormControl(null, Validators.required),
      prqDate: new FormControl(new Date(), Validators.required),
      prqTime: new FormControl(currentTime, Validators.required),
      pkgs: new FormControl(null, Validators.required),
      fleetType: new FormControl(null),
      weight: new FormControl('', Validators.required),
      ftlType: new FormControl(null),
      service_Type: new FormControl(null, Validators.required),
      pinCode: new FormControl(null, Validators.required), // Pickup Pin Code
      desPincode: new FormControl(null),
      // consigneeNameAdd: new FormControl('', Validators.required), // Delivery Address
      branchCode: new FormControl(''), // Pickup Branch
      customer_Name: new FormControl(''),
      desBranchCode: new FormControl(''), // Destination Branch
      ewayBill: new FormControl('without'),
      fromCity: new FormControl('', Validators.required),
      fromCityCode: new FormControl(''),
      transportMode: new FormControl(null, Validators.required),
      coldChainCategory: new FormControl(null),
      tempRange: new FormControl(''),
      ewayBillNo: new FormControl(''),
      ewayBillDate: new FormControl(''),
      ewayExpDate: new FormControl(''),
      invoiceNo: new FormControl(''),
      invoiceDate: new FormControl(''),
      invoiceValue: new FormControl(''),
      consignorName: new FormControl(''),
      consigneeName: new FormControl(''),
      consignorAddress: new FormControl(''),
      consigneeAddress: new FormControl(''),
      consignorPin: new FormControl(null),
      consigneePin: new FormControl(null),
      consigneeContactNo:new FormControl(null),
      PickupBranch:new FormControl(null, Validators.required),
      payBase:new FormControl(null,Validators.required),
      contractID:new FormControl(null),
      consignorContactNo:new FormControl(null,[Validators.required, Validators.pattern('^[0-9]{10}$')])
    });

    this.prqForm.get('service_Type')?.valueChanges.subscribe((val) => {
      const ftlControl = this.prqForm.get('ftlType');
      if (val === 'FTL') {
        ftlControl?.setValidators(Validators.required);
      } else {
        ftlControl?.clearValidators();
      }
      ftlControl?.updateValueAndValidity();
    });

    this.prqForm.get('ewayBill')?.valueChanges.subscribe((val) => {
      const ewayFields = ['ewayBillNo', 'ewayBillDate', 'ewayExpDate', 'invoiceNo', 'invoiceDate', 'invoiceValue'];
      ewayFields.forEach(field => {
        const control = this.prqForm.get(field);
        if (val === 'with') {
          control?.setValidators(Validators.required);
        } else {
          control?.clearValidators();
        }
        control?.updateValueAndValidity();
      });
    });
  }

  onClose() {
    this.modalRef.hide();
    this.initForm();
    this.customerData = [];
    this.customerNotFoundText = 'Please enter 3 more characters';
    this.emailData = [];
    this.emailNotFoundText = 'Please enter 3 more characters';
    this.pincodeData = [];
    this.destPincodeData = [];
    this.consignorPincodeData = [];
    this.consigneePincodeData = [];
    this.pincodeNotFoundText = 'Please enter 3 more characters';
    this.destPincodeNotFoundText = 'Please enter 3 more characters';
    this.consignorPincodeNotFoundText = 'Please enter 3 more characters';
    this.consigneePincodeNotFoundText = 'Please enter 3 more characters';
    this.allowedPaybasList = null;
    this.contractErrorMsg = '';
    this.isODARateMapped = true;
    this.odaValidationMessage = '';
    this.paybaseData = [...this.allPaybaseData];
  }

  onChangePincode(event: any) {
    this.pincodeData = [];
    this.pincodeNotFoundText = 'Please enter 3 more characters';
    if (!event) {
      this.prqForm.patchValue({
        branchCode: '',
        fromCity: '',
        fromCityCode: '',
        PickupBranch: null,
        consignorPin: null
      });
      return;
    }

    const pinVal = event?.Value || event;
    const pinText = event?.Text || event?.Value || event;
    const pinObj = { Text: pinText, Value: pinVal };

    const exists = this.consignorPincodeData.some((item: any) => item.Value === pinVal);
    if (!exists) {
      this.consignorPincodeData = [pinObj, ...this.consignorPincodeData];
    }
    this.prqForm.patchValue({
      consignorPin: pinVal
    });

    this.prqService.getBranchCityFromPincode(pinVal).subscribe((res: any) => {
      if (res.success && res.data && res.data.length > 0) {
        const loc = res.data[0];
        if (loc.locCode) {
          this.getLocations(loc.locCode);
        }
        this.prqForm.patchValue({
          branchCode: loc.branch,
          fromCity: loc.city,
          fromCityCode: loc.cityCode,
          PickupBranch: loc.locCode
        });
      }
    });
  }

  onChangeDestPincode(event: any) {
    this.destPincodeData = [];
    this.destPincodeNotFoundText = 'Please enter 3 more characters';
    if (!event) {
      this.prqForm.patchValue({
        desBranchCode: '',
        consigneePin: null
      });
      this.isODARateMapped = true;
      this.odaValidationMessage = '';
      return;
    }

    const pinVal = event?.Value || event;
    const pinText = event?.Text || event?.Value || event;
    const pinObj = { Text: pinText, Value: pinVal };

    const exists = this.consigneePincodeData.some((item: any) => item.Value === pinVal);
    if (!exists) {
      this.consigneePincodeData = [pinObj, ...this.consigneePincodeData];
    }
    this.prqForm.patchValue({
      consigneePin: pinVal
    });
    this.checkODARate(pinVal);

    this.prqService.getBranchCityFromPincode(pinVal).subscribe((res: any) => {
      if (res.success && res.data && res.data.length > 0) {
        const loc = res.data[0];
        this.prqForm.patchValue({
          desBranchCode: loc.branch
        });
      }
    });
  }

  onCustomerSelect(event: any) {
    this.contractErrorMsg = '';
    this.isODARateMapped = true;
    this.odaValidationMessage = '';
    if (event && event.text) {
      this.prqForm.patchValue({
        customer_Name: event.text,
        payBase: null,
        transportMode: null,
        service_Type: null,
        ftlType: null,
        coldChainCategory: null,
        tempRange: ''
      });
    } else {
      this.prqForm.patchValue({
        customer_Name: '',
        payBase: null,
        transportMode: null,
        service_Type: null,
        ftlType: null,
        coldChainCategory: null,
        tempRange: ''
      });
      this.allowedPaybasList = null;
      this.paybaseData = [...this.allPaybaseData];
      this.serviceData = [];
      this.transportModes = [];
      return;
    }
    this.allowedPaybasList = null;
    this.serviceData = [];
    this.transportModes = [];
    this.getContract(event?.id, '');
  }

  filterPaybase(paybasSource: any) {
    if (!paybasSource) return;

    let allowedList: string[] = [];
    if (typeof paybasSource === 'string') {
      allowedList = paybasSource.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
    } else if (Array.isArray(paybasSource)) {
      paybasSource.forEach(item => {
        if (typeof item === 'string') {
          allowedList.push(...item.split(',').map(s => s.trim().toUpperCase()).filter(Boolean));
        } else if (item) {
          const val = (item.codeId || item.codeDesc || item.paybas || item.PayBas || '').toString().trim().toUpperCase();
          if (val) allowedList.push(val);
        }
      });
    }

    if (this.allPaybaseData && this.allPaybaseData.length > 0) {
      const filtered = this.allPaybaseData.filter((item: any) => {
        const id = (item.codeId || '').toString().trim().toUpperCase();
        const desc = (item.codeDesc || '').toString().trim().toUpperCase();
        return allowedList.some(a => a === id || a === desc || desc.includes(a) || id.includes(a));
      });

      if (filtered.length > 0) {
        this.paybaseData = filtered;
      } else {
        this.paybaseData = allowedList.map(a => ({ codeId: a, codeDesc: a }));
      }
    } else {
      this.paybaseData = allowedList.map(a => ({ codeId: a, codeDesc: a }));
    }

    const current = this.prqForm.get('payBase')?.value;
    if (current && !this.paybaseData.some(p => p.codeId === current)) {
      this.prqForm.patchValue({ payBase: null });
    }

    if (this.paybaseData.length === 1) {
      const singlePay = this.paybaseData[0].codeId;
      if (current !== singlePay) {
        this.prqForm.patchValue({ payBase: singlePay });
        const customerId = this.prqForm.get('customerCode')?.value;
        if (customerId) {
          this.getContract(customerId, singlePay);
        }
      }
    }
  }

  onPayBasChange(event: any) {
    this.contractErrorMsg = '';
    this.isODARateMapped = true;
    this.odaValidationMessage = '';
    this.prqForm.patchValue({
      transportMode: null,
      service_Type: null,
      ftlType: null,
      coldChainCategory: null,
      tempRange: ''
    });
    const paybas = event ? (event.codeId || (typeof event === 'string' ? event : '')) : '';
    if (!paybas) {
      this.serviceData = [];
      this.transportModes = [];
      return;
    }
    const customerId = this.prqForm.get('customerCode')?.value;
    if (customerId) {
      this.getContract(customerId, paybas);
    }
  }

  onColdChainCategoryChange(event?: any) {
    const category = event?.value || event?.target?.value || (typeof event === 'string' ? event : null) || this.prqForm.get('coldChainCategory')?.value;
    if (category === 'Chiller') {
      this.prqForm.patchValue({ tempRange: '0°C to 25°C' });
    } else if (category === 'Refer') {
      this.prqForm.patchValue({ tempRange: '-0°C to -18°C' });
    } else {
      this.prqForm.patchValue({ tempRange: '' });
    }
  }

  getTransportModes(searchText: string | null = null, mode: any) {
    this.basicDetailService.getGeneralMasterList('TRN', '', '').subscribe({
      next: (response: any) => {
        if (response) {
          this.transportModes = response.data.filter((item: any) => mode.includes(item.codeDesc));
          if (this.transportModes.length === 1) {
            this.prqForm.patchValue({ transportMode: this.transportModes[0].codeId });
          }
        }
      },
      error: (response: any) => {
        this.sweetAlertService.error(response);
      },
    });
  }

  getContract(customerId?: any, paybas?: any) {
    const custCode = customerId || this.prqForm.get('customerCode')?.value;
    const paybasValue = paybas !== undefined && paybas !== null ? paybas : (this.prqForm.get('payBase')?.value || '');
    if (!custCode) {
      return;
    }

    const isPaybasBlank = !paybasValue || paybasValue.toString().trim() === '';

    this.prqService.getContractDetail(custCode, paybasValue).subscribe({
      next: (response: any) => {
        if (response && response.data && response.data.length > 0) {
          const item = response.data[0];
          const contractId = (item.contractId || '').toString().trim();
          const serviceTypesStr = item.serviceTypes || '';
          const transportTypesStr = item.transportTypes || '';
          const custcatStr = (item.custcat || item.payBas || '').toString().trim().toUpperCase();
          const custcatList = custcatStr.split(',').map((c: string) => c.trim()).filter(Boolean);

          this.prqForm.patchValue({
            contractID: item.contractId || ''
          });

          if (this.prqForm.get('desPincode')?.value) {
            this.checkODARate();
          }

          const hasP02 = custcatList.includes('P02') || (paybasValue && paybasValue.toString().trim().toUpperCase() === 'P02');
          const hasNonP02 = custcatList.some((c: string) => c !== 'P02');
          const isOnlyP02 = custcatList.length > 0 && custcatList.every((c: string) => c === 'P02');
          const isP02Selected = paybasValue && paybasValue.toString().trim().toUpperCase() === 'P02';

          if (!contractId && hasP02 && hasNonP02) {
            this.contractErrorMsg = 'No active TBB contract found for this customer';
            if (isPaybasBlank) {
              let paybasDataFromApi = item.custcat || item.payBas || '';

              if (!paybasDataFromApi && response.data.length > 1) {
                const allPay = response.data.map((d: any) => d.custcat || d.payBas).filter(Boolean);
                if (allPay.length > 0) {
                  paybasDataFromApi = allPay;
                }
              }

              if (paybasDataFromApi) {
                this.allowedPaybasList = paybasDataFromApi;
                this.filterPaybase(paybasDataFromApi);
              }
              return;
            }
          }

          // 2. Jo specific P02 select karyu hoy ane contractId nathi:
          if (!contractId && isP02Selected) {
            const errorMsg = 'No active TBB contract found for this customer';
            this.contractErrorMsg = errorMsg;
            this.sweetAlertService.error(errorMsg);
            this.prqForm.patchValue({
              payBase: null,
              transportMode: null,
              service_Type: null,
              ftlType: null,
              coldChainCategory: null,
              tempRange: ''
            });
            this.serviceData = [];
            this.transportModes = [];
            return;
          }

          // 3. Jo fakt P02 j chhe (bijo koi custcat nathi) ane contractId nathi:
          if (!contractId && isOnlyP02) {
            const errorMsg = 'No active contract';
            this.contractErrorMsg = errorMsg;
            this.sweetAlertService.error(errorMsg);
            this.prqForm.patchValue({
              payBase: null,
              transportMode: null,
              service_Type: null,
              ftlType: null,
              coldChainCategory: null,
              tempRange: ''
            });
            this.serviceData = [];
            this.transportModes = [];
            if (isPaybasBlank) {
              this.paybaseData = [];
            }
            return;
          }

          // 2. Jo P02 sivay na custcat aave to paybas nu dropdown bind thavu joia
          if (isPaybasBlank && hasNonP02) {
            let paybasDataFromApi = item.custcat || item.payBas || '';

            if (!paybasDataFromApi && response.data.length > 1) {
              const allPay = response.data.map((d: any) => d.custcat || d.payBas).filter(Boolean);
              if (allPay.length > 0) {
                paybasDataFromApi = allPay;
              }
            }

            if (paybasDataFromApi) {
              this.allowedPaybasList = paybasDataFromApi;
              this.filterPaybase(paybasDataFromApi);
            }
            this.contractErrorMsg = '';

            // Jo contractId nathi ane initial load (paybas blank) chhe, to aagal return kari devu jethi error na aave
            if (!contractId && serviceTypesStr.trim() === '' && transportTypesStr.trim() === '') {
              return;
            }
          }

          if (serviceTypesStr.trim() === '' && transportTypesStr.trim() === '') {
            const errorMsg = paybasValue
              ? `Contract is not available for this customer in selected PayBasis (${paybasValue}).`
              : 'Contract details are not available for this customer. Cannot proceed with PRQ generation.';
            this.contractErrorMsg = errorMsg;
            this.sweetAlertService.error(errorMsg);
            this.prqForm.patchValue({
              payBase: null,
              transportMode: null,
              service_Type: null,
              ftlType: null,
              coldChainCategory: null,
              tempRange: ''
            });
            this.serviceData = [];
            this.transportModes = [];
            if (isPaybasBlank) {
              this.paybaseData = [];
            }
            return;
          }

          this.contractErrorMsg = '';

          // Only filter PayBas dropdown if paybas in request was null or blank!
          if (isPaybasBlank) {
            let paybasDataFromApi = item.custcat || '';

            if (!paybasDataFromApi) {
              paybasDataFromApi = item.payBas || '';
            }

            if (!paybasDataFromApi && response.data.length > 1) {
              const allPay = response.data.map((d: any) => d.custcat || d.payBas).filter(Boolean);
              if (allPay.length > 0) {
                paybasDataFromApi = allPay;
              }
            }

            if (paybasDataFromApi) {
              this.allowedPaybasList = paybasDataFromApi;
              this.filterPaybase(paybasDataFromApi);
            }
          }

          if (transportTypesStr) {
            this.getTransportModes('', transportTypesStr);
          } else {
            this.transportModes = [];
          }

          if (serviceTypesStr) {
            this.serviceData = serviceTypesStr.split(',').map((s: string) => ({ name: s.trim(), value: s.trim() })).filter((s: any) => s.value !== '');
            if (this.serviceData.length === 1) {
              this.prqForm.patchValue({ service_Type: this.serviceData[0].value });
            }
          } else {
            this.serviceData = [];
          }
        } else {
          const errorMsg = paybasValue
            ? `Contract is not available for this customer paybasis.`
            : 'No active contract';
          this.contractErrorMsg = errorMsg;
          this.prqForm.patchValue({ contractID: '' });
          this.isODARateMapped = true;
          this.odaValidationMessage = '';
          this.sweetAlertService.error(errorMsg);
          this.serviceData = [];
          this.transportModes = [];
          if (paybasValue) {
            this.prqForm.patchValue({
              payBase: null,
              transportMode: null,
              service_Type: null,
              ftlType: null,
              coldChainCategory: null,
              tempRange: ''
            });
          } else if (isPaybasBlank) {
            this.paybaseData = [];
          }
        }
      },
      error: (response: any) => {
        this.sweetAlertService.error(response);
      },
    });
  }

  checkODARate(pincode?: any) {
    const pin = (pincode || this.prqForm?.value?.desPincode || '').toString().split('-')[0].trim();
    const cId = (this.prqForm?.get('contractID')?.value || '').toString().trim();
    this.isODARateMapped = true;
    this.odaValidationMessage = '';
    if (!pin) return;

    const payload = { FilterJson: { ReportId: '410', ContractID: cId, Pincode: pin } };

    this.dynamicDataService.getDynamicData(payload).subscribe({
      next: (res: any) => {
        const row = res?.Table1?.[0];
        if (!row) return;

        const isOda = row.IsODAApplicable === true;
        const category = (row.ODACategory || '').toString().trim().toUpperCase();
        const allowed = !isOda || category === 'A' || row.IsODARateMapped === true;
        this.isODARateMapped = allowed;
        this.odaValidationMessage = allowed ? '' : 'ODA rate not mapped in contract.';

        if (!allowed) {
          this.sweetAlertService.error(this.odaValidationMessage);
        }
      }
    });
  }

  getFleetType(searchText: string | null = null) {
    this.basicDetailService.getGeneralMasterList('FTLTYP', '', '').subscribe({
      next: (response: any) => {
        if (response) {
          this.fleetTypeData = response.data;
        }
      }
    });
  }

  formatDate = (dateStr: string) => {
    const [day, month, year] = dateStr.split('/');
    const date = new Date(+year, +month - 1, +day);
    return date.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }).replace(',', '').toLowerCase();
  };

  editPRQ(prqNo: string) {
    const payload = {
      "FilterJson": {
        "ReportId": "225",
        "PRQNo": prqNo
      }
    };
    this.dynamicDataService.getDynamicData(payload).subscribe({
      next: (response: any) => {
        if (response && response.Table1 && response.Table1.length > 0) {
          const data = response.Table1[0];
          if (data.CustomerCode) {
            this.customerData = [{ id: data.CustomerCode, text: data.CustomerName }];
            this.getContract(data.CustomerCode);
          }
          if (data.PickupPincode) this.pincodeData = [{ Value: data.PickupPincode, Text: data.PickupPincode }];
          if (data.DeliveryPincode) this.destPincodeData = [{ Value: data.DeliveryPincode, Text: data.DeliveryPincode }];
          if (data.ConsignorPincode) this.consignorPincodeData = [{ Value: data.ConsignorPincode, Text: data.ConsignorPincode }];
          if (data.ConsigneePincode) this.consigneePincodeData = [{ Value: data.ConsigneePincode, Text: data.ConsigneePincode }];
          if (data.PickupBranch) {
            this.getLocations(data.PickupBranch);
          }
          setTimeout(() => {
            const formatToDDMMMYYYY = (dStr: any) => {
              if (!dStr || dStr === '1900-01-01T00:00:00') return null;
              let d = new Date(dStr);
              if (isNaN(d.getTime()) && typeof dStr === 'string' && dStr.includes('/')) {
                const parts = dStr.split('/');
                if (parts.length === 3) {
                  d = new Date(+parts[2], +parts[1] - 1, +parts[0]);
                }
              }
              if (isNaN(d.getTime())) return dStr;
              const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
              return `${d.getDate().toString().padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
            };
            let parsedDate = new Date();
            let parsedTime = `${parsedDate.getHours().toString().padStart(2, '0')}:${parsedDate.getMinutes().toString().padStart(2, '0')}`;
            if (data.PRQDate) {
              parsedDate = new Date(data.PRQDate);
              parsedTime = `${parsedDate.getHours().toString().padStart(2, '0')}:${parsedDate.getMinutes().toString().padStart(2, '0')}`;
            }

            // Map the available fields from ReportId 222
            this.prqForm.patchValue({
              groupCode: data.PRQNo,
              ewayBill: data.EwayBillType,
              prqDate: parsedDate,
              prqTime: parsedTime,
              service_Type: data.ServiceType,
              customerCode: data.CustomerCode,
              fromCity: data.FromCity,
              customer_Name: data.CustomerName,
              pkgs: data.PKGS,
              weight: data.ApproxWeight,
              transportMode: data.TransitMode,
              ftlType: data.FTLType,
              pinCode: data.PickupPincode,
              desPincode: data.DeliveryPincode,
              desBranchCode: data.ToCity,
              coldChainCategory: data.ColdChainCategory,
              tempRange: data.TempRange,
              consignorName: data.ConsignorName,
              consigneeName: data.ConsigneeName,
              consignorAddress: data.ConsignorAddress,
              consigneeAddress: data.ConsigneeAddress,
              consignorPin: data.ConsignorPincode,
              consigneePin: data.ConsigneePincode,
              ewayBillNo:data.EWayBillNo,
              ewayBillDate: data.EWayBillDate,
              ewayExpDate: data.EWayBillExpiryDate,
              invoiceNo:data.InvoiceNo,
              consignorContactNo:data.ConsignorContactno,
              consigneeContactNo:data.ConsigneeContactno,
              invoiceDate: formatToDDMMMYYYY(data.InvoiceDate),
              invoiceValue:data.InvoiceValue,
              PickupBranch: data.PickupBranch
            });
          }, 500);
        }

      },
      error: (response: any) => {
        this.sweetAlertService.error(response);
      },
    });
  }
  // getEwayBillData(event: any) {
  //   const search = event.target.value;
  //   if (search.length.toString() === "12") {
  //     this.basicDetailService.checkEWayBill(search).subscribe({
  //       next: (checkRes: any) => {
  //         if (checkRes.status === "N" && search.length.toString() === "12") {
  //           // If not exist in ERP, call eWayBillData API
  //           this.basicDetailService.eWayBillData(search).subscribe({
  //             next: (response: any) => {
  //               if (response.status === 1) {
  //                 const invoiceDate = response.eWayBillInvoiceDate ? new Date(response.eWayBillInvoiceDate) : null;
  //                 const expiryDate =
  //                   response.eWayBillExpiredDate && response.eWayBillExpiredDate !== '1900-01-01T00:00:00'
  //                     ? new Date(response.eWayBillExpiredDate)
  //                     : null;

  //                 if (invoiceDate) {
  //                   const today = new Date();
  //                   const diffTime = Math.abs(today.getTime() - invoiceDate.getTime());
  //                   const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  //                   if (diffDays > 15) {
  //                     this.sweetAlertService.warning("Error! E-Way Bill is older than 15 days.");
  //                     this.prqForm.patchValue({
  //                       ewayinvoiceDate: null,
  //                       ewayBillExpiry: null,
  //                       ewayBillDate: null,
  //                       invoicedate: null,
  //                       ewayBillNo: null,
  //                       invoiceNo: null,
  //                       declaredvalue: null,
  //                       transportation_distance: null
  //                     });
  //                     return;
  //                   }
  //                 }

  //                 if (expiryDate && expiryDate < new Date()) {
  //                   this.sweetAlertService.warning("Please Check EWayBill Expired Date !!!!");
  //                   this.prqForm.patchValue({
  //                     ewayinvoiceDate: null,
  //                     ewayBillExpiry: null,
  //                     ewayBillDate: null,
  //                     invoicedate: null,
  //                     ewayBillNo: null,
  //                     invoiceNo: null,
  //                     declaredvalue: null,
  //                     transportation_distance: null
  //                   });
  //                   return;
  //                 }
  //                 const fmtDate = (dStr: any) => {
  //                   if (!dStr || dStr === '1900-01-01T00:00:00') return null;
  //                   const d = new Date(dStr);
  //                   if (isNaN(d.getTime())) return dStr;
  //                   const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  //                   return `${d.getDate().toString().padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
  //                 };

  //                 if (response.toPincode) {
  //                   this.consigneePincodeData = [{ Value: response.toPincode.toString(), Text: response.toPincode.toString() }];
  //                 }
  //                 if (response.pincode) {
  //                   this.consignorPincodeData = [{ Value: response.pincode.toString(), Text: response.pincode.toString() }];
  //                 }

  //                 this.prqForm.patchValue({
  //                   ewayinvoiceDate: fmtDate(response.eWayBillInvoiceDate),
  //                   ewayBillDate: fmtDate(response.invdt),
  //                   ewayExpDate: fmtDate(response.eWayBillExpiredDate),
  //                   invoiceDate: fmtDate(response.invdt),
  //                   ewayBillNo: search,
  //                   invoiceNo: response.invno,
  //                   invoiceValue: response.decval,
  //                   consignorName: response.csgnm,
  //                   consigneeName: response.csgenm,
  //                   consignorAddress: response.csgnAdd,
  //                   consigneeAddress: response.csgeAdd,
  //                   consigneePin: response.toPincode ? response.toPincode.toString() : null,
  //                   consignorPin: response.pincode ? response.pincode.toString() : null,
  //                 })
  //               }
  //             },
  //             error: () => {
  //               this.sweetAlertService.error("Error !! Unable to fetch EWayBill data.");
  //             }
  //           });
  //         } else {
  //           this.sweetAlertService.warning("This EWay Bill Already Exist in ERP !!!");
  //           this.prqForm.patchValue({
  //             ewayinvoiceDate: null,
  //             ewayExpDate: null,
  //             invoicedate: null,
  //             ewayBillNo: null,
  //             ewayBillDate: null,
  //             invoiceNo: null,
  //             invoiceValue: null
  //           });
  //         }
  //       },
  //       error: () => {
  //         this.sweetAlertService.error("Error !! Failed to check EWay Bill in ERP.");
  //       }
  //     });

  //   }else{
  //     if (search.length > 0 && search.length < 12) {
  //       this.prqForm.get('ewayBillNo')?.setErrors({ maxlength: true });
  //       this.prqForm.get('ewayBillNo')?.markAsDirty();
  //     } else if (search.length === 12 || search.length === 0) {
  //       this.prqForm.get('ewayBillNo')?.setErrors(null);
  //     }
  //   }
  // }

  formatDateToString(dStr: any) {
    if (!dStr || dStr === '1900-01-01T00:00:00') return '';
    let d = new Date(dStr);
    if (isNaN(d.getTime()) && typeof dStr === 'string' && dStr.includes('/')) {
      const parts = dStr.split('/');
      if (parts.length === 3) {
        d = new Date(+parts[2], +parts[1] - 1, +parts[0]);
      }
    }
    if (isNaN(d.getTime())) return dStr;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${d.getDate().toString().padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
  }

  onSubmit() {
    if (this.prqForm.valid) {
      this.isSubmitting = true;
      const formData = this.prqForm.getRawValue();
      let branchCode = this.docketService.loginUserList.LocationCode;
      let finyear = this.docketService.loginUserList.FinYear;

      let prqDateStr = '';
      if (formData.prqDate) {
        const d = new Date(formData.prqDate);
        if (formData.prqTime) {
          const [hours, minutes] = formData.prqTime.split(':');
          d.setHours(Number(hours), Number(minutes), 0, 0);
        }
        prqDateStr = this.datePipe.transform(d, "yyyy-MM-dd'T'HH:mm:ss.000'Z'") || '';
      }

      const payload = {
        customerCode: formData.customerCode || '',
        customerName: formData.customer_Name || '',
        pkgs: Number(formData.pkgs) || 0,
        approxWeight: Number(formData.weight) || 0,
        transitMode: formData.transportMode || '',
        ftlType: formData.ftlType || '',
        pickupPincode: formData.pinCode?.toString() || '',
        fromCity: formData.fromCity || '',
        deliveryPincode: formData.desPincode?.toString() || '',
        toCity: formData.desBranchCode || '',
        coldChainCategory: formData.coldChainCategory || '',
        tempRange: formData.tempRange || '',
        ewayBillType: formData.ewayBill || '',
        serviceType: formData.service_Type || '',
        eWayBillNo: formData.ewayBillNo || '',
        eWayBillDateStr: formData.ewayBillDate || '',
        eWayBillExpiryDateStr: formData.ewayExpDate || '',
        invoiceNo: formData.invoiceNo || '',
        invoiceDateStr: this.formatDateToString(formData.invoiceDate) || '',
        invoiceValue: Number(formData.invoiceValue) || 0,
        consignorName: formData.consignorName || '',
        consigneeName: formData.consigneeName || '',
        consignorAddress: formData.consignorAddress || '',
        consigneeAddress: formData.consigneeAddress || '',
        consignorPincode: formData.consignorPin?.toString() || '',
        consigneePincode: formData.consigneePin?.toString() || '',
        RequiredPlacementDateTime: prqDateStr || '',
        baseLocationCode: branchCode || '',
        baseUserName: this.docketService.loginUserList.BaseUserName || '',
        baseFinYear: finyear,
        type: formData.groupCode ? 'E' : '',
        prqNo: formData.groupCode || '',
        consignorContactno:formData.consignorContactNo,
        consigneeContactno:formData.consigneeContactNo,
        PickupBranch:formData.PickupBranch || '',
        payBas:formData.payBase || '',
        contractId:formData.contractID
      };

      this.prqService.submitPRQ(payload).subscribe({
        next: (res: any) => {
          this.isSubmitting = false;
          if (res.success) {
            this.sweetAlertService.success(`${res.data.message} : <b style="color:#0d6efd">${res.data.id}</b>`);
            this.dataEmitter.emit();
            this.onClose();
          } else {
            this.sweetAlertService.error(res.message);
          }
        },
        error: (err) => {
          this.isSubmitting = false;
          let errorMessage = err.error?.message;
          if (!errorMessage && err.error?.errors) {
            errorMessage = Object.values(err.error.errors).flat().join('\\n');
          }
          if (!errorMessage) {
            errorMessage = err.error?.title || 'An error occurred';
          }
          this.sweetAlertService.error(errorMessage);
        }
      });
    } else {
      this.prqForm.markAllAsTouched();
      const invalidControls = [];
      const controls = this.prqForm.controls;
      for (const name in controls) {
        if (controls[name].invalid) {
          invalidControls.push(name);
        }
      }
      console.log('Invalid Controls:', invalidControls);
    }
  }
}
