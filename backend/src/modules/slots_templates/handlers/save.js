//--------------------------------------------------------------------------------------------------------------------//
// SLOTS TEMPLATES SAVE HANDLER:
//--------------------------------------------------------------------------------------------------------------------//
//Import external modules:
const { validationResult } = require('express-validator');

//Import app modules:
const mainServices  = require('../../../main.services');                            // Main services
const mainSettings  = mainServices.getFileSettings();                               // File settings (YAML)
const currentLang   = require('../../../main.languages')(mainSettings.language);    // Language Module

//Import Module Services:
const moduleServices = require('../../modules.services');

//Import Slots Templates Services:
const templatesServices = require('../services');

module.exports = async (req, res, currentSchema, operation) => {
    //----------------------------------------------------------------------------------------------------------------//
    // VALIDATION ERRORS:
    // moduleServices.update compares the full path of the error ("slots[0].start") with the fields to set ("slots"),
    // so it ignores the errors inside slots and domain. Here only the first part of the path is compared.
    //----------------------------------------------------------------------------------------------------------------//
    //Update: only the fields to set are validated (the Validator completes the missing ones in req.body as empty):
    const data = operation == 'update' ? req.validatedResult.set : req.body;
    let errors = validationResult(req).array();

    if(operation == 'update'){
        errors = errors.filter(element => Object.keys(data).includes(element.param.split(/[.[]/)[0]));
    }

    if(errors.length > 0){
        return res.status(422).send({ success: false, message: currentLang.db.validate_error, validate_errors: errors.map(element => element.msg) });
    }

     //----------------------------------------------------------------------------------------------------------------//
    // COMPLETE TEMPLATE:
    // The rules need the whole template. Update: the saved template with the fields to set over it.
    //----------------------------------------------------------------------------------------------------------------//
    let template = data;

    if(operation == 'update'){
        //Validate ID request:
        if(!mainServices.validateRequestID(req.body._id, res)) return;

        try {
            const saved = await currentSchema.Model.findById(req.body._id, { domain: 1, fk_equipment: 1, slots: 1 }).lean();

            //Dont match (empty result, same response as moduleServices.update):
            if(!saved){ return res.status(200).send({ success: true, message: currentLang.db.id_no_results }); }

            template = { ...saved, ...data };
        } catch(err) {
            return mainServices.sendError(res, currentLang.db.query_error, err);
        }
    }

    //----------------------------------------------------------------------------------------------------------------//
    // REFERENCED ELEMENTS (FKs - Check existence):
    // One by one: ckeckElement responds by itself if the element does not exist, so it must stop at the first one.
    //----------------------------------------------------------------------------------------------------------------//
    let referencedElements = [
        [ template.domain.organization, 'organizations' ],
        [ template.domain.branch, 'branches' ],
        [ template.domain.service, 'services' ],
        [ template.fk_equipment, 'equipments' ]
    ];

    //Slots procedures (without duplicates):
    new Set(template.slots.map(slot => String(slot.fk_procedure))).forEach(fk_procedure => {
        referencedElements.push([ fk_procedure, 'procedures' ]);
    });

    for(const [ _id, schemaName ] of referencedElements){
        if(await moduleServices.ckeckElement(_id, schemaName, res) === false){ return; }
    }

    //----------------------------------------------------------------------------------------------------------------//
    // TEMPLATE RULES:
    //----------------------------------------------------------------------------------------------------------------//
    try {
        const templateErrors = templatesServices.checkTemplate(template, await templatesServices.getReferences(template));

        if(templateErrors.length > 0){
            return res.status(422).send({ success: false, message: currentLang.db.validate_error, validate_errors: templateErrors });
        }
    } catch(err) {
        return mainServices.sendError(res, currentLang.db.query_error, err);
    }

    //Sort slots by time (after the rules, the errors indicate the position in the request):
    if(data.slots){ data.slots.sort((a, b) => a.start < b.start ? -1 : 1); }

    //----------------------------------------------------------------------------------------------------------------//
    // SAVE:
    //----------------------------------------------------------------------------------------------------------------//
    switch(operation){
        case 'insert':
            await moduleServices.insert(req, res, currentSchema);
            break;
        case 'update':
            await moduleServices.update(req, res, currentSchema);
            break;
        default:
            res.status(500).send({ success: false, message: currentLang.db.not_allowed_save });
            break;
    }
}
//--------------------------------------------------------------------------------------------------------------------//