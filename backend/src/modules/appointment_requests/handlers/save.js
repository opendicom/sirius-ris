//--------------------------------------------------------------------------------------------------------------------//
// APPOINTMENT REQUESTS SAVE HANDLER:
//--------------------------------------------------------------------------------------------------------------------//
//Import app modules:
const mainServices  = require('../../../main.services');                            // Main services
const mainSettings  = mainServices.getFileSettings();                               // File settings (YAML)
const currentLang   = require('../../../main.languages')(mainSettings.language);    // Language Module

//Import Module Services:
const moduleServices = require('../../modules.services');

//Import Mail Services:
const mailServices  = require('../../../mail/services');

//Import Schemas:
const proccedures = require('../../procedures/schemas');
const modalities = require('../../modalities/schemas');

//Set ObjectId Regex to validate:
const regexObjectId = /^[0-9a-fA-F]{24}$/;

//Set roles allowed to approve a study coordination (flow_state AR08):
const approvalRoles = [1, 2, 3, 4];

//Set flow states that remove the approval (physician_approval):
const statesRemovingApproval = ['AR01', 'AR02', 'AR03', 'AR04', 'AR07'];

module.exports = async (req, res, currentSchema, operation) => {
    //Set referenced elements (FKs - Check existence):
    //Referenced elements note: fk_procedure and fk_modality are checked before (Study Check).
    let referencedElements = [];
    //Imaging
    if(req.body.imaging.organization){ referencedElements.push([ req.body.imaging.organization, 'organizations' ]); }
    if(req.body.imaging.branch){ referencedElements.push([ req.body.imaging.branch, 'branches' ]); }

    //Referring:
    if(req.body.referring.organization){ referencedElements.push([ req.body.referring.organization, 'organizations' ]); }
    if(req.body.referring.branch){ referencedElements.push([ req.body.referring.branch, 'branches' ]); }

    //Switch by operation type:
    switch(operation){
        case 'insert':
            //Initializate study object:
            let studyChecked = false;

            //Set projections:
            const procedureProj = { fk_modality: 1, snomed: 1, status: 1 };
            const modalityProj  = { status: 1 };

            //FIND AND CHECK STUDY TYPE (PROCEDURE OR MODALITY):
            //Check fk_procedure, snomed and modality (at least one of the three must be set).

            //SET BY FK_PROCEDURE:
            if(req.body.study && req.body.study.fk_procedure && regexObjectId.test(req.body.study.fk_procedure)){
                //Find procedure by _id:
                await proccedures.Model.findById(req.body.study.fk_procedure, procedureProj)
                .exec()
                .then((procedureData) => {
                    //Check if have results:
                    if(procedureData && procedureData.status){
                        //Set study object:
                        studyChecked = true;

                        //Set procedure snomed:
                        if(procedureData.snomed !== undefined && procedureData.snomed !== null && procedureData.snomed !== ''){
                            req.body.study['snomed'] = procedureData.snomed;
                        }

                        //Set procedure modality:
                        if(procedureData.fk_modality !== undefined && procedureData.fk_modality !== null && procedureData.fk_modality !== ''){
                            req.body.study['fk_modality'] = procedureData.fk_modality;
                        }
                    } else {
                        //Procedure not found:
                        res.status(200).send({ success: false, message: currentLang.ris.procedure_not_found });
                    }
                })
                .catch((err) => {
                    //Send error:
                    mainServices.sendError(res, currentLang.db.query_error, err);
                });

            //SET BY SNOMED:
            } else if(req.body.study && req.body.study.snomed){
                //Find procedure by snomed:
                await proccedures.Model.findOne({ snomed: req.body.study.snomed }, procedureProj)
                .exec()
                .then((procedureData) => {
                    //Check if have results:
                    if(procedureData && procedureData.status){
                        //Set study object:
                        studyChecked = true;

                        //Set procedure fk_procedure:
                        if(procedureData._id !== undefined && procedureData._id !== null && procedureData._id !== ''){
                            req.body.study['fk_procedure'] = procedureData._id;
                        }

                        //Set procedure modality:
                        if(procedureData.fk_modality !== undefined && procedureData.fk_modality !== null && procedureData.fk_modality !== ''){
                            req.body.study['fk_modality'] = procedureData.fk_modality;
                        }
                    } else {
                        //Procedure not found:
                        res.status(200).send({ success: false, message: currentLang.ris.procedure_not_found });
                    }
                })
                .catch((err) => {
                    //Send error:
                    mainServices.sendError(res, currentLang.db.query_error, err);
                });

            //SET BY FK_MODALITY:
            } else if(req.body.study && req.body.study.fk_modality && regexObjectId.test(req.body.study.fk_modality)){
                //Find modality by _id:
                await modalities.Model.findById(req.body.study.fk_modality, modalityProj)
                .exec()
                .then((modalityData) => {
                    //Check if have results:
                    if(modalityData && modalityData.status){
                        //Set study object:
                        studyChecked = true;
                    } else {
                        //Modality not found:
                        res.status(200).send({ success: false, message: currentLang.ris.modalitiy_not_found });
                    }
                })
                .catch((err) => {
                    //Send error:
                    mainServices.sendError(res, currentLang.db.query_error, err);
                });

            //SET BY MODALITY (CODE VALUE):
            } else if(req.body.study && req.body.study.modality !== undefined && req.body.study.modality !== null && req.body.study.modality !== '' ){
                //Find modality by code_value:
                await modalities.Model.findOne({ code_value: req.body.study.modality.toUpperCase() }, modalityProj)
                .exec()
                .then((modalityData) => {
                    //Check if have results:
                    if(modalityData && modalityData.status){
                        //Set study object:
                        studyChecked = true;

                        //Set procedure modality:
                        req.body.study['fk_modality'] = modalityData._id;

                        //Remove modality from the request:
                        delete req.body.study.modality;
                    } else {
                        //Modality not found:
                        res.status(200).send({ success: false, message: currentLang.ris.modalitiy_not_found });
                    }
                })
                .catch((err) => {
                    //Send error:
                    mainServices.sendError(res, currentLang.db.query_error, err);
                });        

            } else {
                //Bad request:
                res.status(400).send({ success: false, message: currentLang.http.bad_request });
            }

            //Remove no digits chars in document for doc_type case 1 [ID Nacional (DNI, CI, CURP, RUT)]:
            if(req.body.patient && req.body.patient.doc_type == 1){
                req.body.patient.document = req.body.patient.document.replace(/\D/g, '');
            }

            //Set urgency:
            if(req.body.hasOwnProperty('urgency')){
                req.body['urgency'] = mainServices.stringToBoolean(req.body.urgency);
            } else {
                req.body['urgency'] = false;
            }

            //Set Flow state:
            req.body['flow_state'] = 'AR01';

            //Prevent setting physician_approval on insert (only setted when flow_state changes to AR08):
            delete req.body.physician_approval;

            //Check study object:
            if(studyChecked){
                //Excecute main query:
                await moduleServices.insert(req, res, currentSchema, referencedElements, true, async (data) => {
                    //Check if patient email was defined:
                    if(data.patient.email !== undefined && data.patient.email !== null && data.patient.email !== ''){
                        //Set log_element:
                        const log_element = {
                            _id     : data._id,
                            type    : 'appointment_requests'
                        }

                        //Names:
                        let patient_names = data.patient.name_01;
                        if(data.patient.name_02 !== '' && data.patient.name_02 !== undefined && data.patient.name_02 !== null){
                            patient_names += ' ' + data.patient.name_02;
                        }

                        //Surnames:
                        let patient_surnames = data.patient.surname_01;
                        if(data.patient.surname_02 !== '' && data.patient.surname_02 !== undefined && data.patient.surname_02 !== null){
                            patient_surnames += ' ' + data.patient.surname_02;
                        }

                        //Set patient complete name:
                        const patient_complete_name = patient_names + ' ' + patient_surnames;

                        //Build mail body (message):
                        const body_message = '<p>' + 
                            '<strong>Estimado/a ' + patient_complete_name + ',</strong><br/>' +
                            '<br/>Su <strong>solicitud de estudio</strong> ha sido recibida de forma exitosa.<br/>' + 
                            '<ul>' + 
                                '<li>ID de solicitud: <strong>' + data._id + '</strong></li>' + 
                                '<li>ID de solicitante: <strong>' + data.referring.organization + '</strong></li>' + 
                            '</ul>' +
                            '<br/>' + 
                            '<small><i>Este es un correo automático, por favor no responda a esta dirección.</i></small>' + 
                            '<br/><br/>' + 
                        '</p>';

                        //Send proof of appointment request:
                        await mailServices.sendEmail(
                            req, res,
                            log_element,
                            data.patient.email,
                            'Comprobante de solicitud de estudio (Sirius RIS)',
                            body_message,
                            undefined,
                            false
                        );
                    }
                });
            }    
        
            break;
        case 'update':
            //Check if the user role is allowed to approve:
            const canApprove = approvalRoles.includes(req.decoded.session.role);

            //Find current flow state (The approval depends on the state change):
            let currentFlowState = undefined;
            if(regexObjectId.test(req.body._id)){
                try {
                    const currentRequest = await currentSchema.Model.findById(req.body._id, { flow_state: 1 }).lean();
                    if(currentRequest){ currentFlowState = currentRequest.flow_state; }
                } catch(err) {
                    //Send error (do not continue without checking the current flow state):
                    return mainServices.sendError(res, currentLang.db.query_error, err);
                }
            }

            //An approved request (AR08) can only be modified by the roles allowed to approve:
            if(!canApprove && currentFlowState === 'AR08'){
                return res.status(403).send({ success: false, message: currentLang.ris.approved_request_locked });
            }

            //Check validated elements to set:
            if(req.validatedResult && req.validatedResult.set){

                delete req.validatedResult.set.physician_approval;

                //Check flow state:
                if(req.validatedResult.set.flow_state !== undefined){
                    if(req.validatedResult.set.flow_state === 'AR08'){
                        //Check that the user role is allowed to approve:
                        if(!canApprove){
                            return res.status(403).send({ success: false, message: currentLang.ris.approval_role_not_allowed });
                        }

                        //Register the approval only when the state really changes to AR08.
                        if(currentFlowState !== 'AR08'){
                            //Set approval and check its existence:
                            req.validatedResult.set['physician_approval'] = req.decoded.sub;
                            referencedElements.push([ req.decoded.sub, 'users' ]);
                        }
                    } else if(statesRemovingApproval.includes(req.validatedResult.set.flow_state)){
                        if(!req.validatedResult.unset){ req.validatedResult['unset'] = {}; }
                        req.validatedResult.unset['physician_approval'] = '';
                    }
                }
            }

            await moduleServices.update(req, res, currentSchema, referencedElements);
            break;
        default:
            res.status(500).send({ success: false, message: currentLang.db.not_allowed_save });
            break;
    }
}
//--------------------------------------------------------------------------------------------------------------------//