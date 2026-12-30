//--------------------------------------------------------------------------------------------------------------------//
// SLOTS TEMPLATES SERVICES:
// Rules of the templates. They never use req or res, so they are shared by save and apply.
//--------------------------------------------------------------------------------------------------------------------//

//Import external modules:
const moment        = require('moment');

//Import app modules:
const mainServices  = require('../../main.services');                           // Main services
const mainSettings  = mainServices.getFileSettings();                           // File settings (YAML)
const currentLang   = require('../../main.languages')(mainSettings.language);   // Language Module

//Import schemas:
const services      = require('../services/schemas');
const equipments    = require('../equipments/schemas');
const procedures    = require('../procedures/schemas');
const slots         = require('../slots/schemas');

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
        equipments.Model.find({ _id: { $in: template.equipments.map(current => current.fk_equipment) } }, { name: 1, status: 1 }).exec(),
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
// GET DURATION:
// Duration (minutes) of a procedure on an equipment, 0 if it does not have one.
//--------------------------------------------------------------------------------------------------------------------//
function getDuration(procedure, fk_equipment){
    const allowed = procedure.equipments.find(current => sameId(current.fk_equipment, fk_equipment));
    return allowed ? allowed.duration : 0;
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
    const duration = getDuration(procedure, fk_equipment);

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
// HAS WRONG DURATION:
// True if some slot does not last N times the duration of its procedure. A saved template always meets this rule, so
// on apply it means that the duration of a procedure changed after saving it.
//--------------------------------------------------------------------------------------------------------------------//
function hasWrongDuration(template, { procedures }){
    return template.equipments.some(current => current.slots.some(slot => {
        const procedure = procedures.find(element => sameId(element._id, slot.fk_procedure));
        const duration  = getDuration(procedure, current.fk_equipment);

        return duration > 0 && (toMinutes(slot.end) - toMinutes(slot.start)) % duration !== 0;
    }));
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// EMPTY DISABLED EQUIPMENTS:
// The template is applied without the disabled equipments (example: under maintenance). They are left without slots
// instead of being removed, so the errors keep the position of each equipment in the template.
// Returns the template to apply and the skipped equipments (only the ones that had slots).
//--------------------------------------------------------------------------------------------------------------------//
function emptyDisabledEquipments(template, { equipments }){
    const disabled  = equipments.filter(element => element.status !== true);
    const isSkipped = current => current.slots.length > 0 && disabled.some(element => sameId(element._id, current.fk_equipment));

    return {
        toApply: { ...template, equipments: template.equipments.map(current => isSkipped(current) ? { ...current, slots: [] } : current) },
        skipped: disabled
            .filter(element => template.equipments.some(current => sameId(element._id, current.fk_equipment) && isSkipped(current)))
            .map(element => ({ _id: element._id, name: element.name }))
    };
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// GET DATE LIMITS:
// From today to December 31 of the next year (the same limit as the calendars). Dates are YYYY-MM-DD strings, so they
// can be compared directly.
//--------------------------------------------------------------------------------------------------------------------//
function getDateLimits(){
    return { min: moment().format('YYYY-MM-DD'), max: (moment().year() + 1) + '-12-31' };
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// GET DATES:
// Dates where the template is applied. Without day, only range_start. With day, every marked day from range_start to
// range_end, or until completing the occurrences. It never goes past the max date.
// Everything in UTC: Sirius saves the local time as UTC, so the time zone of the server must not move the day.
//--------------------------------------------------------------------------------------------------------------------//
function getDates({ range_start, range_end, day, occurrences }, { max }){
    if(day === undefined){ return [ range_start ]; }

    const dates = [];
    const loop  = new Date(range_start + 'T00:00:00.000Z');
    const last  = range_end !== undefined && range_end < max ? range_end : max;

    for(let date = range_start; date <= last && dates.length !== occurrences; date = loop.toISOString().slice(0, 10)){
        if(day[loop.getUTCDay()] === true){ dates.push(date); }
        loop.setUTCDate(loop.getUTCDate() + 1);
    }

    return dates;
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// CHECK DATES:
// Returns an array of messages (empty if the dates are correct).
//--------------------------------------------------------------------------------------------------------------------//
function checkDates({ range_start, range_end, occurrences }, dates, { min, max }){
    const errors  = [];
    const message = param => currentLang.ris.validate.date_out_of_range + ' | "' + param + '" [' + min + ' - ' + max + '].';

    if(range_start < min || range_start > max){ errors.push(message('range_start')); }
    if(range_end !== undefined && range_end > max){ errors.push(message('range_end')); }

    //The rest is only checked with a correct range:
    if(errors.length === 0 && occurrences !== undefined && dates.length < occurrences){ errors.push(message('occurrences')); }
    if(errors.length === 0 && dates.length === 0){ errors.push(currentLang.ris.validate.no_matching_dates + ' | "day".'); }

    return errors;
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// BUILD SLOTS:
// One slot per date and slot of the template. The Model sets the _id of each one before saving (needed to undo).
//--------------------------------------------------------------------------------------------------------------------//
function buildSlots(template, dates, domain){
    return dates.flatMap(date => template.equipments.flatMap(current => current.slots.map(slot => new slots.Model({
        domain              : domain,
        fk_equipment        : current.fk_equipment,
        fk_procedure        : slot.fk_procedure,
        fk_slots_template   : template._id,
        start               : date + 'T' + slot.start + ':00.000Z',
        end                 : date + 'T' + slot.end + ':00.000Z',
        urgency             : false
    }))));
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// GET SAVED SLOTS:
// Slots that the equipments already have between the first and the last date, in any service. Only read operations.
//--------------------------------------------------------------------------------------------------------------------//
async function getSavedSlots(template, dates){
    return await slots.Model.find({
        fk_equipment    : { $in: template.equipments.filter(current => current.slots.length > 0).map(current => current.fk_equipment) },
        start           : { $lte: new Date(dates[dates.length - 1] + 'T23:59:59.999Z') },
        end             : { $gte: new Date(dates[0] + 'T00:00:00.000Z') }
    }, { fk_equipment: 1, start: 1, end: 1 }).sort({ start: 1 }).lean().exec();
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// CHECK SAVED SLOTS:
// Compare the new slots with the saved ones of the same equipment and day (a slot never lasts more than one day).
// Returns one message per date and equipment, with its name and the times of the saved slots that overlap.
//--------------------------------------------------------------------------------------------------------------------//
function checkSavedSlots(newSlots, savedSlots, { equipments }){
    //Group by equipment and day, so each slot is not compared with the whole range:
    const getKey = slot => slot.start.toISOString().slice(0, 10) + ' ' + slot.fk_equipment;
    const groups = new Map();

    newSlots.forEach(slot => groups.set(getKey(slot), [ ...(groups.get(getKey(slot)) || []), slot ]));

    const overlaps = new Map();
    savedSlots
        .filter(saved => (groups.get(getKey(saved)) || []).some(slot => saved.start < slot.end && slot.start < saved.end))
        .forEach(saved => overlaps.set(getKey(saved), [ ...(overlaps.get(getKey(saved)) || []), saved ]));

    return [ ...overlaps ].map(([ key, current ]) => {
        const [ date, fk_equipment ] = key.split(' ');
        const equipment = equipments.find(element => sameId(element._id, fk_equipment));
        const times     = current.map(({ start, end }) => start.toISOString().slice(11, 16) + ' - ' + end.toISOString().slice(11, 16));

        return currentLang.ris.validate.slots_overlap + ' | "' + equipment.name + '" ' + date + ' [' + times.join(', ') + '].';
    });
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
//Export Module Services:
module.exports = {
    getProceduresIds,
    getReferences,
    checkTemplate,
    hasWrongDuration,
    emptyDisabledEquipments,
    getDateLimits,
    getDates,
    checkDates,
    buildSlots,
    getSavedSlots,
    checkSavedSlots
};
//--------------------------------------------------------------------------------------------------------------------//