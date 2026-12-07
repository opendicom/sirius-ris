import { Component, OnInit } from '@angular/core';

//--------------------------------------------------------------------------------------------------------------------//
// IMPORTS:
//--------------------------------------------------------------------------------------------------------------------//
import { Router, ActivatedRoute } from '@angular/router';                               // Router and Activated Route Interface (To get information about the routes)
import { FormGroup, FormBuilder, Validators } from '@angular/forms';                    // Reactive form handling tools
import { SharedPropertiesService } from '@shared/services/shared-properties.service';   // Shared Properties
import { SharedFunctionsService } from '@shared/services/shared-functions.service';     // Shared Functions
import { ISO_3166, apiKeyPatientData, apiKeyPatientDataDefault, objectKeys } from '@env/environment'; // Enviroment
import { Clipboard } from '@angular/cdk/clipboard';                                     // Clipboard (Copy API key)
import { ApiClientService } from '@shared/services/api-client.service';                 // API Client Service
import { MatDialog } from '@angular/material/dialog';                                   // Material Dialog
import { RegenerateApiKeyComponent } from '@modules/branches/components/regenerate-api-key/regenerate-api-key.component'; // Regenerate API key dialog
import * as customBuildEditor from '@assets/plugins/customBuildCKE/ckeditor';           // CKEditor
import { I18nService } from '@shared/services/i18n.service';                            // I18n Service
//--------------------------------------------------------------------------------------------------------------------//

@Component({
  selector: 'app-form',
  templateUrl: './form.component.html',
  styleUrls: ['./form.component.css']
})
export class FormComponent implements OnInit {
  public country_codes    : any = ISO_3166;

  //API key display options (keys must match backend api_key/display):
  public displayNameKeys     : string[] = objectKeys.apiKeyDisplayNameKeys;
  public displayDocumentKeys : string[] = objectKeys.apiKeyDisplayDocumentKeys;

  //Create CKEditor component and configure them:
  public appointmentFooterEditor = customBuildEditor;

  //Initialize Selected File Control Variable:
  public selectedFile           : any = null;
  public selectedLogoController : boolean = false;

  //PDF reports logo preview (data URI from FileReader or DB):
  public previewLogo : string | null = null;

  //API key. The key is never part of the form values:
  public apiKey : string = '';
  public apiKeyPatientDataOptions : Array<string> = Object.keys(apiKeyPatientData);

  //Set references objects:
  public availableOrganizations: any;

  //Filtered list used by the organization matAutocomplete:
  public filteredOrganizations: any[] = [];

  //Define Formgroup (Reactive form handling):
  public form!: FormGroup;

  //Re-define method in component to use in HTML view:
  public getKeys: any;

  //Define id and form_action variables (Activated Route):
  public _id: string = '';
  private keysWithValues: Array<string> = [];
  public form_action: any;

  //Set Reactive form:
  private setReactiveForm(fields: any): void{
    this.form = this.formBuilder.group(fields);
  }

  //Inject services, components and router to the constructor:
  constructor(
    public formBuilder: FormBuilder,
    private router: Router,
    private objRoute: ActivatedRoute,
    public sharedProp: SharedPropertiesService,
    private sharedFunctions: SharedFunctionsService,
    private i18n: I18nService,
    private clipboard: Clipboard,
    private apiClient: ApiClientService,
    private dialog: MatDialog
  ){
    //Pass Service Method:
    this.getKeys = this.sharedFunctions.getKeys;

    //Get Logged User Information:
    this.sharedProp.userLogged = this.sharedFunctions.getUserInfo();

    //Set action properties:
    sharedProp.actionSetter({
      content_title : this.i18n.instant('BRANCHES.FORM.TITLE'),
      content_icon  : 'account_tree',
      add_button    : false,
      filters_form  : false,
    });

    //Set element:
    sharedProp.elementSetter('branches');

    //Set Reactive Form (First time):
    this.setReactiveForm({
      fk_organization     : ['', [Validators.required]],
      fk_organization_input : [''], //Visible text input for organization matAutocomplete.
      short_name          : ['', [Validators.required]],
      name                : ['', [Validators.required]],
      OID                 : [''],
      country_code        : [ this.sharedProp.mainSettings.appSettings.default_country, [Validators.required]],
      structure_id        : [''],
      suffix              : [''],
      status              : ['true'],
      appointment_footer  : [ '', [this.sharedFunctions.visibleLengthValidator(3, 3000)] ],
      api_key_enabled       : [false],
      api_key_display_name     : ['none'],
      api_key_display_document : ['masked']
    });
  }

