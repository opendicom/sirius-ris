import { Component, OnInit } from '@angular/core';

//--------------------------------------------------------------------------------------------------------------------//
// IMPORTS:
//--------------------------------------------------------------------------------------------------------------------//
import { Router, ActivatedRoute } from '@angular/router';                               // Router and Activated Route Interface
import { SharedPropertiesService } from '@shared/services/shared-properties.service';   // Shared Properties
import { SharedFunctionsService } from '@shared/services/shared-functions.service';     // Shared Functions
import { regexObjectId } from '@env/environment';                                       // Enviroments
import { I18nService } from '@shared/services/i18n.service';                            // I18n Service
//--------------------------------------------------------------------------------------------------------------------//

@Component({
  selector: 'app-view',
  templateUrl: './view.component.html',
  styleUrls: ['./view.component.css']
})
export class ViewComponent implements OnInit {
  public loading: boolean = true;
  public template: any;

  //Inject services to the constructor:
  constructor(
    private router: Router,
    private objRoute: ActivatedRoute,
    private sharedProp: SharedPropertiesService,
    private sharedFunctions: SharedFunctionsService,
    private i18n: I18nService
  ){
    //Get Logged User Information:
    this.sharedProp.userLogged = this.sharedFunctions.getUserInfo();

    //Set action properties:
    sharedProp.actionSetter({
      content_title   : this.i18n.instant('SLOTS_TEMPLATES.VIEW.TITLE'),
      content_icon    : 'view_timeline',
      add_button      : false,
      filters_form    : false
    });

    //Set element:
    sharedProp.elementSetter('slots_templates');
  }

  ngOnInit(): void {
    //Extract sent data (Parameters by routing):
    const id = this.objRoute.snapshot.params['_id'];

    //Check that it is a valid ObjectId:
    if(!regexObjectId.test(id)){
      this.router.navigate(['/slots_templates/list']);
      return;
    }

    const params = {
      'filter[_id]': id,
      'proj[name]': 1,
      'proj[status]': 1,
      'proj[equipments]': 1,
      'proj[organization.short_name]': 1,
      'proj[branch.short_name]': 1,
      'proj[service.name]': 1,
      'proj[service.calendarOptions]': 1,
      'proj[service.equipments._id]': 1,
      'proj[service.equipments.name]': 1,
      'proj[procedures._id]': 1,
      'proj[procedures.name]': 1,
      'proj[procedures.equipments]': 1
    };

    this.sharedFunctions.find('slots_templates', params, (res: any) => {
      this.template = res.data?.[0];
      this.loading  = false;
    }, false, false, false);
  }
}
