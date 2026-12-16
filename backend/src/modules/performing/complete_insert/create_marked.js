//--------------------------------------------------------------------------------------------------------------------//
// BLOCK 8 - CREATE MARKED (write phase):
// Saves what read phase marked to create, in order: person > user > procedure > slot > appointment, and applies the update
// of an existing user (patient permission in the imaging organization). Stops at the first error (the handler runs the rollback).
// Reads : ctx.toCreate.person / user / procedure / slot / appointment | ctx.toUpdate.user
// Saves : ctx.resolved.person / user / procedure / slot / appointment (saved documents) + alias ctx.resolved.patient (user)
//         ctx.created | ctx.updated (for the rollback)
//--------------------------------------------------------------------------------------------------------------------//
//Import complete insert results and writes:
const { ok } = require('./result');
const writes = require('./writes');

//Creation order: the user references the person (fk_person). The _id were generated in read phase.
const ORDER = ['person', 'user', 'procedure', 'slot', 'appointment'];

module.exports = async (ctx) => {
    for(const key of ORDER){
        //Marked to create (new Model() of read phase):
        if(ctx.toCreate[key]){
            const result = await writes.saveNew(ctx, key, ctx.toCreate[key]);
            if(!result.success){ return result; }
        }

        //Marked to update (today only the user: patient permission). Never both for the same key:
        if(ctx.toUpdate[key]){
            const result = await writes.applyUpdate(ctx, key, ctx.toUpdate[key]);
            if(!result.success){ return result; }
        }
    }

    //Alias of the patient (blocks 7, 9 and 10 read it): the saved / updated user, or the existing one:
    if(ctx.resolved.user){ ctx.resolved.patient = ctx.resolved.user; }

    return ok();
};
//--------------------------------------------------------------------------------------------------------------------//