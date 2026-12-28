import { Component, OnInit, ViewChild } from '@angular/core';
import { DocketService } from '../../shared/services/docket.service';
import { BasicDetailService } from '../../shared/services/basic-detail.service';
import { Router } from '@angular/router';
import { Location } from '@angular/common';
import { SweetAlertService } from '../../shared/services/sweet-alert.service';
import { environment } from 'environments/environment';
import { FormArray, FormGroup, Validators } from '@angular/forms';
import { BasePayload } from 'app/shared/models/general-master.model';
import { BasicDetailsComponent } from './basic-details/basic-details.component';
import { InvoiceDetailsComponent } from './invoice-details/invoice-details.component';
import { ApiLoadingService } from 'app/shared/services/APILoading.service';
import { EmailRegex } from 'app/shared/constants/common';
@Component({
  selector: 'app-docket-list',
  standalone: false,
  templateUrl: './docket-list.component.html',
  styleUrl: './docket-list.component.scss'
})
export class DocketListComponent implements OnInit {
  public isSubmitting: boolean = false;
  decrypted: string = '';
  env = environment;
  public isRedirect: boolean = false;
  public prqSuccessResult: any = null; // stores response after PRQ LR booking
  public showPRQSuccessModal: boolean = false;

  public isComplitionlist!: BasePayload;
  @ViewChild(BasicDetailsComponent) basicDetailsComp!: BasicDetailsComponent;
  @ViewChild(InvoiceDetailsComponent) invoiceDetailsComponent!: InvoiceDetailsComponent;


  constructor(
    public docketService: DocketService, private basicDetailService: BasicDetailService, private router: Router, private location: Location, public apiLoading: ApiLoadingService,
    private sweetAlertService: SweetAlertService,
  ) { }

  ngOnInit(): void {
    //  if (!this.docketService.loginUserList) {
    const saved = localStorage.getItem("loginUserList");
    if (saved) {
      this.docketService.loginUserList = JSON.parse(saved);
      this.docketService.Location = this.docketService.loginUserList.LocationCode;
      // this.docketService.Location = 'KOL';
      this.docketService.isComplition = false;
      this.docketService.BaseUserCode = this.docketService.loginUserList.UserId;
      this.docketService.baseUsername = this.docketService.loginUserList.BaseUserName;
    }
    // }
    const currentRoute = this.router.url.split("?")[0];
    if (currentRoute.includes("docketFinancialEdit") || currentRoute.includes("docketEditCretria")) {
      this.docketService.isComplition = true;
      this.getCompletionData();
    }

    if (currentRoute.endsWith("/docket")) {
      this.resetAllForms();
      setTimeout(() => {
        const prqData = this.docketService.loginUserList?.prqData;
        if (prqData) {
          this.patchPRQData();
        }
      }, 600)
    }
  }


  patchPRQData() {
    console.log(this.docketService.loginUserList?.prqData)
    const prqData = this.docketService.loginUserList?.prqData;
    if (prqData) {
      if (prqData.DeliveryPincode) {
        this.basicDetailService.getpincodeData(prqData.DeliveryPincode).subscribe((res: any) => {
          if (res.success && res.data && res.data.length > 0) {
            const matchedPincode = res.data.find((p: any) => p.value === prqData.DeliveryPincode) || res.data[0];

            this.docketService.pincodeList = [matchedPincode];

            this.docketService.basicDetailForm.patchValue({
              destination: matchedPincode.destination,
              pincode: matchedPincode.value
            });
            this.docketService.consignorForm.patchValue({ consigneePincode: matchedPincode.value });
            this.docketService.getPincodeMasterList(matchedPincode.value);
            this.docketService.GetPincodeOrigin();

            // Check and call getStep2Details in next tick to ensure synchronous patches (like billingParty) have finished
            setTimeout(() => {
              if (this.docketService.basicDetailForm.value.billingParty && this.docketService.basicDetailForm.value.destination && this.docketService.basicDetailForm.value.billingType) {
                this.docketService.getStep2Details();
              }
            }, 500);
          }
        });
      } else {
        this.docketService.getpincodeData(prqData.DeliveryPincode);
      }
      // this.docketService.getContentsData();
      // this.docketService.getbusinessTypeData();
      // this.docketService.getPackagingTypeData();
      // this.docketService.getPickUpData('4');
      // this.docketService.getTransportModeData(prqData.TransitModeId);
      // this.docketService.getServiceTypeData(prqData.ServiceId);

      this.docketService.basicDetailForm.patchValue({
        prqNo: prqData.PRQNo,
        billingParty: prqData.CustomerCode,
        billingType: prqData.CUSTCAT,
        billingName: prqData.CustomerName,
        origin: this.docketService.loginUserList.LocationCode,
        pincode: prqData.DeliveryPincode || null,
        serviceType: prqData.ServiceId,
        mode: prqData.TransitModeId,
      });

      this.docketService.consignorForm.patchValue({
        consignorMasterName: prqData.ConsignorName,
        consignorAddress: prqData.ConsignorAddress,
        consignorPincode: prqData.ConsignorPincode,
        consignorMobile: prqData.ConsignorContactno,
        consigneeMasterName: prqData.ConsigneeName,
        consigneeAddress: prqData.ConsigneeAddress,
        consigneePincode: prqData.ConsigneePincode,
        consigneeMobile: prqData.ConsigneeContactno,
      });

      const type = this.docketService.loginUserList.Type;
      const billingType = this.docketService.basicDetailForm.value.billingType;

      if (type === '2') {
        this.docketService.isOtherCharge = true;
        this.docketService.isBillingTBB = true;
      } else {
        if (billingType === 'P01' || billingType === 'P03') {
          this.docketService.isOtherCharge = true;   // SCHG03
          this.docketService.isBillingTBB = false;
        } else {
          this.docketService.isOtherCharge = false;
          this.docketService.isBillingTBB = false;
        }
      }

      if (prqData.ConsignorPincode) {
        this.basicDetailService.getpincodeData(prqData.ConsignorPincode).subscribe((res: any) => {
          if (res.success && res.data && res.data.length > 0) {
            const matchedCnor = res.data.find((p: any) => p.value === prqData.ConsignorPincode) || res.data[0];
            const exists = this.docketService.pincodeList.find(p => p.value === matchedCnor.value);
            if (!exists) {
              this.docketService.pincodeList = [...this.docketService.pincodeList, matchedCnor];
            }
          }
        });
      }
      // this.docketService.loginUserList.LocationCode = originCode;
      // this.docketService.Location= originCode;

      this.docketService.getRuleDetailForDepth();
      this.docketService.getBlockedCustomerListAPI();
      this.docketService.getRuleDetailForProceed();
      this.docketService.GetGSTFromTrnMode()

      setTimeout(() => {
        // second patch
        this.docketService.basicDetailForm.patchValue({
          fromCity: prqData.FromCity || null,
          toCity: prqData.ToCity || null,
          vehicleno: prqData.VehicleNo || null,
        });

        // Trigger city change events to fetch Origin State Name
        if (prqData.FromCity) {
          this.basicDetailsComp.onChangeCityListList(prqData.FromCity, 'from');
        }
        if (prqData.ToCity) {
          this.basicDetailsComp.onChangeCityListList(prqData.ToCity, 'to');
        }
      }, 400);
    }
  }

