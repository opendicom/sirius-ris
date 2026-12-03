import { NgModule, APP_INITIALIZER } from '@angular/core';
import { CommonModule } from '@angular/common';

import { ApiKeyRoutingModule } from '@modules/api-key/api-key-routing.module';

import { AppInitializer } from '@app/app-initializer';
import { SharedModule } from '@shared/shared.module';
import { SharedMaterialModule } from '@shared/shared-material.module';

import { BoardComponent } from '@modules/api-key/components/board/board.component';

@NgModule({
  declarations: [
    BoardComponent
  ],
  imports: [
    CommonModule,
    ApiKeyRoutingModule,
    SharedModule,
    SharedMaterialModule
  ],
  providers: [
    // If you enter this module directly (e.g. a waiting room screen or a QR code),
    // it is necessary to initialize the app from the module:
    AppInitializer,
    { provide: APP_INITIALIZER, useFactory: (appInitializer: AppInitializer) => appInitializer.initializeApp(), multi: true, deps: [AppInitializer] },
  ]
})
export class ApiKeyModule { }