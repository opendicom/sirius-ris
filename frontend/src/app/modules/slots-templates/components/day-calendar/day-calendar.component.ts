import { Component, Input, OnChanges } from '@angular/core';

//--------------------------------------------------------------------------------------------------------------------//
// IMPORTS:
//--------------------------------------------------------------------------------------------------------------------//
import { SharedPropertiesService } from '@shared/services/shared-properties.service';       // Shared Properties
import { SharedFunctionsService } from '@shared/services/shared-functions.service';         // Shared Functions
import { I18nService } from '@shared/services/i18n.service';                                // I18n Service
import { CalendarOptions } from '@fullcalendar/angular';                                    // FullCalendar Options
import allLocales from '@fullcalendar/core/locales-all';                                    // FullCalendar Locale LANG
//--------------------------------------------------------------------------------------------------------------------//

//A template has no date, FullCalendar needs one (it is never displayed):
const TEMPLATE_DATE = '2000-01-03';

//--------------------------------------------------------------------------------------------------------------------//
// DAY CALENDAR:
// Typical day of a service: one column per equipment (also the ones without slots) with the slots of the template.
//--------------------------------------------------------------------------------------------------------------------//
@Component({
  selector: 'app-day-calendar',
  templateUrl: './day-calendar.component.html',
  styleUrls: ['./day-calendar.component.css']
})
export class DayCalendarComponent implements OnChanges {
  //Service with its equipments (columns) and calendarOptions (optional):
  @Input() service: any;

  //Equipments of the template: [{ fk_equipment, slots: [{ start, end, fk_procedure }] }]
  @Input() equipments: any[] = [];

  //Procedures used by the slots:
  @Input() procedures: any[] = [];

  public calendarOptions: CalendarOptions = {};

  //Inject services to the constructor:
  constructor(
    private i18n: I18nService,
    private sharedProp: SharedPropertiesService,
    private sharedFunctions: SharedFunctionsService
  ){ }

  ngOnChanges(): void {
    //Service calendar options or the global ones:
    const globalOptions = this.sharedProp.mainSettings.FullCalendarOptions;
    const { slotMinTime, slotMaxTime, slotDuration } = this.service?.calendarOptions || globalOptions;

    //Slots of all the equipments:
    const slots = (this.equipments || []).flatMap((current: any) => current.slots.map((slot: any) => ({ ...slot, fk_equipment: current.fk_equipment })));

    //First start and last end (HH:MM strings can be compared directly):
    const firstStart = slots.map((slot: any) => slot.start).sort()[0];
    const lastEnd    = slots.map((slot: any) => slot.end).sort().pop();

    this.calendarOptions = {
      ...globalOptions,
      locales       : allLocales,
      initialView   : 'resourceTimeGridDay',
      initialDate   : TEMPLATE_DATE,
      timeZone      : 'UTC',
      headerToolbar : false,
      editable      : false,
      slotDuration  : slotDuration,

      //Extend the hours if there are slots outside of them (FullCalendar would hide them):
      slotMinTime   : firstStart && firstStart < slotMinTime ? firstStart.slice(0, 2) + ':00:00' : slotMinTime,
      slotMaxTime   : lastEnd && lastEnd + ':00' > slotMaxTime ? String(Number(lastEnd.slice(0, 2)) + 1).padStart(2, '0') + ':00:00' : slotMaxTime,
      scrollTime    : firstStart ? firstStart + ':00' : slotMinTime,

      resourceOrder : 'title',
      resources     : (this.service?.equipments || []).map((current: any) => ({ id: current._id, title: current.name })),
      events        : slots.map((slot: any) => this.setEvent(slot)),

      //Procedure name and detail (textContent: the names are never interpreted as HTML):
      eventContent  : (arg: any) => ({ domNodes: [arg.event.title, arg.event.extendedProps.detail].map(text => {
        const $line = document.createElement('div');
        $line.textContent = text;
        return $line;
      }) }),

      //Full text on hover (short slots cut it):
      eventDidMount : (arg: any) => { arg.el.title = arg.event.title + '\n' + arg.event.extendedProps.detail; }
    };

    // Fix FullCalendar bug first Render:
    this.sharedFunctions.fixFullCalendarRender();
  }

  private setEvent(slot: any): any {
    const procedure = (this.procedures || []).find((current: any) => current._id === slot.fk_procedure);
    const duration  = procedure?.equipments?.find((current: any) => current.fk_equipment === slot.fk_equipment)?.duration;

    //Appointments that fit in the slot (not displayed if the duration changed and it is no longer exact):
    const count = (this.toMinutes(slot.end) - this.toMinutes(slot.start)) / duration;
    let detail  = slot.start + ' - ' + slot.end;

    if(Number.isInteger(count) && count > 0){
      detail += ' · ' + this.i18n.instant('SLOTS_TEMPLATES.VIEW.' + (count === 1 ? 'APPOINTMENTS_ONE' : 'APPOINTMENTS_MANY'), { count, duration });
    }

    return {
      resourceId  : slot.fk_equipment,
      title       : procedure?.name ?? this.i18n.instant('SLOTS_TEMPLATES.VIEW.UNKNOWN_PROCEDURE'),
      start       : TEMPLATE_DATE + 'T' + slot.start + ':00',
      end         : TEMPLATE_DATE + 'T' + slot.end + ':00',
      detail
    };
  }

  private toMinutes(time: string): number {
    const [ hours, minutes ] = time.split(':');
    return Number(hours) * 60 + Number(minutes);
  }
}
