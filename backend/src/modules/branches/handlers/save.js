//--------------------------------------------------------------------------------------------------------------------//
// BRANCHES SAVE HANDLER:
//--------------------------------------------------------------------------------------------------------------------//
//Import app modules:
const mainServices  = require('../../../main.services');                            // Main services
const mainSettings  = mainServices.getFileSettings();                               // File settings (YAML)
const currentLang   = require('../../../main.languages')(mainSettings.language);    // Language Module

//Import Module Services:
const moduleServices = require('../../modules.services');

//Import API key generator:
const { generateApiKey } = require('./api_key');

module.exports = async (req, res, currentSchema, operation) => {
    //Set referenced elements (FKs - Check existence):
    let referencedElements = [];
    if(req.body.fk_organization){ referencedElements.push([ req.body.fk_organization, 'organizations' ]); }

    //Set base64 upload file in the request:
    await moduleServices.setBase64Files(req, operation);

    //Set API key. Enabled: keep the key and display fields sent by the form (generate / default if missing).
    const isEnabled = (value) => mainServices.stringToBoolean(value) === true;
    const apiKeyFields = ['api_key', 'api_key_display_name', 'api_key_display_document'];
    const displayDefaults = { api_key_display_name: 'none', api_key_display_document: 'masked' };

    if(operation === 'insert'){
        if(isEnabled(req.body.api_key_enabled)){
            if(!req.body.api_key){ req.body.api_key = generateApiKey(); }
            Object.keys(displayDefaults).forEach((key) => { if(!req.body[key]){ req.body[key] = displayDefaults[key]; } });
        } else {
            apiKeyFields.forEach((key) => { delete req.body[key]; });
        }

    } else if(operation === 'update' && req.validatedResult && req.validatedResult.set && req.validatedResult.set.api_key_enabled !== undefined){
        const set = req.validatedResult.set;

        if(isEnabled(set.api_key_enabled)){
            //Keep the stored key if the form did not send one:
            if(!set.api_key){
                const current = await currentSchema.Model.findOne({ _id: req.body._id }, { api_key: 1 }).lean();
                if(current && !current.api_key){ set.api_key = generateApiKey(); }
            }
            Object.keys(displayDefaults).forEach((key) => { if(!set[key]){ set[key] = displayDefaults[key]; } });
        } else {
            //Disabled: remove the key and the display fields:
            const unset = Object.assign({}, req.validatedResult.unset || {});
            apiKeyFields.forEach((key) => { delete set[key]; unset[key] = ''; });
            req.validatedResult.unset = unset;
        }

    } else if(operation === 'update' && req.validatedResult && req.validatedResult.set){
        //The key and the display fields are only changed together with api_key_enabled:
        apiKeyFields.forEach((key) => { delete req.validatedResult.set[key]; });
    }

    //Excecute main query:
    switch(operation){
        case 'insert':
            await moduleServices.insert(req, res, currentSchema, referencedElements);
            break;
        case 'update':
            await moduleServices.update(req, res, currentSchema, referencedElements);
            break;
        default:
            res.status(500).send({ success: false, message: currentLang.db.not_allowed_save });
            break;
    }
}
//--------------------------------------------------------------------------------------------------------------------//