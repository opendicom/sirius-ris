import { NgModule, APP_INITIALIZER } from '@angular/core';
import { CommonModule } from '@angular/common';

import { SlotsTemplatesRoutingModule } from '@modules/slots-templates/slots-templates-routing.module';

import { AppInitializer } from '@app/app-initializer';
import { SharedModule } from '@shared/shared.module';
import { SharedMaterialModule } from '@shared/shared-material.module';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';

import { ListComponent } from '@modules/slots-templates/components/list/list.component';
import { ViewComponent } from '@modules/slots-templates/components/view/view.component';
import { DayCalendarComponent } from '@modules/slots-templates/components/day-calendar/day-calendar.component';

//---------------------------------------------------------------------------------------------------------------------------//
// FullCalendar:
//---------------------------------------------------------------------------------------------------------------------------//
//Import modules and plugins:
import { FullCalendarModule } from '@fullcalendar/angular';
import resourceTimeGridPlugin from '@fullcalendar/resource-timegrid';
import interactionPlugin from '@fullcalendar/interaction';

//Register FullCalendar plugins:
FullCalendarModule.registerPlugins([
  resourceTimeGridPlugin,
  interactionPlugin
]);
//---------------------------------------------------------------------------------------------------------------------------//


@NgModule({
  declarations: [
    ListComponent,
    ViewComponent,
    DayCalendarComponent
  ],
  imports: [
    CommonModule,
    SlotsTemplatesRoutingModule,
    SharedModule,
    SharedMaterialModule,
    FormsModule,
    ReactiveFormsModule,

    //FullCalendar:
    FullCalendarModule
  ],
  providers: [
    AppInitializer,
    { provide: APP_INITIALIZER, useFactory: (appInitializer: AppInitializer) => appInitializer.initializeApp(), multi: true, deps: [AppInitializer] },
  ]
})
export class SlotsTemplatesModule { }
