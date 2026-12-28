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
    // REFERENCED ELEMENTS (FKs - Check existence):
    // One by one: ckeckElement responds by itself if the element does not exist, so it must stop at the first one.
    //----------------------------------------------------------------------------------------------------------------//
    let referencedElements = [];
    if(data.domain){
        referencedElements.push([ data.domain.organization, 'organizations' ]);
        referencedElements.push([ data.domain.branch, 'branches' ]);
        referencedElements.push([ data.domain.service, 'services' ]);
    }
    if(data.fk_equipment){ referencedElements.push([ data.fk_equipment, 'equipments' ]); }

    //Slots procedures (without duplicates):
    if(data.slots){
        new Set(data.slots.map(slot => slot.fk_procedure)).forEach(fk_procedure => {
            referencedElements.push([ fk_procedure, 'procedures' ]);
        });
    }

    for(const [ _id, schemaName ] of referencedElements){
        if(await moduleServices.ckeckElement(_id, schemaName, res) === false){ return; }
    }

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