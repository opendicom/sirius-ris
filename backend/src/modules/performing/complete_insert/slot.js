//--------------------------------------------------------------------------------------------------------------------//
// BLOCK 7 - SLOT (phase 1):
// Duplicated appointment, slot that contains the appointment (or minimal slot to create), urgency and overlapping.
// Reads : ctx.resolved.imaging (organization, branch, service) | equipment | start | end | patient
//         ctx.input.shared.urgency | ctx.input.shared.overbooking | ctx.req.decoded.session
// Saves : ctx.resolved.slot (existing document) OR ctx.toCreate.slot (new slots.Model, not saved)
// Uses the pure versions of isDuplicated, checkSlot and checkUrgency of helpers.js (not the legacy ones).
//--------------------------------------------------------------------------------------------------------------------//
//Import complete insert results and helpers:
const { ok, fail } = require('./result');
const helpers = require('./helpers');

//Import app modules:
const mainServices  = require('../../../main.services');                            // Main services
const mainSettings  = mainServices.getFileSettings();                               // File settings (YAML)
const currentLang   = require('../../../main.languages')(mainSettings.language);    // Language Module

//Import schemas:
const slots         = require('../../slots/schemas');
const appointments  = require('../../appointments/schemas');

//--------------------------------------------------------------------------------------------------------------------//
// GET PATIENT:
// User patient resolved by block 4 (undefined if it will be created). Only place that knows the key.
//--------------------------------------------------------------------------------------------------------------------//
function getPatient(ctx){
    return ctx.resolved.patient;
}
//--------------------------------------------------------------------------------------------------------------------//

module.exports = async (ctx) => {
       const { imaging, equipment, start, end } = ctx.resolved;
    const { shared }  = ctx.input;
    const urgency     = shared.urgency === true;
    //Overbooking: not sent or true = allowed | false = not allowed (the user still needs the permission):
    const overbooking = helpers.canOverbook(shared.overbooking !== false, ctx.req.decoded.session);

    //----------------------------------------------------------------------------------------------------------------//
    // DUPLICATED APPOINTMENT
    // Only if the patient already exists. A patient to create cannot have appointments.
    //----------------------------------------------------------------------------------------------------------------//
    const patient = getPatient(ctx);

    if(patient){
        const duplicated = await helpers.findDuplicated(appointments.Model, {
            fk_patient  : patient._id,
            start       : start,
            end         : end,
            flow_state  : 'A01'
        }, { _id: 1 });

        if(duplicated){
            return fail(422, currentLang.db.insert_duplicate + duplicated._id);
        }
    }

    //----------------------------------------------------------------------------------------------------------------//
    // SLOTS THAT CONTAIN THE APPOINTMENT
    // Same domain (imaging) and equipment, start <= appointment start and end >= appointment end.
    //----------------------------------------------------------------------------------------------------------------//
    const candidates = await slots.Model.find({
        'domain.organization'   : imaging.organization._id,
        'domain.branch'         : imaging.branch._id,
        'domain.service'        : imaging.service._id,
        fk_equipment            : equipment._id,
        start                   : { $lte: start },
        end                     : { $gte: end }
    })
    .sort({ start: 1, _id: 1 })     // Deterministic choice: earliest start first.
    .exec();

    //----------------------------------------------------------------------------------------------------------------//
    // URGENCY
    // The first slot (earliest start) that the urgency allows. Urgent: any slot. Not urgent: not an urgency slot.
    //----------------------------------------------------------------------------------------------------------------//
    const slot = candidates.find(candidate => helpers.allowsUrgency(candidate, urgency));

    //----------------------------------------------------------------------------------------------------------------//
    // NO SLOT (none contains the appointment, or only urgency slots for a not urgent one) -> MINIMAL SLOT TO CREATE
    // Without overbooking, no A01 appointment of the equipment can overlap it (in any slot).
    //----------------------------------------------------------------------------------------------------------------//
    if(!slot){
        if(!overbooking){
            const overlapped = await helpers.findOverlappedByEquipment(equipment._id, start, end);

            if(overlapped){
                return fail(422, currentLang.ris.unavailable_slot + overlapped._id);
            }
        }

        //new Model() generates the _id, so block 9 can use it as fk_slot before saving:
        const newSlot = new slots.Model({
            domain: {
                organization    : imaging.organization._id,
                branch          : imaging.branch._id,
                service         : imaging.service._id
            },
            fk_equipment    : equipment._id,
            start           : start,
            end             : end,
            urgency         : urgency       // Always false when it comes from the urgency case.
        });

        const invalid = helpers.validateNew(newSlot, 'slot');
        if(invalid){ return invalid; }

        ctx.toCreate.slot = newSlot;
        return ok();
    }

    //----------------------------------------------------------------------------------------------------------------//
    // OVERLAPPING WITH A01 APPOINTMENTS OF THE SLOT
    // With overbooking (and permission) it is not checked
    //----------------------------------------------------------------------------------------------------------------//
    if(!overbooking){
        const overlapped = await helpers.findOverlappedByEquipment(equipment._id, start, end);

        if(overlapped){
            return fail(422, currentLang.ris.unavailable_slot + overlapped._id);
        }
    }

    ctx.resolved.slot = slot;
    return ok();
};