  ngOnInit(): void {
    //Find references:
    this.findReferences();

    //Extract sent data (Parameters by routing):
    this.form_action = this.objRoute.snapshot.params['action'];

    //Get data from the DB (Only in case that form_action == update):
    if(this.form_action == 'update'){
      //Extract sent data (Parameters by routing):
      this._id = this.objRoute.snapshot.params['_id'];

      //Check if element is not empty:
      if(this._id != ''){
        //Request params:
        const params = {
          'filter[_id]': this._id,
          'proj[fk_organization]': 1,
          'proj[short_name]': 1,
          'proj[name]': 1,
          'proj[OID]': 1,
          'proj[country_code]': 1,
          'proj[structure_id]': 1,
          'proj[suffix]': 1,
          'proj[status]': 1,
          'proj[base64_logo]': 1,
          'proj[appointment_footer]': 1,
          'proj[api_key_enabled]': 1,
          'proj[api_key]': 1,                 
          'proj[api_key_display_name]': 1,
          'proj[api_key_display_document]': 1
        };

        //Find element to update:
        this.sharedFunctions.find(this.sharedProp.element, params, (res) => {

          //Check operation status:
          if(res.success === true){
            //Prevent undefined error on CKEditor fields:
            if(res.data[0].appointment_footer == undefined ){ res.data[0].appointment_footer = ''; }

            //Send data to the form:
            this.setReactiveForm({
              fk_organization     : res.data[0].fk_organization,
              fk_organization_input : [''],
              short_name          : res.data[0].short_name,
              name                : res.data[0].name,
              OID                 : res.data[0].OID,
              country_code        : res.data[0].country_code,
              structure_id        : res.data[0].structure_id,
              suffix              : res.data[0].suffix,
              status              : [ `${res.data[0].status}` ], //Use back tip notation to convert string
              appointment_footer  : [ res.data[0].appointment_footer, [this.sharedFunctions.visibleLengthValidator(3, 3000)] ],
              api_key_enabled       : [ res.data[0].api_key_enabled === true ],
              api_key_display_name     : [ res.data[0].api_key_display_name || 'none' ],
              api_key_display_document : [ res.data[0].api_key_display_document || 'masked' ]
            });

            //Set API key (Read only):
            this.apiKey = res.data[0].api_key || '';

            //Set base64_logo:
            if(res.data[0].base64_logo !== null && res.data[0].base64_logo !== undefined && res.data[0].base64_logo !== ''){
              //Set selected Logo Controller:
              this.selectedLogoController = true;
              this.previewLogo = this.sharedFunctions.getLogoDataURI(res.data[0].base64_logo);
            }

            //Set visible organization text (matAutocomplete):
            this.setOrganizationInput();

            //Get property keys with values:
            this.keysWithValues = this.sharedFunctions.getKeys(this.form.value, false, true);

          } else {
            //Return to the list with request error message:
            this.sharedFunctions.sendMessage(this.i18n.instant('BRANCHES.FORM.EDIT_ERROR') + res.message);
            this.router.navigate(['/' + this.sharedProp.element + '/list']);
          }
        });
      }
    }
  }

  onFileSelected(event: any){
    //Set selected file:
    const file = <File>event.target.files[0];
    if(!file) return;
    this.selectedFile = file;
    this.selectedLogoController = true;
    this._readFilePreview(file, (r) => { this.previewLogo = r; });
  }

  onSubmit(){
    //Required validator doesn't effect the input fields, if you don't mark them as dirty, when they are in pristine state:
    this.form.markAllAsTouched();
    
    //Validate fields:
    if(this.form.valid){
      //Data normalization - Booleans types (mat-option cases):
      if(typeof this.form.value.status != "boolean"){ this.form.value.status = this.form.value.status.toLowerCase() == 'true' ? true : false; }

      //Remove visible matAutocomplete text (Blocked attribute by the backend):
      delete this.form.value.fk_organization_input;

      //Patient data option -> display fields:
      if(this.form.value.api_key_enabled === true){
        const patientData = apiKeyPatientData[this.form.value.api_key_patient_data] || apiKeyPatientData[apiKeyPatientDataDefault];
        this.form.value.api_key_display_name = patientData.name;
        this.form.value.api_key_display_document = patientData.document;
      }
      delete this.form.value.api_key_patient_data;

      //API key: it is saved only when enabled:
      if(this.form.value.api_key_enabled === true){ this.form.value.api_key = this.apiKey; }

      //Check if there is logo file selected (Multipart form):
      if(this.selectedFile !== null){
        //Set File Handler:
        const fileHandler = [{
          fileRequestKeyName: 'uploaded_logo',
          selectedFile: this.selectedFile
        }];

        //Save data with Multipart form:
        this.sharedFunctions.saveMultipart(this.form_action, this.sharedProp.element, this._id, this.form.value, this.keysWithValues, fileHandler, (res) => {
          //Response the form according to the result:
          this.sharedFunctions.formResponder(res, this.sharedProp.element, this.router);
        });
        
      //Normal save (without logo):
      } else {
        //Save data:
        this.sharedFunctions.save(this.form_action, this.sharedProp.element, this._id, this.form.value, this.keysWithValues, (res) => {
          //Response the form according to the result:
          this.sharedFunctions.formResponder(res, this.sharedProp.element, this.router);
        });
      }
    }
  }

