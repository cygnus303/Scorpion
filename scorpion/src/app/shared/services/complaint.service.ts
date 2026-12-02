import { Inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { IApiBaseResponse } from '../interface/api-base-action-response';
import { ApiHandlerService } from './api-handler.service';
import {
  AddComplaintRequest,
  CommonResponse,
  ComplaintDetailResponse,
  ComplaintGetUser,
  ComplaintResponse,
  DocDataDetail,
  EscalatedHistory,
  ReassignHistory,
  TicketAddressToResponse,
  UpdateHistory
} from '../models/complaint.model';
import { generalMasterResponse as GeneralMasterResponse } from '../models/general-master.model';

@Injectable({
  providedIn: 'root'
})
export class ComplaintService {

  constructor(
    @Inject(ApiHandlerService) private apiHandlerService: ApiHandlerService
  ) { }

  getComplaintList(
    filters: any
  ): Observable<IApiBaseResponse<ComplaintResponse[]>> {
    return this.apiHandlerService.Get('user/GetComplaintList', filters);
  }

  getComplaintListexport(
    userId: any,
    startDate: any,
    endDate: any,
    filters: any
  ): Observable<IApiBaseResponse<ComplaintResponse[]>> {
    return this.apiHandlerService.Get(`user/export?UserId=${userId}&startdate=${startDate}&enddate=${endDate}`, filters);
  }

  // importComplaint(formData: any): Observable<IApiBaseResponse<CommonResponse>> {
  //   return this.apiHandlerService.Post('Complaint/ImportComplaints', formData);
  // }

  getComplaintDetails(id: string, UserId: string): Observable<IApiBaseResponse<ComplaintDetailResponse>> {
    return this.apiHandlerService.Get(`user/GetDetail/${id}?UserId=${UserId}`);
  }

  getTicketAddressTo(): Observable<IApiBaseResponse<TicketAddressToResponse[]>> {
    return this.apiHandlerService.Get(`user/TicketAddressTo`);
  }

  addComplaint(
    addComplaintRequest: AddComplaintRequest
  ): Observable<IApiBaseResponse<CommonResponse>> {
    return this.apiHandlerService.Post(`user/Add?FlagType=${'A'}`, addComplaintRequest);
  }


  AddEscTktComplaint(
    addComplaintRequest: AddComplaintRequest
  ): Observable<IApiBaseResponse<CommonResponse>> {
    return this.apiHandlerService.Post('user/AddEscTkt', addComplaintRequest);
  }

  closeTicket(
    addComplaintRequest: AddComplaintRequest
  ): Observable<IApiBaseResponse<CommonResponse>> {
    return this.apiHandlerService.Post('user/close', addComplaintRequest);
  }

  updateComplaint(
    id: string,
    addComplaintRequest: AddComplaintRequest
  ): Observable<IApiBaseResponse<CommonResponse>> {
    return this.apiHandlerService.Post('user/Update/' + id, addComplaintRequest);
  }

  reassignTicket(payload: any): Observable<IApiBaseResponse<CommonResponse>> {
    return this.apiHandlerService.Post('User/ReassignTicketSubmit', payload);
  }

  deleteComplaint(id: string): Observable<IApiBaseResponse<CommonResponse>> {
    return this.apiHandlerService.Patch('user/' + id, null);
  }

  getComplaintGetUser(userid: string): Observable<IApiBaseResponse<ComplaintGetUser>> {
    return this.apiHandlerService.Get(`user/GetUser?userid=${userid}`);
  }

  getDocDataDetail(
    docketNo: string
  ): Observable<IApiBaseResponse<DocDataDetail>> {
    return this.apiHandlerService.Get(`user/GetDocData?docNo=${docketNo}`);
  }

  getCompalintCounteData(filters: any): Observable<IApiBaseResponse<any>> {
    return this.apiHandlerService.Get('user/GetCount', filters);
  }

  getTicketSourceData(filters: any): Observable<IApiBaseResponse<any>> {
    return this.apiHandlerService.Get('Dashboard/ComplaintBySource', filters);
  }

  getTicketDaywiseData(filters: any): Observable<IApiBaseResponse<any>> {
    return this.apiHandlerService.Get('Dashboard/ComplaintCountDayWise', filters);
  }

  getTicketStatusData(filters: any): Observable<IApiBaseResponse<any>> {
    return this.apiHandlerService.Get('Dashboard/ComplaintByStatus', filters);
  }

  getAssignTo(locCode: string): Observable<IApiBaseResponse<any>> {
    return this.apiHandlerService.Get(`user/AssignTo?BranchCode=${locCode}`);
  }

  getupdateHistory(Id: string): Observable<IApiBaseResponse<UpdateHistory>> {
    return this.apiHandlerService.Get(`user/UpdateHistory?Id=${Id}`);
  }

  getEscalatedHistory(Id: string): Observable<IApiBaseResponse<EscalatedHistory>> {
    return this.apiHandlerService.Get(`user/EscalatedHistory?Id=${Id}`);
  }

  getReassignHistory(Id: string): Observable<IApiBaseResponse<ReassignHistory[]>> {
    return this.apiHandlerService.Get(`User/ReassignHistory?Id=${Id}`);
  }

  getTicketSubType(codeId: string): Observable<IApiBaseResponse<GeneralMasterResponse[]>> {
    return this.apiHandlerService.Get(`external/CodeSubType?codeId=${codeId}`);
  }

  downloadSampleComplaint(userId: string): Observable<Blob> {
    return this.apiHandlerService.DownloadFile(`user/DownloadSampleFileComplaint?userid=${userId}`);
  }

  importComplaint(params: any, formData: any): Observable<IApiBaseResponse<any>> {
    return this.apiHandlerService.Post(`user/ImportExcelUplaodComp?userID=${params.userID}&FlagType=${params.FlagType}`, formData);
  }
  
  getGetEnquiryList(filters: any): Observable<IApiBaseResponse<ComplaintResponse[]>> {
    return this.apiHandlerService.Get('user/GetEnquiryList', filters);
  }

    GetEnquiryDetail(id: string, UserId: string): Observable<IApiBaseResponse<ComplaintDetailResponse>> {
    return this.apiHandlerService.Get(`user/GetEnquiryDetail/${id}?UserId=${UserId}`);
  }

  getEnquirySubType(codeId: string): Observable<IApiBaseResponse<GeneralMasterResponse[]>> {
    return this.apiHandlerService.Get(`external/CodeEnquirySubType?codeId=${codeId}`);
  }
}
