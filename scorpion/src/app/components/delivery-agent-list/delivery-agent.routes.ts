import { Routes } from '@angular/router';
import { DeliveryAgentListComponent } from './delivery-agent-list.component';
import { DocketGuard } from 'app/shared/docket.guard';
import { VendorContractListComponent } from '../vendor-contract-list/vendor-contract-list.component';
import { MenuAccessComponent } from 'app/layouts/menu-access/menu-access.component';
import { ComplaintListComponent } from '../complaint-list/complaint-list.component';

export const DeliveryRoutes: Routes = [
  {
    path: 'delivery-agent',
    component: DeliveryAgentListComponent,
    canActivate: [DocketGuard]
  },
  {
    path: 'VendorContractTypeWise',
    component: VendorContractListComponent,
    canActivate: [DocketGuard]
  },
  {
    path: 'complaintList',
    component: ComplaintListComponent,
    canActivate: [DocketGuard]
  },
  {
    path: 'MenuAccess',
    component: MenuAccessComponent,
    canActivate: [DocketGuard]
  },
];