  //--------------------------------------------------------------------------------------------------------------------//
  // API KEY - PATIENT DATA OPTION:
  // Convert the two display fields of the branch to the single option shown in the form.
  //--------------------------------------------------------------------------------------------------------------------//
  private getPatientDataOption(displayName: string | undefined, displayDocument: string | undefined): string {
    const found = Object.keys(apiKeyPatientData).find((option) => {
      return apiKeyPatientData[option].name === (displayName || 'none') && apiKeyPatientData[option].document === (displayDocument || 'masked');
    });
    return found || apiKeyPatientDataDefault;
  }
  //--------------------------------------------------------------------------------------------------------------------//

  //--------------------------------------------------------------------------------------------------------------------//
  // API KEY - COPY & REGENERATE:
  //--------------------------------------------------------------------------------------------------------------------//
  onApiKeyToggle(enabled: boolean){
    if(enabled && this.apiKey === ''){ this.requestNewApiKey(); }
  }

  copyApiKey(){
    if(this.clipboard.copy(this.apiKey)){
      this.sharedFunctions.sendMessage(this.i18n.instant('API-KEY.CONFIG.COPIED'), { duration: 2000 });
    }
  }

  regenerateApiKey(){
    //Confirm with a dialog (The screens using the current key stop working):
    this.dialog.open(RegenerateApiKeyComponent).afterClosed().subscribe((confirmed: boolean) => {
      if(confirmed === true){ this.requestNewApiKey(); }
    });
  }

  private requestNewApiKey(){
    //Request a new key.
    const isRegeneration = this.apiKey !== '';
    this.apiClient.sendRequest('POST', this.sharedProp.element + '/generateApiKey', {}).subscribe({
      next: (res: any) => {
        if(res.success === true && res.data && res.data.api_key){
          this.apiKey = res.data.api_key;
          if(isRegeneration){ this.sharedFunctions.sendMessage(this.i18n.instant('API-KEY.CONFIG.REGENERATED'), { duration: 2000 }); }
        } else {
          this.sharedFunctions.sendMessage(res.message);
        }
      },
      error: (res: any) => {
        this.sharedFunctions.sendMessage(res.error && res.error.message ? res.error.message : this.i18n.instant('SHARED.BACKEND_NO_RESPONSE_ERROR'));
      }
    });
  }
  //--------------------------------------------------------------------------------------------------------------------//

  onCancel(){
    //Redirect to the list:
    this.sharedFunctions.gotoList(this.sharedProp.element, this.router);
  }

  findReferences(){
    //Initialize params:
    let params: any;

    //Switch params:
    switch(this.objRoute.snapshot.params['action']){
      case 'insert':
        params = { 'filter[status]': true };
        break;

      case 'update':
        params = {};
        break;
    }

    //Find organizations:
    this.sharedFunctions.find('organizations', params, (res) => {
      this.availableOrganizations = res.data;
      this.filteredOrganizations = res.data || [];

      //Set visible organization text (Update case, if the form data arrived first):
      this.setOrganizationInput();
    });
  }

  //--------------------------------------------------------------------------------------------------------------------//
  // FILTER ORGANIZATIONS (matAutocomplete):
  //--------------------------------------------------------------------------------------------------------------------//
  getOrganizationLabel(currentOrganization: any): string{
    //Guard against missing item:
    if(!currentOrganization){ return ''; }

    return `${currentOrganization.short_name} (${currentOrganization.name})`;
  }

  filterOrganizations(event: any){
    //Set filter value and to upper case:
    const filterValue = event.srcElement.value.toUpperCase();

    //Filter organizations by their built label:
    this.filteredOrganizations = (this.availableOrganizations || []).filter((currentOrganization: any) => this.getOrganizationLabel(currentOrganization).toUpperCase().includes(filterValue));
  }

  selectOrganization(currentOrganization: any){
    //Set hidden ObjectId control (Sent to the backend) and visible input text (matAutocomplete):
    this.form.get('fk_organization')?.setValue(currentOrganization._id);
    this.form.get('fk_organization_input')?.setValue(this.getOrganizationLabel(currentOrganization));
  }

  setOrganizationInput(){
    //Find the selected organization and set the visible input text:
    const selectedOrganization = (this.availableOrganizations || []).find((currentOrganization: any) => currentOrganization._id == this.form.value.fk_organization);
    if(selectedOrganization){
      this.form.get('fk_organization_input')?.setValue(this.getOrganizationLabel(selectedOrganization));
    }
  }
  //--------------------------------------------------------------------------------------------------------------------//

  onDeleteFileRef(fieldName: string){
    this.sharedFunctions.deleteFileRef(this.sharedProp.element, this._id, fieldName, (res) => {
      //Check result:
      if(res.success == true){
        this.sharedFunctions.sendMessage(this.i18n.instant('BRANCHES.FORM.DELETE_FILE_SUCCESS'), { duration : 2000 });
        //Reset logo file controllers:
        this.selectedFile = null;
        this.selectedLogoController = false;
        this.previewLogo = null;
      }
    });
  }

  //Read a selected image file and return it as a data URI for preview:
  private _readFilePreview(file: File, callback: (result: string) => void): void {
    const reader = new FileReader();
    reader.onload = (e: any) => callback(e.target.result);
    reader.readAsDataURL(file);
  }
}
