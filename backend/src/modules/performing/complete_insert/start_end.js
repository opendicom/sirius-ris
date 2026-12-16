//--------------------------------------------------------------------------------------------------------------------//
// BLOCK 6 - START / END (read phase):
// Calculates the start and end of the appointment from "shared.start_datetime" and the duration resolved by block 5.
// Reads : ctx.input.shared.start_datetime | ctx.resolved.duration
// Saves : ctx.resolved.start | ctx.resolved.end
// Sirius saves the local (wall clock) time with 'Z', like the frontend does: the offset is removed, not applied.
//--------------------------------------------------------------------------------------------------------------------//
//Import complete insert results:
const { ok, fail } = require('./result');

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

module.exports = async (ctx) => {
    //START:
    const start = toWallClock(ctx.input.shared.start_datetime);
    if(!start){
        return fail(422, '"shared.start_datetime" must include date and time (e.g. 2026-12-10T10:30:00.000Z).');
    }

    //DURATION (block 5: saved one if the procedure exists, body or deduced from start/end if it is new):
    const duration = ctx.resolved.duration;
    if(!Number.isInteger(duration) || duration < 1){
        return fail(422, 'procedure duration is not valid for this equipment: ' + duration);
    }

    //END (start + duration, can be on the next day):
    const end = new Date(start.getTime() + duration * 60 * 1000);

    ctx.resolved.start    = start;
    ctx.resolved.end      = end;

    return ok();
};

//Exported only to test it without the database:
module.exports.toWallClock = toWallClock;