  getCompletionData() {
    const payload = {
      docketNo: this.docketService.loginUserList.DocketNo,
      // docketNo: '62839635',
      isFromBillGeneration: this.docketService.loginUserList.IsFromBillGeneration || '',
      type: this.docketService.loginUserList.Type,
      baseLocationCode: this.docketService.loginUserList.LocationCode,
      baseCompanyCode: this.docketService.loginUserList.Companycode,
      baseUserName: this.docketService.loginUserList.BaseUserName
    };

    this.basicDetailService.getCompletion(payload).subscribe({
      next: (response) => {
        if (response) {
          this.docketService.completiondata = response.data;
          const basicDetail = this.docketService.completiondata.wmd;

          if (basicDetail) {
            this.docketService.getpincodeData(basicDetail.csgePinCode);
            // first patch
            this.docketService.basicDetailForm.patchValue({
              cNoteNo: basicDetail.dockno,
              cNoteDate: this.docketService.loginUserList.Type === '1' ? new Date() : new Date(basicDetail.dockdt.split('T')[0]),
              // cNoteDate: new Date(),
              pincode: basicDetail.csgePinCode ? basicDetail.csgePinCode : null,
              billingType: basicDetail.paybas,
              billingName: basicDetail.party_name,
              billingParty: basicDetail.partY_CODE,
              origin: basicDetail.orgncd,
              destination: basicDetail.destcd,
            });
            this.docketService.Location = basicDetail.orgncd
            this.docketService.getRuleDetailForDepth();
            this.docketService.getBlockedCustomerListAPI();
            this.docketService.getRuleDetailForProceed()
            setTimeout(() => {
              // second patch
              this.docketService.basicDetailForm.patchValue({
                originState: basicDetail.originStateName,
                csgngstState: basicDetail.originStateCode,
                fromCity: basicDetail.from_loc || null,
                toCity: basicDetail.to_loc || null,
                mode: basicDetail.trN_MOD || null,
                serviceType: basicDetail.service_Class || null,
                pickup: basicDetail.pickup_Dely || null,
                exemptServices: basicDetail.exemptServices || null,
                isreferenceDKT: basicDetail.isReferenceDKT,
                iscsdDelivery: basicDetail.isCSDDelivery,
                IsCODDOD: basicDetail.isCODDOD,
                IsMAllDeliveryN: basicDetail.isMAllDelivery,
                IsODA: basicDetail.isODA,
                contents: basicDetail.prodcd || null,
                packingType: basicDetail.pkgsty || null,
                sacCode: basicDetail.sacCode,
                sacDescription: basicDetail.sacCodeDesc,
                appointmentDT: basicDetail.appointmentDT !== '0001-01-01T00:00:00' ? new Date(basicDetail.appointmentDT) : new Date(),
                personName: basicDetail.person,
                contactNo: basicDetail.apmtMobile,
                remarks: basicDetail.apmtRemark,
                fromTime: basicDetail.fromTime,
                toTime: basicDetail.toTime,
                ewayBillNo: basicDetail.eWayBillNo ? basicDetail.eWayBillNo : this.docketService.completiondata.listInVoice[0]?.eWayBillNo,
                referenceDocket: basicDetail.referenceDocketNo,
                isDocketPayment: basicDetail.isDKTPayment,
                isAppointmentDelivery: basicDetail.isAppointmentDelivery,
                specialInstruction: basicDetail.spl_svc_req,
                ISCounterPickUpPRS: basicDetail.isCounterPickUpPRS,
                ISCounterDelivery: basicDetail.isCounterDelivery,
                typeMovement: basicDetail.ftl_types || null,
                vehicleno: basicDetail.vehicleNo,
                // isDACC: basicDetail.isDACC,
                codCollectionAmount:this.docketService.completiondata?.wmdc?.codCollectionAmount
              });
              // const baseUrl = 'https://sepl.cygnux.in/UploadedDocumentsBAK/GSTDeclaration/Upload/';
              const baseUrl = `${this.env.liveUrl}UploadedDocumentsBAK/GSTDeclaration/Upload/`;
              // If editing and file exists
              if (basicDetail?.gstDeclarationDoc) {
                this.docketService.basicDetailForm.get('GSTDeclaration')?.setValue(baseUrl + basicDetail.gstDeclarationDoc);
                this.docketService.isChangingFile = false; // initially not changing
                this.docketService.isExistingFile = true; //
                console.log(this.docketService.basicDetailForm.get('GSTDeclaration')?.value);
              }
              this.getODAData(basicDetail.csgePinCode);

              const type = this.docketService.loginUserList.Type;
              const billingType = this.docketService.basicDetailForm.value.billingType;

              if (type === '2') {
                this.docketService.isOtherCharge = true;
                this.docketService.isBillingTBB = true;
              } else {
                if (billingType === 'P01' || billingType === 'P03') {
                  this.docketService.isOtherCharge = true;   // SCHG03
                  this.docketService.isBillingTBB = false;
                } else {
                  this.docketService.isOtherCharge = false;
                  this.docketService.isBillingTBB = false;
                }
              }
              if(type === '1'){
                this.docketService.basicDetailForm.patchValue({
                  prqNo: basicDetail.indentNo
                })
              }

              this.basicDetailsComp.onChangeCityListList(this.docketService.basicDetailForm.get('fromCity')?.value, 'from');
              if (!basicDetail.exemptServices) {
                this.docketService.GetGSTFromTrnMode()
              }
              this.docketService.GetDKTGSTForGTA();
              // if (this.docketService.completiondata?.wmdc?.isGSTApplied) {
              //   this.docketService.freightForm.patchValue({
              //     stax_exmpt_yn:'N',
              //     isStaxExemp:false
              //   })
              // } else {
              //   this.docketService.freightForm.patchValue({
              //     stax_exmpt_yn:'Y',
              //     isStaxExemp:true
              //   })
              // }
              this.docketService.getpincodeData(basicDetail.csgnPinCode);
              this.docketService.consignorForm.patchValue({
                consignorName: basicDetail.csgncd,
                consignorMasterName: basicDetail.csgnnm,
                consignorAddress: basicDetail.csgnaddr,
                consignorCity: basicDetail.csgnCity,
                consignorPincode: basicDetail.csgnPinCode,
                consigneeName: basicDetail.csgecd,
                consigneeMasterName: basicDetail.csgenm,
                consigneeAddress: basicDetail.csgeaddr,
                consigneeCity: basicDetail.csgeCity,
                consigneePincode: basicDetail.csgePinCode,
                consignorMobile: basicDetail.csgnmobile,
                consigneeMobile: basicDetail.csgemobile,
                consigneeGSTNo: basicDetail.csgeCustGSTNo,
                consignorGSTNo: basicDetail.custGSTNo,
                policyNo: basicDetail.insupl
              });
              if (this.docketService.completiondata.listInVoice?.length) {
                const invoiceRows = this.docketService.invoiceform.get('invoiceRows') as FormArray;
                invoiceRows.clear(); // Clear old rows
                this.docketService.completiondata.listInVoice.forEach((item: any, index: number) => {
                  invoiceRows.push(this.docketService.createInvoiceRow(index));
                  this.docketService.invoiceRows.controls[index].patchValue({
                    invoiceCopy: item.ewaybillInvoiceFile,
                  })
                  // this.docketService.invoiceRows.controls[index].patchValue({
                  //   srNo: item.srNo,
                  //   ewayBillNo: item.eWayBillNo,
                  //   ewayBillExpiry: item.eWayBillExpiredDate?new Date(item.eWayBillExpiredDate) : '01 JAN 0001',
                  //   ewayinvoiceDate: item.eWayBillInvoiceDate?new Date(item.eWayBillInvoiceDate) : '01 JAN 0001',
                  //   invoiceNo: item.invno,
                  //   declaredvalue: item.declval,
                  // });
                  // invoiceRows.controls.forEach((row: any) => {
                  //     row.initialEwayBillNo = row.get('ewayBillNo')?.value;
                  //   });

                  // Validate and fetch correct E-way bill data if needed
                  this.validateAndFetchEwayBillData(item, index);
                });
              }

              if (this.docketService.completiondata.listBoxLBH?.length) {
                const boxRows = this.docketService.invoiceform.get('boxDetailRows') as FormArray;
                boxRows.clear(); // Clear old rows
                this.docketService.completiondata.listBoxLBH.forEach((item: any, index: number) => {
                  boxRows.push(this.docketService.createboxDetailRow(index));
                  this.docketService.boxDetailRows.controls[index].patchValue({
                    srNo: item.srNo || index + 1,
                    noOfPkgs: item.pkgsno || 0,
                    actualWeight: item.actuwt || 0,
                    length: item.voL_L || 0,
                    breadth: item.voL_B || 0,
                    height: item.voL_H || 0,
                    cubicweight: item.vol_cft || 0,
                    totalCFT: item.toT_CFT || 0
                  });
                });
              }
              this.docketService.onFormFieldChange();
              this.docketService.invoiceform.patchValue({
                totalNoOfPkgs: basicDetail.pkgsno,
                totalActualWeight: basicDetail.actuwt,
                finalActualWeight: basicDetail.chrgwt,
                chargeWeightPerPkg: basicDetail.chargedPkgsNo,
              });
              this.docketService.freightForm.patchValue({
                EDD: basicDetail.cdeldt === '0001-01-01T00:00:00' ? null : basicDetail.cdeldt,
                gstRate: basicDetail.gstRateType,
                discountType: this.docketService.completiondata?.wmdc?.discountType || null,
                discount: this.docketService.completiondata?.wmdc?.discount,
                discountAmount: this.docketService.completiondata?.wmdc?.discountValue
              });
              // added Validators
              const freightCharges = this.docketService.freightForm.get('freightCharges');
              const freightRate = this.docketService.freightForm.get('freightRate');
              if (this.docketService.basicDetailForm.value.isreferenceDKT === true || basicDetail.paybas === 'P04') {
                freightCharges?.clearValidators();
                freightRate?.clearValidators();
              } else {
                // ✅ Required lagavo
                freightCharges?.setValidators([Validators.required, Validators.min(0.01)]);
                freightRate?.setValidators([Validators.required, Validators.min(0.01)]);
              }
              freightCharges?.updateValueAndValidity();
              freightRate?.updateValueAndValidity();

              // consignorEmail Validators
              const emailControl = this.docketService.consignorForm.get('consignorEmail');
              if (basicDetail.paybas === 'P01') {
                emailControl?.setValidators([
                  Validators.required,
                  Validators.pattern(EmailRegex),
                  Validators.pattern(/^(?!.*@scorpiongroup\.in$).*/i)
                ]);
              } else {
                emailControl?.setValidators([
                  Validators.pattern(EmailRegex),
                  Validators.pattern(/^(?!.*@scorpiongroup\.in$).*/i)
                ]);
              }
              emailControl?.updateValueAndValidity();

              if (this.docketService.loginUserList?.Type === '2') {
                if (this.docketService.completiondata?.listCharges) {
                  this.docketService.completiondata.listCharges.forEach((item: any) => {
                    if (this.docketService.freightForm.contains(item.chargeCode)) {
                      this.docketService.freightForm.patchValue({
                        [item.chargeCode]: item.chargeAmount
                      });
                    }
                  });
                  this.docketService.mergeAndPatchCharges([], // API khali
                    this.docketService.completiondata?.listCharges || [],
                    this.docketService.freightForm,
                    this.docketService.basicDetailForm
                  );
                }
                this.docketService.mergeAndPatchGST({}, this.docketService.completiondata?.wmdc || {}, this.docketService.freightForm)
              }
            }, 300);
          }
        }
      }
    });
  }

