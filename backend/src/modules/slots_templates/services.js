//--------------------------------------------------------------------------------------------------------------------//
// SLOTS TEMPLATES SERVICES:
// Rules of the templates. They never use req or res, so they are shared by save and apply.
//--------------------------------------------------------------------------------------------------------------------//
//Import app modules:
const mainServices  = require('../../main.services');                           // Main services
const mainSettings  = mainServices.getFileSettings();                           // File settings (YAML)
const currentLang   = require('../../main.languages')(mainSettings.language);   // Language Module

//Import schemas:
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
// GET PROCEDURES IDS:
// All the procedures used by the template, without duplicates.
//--------------------------------------------------------------------------------------------------------------------//
function getProceduresIds(template){
    return [ ...new Set(template.equipments.flatMap(current => current.slots.map(slot => String(slot.fk_procedure)))) ];
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// GET REFERENCES:
// Find the elements used by the template that are needed to check its rules. Only read operations.
//--------------------------------------------------------------------------------------------------------------------//
async function getReferences(template){
    const [ service, templateEquipments, templateProcedures ] = await Promise.all([
        services.Model.findById(template.fk_service, { fk_branch: 1, fk_modality: 1, fk_equipments: 1, status: 1 }).exec(),
        equipments.Model.find({ _id: { $in: template.equipments.map(current => current.fk_equipment) } }, { status: 1 }).exec(),
        procedures.Model.find({ _id: { $in: getProceduresIds(template) } }, { domain: 1, fk_modality: 1, equipments: 1, status: 1 }).exec()
    ]);

    return { service, equipments: templateEquipments, procedures: templateProcedures };
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// CHECK EQUIPMENT:
// The equipment must belong to the service and appear only once. It must be enabled only if it has slots, so an
// equipment under maintenance does not block the template of the whole service.
//--------------------------------------------------------------------------------------------------------------------//
function checkEquipment(current, index, template, { service, equipments }){
    const errors    = [];
    const param     = ' | "equipments[' + index + '].fk_equipment".';
    const equipment = equipments.find(element => sameId(element._id, current.fk_equipment));

    if(template.equipments.findIndex(other => sameId(other.fk_equipment, current.fk_equipment)) !== index){
        errors.push(currentLang.ris.validate.repeated_equipment + param);
    }
    if(!service.fk_equipments.some(fk_equipment => sameId(fk_equipment, current.fk_equipment))){
        errors.push(currentLang.ris.validate.equipment_not_in_service + param);
    }
    if(equipment.status !== true && current.slots.length > 0){
        errors.push(currentLang.ris.validate.disabled_element + param);
    }

    return errors;
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// CHECK OVERLAPS:
// Each slot is compared with the previous ones of the same equipment. A slot can start just when another one ends.
// path is the position of the list in the template (example: equipments[0].slots).
//--------------------------------------------------------------------------------------------------------------------//
function checkOverlaps(slots, path){
    const errors = [];

    slots.forEach((slot, index) => {
        const previous = slots.findIndex((other, otherIndex) => otherIndex < index && other.start < slot.end && slot.start < other.end);

        if(previous !== -1){
            const other = slots[previous];
            errors.push(currentLang.ris.validate.slots_overlap
                + ' | "' + path + '[' + previous + ']" [' + other.start + ' - ' + other.end + ']'
                + ', "' + path + '[' + index + ']" [' + slot.start + ' - ' + slot.end + '].');
        }
    });

    return errors;
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// CHECK SLOT PROCEDURE:
// The procedure must be enabled, belong to the branch and modality of the service, and have a duration on the
// equipment. The slot must last N times that duration. Returns the first error of the slot, or undefined.
// path is the position of the slot in the template (example: equipments[0].slots[2]).
//--------------------------------------------------------------------------------------------------------------------//
function checkSlotProcedure(slot, path, fk_equipment, { service, procedures }){
    const procedure = procedures.find(current => sameId(current._id, slot.fk_procedure));
    const param     = ' | "' + path + '.fk_procedure".';

    //Check procedure:
    if(procedure.status !== true){
        return currentLang.ris.validate.disabled_element + param;
    }
    if(!sameId(procedure.domain.branch, service.fk_branch) || !sameId(procedure.fk_modality, service.fk_modality)){
        return currentLang.ris.validate.procedure_not_in_service + param;
    }

    //Get duration of the procedure on the equipment (minutes):
    const allowed  = procedure.equipments.find(current => sameId(current.fk_equipment, fk_equipment));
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
            + ' | "' + path + '.end" [' + slot.start + ' - ' + slot.end + ', ' + duration + ' min'
            + (suggestions ? ': ' + suggestions : '') + '].';
    }
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// CHECK TEMPLATE:
// Check all the rules of a complete template. Returns an array of messages (empty if the template is correct).
//--------------------------------------------------------------------------------------------------------------------//
function checkTemplate(template, references){
    //Check service:
    const errors = references.service.status === true ? [] : [ currentLang.ris.validate.disabled_element + ' | "fk_service".' ];

    //Check each equipment with its own slots (two equipments can have slots at the same time):
    template.equipments.forEach((current, index) => {
        const path = 'equipments[' + index + '].slots';
        const equipmentErrors = checkEquipment(current, index, template, references);

        errors.push(...equipmentErrors, ...checkOverlaps(current.slots, path));

        //The procedures are compared with the service and the equipment, so these must be correct first:
        if(references.service.status === true && equipmentErrors.length === 0){
            const proceduresErrors = current.slots
                .map((slot, slotIndex) => checkSlotProcedure(slot, path + '[' + slotIndex + ']', current.fk_equipment, references))
                .filter(error => error !== undefined);

            errors.push(...proceduresErrors);
        }
    });

    return errors;
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
//Export Module Services:
module.exports = { getProceduresIds, getReferences, checkTemplate };
//--------------------------------------------------------------------------------------------------------------------//