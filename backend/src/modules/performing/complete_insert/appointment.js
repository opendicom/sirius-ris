//--------------------------------------------------------------------------------------------------------------------//
// BLOCK 9 - APPOINTMENT (read phase):
// Builds the appointment (A01) with everything resolved in read phase (study IUID included) and validates it without
// saving. Block 8 saves it in write phase, after the slot.
// Reads : ctx.resolved.imaging / referring / reporting | patient (or toCreate.user) | slot (or toCreate.slot)
//         procedure (or toCreate.procedure) | start | end | overbooking | ctx.input.shared.urgency | ctx.input.appointments
// Saves : ctx.toCreate.appointment (new appointments.Model, not saved)
//--------------------------------------------------------------------------------------------------------------------//
//Import app modules:
const mainServices  = require('../../../main.services');                            // Main services
const mainSettings  = mainServices.getFileSettings();                               // File settings (YAML)
const currentLang   = require('../../../main.languages')(mainSettings.language);    // Language Module

//Import complete insert results, helpers and the wall clock conversion of block 6:
const { ok, fail } = require('./result');
const helpers = require('./helpers');
const { toWallClock } = require('./start_end');

//Import schemas:
const appointments = require('../../appointments/schemas');

//Days to report when the body does not send report_before and the procedure has no reporting_delay:
const DEFAULT_REPORTING_DAYS = 10;
const DAY = 24 * 60 * 60 * 1000;

//--------------------------------------------------------------------------------------------------------------------//
// SAME DAY:
// Same rule as the appointments insert: start and end on the same date (wall clock dates, saved with Z).
//--------------------------------------------------------------------------------------------------------------------//
function sameDay(start, end){
    return start.toISOString().slice(0, 10) === end.toISOString().slice(0, 10);
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// REPORT BEFORE:
// Body (wall clock, like block 6) > start + reporting_delay (days) of the procedure > start + 10 days.
// Returns null if the body date has no date and time.
//--------------------------------------------------------------------------------------------------------------------//
function reportBefore(input, procedure, start){
    if(input.report_before){ return toWallClock(input.report_before); }

    const delay = procedure.reporting_delay;
    const days  = (delay !== undefined && delay !== null) ? Number(delay) : DEFAULT_REPORTING_DAYS;

    return new Date(start.getTime() + days * DAY);
}
//--------------------------------------------------------------------------------------------------------------------//

module.exports = async (ctx) => {
    const { imaging, referring, reporting, start, end } = ctx.resolved;
    const input = ctx.input.appointments || {};

    //SAME DAY (like the appointments insert):
    if(!sameDay(start, end)){
        return fail(422, currentLang.db.validate_error, { validate_errors: currentLang.ris.validate.same_dates });
    }

    //Elements to create already have their _id (block 8 saves them before the appointment):
    const patient   = ctx.resolved.patient   || ctx.toCreate.user;
    const slot      = ctx.resolved.slot      || ctx.toCreate.slot;
    const procedure = ctx.resolved.procedure || ctx.toCreate.procedure;

    //STUDY IUID + ACCESSION NUMBER:
    //accession_number is always generated (unique index). The study_iuid of the body (if sent) replaces the generated one.
    const generated = helpers.buildStudyIUID(imaging.organization, imaging.branch);

    if(!input.study_iuid && !generated.valid){
        return fail(500, currentLang.ris.study_iuid_error + generated.study_iuid);
    }

    //REPORT BEFORE:
    const report_before = reportBefore(input, procedure, start);
    if(!report_before){
        return fail(422, '"appointments.report_before" must include date and time (e.g. 2026-12-20T10:30:00.000Z).');
    }

    //PRIVATE HEALTH: only height / weight of the body. implants and covid19 are required: {} takes the schema defaults.
    const health = input.private_health || {};

    const appointment = new appointments.Model({
        imaging: {
            organization    : imaging.organization._id,
            branch          : imaging.branch._id,
            service         : imaging.service._id
        },
        referring: {
            organization    : referring.organization._id,
            branch          : referring.branch ? referring.branch._id : undefined,
            service         : referring.service ? referring.service._id : undefined,     // Can be undefined (block 3).
            fk_referring    : referring.fk_referring
        },
        reporting: {
            organization    : reporting.organization._id,
            branch          : reporting.branch._id,
            service         : reporting.service._id,
            fk_reporting    : reporting.fk_reporting
        },
        fk_patient          : patient._id,
        contact             : input.contact,
        start               : start,
        end                 : end,
        flow_state          : 'A01',
        fk_slot             : slot._id,
        fk_procedure        : procedure._id,
        urgency             : ctx.input.shared.urgency === true,
        overbooking         : ctx.resolved.overbooking || undefined,     // Only when block 7 forced an overlapping.
        study_iuid          : input.study_iuid || generated.study_iuid,
        accession_number    : generated.accession_number,
        report_before       : report_before,
        contrast            : input.contrast ? { use_contrast: true, description: input.contrast } : { use_contrast: false },
        private_health      : { height: health.height, weight: health.weight, implants: {}, covid19: {} },
        outpatient          : input.outpatient === true,
        status              : true
    });

    //Schema validation (e.g. a study_iuid of the body that does not match the Sirius format):
    const invalid = helpers.validateNew(appointment, 'appointment');
    if(invalid){ return invalid; }

    ctx.toCreate.appointment = appointment;
    return ok();
};
//--------------------------------------------------------------------------------------------------------------------//