  getODAData(pincode: string) {
    this.basicDetailService.getODADetail(pincode).subscribe({
      next: (response) => {
        this.docketService.basicDetailForm.patchValue({
          isODAApplicable: response.data.is_ODA_Apply === "Y" ? true : false
        })
      }
    });
  }
  validateAndFetchEwayBillData(item: any, index: number) {
    const invoiceRows = this.docketService.invoiceform.get('invoiceRows') as FormArray;
    const row = invoiceRows.at(index) as FormGroup;

    // First patch with existing data
    row.patchValue({
      srNo: item.srNo,
      ewayBillNo: item.eWayBillNo,
      ewayBillExpiry: item.eWayBillExpiredDate ? new Date(item.eWayBillExpiredDate) : null,
      ewayinvoiceDate: item.invdt ? new Date(item.invdt) : null,
      invoicedate: item.eWayBillInvoiceDate ? new Date(item.eWayBillInvoiceDate) : null,
      invoiceNo: item.invno,
      declaredvalue: item.declval,
      transportation_distance: item.transportation_distance
    });

    if (item.ewaybillInvoiceFile) {
      const baseUrl = `${this.env.liveUrl}UploadedDocumentsBAK/EwaybillInvoiceFile/Upload/`; // Update folder name if needed
      row.patchValue({
        invoiceFileName: item.ewaybillInvoiceFile,
        isExistingFile: true,
        invoiceFileUrl: baseUrl + item.ewaybillInvoiceFile
      });
      const hasDetails = !!(item.invno || item.eWayBillInvoiceDate || item.declval);
      row.get('isOcrReadOnly')?.setValue(hasDetails);
    }

    // Set initial E-way bill number for tracking
    (row as any).initialEwayBillNo = item.eWayBillNo;

    // If E-way bill number exists, validate if the data matches
    if (item.eWayBillNo && (item.eWayBillNo.length === 12 || item.eWayBillNo.length === 14)) {
      this.basicDetailService.getEditEwayBillValidation(item.eWayBillNo).subscribe({
        next: (response: any) => {
          if (response.status === 1) {
            //Compare API data with existing invoice data
            const apiInvoiceNo = response.invno;
            const apiDeclaredValue = response.decval;
            const apiInvoiceDate = response.invdt ? new Date(response.invdt) : null;
            const apiExpiryDate = response.eWayBillExpiredDate && response.eWayBillExpiredDate !== '1900-01-01T00:00:00'
              ? new Date(response.eWayBillExpiredDate) : null;

            // Check if there's a mismatch
            const isInvoiceMismatch = item.invno !== apiInvoiceNo;
            const isValueMismatch = item.declval !== apiDeclaredValue;
            const isDateMismatch = item.eWayBillInvoiceDate && apiInvoiceDate &&
              new Date(item.eWayBillInvoiceDate).toISOString() !== apiInvoiceDate.toISOString();

            if (isInvoiceMismatch || isValueMismatch || isDateMismatch) {
              // Data mismatch found, patch with correct API data
              console.log("Invoice data mismatch detected! Updating with correct E-way bill data.");

              row.patchValue({
                ewayinvoiceDate: apiInvoiceDate,
                ewayBillExpiry: apiExpiryDate,
                invoiceNo: apiInvoiceNo,
                declaredvalue: apiDeclaredValue,
                // transportation_distance: response.transportation_distance
              });
              // uat live
              this.docketService.ewayBillDataDisplayed = true;
              // Update summary calculations
              this.invoiceDetailsComponent?.calculateSummary(index);
              // this.docketService.onFormFieldChange();
            }
          }
        },
        error: () => {
          console.warn("Unable to fetch E-way bill data for validation:", item.eWayBillNo);
        }
      });
      error: () => {
        console.warn("Failed to check E-way bill in ERP:", item.eWayBillNo);
      }
    }
  }


