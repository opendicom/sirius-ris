//--------------------------------------------------------------------------------------------------------------------//
// BLOCK 6 - START / END (phase 1):
// Calculates the start and end of the appointment from "date" and the duration on the equipment.
// Sirius saves the local (wall clock) time with 'Z', like the frontend does: the offset is removed, not applied.
//--------------------------------------------------------------------------------------------------------------------//
//Import complete insert results and helpers:
const { ok, fail } = require('./result');
const helpers = require('./helpers');

//Date (YYYY-MM-DD) and time (HH:mm) of the ISO 8601 string. Seconds, fraction and offset are optional and ignored:
const dateRegex = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:[.,]\d+)?)?(?:Z|[+-]\d{2}(?::?\d{2})?)?$/i;

//--------------------------------------------------------------------------------------------------------------------//
// TO WALL CLOCK:
// '2026-12-10T10:30:45-03:00' -> Date('2026-12-10T10:30:00.000Z'). Returns null if there is no date and time.
//--------------------------------------------------------------------------------------------------------------------//
function toWallClock(date){
    const match = dateRegex.exec(String(date));
    if(!match){ return null; }

    const [, day, hours, minutes] = match;
    const start = new Date(day + 'T' + hours + ':' + minutes + ':00.000Z');

    return isNaN(start.getTime()) ? null : start;
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// GET DURATION (minutes):
// If the procedure exists and has the equipment, its saved duration is used (the same one the frontend uses).
// Otherwise (procedure to create, or without that equipment) the duration of the body is used.
//--------------------------------------------------------------------------------------------------------------------//
function getDuration(ctx){
    const procedure = ctx.resolved.procedure;
    const equipment = ctx.resolved.equipment;

    if(procedure && equipment && Array.isArray(procedure.equipments)){
        //Search the equipment inside the procedure (sameId to compare ObjectId)
        const allowed = procedure.equipments.find(element => helpers.sameId(element.fk_equipment, equipment._id));
        //If the procedure has that equipment, its duration is used. If not, it continues with the duration of the body
        if(allowed){ return Number(allowed.duration); }
    }

    return ctx.input.procedure.duration;
}
//--------------------------------------------------------------------------------------------------------------------//

module.exports = async (ctx) => {
    //START:
    const start = toWallClock(ctx.input.date);
    if(!start){
        return fail(422, '"date" must include date and time (e.g. 2026-12-10T10:30:00.000Z).');
    }

    //DURATION:
    const duration = getDuration(ctx);
    if(!Number.isInteger(duration) || duration < 1){
        return fail(422, 'procedure duration is not valid for this equipment: ' + duration);
    }

    //END (start + duration, can be on the next day):
    const end = new Date(start.getTime() + duration * 60 * 1000);

    ctx.resolved.start    = start;
    ctx.resolved.end      = end;
    ctx.resolved.duration = duration;

    return ok();
};

//Exported only to test it without the database:
module.exports.toWallClock = toWallClock;