//--------------------------------------------------------------------------------------------------------------------//
// BLOCK 10 - PERFORMING (write phase):
// Creates the performing of the appointment.
// Reads : ctx.resolved.appointment | equipment | procedure | start | ctx.input.shared.urgency
// Saves : ctx.resolved.performing (saved document) | ctx.created (for the rollback), with its log (writes.saveNew)
//--------------------------------------------------------------------------------------------------------------------//
//Import complete insert results, helpers and writes:
const { fail } = require('./result');
const helpers = require('./helpers');
const writes = require('./writes');

//Import schemas:
const performing = require('../schemas');

//Initial flow state:
const INITIAL_FLOW_STATE = 'P01';

module.exports = async (ctx) => {
    const { appointment, equipment, procedure, start } = ctx.resolved;

    //The appointment must be saved before (block 8):
    if(!appointment || !appointment._id){
        return fail(500, 'performing: the appointment was not created.');
    }

    const doc = new performing.Model({
        fk_appointment  : appointment._id,
        flow_state      : INITIAL_FLOW_STATE,
        date            : start,
        fk_equipment    : equipment._id,
        fk_procedure    : procedure._id,
        urgency         : ctx.input.shared.urgency === true,
        status          : true
        // anesthesia | injection | acquisition: future use (ctx.input.performing).
    });

    const invalid = helpers.validateNew(doc, 'performing');
    if(invalid){ return invalid; }

    //Save + register for the rollback + log:
    return await writes.saveNew(ctx, 'performing', doc);
};