  resetAllForms() {
    // Badha build methods ne call karo
    this.docketService.detailForm();
    this.docketService.consignorbuild();
    this.docketService.freightbuild();
    this.docketService.invoicebuild();
  }

  closePRQSuccess() {
    this.showPRQSuccessModal = false;
    this.prqSuccessResult = null;
    this.location.back();
    this.docketService.submitErrorMsg = '';
    this.resetAllForms();
  }

  generateMoreLR() {
    this.showPRQSuccessModal = false;
    this.prqSuccessResult = null;
    this.isRedirect = false;
    this.isSubmitting = false;
    // Reset forms so user can book another LR for same PRQ
    this.resetAllForms();
    this.docketService.submitErrorMsg = '';
    window.location.reload();
    this.patchPRQData();
  }

  logInvalidControls(form: FormGroup, prefix: string = ''): string[] {
    const controls = form.controls;
    const invalidControls: string[] = [];

    Object.keys(controls).forEach(key => {
      const control = controls[key];
      const fullKey = prefix ? `${prefix}.${key}` : key;

      if (control instanceof FormGroup) {
        // Recursively check nested form groups
        const nestedInvalid = this.logInvalidControls(control, fullKey);
        invalidControls.push(...nestedInvalid);
      } else if (control instanceof FormArray) {
        // Check form array controls
        control.controls.forEach((arrayControl, index) => {
          if (arrayControl instanceof FormGroup) {
            const nestedInvalid = this.logInvalidControls(arrayControl, `${fullKey}[${index}]`);
            invalidControls.push(...nestedInvalid);
          } else if (arrayControl.invalid) {
            invalidControls.push(`${fullKey}[${index}]`);
          }
        });
      } else if (control.invalid) {
        invalidControls.push(fullKey);
      }
    });

    return invalidControls;
  }

  // private toLocalIso(v: any): string | null {
  //   if (!v) return null;
  //   const d = new Date(v);
  //   return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, -1);
  // }

  private toLocalIso(value: any): string | null {
    if (!value) return null;
    if (typeof value === 'string' && value.indexOf('0001') !== -1) return null; // '01 JAN 0001' = blank on edit load
    const d = value instanceof Date ? new Date(value.getTime()) : new Date(value);
    if (isNaN(d.getTime()) || d.getFullYear() < 1900) return null;
    d.setHours(23, 59, 0, 0);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
  }

