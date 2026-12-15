import { Component, OnInit, DoCheck, ViewChild, ElementRef } from '@angular/core';

//--------------------------------------------------------------------------------------------------------------------//
// IMPORTS:
//--------------------------------------------------------------------------------------------------------------------//
import { ActivatedRoute } from '@angular/router';                                               // Activated Route Interface
import { SharedPropertiesService } from '@shared/services/shared-properties.service';           // Shared Properties
import { SharedFunctionsService } from '@shared/services/shared-functions.service';             // Shared Functions
import { I18nService } from '@shared/services/i18n.service';                                    // I18n Service
import { regexObjectId, ISO_3166, objectKeys } from '@env/environment';                         // Enviroments
//--------------------------------------------------------------------------------------------------------------------//

@Component({
  selector: 'app-list',
  templateUrl: './list.component.html',
  styleUrls: ['./list.component.css']
})
export class ListComponent implements OnInit, DoCheck {
  //Set component properties:
  public country_codes          : any = ISO_3166;
  public documentTypesKeys      : string[] = objectKeys.documentTypesKeys;
  
  //Loading state management:
  public loading: boolean = false;
  private initialLoad: boolean = true;
  private previousParams: any;
  private previousResponse: any;
  public originalData: any[] = [];
  
  //Table to XLSX (SheetJS CE):
  private excludedColumns = [this.i18n.instant('BILLING.LIST.TABLE.ACTIONS')];
  @ViewChild('main_list') table!: ElementRef;
  tableToExcel(): void { this.sharedFunctions.tableToXLSX(this.i18n.instant('BILLING.LIST.EXCEL_SHEET_NAME'), this.table, this.excludedColumns) }
  
  //Performing Complete flow states:
  public completeFS: any = ['P05', 'P06', 'P07', 'P08', 'P09', 'P10'];

  //Set visible columns of the list:
  public displayedColumns: string[] = [
    'element_action',
    'flow_state',
    'date',
    'auth_date',
    'report_control',
    'documents',
    'names',
    'surnames',
    'details',
    'contrast',
    'anesthesia',
    'urgency',
    //'status',
    'referring'
  ];
  
  //Inject services to the constructor:
  constructor(
    private objRoute        : ActivatedRoute,
    public sharedProp       : SharedPropertiesService,
    public sharedFunctions  : SharedFunctionsService,
    public i18n             : I18nService
  ){
    //Get Logged User Information:
    this.sharedProp.userLogged = this.sharedFunctions.getUserInfo();
  
    //Set action properties:
    sharedProp.actionSetter({
      content_title       : this.i18n.instant('BILLING.LIST.TITLE'),
      content_icon        : 'attach_money',
      add_button          : false,
      duplicated_surnames : true,     // Check duplicated surnames
      nested_element      : false,    // Set nested element
      filters_form        : true,
      filters : {
        search        : true,
        date          : false,
        date_range    : 'date',
        urgency       : true,
        status        : true,
        flow_state    : true,
        modality      : 'modality._id',   //FK name in schema
        fk_user       : false,
        log_event     : false,
        pager         : true,
        clear_filters : true
      },
      advanced_search : false
    });
  
    //Set element:
    sharedProp.elementSetter('performing');
  
    //Initialize action fields:
    this.sharedProp.filter        = '';
    this.sharedProp.urgency       = '';
    this.sharedProp.status        = '';
    this.sharedProp.flow_state    = '';
    this.sharedProp.date          = '';
    this.sharedProp.date_range    = {
      start : '',
      end   : ''
    };
    this.sharedProp.modality      = '';
    this.sharedProp.fk_user       = '';
    this.sharedProp.log_event     = '';
    this.sharedProp.log_element   = '';
  
    //Initialize selected items:
    this.sharedProp.selected_items = [];
    this.sharedProp.checked_items = [];
  
    //Set initial request params:
    this.sharedProp.regex         = 'true';
    this.sharedProp.filterFields  = [
      'appointment.referring.organization.name',
      'appointment.referring.branch.name',
      'appointment.referring.service.name',
  
      'patient.person.documents.document',
      'patient.person.name_01',
      'patient.person.name_02',
      'patient.person.surname_01',
      'patient.person.surname_02',
  
      'procedure.name',
      'equipment.name'
    ];
    this.sharedProp.projection    = {
      'appointment.referring': 1,
      'appointment.cancellation_reasons': 1,
      'appointment.outpatient': 1,
      'appointment.inpatient': 1,
      'appointment.urgency': 1,
      'appointment.report_before': 1,
      'appointment.study_iuid': 1,
      'appointment.contrast': 1,
      'fk_appointment': 1,
      'date': 1,
      'flow_state': 1,
      'patient': 1,
      'status': 1,
      'equipment.name': 1,
      'equipment.AET': 1,
      'procedure.name': 1,
      'procedure.code': 1,
      'procedure.reporting_delay': 1,
      'injection': 1,
      'modality': 1,
      'anesthesia': 1,
      'urgency': 1
    };
    this.sharedProp.sort          = { 'date': -1, 'urgency': 1, 'status': -1, 'appointment.imaging.organization._id': 1 };
    this.sharedProp.pager         = { page_number: 1, page_limit: this.sharedProp.mainSettings.appSettings.default_page_sizes[0] };
    this.sharedProp.group         = false;
  
    //Refresh request params:
    sharedProp.paramsRefresh();
  }
  
  ngOnInit(): void {
    //Extract sent data (Parameters by routing):
    const id = this.objRoute.snapshot.params['_id'];
  
    //If have an _id and this is valid ObjectId, change params to findById:
    if(id !== undefined && regexObjectId.test(id)){
      this.sharedProp.params['filter[_id]'] = id;
    }
  
    //Set loading state:
    this.loading = true;

    //First search (List):
    this.sharedFunctions.find(this.sharedProp.element, this.sharedProp.params, resPerforming => {
      //Find the authenticated ones:
      this.sharedFunctions.getAuthenticated(resPerforming.data);

      //Set loading to false when data is received:
      this.loading = false;
      this.originalData = [...this.sharedFunctions.response.data];

      //Initialize base state for change detection after initial load:
      this.previousParams = JSON.parse(JSON.stringify(this.sharedProp.params));
      this.previousResponse = this.sharedFunctions.response;

      //Mark initial load as complete:
      this.initialLoad = false;
    });
  }

  ngDoCheck(): void {
    //Only execute detection logic after initial load is complete:
    if(this.initialLoad){
      return;
    }

    //Detect changes in request params from action component (indicates new search):
    const currentParamsStr = JSON.stringify(this.sharedProp.params);
    const previousParamsStr = JSON.stringify(this.previousParams);

    if(currentParamsStr !== previousParamsStr){
      //Params changed - set loading to true:
      this.loading = true;
      //Update previous params to current state:
      this.previousParams = JSON.parse(currentParamsStr);
      return;
    }
    if(this.sharedFunctions.response !== this.previousResponse){
      this.previousResponse = this.sharedFunctions.response;
      if(this.sharedFunctions.response){
        this.originalData = [...this.sharedFunctions.response.data];
        //Response received - mark loading as complete:
        this.loading = false;
      }
    }
  }
}