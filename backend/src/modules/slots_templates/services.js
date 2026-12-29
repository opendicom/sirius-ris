//--------------------------------------------------------------------------------------------------------------------//
// SLOTS TEMPLATES SERVICES:
// Rules of the templates. They never use req or res, so they are shared by save and apply.
//--------------------------------------------------------------------------------------------------------------------//
//Import app modules:
const mainServices  = require('../../main.services');                           // Main services
const mainSettings  = mainServices.getFileSettings();                           // File settings (YAML)
const currentLang   = require('../../main.languages')(mainSettings.language);   // Language Module

//Import schemas:
const branches      = require('../branches/schemas');
const services      = require('../services/schemas');
const equipments    = require('../equipments/schemas');
const procedures    = require('../procedures/schemas');

//--------------------------------------------------------------------------------------------------------------------//
// TIME CONVERSIONS:
// '09:20' -> 560 (minutes from 00:00) and 560 -> '09:20'.
//--------------------------------------------------------------------------------------------------------------------//
function toMinutes(time){
    const [ hours, minutes ] = time.split(':');
    return Number(hours) * 60 + Number(minutes);
}

function toTime(minutes){
    return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// SAME ID:
// Compare as string (the request has strings and the saved elements have ObjectIds).
//--------------------------------------------------------------------------------------------------------------------//
function sameId(a, b){
    return String(a) === String(b);
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// GET REFERENCES:
// Find the elements used by the template that are needed to check its rules. Only read operations.
//--------------------------------------------------------------------------------------------------------------------//
async function getReferences(template){
    const [ branch, service, equipment, templateProcedures ] = await Promise.all([
        branches.Model.findById(template.domain.branch, { fk_organization: 1 }).exec(),
        services.Model.findById(template.domain.service, { fk_branch: 1, fk_modality: 1, fk_equipments: 1, status: 1 }).exec(),
        equipments.Model.findById(template.fk_equipment, { status: 1 }).exec(),
        procedures.Model.find({ _id: { $in: template.slots.map(slot => slot.fk_procedure) } }, { domain: 1, fk_modality: 1, equipments: 1, status: 1 }).exec()
    ]);

    return { branch, service, equipment, procedures: templateProcedures };
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// CHECK ELEMENTS:
// The organization, branch, service and equipment must match each other, and service and equipment must be enabled.
//--------------------------------------------------------------------------------------------------------------------//
function checkElements(template, { branch, service, equipment }){
    const errors = [];

    //Check domain (service of the branch and branch of the organization):
    if(!sameId(branch.fk_organization, template.domain.organization) || !sameId(service.fk_branch, template.domain.branch)){
        errors.push(currentLang.ris.validate.wrong_domain + ' | "domain".');
    }

    //Check service:
    if(service.status !== true){
        errors.push(currentLang.ris.validate.disabled_element + ' | "domain.service".');
    }

    //Check equipment:
    if(equipment.status !== true){
        errors.push(currentLang.ris.validate.disabled_element + ' | "fk_equipment".');
    }
    if(!service.fk_equipments.some(fk_equipment => sameId(fk_equipment, template.fk_equipment))){
        errors.push(currentLang.ris.validate.equipment_not_in_service + ' | "fk_equipment".');
    }

    return errors;
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// CHECK OVERLAPS:
// Each slot is compared with the previous ones of the list. A slot can start just when another one ends.
//--------------------------------------------------------------------------------------------------------------------//
function checkOverlaps(slots){
    const errors = [];

    slots.forEach((slot, index) => {
        const previous = slots.findIndex((other, otherIndex) => otherIndex < index && other.start < slot.end && slot.start < other.end);

        if(previous !== -1){
            const other = slots[previous];
            errors.push(currentLang.ris.validate.slots_overlap
                + ' | "slots[' + previous + ']" [' + other.start + ' - ' + other.end + ']'
                + ', "slots[' + index + ']" [' + slot.start + ' - ' + slot.end + '].');
        }
    });

    return errors;
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// CHECK SLOT PROCEDURE:
// The procedure must be enabled, belong to the branch and modality of the service, and have a duration on the
// equipment. The slot must last N times that duration. Returns the first error of the slot, or undefined.
//--------------------------------------------------------------------------------------------------------------------//
function checkSlotProcedure(slot, index, template, references){
    const { service, procedures } = references;
    const procedure = procedures.find(current => sameId(current._id, slot.fk_procedure));
    const param     = ' | "slots[' + index + '].fk_procedure".';

    //Check procedure:
    if(procedure.status !== true){
        return currentLang.ris.validate.disabled_element + param;
    }
    if(!sameId(procedure.domain.branch, template.domain.branch) || !sameId(procedure.fk_modality, service.fk_modality)){
        return currentLang.ris.validate.procedure_not_in_service + param;
    }

    //Get duration of the procedure on the equipment (minutes):
    const allowed  = procedure.equipments.find(current => sameId(current.fk_equipment, template.fk_equipment));
    const duration = allowed ? allowed.duration : 0;

    if(!(duration > 0)){
        return currentLang.ris.validate.procedure_without_duration + param;
    }

    //Check that the slot lasts N times the duration:
    const start     = toMinutes(slot.start);
    const end       = toMinutes(slot.end);
    const leftover  = (end - start) % duration;

    if(leftover !== 0){
        //Suggest the previous and the next correct end (inside the day and after the start):
        const suggestions = [ end - leftover, end - leftover + duration ]
            .filter(current => current > start && current < 24 * 60)
            .map(toTime)
            .join(' / ');

        return currentLang.ris.validate.wrong_slot_duration
            + ' | "slots[' + index + '].end" [' + slot.start + ' - ' + slot.end + ', ' + duration + ' min'
            + (suggestions ? ': ' + suggestions : '') + '].';
    }
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// CHECK TEMPLATE:
// Check all the rules of a complete template. Returns an array of messages (empty if the template is correct).
//--------------------------------------------------------------------------------------------------------------------//
function checkTemplate(template, references){
    const elementsErrors = checkElements(template, references);
    const overlapsErrors = checkOverlaps(template.slots);

    //The procedures are compared with the service and the equipment, so these must be correct first:
    const proceduresErrors = elementsErrors.length > 0 ? [] : template.slots
        .map((slot, index) => checkSlotProcedure(slot, index, template, references))
        .filter(error => error !== undefined);

    return [ ...elementsErrors, ...overlapsErrors, ...proceduresErrors ];
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
//Export Module Services:
module.exports = { getReferences, checkTemplate };
//--------------------------------------------------------------------------------------------------------------------//