  onSubmit() {
    if (this.isSubmitting) return;

    // Validate E-Way Bill fields before checking form validity
    this.invoiceDetailsComponent?.validateAllEwayBillFields();

    const allInvalidControls: string[] = [];

    if (!this.docketService.basicDetailForm.valid) {
      const invalidControls = this.logInvalidControls(this.docketService.basicDetailForm);
      allInvalidControls.push(...invalidControls);
    }

    if (!this.docketService.consignorForm.valid) {
      const invalidControls = this.logInvalidControls(this.docketService.consignorForm);
      allInvalidControls.push(...invalidControls);
    }

    if (!this.docketService.invoiceform.valid) {
      const invalidControls = this.logInvalidControls(this.docketService.invoiceform);
      allInvalidControls.push(...invalidControls);
    }

    if (!this.docketService.freightForm.valid) {
      const invalidControls = this.logInvalidControls(this.docketService.freightForm);
      allInvalidControls.push(...invalidControls);
    }

    if (allInvalidControls.length > 0) {
      console.log('Invalid Controls:', allInvalidControls);
    }

    if (this.docketService.basicDetailForm.valid && this.docketService.consignorForm.valid && this.docketService.invoiceform.valid && this.docketService.freightForm.valid) {
      if (this.docketService.loginUserList?.Type !== '2') {
        if (this.docketService.freightForm.contains('SCHG24')) {
          const freightCharges = parseFloat(this.docketService.freightForm.get('freightCharges')?.value || 0);
          const expectedSCHG24 = parseFloat(((freightCharges * this.docketService.currentDieselPercentage) / 100).toFixed(2));
          const actualSCHG24 = parseFloat(this.docketService.freightForm.get('SCHG24')?.value || 0);

          if (expectedSCHG24 !== actualSCHG24) {
            this.sweetAlertService.error("Diesel charge calculation mismatch. Please wait or recalculate.");
            return;
          }
        }
      }

      const listCCH = this.docketService.freightchargingData.map(charge => {
        let chargeAmt = Number(this.docketService.freightForm.get(charge.chargeCode)?.value || 0);
        if (charge.chargeCode?.toUpperCase() === 'SCHG12' && this.docketService.loginUserList?.Type !== '2' && this.docketService.loginUserList?.Type !== '1') {
          chargeAmt = 0;
        }
        return {
          ChargeCode: charge.chargeCode,
          ChargeName: charge.chargeName,
          Operator: charge.operator,
          ChargeAmount: chargeAmt
        };
      });

      const DynamicList: any[] = [];
      Object.values(this.docketService.groupedCharges).forEach((charges: any[]) => {
        charges.forEach((charge) => {
          DynamicList.push({
            ChargeCode: charge.chargeCode,
            Operator: charge.operator,
            ChargeAmount: Number(this.docketService.freightForm.get(charge.camelCaseCode)?.value || 0),
            Acccode: "",   // empty as per your example
            entryDate: "",
            isPercentageShow: true,
            isDDL: true,
            effectiveEndDate: "",
            accountReceivable: "",
            isApplicable: true,
            entryBy: "",
            effectiveStartDate: "",
            chargeType: "",
            tempId: 0,
            isActive: true,
            fromTabel: "",
            accountPayable: "",
            whereClause: "",
            percentage: 0,
            id: 0,
            chargeName: ""
          });
        });
      });
      const invoiceList = this.docketService.invoiceRows.value.map((row: any, index: number) => {
        let invDtStr = new Date(new Date().getTime() - (new Date().getTimezoneOffset() * 60000)).toISOString().slice(0, -1);
        let ewayInvDtStr: string | null = null;

        if (row.ewayinvoiceDate) {
          const d = new Date(row.ewayinvoiceDate);
          d.setHours(0, 0, 0, 0);
          const localIso = new Date(d.getTime() - (d.getTimezoneOffset() * 60000)).toISOString().slice(0, -1);
          invDtStr = localIso;
        }
        
         if (row.invoicedate) {
          const d = new Date(row.invoicedate);
          d.setHours(0, 0, 0, 0);
          const localIso = new Date(d.getTime() - (d.getTimezoneOffset() * 60000)).toISOString().slice(0, -1);
          ewayInvDtStr = localIso;
        }

        const obj: any = {
          SrNo: Number(row.srNo),
          DOCKNO: this.docketService.basicDetailForm.value.cNoteNo,
          INVNO: row.invoiceNo || '',
          INVDT: invDtStr,
          DECLVAL: Number(row.declaredvalue) || 0,
          PKGSNO: Number(row.noOfPkgs) || 0,
          ACTUWT: Number(row.actualWeight) || 0,
          VOL_L: Number(row.length) || 0,
          VOL_B: Number(row.breadth) || 0,
          VOL_H: Number(row.height) || 0,
          toT_CFT: Number(row.cubicweight) || 0,
          vol_cft: Number(row.cubicweight) || 0,
          Part_No: '',
          EWayBillNo: row.ewayBillNo || '',
          EWayInvoicevalue: 0,
          EWayBillInvoiceDate: ewayInvDtStr,
          CHRGWT: 0,
          eWayBillExpiredDate: "",
          hsnCode: "",
          itemCode: "",
          piece: 0,
          pieceAmount: 0,
          pieceWeight: 0,
          pkgsno: 0,
          qty: 0,
          transportrate: 0,
          transportation_distance: row.transportation_distance || 0,
          EwaybillInvoiceFile:row.invoiceCopy?.name || row.invoiceCopy || null
        };

        // ✅ conditionally add eWayBillExpiredDate only if eWayBillNo has value
        if (row.ewayBillNo) {
          // obj.EWayBillExpiredDate = row.ewayBillExpiry || null;
          obj.EWayBillExpiredDate = this.toLocalIso(row.ewayBillExpiry);
        }

        return obj;
      });
      const DocketBoxLBHList = this.docketService.boxDetailRows.value.map((row: any, index: number) => {
        const obj: any = {
          ACTUWT: Number(row.actualWeight) || 0,
          SrNo: Number(row.srNo),
          VOL_L: Number(row.length) || 0,
          vol_cft: Number(row.cubicweight) || 0,
          PKGSNO: Number(row.noOfPkgs) || 0,
          toT_CFT: Number(row.cubicweight) || 0,
          DOCKNO: this.docketService.basicDetailForm.value.cNoteNo,
          VOL_B: Number(row.breadth) || 0,
          VolumetricBox: "",
          VOL_H: Number(row.height) || 0,
        };
        return obj;
      });
      if (this.docketService.basicDetailForm.value.billingType === 'P04') {
        this.docketService.freightForm.patchValue({
          freightRate: 0,
          freightCharges: 0,
          dktTotal: 0
        })
      }
      if (this.docketService.basicDetailForm.value.isreferenceDKT === true) {
        this.docketService.freightForm.patchValue({
          freightRate: 0,
          freightCharges: 0,
        })
      }
      const payload = {
        "wmd": {
          "dockno": this.docketService.basicDetailForm.value.cNoteNo,
          "docksf": ".",
          "orgncd": this.docketService.basicDetailForm.value.origin,
          "destcd": this.docketService.basicDetailForm.value.destination,
          "reassigN_DESTCD": this.docketService.basicDetailForm.value.destination,
          "from_loc": this.docketService.basicDetailForm.value.fromCity,
          "to_loc": this.docketService.basicDetailForm.value.toCity,
          "paybas": this.docketService.basicDetailForm.value.billingType,
          "pkgsno": this.docketService.invoiceform.value.totalNoOfPkgs,
          "actuwt": this.docketService.invoiceform.value.totalActualWeight,
          // "chrgwt": Math.max(this.docketService.invoiceform.value.finalActualWeight || 0, this.docketService.invoiceform.value.totalCubicWeight || 0),
          "chrgwt": this.docketService.invoiceform.value.finalActualWeight || 0,
          "chargedPkgsNo": this.docketService.invoiceform.value.chargeWeightPerPkg,
          "prodcd": this.docketService.basicDetailForm.value.contents,
          "spl_svc_req": this.docketService.basicDetailForm.value.specialInstruction,
          "stax_paidby": this.docketService.freightForm.value.stax_paidby,
          "stax_regno": "",
          "service_Class": this.docketService.basicDetailForm.value.serviceType,
          "ftl_types": this.docketService.basicDetailForm.value.typeMovement,
          "fincmplbr": this.docketService.freightForm.value.billedAt,
          "csgncd": '8888',
          "csgnnm": this.docketService.consignorForm.value.consignorMasterName,
          "csgnaddr": this.docketService.consignorForm.value.consignorAddress,
          "csgnCity": this.docketService.consignorForm.value.consignorCity,
          "csgnPinCode": this.docketService.consignorForm.value.consignorPincode,
          "csgnTeleNo": this.docketService.consignorForm.value.consignorMobile,
          "csgnEmail": this.docketService.consignorForm.value.consignorEmail,
          "csgecd": '8888',
          "csgenm": this.docketService.consignorForm.value.consigneeMasterName,
          "csgeaddr": this.docketService.consignorForm.value.consigneeAddress,
          "csgeCity": this.docketService.consignorForm.value.consigneeCity,
          "csgePinCode": this.docketService.consignorForm.value.consigneePincode,
          "csgeTeleNo": this.docketService.consignorForm.value.consigneeMobile,
          "csgeEmail": this.docketService.consignorForm.value.consigneeEmail,
          "partY_CODE": this.docketService.basicDetailForm.value.billingParty,
          "privatemark": this.docketService.consignorForm.value.privateMark,
          "tpnumber": this.docketService.consignorForm.value.tpNumber,
          "trN_MOD": this.docketService.basicDetailForm.value.mode,
          "coD_DOD": (this.docketService.basicDetailForm.value.IsCODDOD === 'Y' || this.docketService.basicDetailForm.value.IsCODDOD === true) ? true : false,
          "cfT_YN": this.docketService.step2DetailsList?.isVolumentric === 'Y' ? true : false,
          "dacC_YN": this.docketService.basicDetailForm.value.isDACC,
          "localCN_YN": this.docketService.basicDetailForm.value.isLocalNote ? 'Y' : 'N',
          "pickup_Dely": this.docketService.basicDetailForm.value.pickup,
          "permit_yn": "",// api baki chhe
          "permit_recvd_at": "",
          "permit_No": "",
          "entryby": this.docketService.loginUserList.UserId,
          "pkgsty": this.docketService.basicDetailForm.value.packingType,
          "insuyn": this.docketService.consignorForm.value.riskType,  // jo Carrier's Risk hoy to c ,owener hoy to 'o'
          "insupl": this.docketService.consignorForm.value.policyNo,
          "ctr_no": this.docketService.consignorForm.value.customerRefNo,
          "tot_modvat": Number(this.docketService.consignorForm.value.internalCovers) || 0,
          "tot_covers": Number(this.docketService.consignorForm.value.modvatCovers) || 0,
          "codchrg": this.docketService.step2DetailsList.codCharged,
          "codamt": this.docketService.step2DetailsList.codCharged,
          "businesstype": this.docketService.basicDetailForm.value.businessType,
          "loadtype": "",
          "entrysheetno": "",
          "obdno": "",
          "bacode": "", //controller side thi
          "dopino": "",
          "stax_exmpt_yn": this.docketService.freightForm.value.stax_exmpt_yn,
          "party_as": "",
          "sourcedockno": this.docketService.basicDetailForm.value.referenceDocket,
          "multiplepickup_yn": "",
          "multipledelivery_yn": "",
          "doctype": "DKT",
          "multidelivery_yn": "",
          "multipickup_yn": "",
          "ctr_gpno": "",
          "ctr_delno": "",
          "pl_partner": "",
          "oct_amt": 0,
          "csgnaddrcd": "",
          "csgeaddrcd": "",
          "manual_dockno": this.docketService.basicDetailForm.value.cNoteNo,
          "company_code": this.docketService.loginUserList.Companycode, //login mathi
          "hday_appl_yn": "",
          "csgnmobile": this.docketService.consignorForm.value.consignorMobile,
          "csgemobile": this.docketService.consignorForm.value.consigneeMobile,
          "quot_no": "",
          "agnd_no": "",
          "party_name": this.docketService.basicDetailForm.value.billingName,
          "hday_booked_yn": "",
          "engineNo": "",
          "modelNo": "",
          "gpsNo": "",
          "csgnTinNo": "",
          "csgncstNo": "",
          "csgeTinNo": "",
          "csgecstNo": "",
          "tamNo": "",
          "chassisNo": "",
          "industry": "",
          "vehicleNo": this.docketService.basicDetailForm.value.vehicleno,
          "docketMode": "F",
          "gcType": "",
          "cft": this.docketService.invoiceform.value.cftTotal,
          "isVolumetric": this.docketService.basicDetailForm.value.isVolumetric,
          "isCODDOD": (this.docketService.basicDetailForm.value.IsCODDOD === 'Y' || this.docketService.basicDetailForm.value.IsCODDOD === true) ? true : false,
          "isODA": this.docketService.basicDetailForm.value.isODAApplicable,
          "isDACC": this.docketService.basicDetailForm.value.isDACC,
          "isLocalDocket": this.docketService.basicDetailForm.value.IsLocalDocket ? true : false,
          "isStaxExemp": this.docketService.freightForm.value.isStaxExemp ? true : false,
          "IsGSTApplied": this.docketService.freightForm.value.isStaxExemp ? true : false,
          "person": this.docketService.basicDetailForm.value.personName,
          "apmtMobile": this.docketService.basicDetailForm.value.contactNo,
          "apmtRemark": this.docketService.basicDetailForm.value.remarks,
          "fromTime": this.docketService.basicDetailForm.value.fromTime,
          "toTime": this.docketService.basicDetailForm.value.toTime,
          "cftWtRatio": this.docketService.invoiceform.value.cft_Ratio,
          "cfttot": this.docketService.invoiceform.value.cftTotal,
          "decval": this.docketService.invoiceform.value.totalDeclaredValue,
          "contractId": this.docketService.step2DetailsList.contractid,
          "chargeRule": "NONE",
          "chargeSubRule": "NONE",
          "baseCode1": "NONE",
          "baseCode2": "NONE",
          "contractDepth": this.docketService.depth,
          "flagProceed": this.docketService.flagprocedd,
          "codRateType": this.docketService.step2DetailsList.codRateType,
          "min_CODCharged": this.docketService.step2DetailsList.min_CODCharged,
          "codCharged": this.docketService.step2DetailsList.codCharged,
          "daccRateType": this.docketService.step2DetailsList.daccRateType,
          "daccCharged": this.docketService.step2DetailsList.daccCharged,
          "min_DACCCharged": this.docketService.step2DetailsList.min_DACCCharged,
          "dktdaccCharges": 0,
          "ftltype": this.docketService.basicDetailForm.value.typeMovement,
          "dockdate": new Date(this.docketService.basicDetailForm.value.cNoteDate).toISOString(),
          "is_ODA_Apply": this.docketService.basicDetailForm.value.isODAApplicable,
          "mailId": "",
          "referenceNo": this.docketService.basicDetailForm.value.referenceDocket,
          "originStateCode": this.docketService.basicDetailForm.value.csgngstState,
          "originStateName": this.docketService.basicDetailForm.value.originState,
          "destStateCode": this.docketService.basicDetailForm.value.csgegstState,
          "destStateName": this.docketService.basicDetailForm.value.destinationState,
          "isUnionTeritory": this.docketService.gstCalculationList.isunionterritory === "1",
          "origin_Area": this.docketService.basicDetailForm.value.origin_Area,///consinee mathi avshe adress
          "destination_Area": this.docketService.basicDetailForm.value.destination_Area,///consinor mathi avshe adress
          "custGSTNo": this.docketService.consignorForm.value.consignorGSTNo,
          "custGSTState": this.docketService.basicDetailForm.value.custGSTState,
          "csgeCustGSTNo": this.docketService.consignorForm.value.consigneeGSTNo,
          "csgeCustGSTState": this.docketService.basicDetailForm.value.csgeCustGSTState,
          "isCompletion": true,
          "billingState": this.docketService.freightForm.value.billingState,
          "eWayBillNo": this.docketService.basicDetailForm.value.ewayBillNo,
          "isCounterPickUpPRS": this.docketService.basicDetailForm.value.ISCounterPickUpPRS ? true : false,
          "isCounterDelivery": this.docketService.basicDetailForm.value.ISCounterDelivery ? true : false,
          "retailsd": false,
          "isDockType": "DKT",
          "txtVehicleNo": this.docketService.basicDetailForm.value.vehicleno,
          "isReferenceDKT": this.docketService.basicDetailForm.value.isreferenceDKT,
          "referenceDocketNo": this.docketService.basicDetailForm.value.referenceDocket,
          "totalPiece": 0,
          "isDKTPayment": this.docketService.basicDetailForm.value.isDocketPayment,
          "gstRateType": this.docketService.freightForm.value.gstRate,
          "isLSDocket": true,
          "origin": this.docketService.basicDetailForm.value.origin,
          "destination": this.docketService.basicDetailForm.value.destination,
          "consignor": this.docketService.consignorForm.value.consignorSelection,
          "consignee": this.docketService.consignorForm.value.consigneeSelection,
          "billingParty": this.docketService.basicDetailForm.value.billingParty,
          "freight": this.docketService.freightForm.value.freightCharges,
          "billigLocation": this.docketService.step2DetailsList.billingLocation,
          "docdt": new Date(this.docketService.basicDetailForm.value.cNoteDate).toISOString(),
          "tpCustGSTNo": "",
          "tpcd": "",
          "tpnm": "",
          "tpaddr": "",
          "tpCity": "",
          "tpPinCode": "",
          "tpTeleNo": "",
          "sacCode": this.docketService.basicDetailForm.value.sacCode,
          "sacCodeDesc": this.docketService.basicDetailForm.value.sacDescription,
          "exemptServices": this.docketService.basicDetailForm.value.exemptServices,
          "gstDeclarationDoc": "",
          "declarationType": "",
          "vehicleType": this.docketService.basicDetailForm.value.vehicleType,
          "isAppointmentDelivery": this.docketService.basicDetailForm.value.isAppointmentDelivery,
          "isCSDDelivery": this.docketService.basicDetailForm.value.iscsdDelivery,
          "isMAllDelivery": this.docketService.basicDetailForm.value.IsMAllDeliveryN,
          "DiscountType": this.docketService.freightForm.value.discountType,
          "AppointmentNo": "",
          "CSDNo": "",
          "MSDNo": "",
          "editinfo": "",
          "TrnServiceType": "",
          "QTY": "",
          "IsFromBillGeneration": "",
          "cutoff_applied_yn": "",
          "SerialNo": "",
          "CSGEFloor": 0,
          "ISOnSubtotalorTotal": "",
          "Discount": Number(this.docketService.freightForm.value.discount) || 0,
          "TRDays": 0,
          "IndentNo": this.docketService.basicDetailForm.value.prqNo || "",

        },
        wmdc: {
          "dockno": this.docketService.basicDetailForm.value.cNoteNo,
          "ratE_TYPE": this.docketService.freightForm.value.rateType,
          "frT_RATE": Number(this.docketService.freightForm.value.freightRate) || 0,
          "freighT_CALC": Number(this.docketService.freightForm.value.freightRate) || 0,
          "freight": Number(this.docketService.freightForm.value.freightCharges) || 0,
          "fov": this.docketService.freightForm.value.fovCharged,
          "fovRate": this.docketService.freightForm.value.fovRate,
          "subTotal": this.docketService.freightForm.value.subTotal,
          "svctax": 0,
          "cess": 0,
          "dkttot": this.docketService.freightForm.value.dktTotal,
          "hedu_cess": 0,
          "svctaX_Rate": 0,
          "discount": Number(this.docketService.freightForm.value.discount) || 0,
          "sbcRate": 0,
          "sbCess": 0,
          "fovCalculated": Number(this.docketService.freightForm.value.fovCalculated) || 0,
          "kkcRate": 0,
          "kkcAmount": 0,
          "gstType": this.docketService.gstCalculationList.gsttype,
          "igstRate": this.docketService.freightForm.value.igstrate || 0,
          "igstAmount": this.docketService.freightForm.value.igstamount || 0,
          "cgstRate": this.docketService.freightForm.value.cgstrate || 0,
          "cgstAmount": this.docketService.freightForm.value.cgstamount || 0,
          "sgstRate": this.docketService.freightForm.value.sgstrate || 0,
          "sgstAmount": this.docketService.freightForm.value.sgstamount || 0,
          "utgstRate": this.docketService.freightForm.value.utgstrate || 0,
          "utgstAmount": this.docketService.freightForm.value.utgstamount || 0,
          "advanceAmount": 0,
          "DiscountType": this.docketService.freightForm.value.discountType,
          "discountValue": Number(this.docketService.freightForm.value.discountAmount),
          "CODCollectionAmount": this.docketService.basicDetailForm.value.codCollectionAmount || 0,
        },
        "PC": {
          "paymentMode": "",
          "payAmount": 0,
          "chequeNo": "",
        },
      };

      const DKTsubTotal = Number(this.docketService.freightForm.value.subTotal) || 0;
      const DKTTotal = Number(this.docketService.freightForm.value.dktTotal) || 0;

      const docketcharges = {
        SubTotal: DKTsubTotal,
        DocketTotal: DKTTotal,
      };

      // const validationError = this.validateDocket(payload, DKTsubTotal, docketcharges, DKTTotal);

      // if (validationError) {
      //   this.sweetAlertService.error(validationError);
      //   window.scrollTo({ top: 0, behavior: "smooth" });
      //   return;
      // }
      const formData = new FormData();
      this.appendObjectToFormData(formData, payload.wmd, "DVM.WMD");
      this.appendObjectToFormData(formData, payload.wmdc, "DVM.WMDC");
      formData.append("DVM.isCompletion", "false");
      formData.append("DVM.IsFromCompletion", this.docketService?.loginUserList?.Type?.toString() === '1' ? "1" : "0");
      formData.append("docketInvoiceList", JSON.stringify(invoiceList));
      formData.append("DocketBoxLBHList", JSON.stringify(DocketBoxLBHList));
      formData.append("docketChargesList", JSON.stringify(listCCH));
      formData.append("DOCTYP", "DKT");
      formData.append("BaseLocationCode", "C003");

      formData.append("DynamicList", JSON.stringify(DynamicList));
      this.appendObjectToFormData(formData, payload.PC, "PC");

      // GSTDeclaration file
      const gstFile = this.docketService?.selectedFile;
      const existingGstDoc = this.docketService?.completiondata?.wmd?.gstDeclarationDoc || '';
      if (gstFile instanceof File) {
        formData.append("GSTDeclaration", gstFile, gstFile.name);
      } else {
        formData.append("GSTDeclaration", existingGstDoc);
      }

      // EwaybillInvoiceFile array
      this.docketService.invoiceRows.controls.forEach((row, i) => {
        const file = row.get('invoiceCopy')?.value;
        const existingName = row.get('invoiceFileName')?.value;

        if (file instanceof File) {
          // encode the row number into the filename itself — e.g. "row2__actual_invoice.pdf"
          const renamedFile = new File([file], `row${i}__${file.name}`, { type: file.type });
          formData.append('EwaybillInvoiceFile', renamedFile, renamedFile.name);
        } else if (existingName) {
          formData.append('EwaybillInvoiceFile', `row${i}__${existingName}`); // still same field, existing filename tagged too
        }
        // no file, no existing name -> nothing appended for this row (fine, since we're not counting on position)
      });

      formData.append("BaseFinYear", this.docketService.loginUserList.FinYear);
      formData.append("BaseCompanyCode", this.docketService.loginUserList.Companycode);
      formData.append("BaseUserName", this.docketService.BaseUserCode);
      formData.append("DVM.WMD.insupldt", new Date(this.docketService.consignorForm.value.policyDate).toISOString()),
        formData.append("DVM.PC.chequeDate", new Date().toISOString()),
        formData.append("DVM.WMD.permitdt", new Date().toISOString()),
        formData.append("DVM.WMD.sdD_Date", new Date().toISOString()),
        formData.append("DVM.WMD.dockdt", this.docketService.basicDetailForm.value.cNoteDate ? new Date(this.docketService.basicDetailForm.value.cNoteDate).toISOString() : '');
      // formData.append("DVM.WMD.cdeldt", new Date(this.docketService.freightData.edd).toISOString()),
      formData.append("DVM.WMD.cdeldt", this.docketService.freightData.edd);


      formData.append("DVM.WMD.AppointmentDT", this.docketService.basicDetailForm.value.appointmentDT ? new Date(this.docketService.basicDetailForm.value.appointmentDT).toISOString() : new Date().toISOString()),
        formData.append("DVM.WMD.Version", String(Number('27')));
      formData.append("DVM.docketType", "DKT");
      // RequestLogs............
      const requestLogs = this.formDataToJson(formData); // Use formDataToJson for the RequestLogs
      formData.append("RequestLogs", JSON.stringify(requestLogs));

      this.isSubmitting = true;
      if (!this.docketService.isComplition) {
        this.basicDetailService.onSubmit(formData).subscribe({
          next: (response: any) => {
            if (response) {
              window.scrollTo({ top: 0, behavior: 'smooth' });
              this.docketService.successMsg = 'Docket submitted successfully.'
              // window.parent.location.href = `${this.env.liveUrl}Operation/DocketDone/${'1'}?DOCKNO=${response.res.dockNo}&IsFromBillGeneration=N&src=angular`;
              // {btoa('angular')}
              if (!this.docketService.loginUserList?.prqData) {
                window.parent.location.href = `${this.env.liveUrl}Operation/DocketDone/${'1'}?DOCKNO=${response.res.dockNo}&BILLNO=${response.res.billNo}&MRSNo=${response.res.mrsNo}&APMTNO=${response.res.apmtNo}&id=${response.res.id}&IsFromBillGeneration=N&src=angular`;
              } else {
                // PRQ flow: show in-app success modal
                this.prqSuccessResult = response.res;
                this.showPRQSuccessModal = true;
                this.isSubmitting = false; // ✅ stop loader
              }
              this.docketService.basicDetailForm.reset();
              this.docketService.freightForm.reset();
              this.docketService.invoiceform.reset();
              this.docketService.consignorForm.reset();
            }
            // this.isSubmitting = false;
          },
          error: (error) => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
            this.docketService.submitErrorMsg = error?.error?.message;
            this.isSubmitting = false; // ✅ loader stop on error

          }
        });
      }
      if (this.docketService.isComplition) {
        this.basicDetailService.completionSubmit(formData).subscribe({
          next: (response: any) => {
            if (response) {
              window.scrollTo({ top: 0, behavior: 'smooth' });
              this.docketService.successMsg = 'Docket submitted successfully.'
              this.isRedirect = true;
              // window.parent.location.href = `${this.env.liveUrl}Operation/DocketDone/${'2'}?DOCKNO=${response.res.dockNo}&IsFromBillGeneration=N&src=angular`;
              window.parent.location.href = `${this.env.liveUrl}Operation/DocketDone/${'2'}?DOCKNO=${response.res.dockNo}&BILLNO=${response.res.billNo}&MRSNo=${response.res.mrsNo}&APMTNO=${response.res.apmtNo}&id=${response.res.id}&IsFromBillGeneration=N&src=angular`;
              this.docketService.basicDetailForm.reset();
              this.docketService.freightForm.reset();
              this.docketService.invoiceform.reset();
              this.docketService.consignorForm.reset();
            }
            // this.isSubmitting = false;
          },
          error: (error) => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
            this.docketService.submitErrorMsg = error?.error?.message;
            this.isSubmitting = false; // ✅ loader stop on error
            this.isRedirect = false;

          }
        });
      }
    } else {
      this.docketService.basicDetailForm.markAllAsTouched();
      this.docketService.consignorForm.markAllAsTouched();
      this.docketService.invoiceform.markAllAsTouched();
      this.docketService.freightForm.markAllAsTouched();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      this.docketService.invoiceRows.value.map((row: any) => {
        if (row.ewayinvoiceDate) {
          const originalDate = new Date(row.ewayinvoiceDate);
          originalDate.setHours(0, 0, 0, 0);

          // Fix: offset the timezone to keep it exactly at midnight local time before converting to string
          const localIsoString = new Date(originalDate.getTime() - (originalDate.getTimezoneOffset() * 60000)).toISOString().slice(0, -1);
          console.log("Original Date Object:", originalDate);
          console.log("Fixed Local ISO String:", localIsoString);
        }
      });
    }
  }

  appendObjectToFormData(formData: FormData, obj: any, parentKey: string = "") {
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        const value = obj[key];
        const formKey = parentKey ? `${parentKey}.${key}` : key;

        if (value !== null && typeof value === "object" && !Array.isArray(value)) {
          // Recursive call if nested object
          this.appendObjectToFormData(formData, value, formKey);
        } else {
          formData.append(formKey, value !== null && value !== undefined ? String(value) : "");
        }
      }
    }
  }

  formDataToJson(formData: FormData): object {
    const obj: any = {};

    formData.forEach((value, key) => {
      // Check if the key already exists in the object
      if (obj[key]) {
        // If it exists and is an array, push the new value into the array
        if (Array.isArray(obj[key])) {
          obj[key].push(value);
        } else {
          // If it exists but is not an array, convert it into an array
          obj[key] = [obj[key], value];
        }
      } else {
        // Otherwise, just add the key-value pair
        obj[key] = value;
      }
    });

    return obj;
  }

  validateDocket(DVM: any, DKTsubTotal: number, docketcharges: any, DKTTotal: number): string | null {
    let CalculatedFREIGHT = 0;

    // 🔹 Freight Calculation
    switch (this.docketService.freightForm.value.rateType) {
      case "P":
        CalculatedFREIGHT =
          this.docketService.invoiceform.value.totalNoOfPkgs *
          this.docketService.freightForm.value.freightRate;
        break;
      case "F":
        CalculatedFREIGHT = this.docketService.freightForm.value.freightRate;
        break;
      case "T":
        CalculatedFREIGHT =
          (Math.max(
            this.docketService.invoiceform.value.finalActualWeight || 0,
            this.docketService.invoiceform.value.totalCubicWeight || 0
          ) *
            this.docketService.freightForm.value.freightRate) / 1000;
        break;
      case "W":
        CalculatedFREIGHT =
          Math.max(
            this.docketService.invoiceform.value.finalActualWeight || 0,
            this.docketService.invoiceform.value.totalCubicWeight || 0
          ) * this.docketService.freightForm.value.freightRate;
        break;
    }

    // 🟢 Freight Validation
    if (
      Math.round(CalculatedFREIGHT) !==
      Math.round(Number(this.docketService.freightForm.value.freightCharges))
    ) {
      this.sweetAlertService.error("Freight Not Calculated Right. Please Check Freight and then submit.");
    }

    // 🟢 EDD Validation
    if (!this.docketService.freightData.edd) {
      this.sweetAlertService.error("EDD Date cannot be blank.");
    }

    // 🟢 Charge Weight Validation
    if (
      Math.max(
        this.docketService.invoiceform.value.finalActualWeight || 0,
        this.docketService.invoiceform.value.totalCubicWeight
      ) <= 0
    ) {
      this.sweetAlertService.error("Charge weight cannot be 0.");
    }

    // 🟢 SubTotal Validation
    if (Math.round(DKTsubTotal) !== Math.round(docketcharges.SubTotal)) {
      this.sweetAlertService.error("Problem in Docket Subtotal Calculation. Please retry and check charges properly.");
    }

    // 🟢 Docket Total Validation
    const DKtTotDiff = DKTTotal - docketcharges.DocketTotal;
    if (Math.abs(DKtTotDiff) >= 1) {
      this.sweetAlertService.error("Problem in Docket Total Calculation. Please retry and check charges properly.");
    }

    return null; // ✅ all validations passed
  }



}

