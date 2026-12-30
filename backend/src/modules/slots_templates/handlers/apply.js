//--------------------------------------------------------------------------------------------------------------------//
// SLOTS TEMPLATES APPLY HANDLER:
// Creates the slots of a template on one day or on several days. Everything is checked before saving the first slot,
// and if the save fails, what was created is deleted.
//--------------------------------------------------------------------------------------------------------------------//
//Import external modules:
const moment = require('moment');
const { validationResult } = require('express-validator');

//Import app modules:
const mainServices  = require('../../../main.services');                            // Main services
const mainSettings  = mainServices.getFileSettings();                               // File settings (YAML)
const currentLang   = require('../../../main.languages')(mainSettings.language);    // Language Module

//Import Module Services:
const moduleServices = require('../../modules.services');

//Import Slots Templates Services:
const templatesServices = require('../services');

//Import schemas:
const slots = require('../../slots/schemas');
const logs  = require('../../logs/schemas');

//Log events (the same that moduleServices.insert / update use):
const LOG_INSERT = 2;
const LOG_UPDATE = 3;

module.exports = async (req, res, currentSchema) => {
    //Set validation error response:
    const sendErrors = (validate_errors, message = currentLang.db.validate_error, extra = {}) => {
        res.status(422).send({ success: false, message: message, validate_errors: validate_errors, ...extra });
    };

    //----------------------------------------------------------------------------------------------------------------//
    // REQUEST AND DATES:
    //----------------------------------------------------------------------------------------------------------------//
    const errors = validationResult(req).array();
    if(errors.length > 0){ return sendErrors(errors.map(element => element.msg)); }

    const limits        = templatesServices.getDateLimits();
    const dates         = templatesServices.getDates(req.body, limits);
    const datesErrors   = templatesServices.checkDates(req.body, dates, limits);
    if(datesErrors.length > 0){ return sendErrors(datesErrors); }

    //Check that the template exists (ckeckElement responds by itself if it does not):
    if(await moduleServices.ckeckElement(req.body._id, 'slots_templates', res) === false){ return; }

    let newSlots, newLogs, skipped;

    try {
        //------------------------------------------------------------------------------------------------------------//
        // TEMPLATE:
        // The rules are checked again: something could have changed since the template was saved.
        //------------------------------------------------------------------------------------------------------------//
        const template = await currentSchema.Model.findById(req.body._id).lean();

        if(template.status !== true){
            return sendErrors([ currentLang.ris.validate.disabled_element + ' | "status".' ]);
        }

        //The disabled equipments are skipped, the others are applied:
        const references    = await templatesServices.getReferences(template);
        const result        = templatesServices.emptyDisabledEquipments(template, references);
        const toApply       = result.toApply;
        skipped             = result.skipped;

        const templateErrors = templatesServices.checkTemplate(toApply, references);

        //Wrong duration: the template is disabled until it is corrected (enabling it checks the rules again):
        if(templatesServices.hasWrongDuration(toApply, references)){
            await currentSchema.Model.findOneAndUpdate({ _id: template._id }, { $set: { status: false } });

            //insertLog responds by itself if it fails:
            if(await moduleServices.insertLog(req, res, LOG_UPDATE, { type: currentSchema.Model.modelName, _id: template._id }) === false){ return; }

            return sendErrors(templateErrors, currentLang.ris.validate.template_disabled, { template_disabled: true });
        }

        if(templateErrors.length > 0){ return sendErrors(templateErrors); }

        //All the equipments with slots are disabled:
        if(toApply.equipments.every(current => current.slots.length === 0)){
            return sendErrors(skipped.map(equipment => currentLang.ris.validate.disabled_element + ' | "' + equipment.name + '".'));
        }

        //------------------------------------------------------------------------------------------------------------//
        // SLOTS:
        //------------------------------------------------------------------------------------------------------------//
        newSlots = templatesServices.buildSlots(toApply, dates, await moduleServices.getCompleteDomain(template.fk_service, 'services'));

        const savedSlots    = await templatesServices.getSavedSlots(toApply, dates);
        const slotsErrors   = templatesServices.checkSavedSlots(newSlots, savedSlots, references);
        if(slotsErrors.length > 0){ return sendErrors(slotsErrors); }

        //------------------------------------------------------------------------------------------------------------//
        // LOGS:
        // One per slot, with the same data as moduleServices.insertLog, but saved together (that one repeats its
        // queries on each call, and here there can be thousands of slots).
        //------------------------------------------------------------------------------------------------------------//
        const log = {
            fk_organization : await moduleServices.setFKOrganization(req, res),
            event           : LOG_INSERT,
            datetime        : moment().format('YYYY-MM-DDTHH:mm:ss.SSS') + 'Z',
            fk_user         : req.decoded.sub,
            ip_client       : mainServices.getIPClient(req)
        };
        newLogs = newSlots.map(slot => new logs.Model({ ...log, element: { type: slots.Model.modelName, _id: slot._id } }));

        //setFKOrganization responds by itself if it fails:
        if(res.headersSent){ return; }
    } catch(err) {
        return mainServices.sendError(res, currentLang.db.query_error, err);
    }

    //----------------------------------------------------------------------------------------------------------------//
    // SAVE:
    //----------------------------------------------------------------------------------------------------------------//
    try {
        await slots.Model.insertMany(newSlots);
        await logs.Model.insertMany(newLogs);
    } catch(err) {
        return await undo(res, newSlots, newLogs, dates, err);
    }

    //Send successfully response:
    res.status(200).send({
        success : true,
        message : currentLang.ris.batch_processed,
        data    : { days: dates.length, slots: newSlots.length, skipped_equipments: skipped }
    });
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// UNDO:
// Delete the slots and logs of this request (the ones that were not saved are simply not found).
// If it cannot be done, the response indicates where to look for the slots that could remain.
//--------------------------------------------------------------------------------------------------------------------//
async function undo(res, newSlots, newLogs, dates, err){
    mainServices.sendConsoleMessage('ERROR', currentLang.db.insert_error, err);
    const response = { success: false, message: currentLang.db.insert_error, error: err.message };

    try {
        await slots.Model.deleteMany({ _id: { $in: newSlots.map(slot => slot._id) } });
        await logs.Model.deleteMany({ _id: { $in: newLogs.map(log => log._id) } });
    } catch(undoErr) {
        mainServices.sendConsoleMessage('ERROR', currentLang.db.delete_error, undoErr);
        response.pending = {
            fk_slots_template   : newSlots[0].fk_slots_template,
            range_start         : dates[0],
            range_end           : dates[dates.length - 1],
            max_slots           : newSlots.length
        };
    }

    res.status(500).send(response);
}
//--------------------------------------------------------------------------------------------------------------------//