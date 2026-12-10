//--------------------------------------------------------------------------------------------------------------------//
// BLOCK 5 - PROCEDURE (phase 1):
// Searched in imaging organization + branch + modality: by code if sent, otherwise by name (case insensitive).
// Reads : ctx.input.procedure | ctx.resolved.imaging / modality / equipment
// Saves : ctx.resolved.procedure or ctx.toCreate.procedure | ctx.resolved.duration (saved if exists, body if new)
//--------------------------------------------------------------------------------------------------------------------//
//Import complete insert results and helpers:
const { ok, fail } = require('./result');
const helpers = require('./helpers');

//Import schemas:
const procedures = require('../../procedures/schemas');

//--------------------------------------------------------------------------------------------------------------------//
// SAME NAME:
// Exact name match without case distinction. 
//--------------------------------------------------------------------------------------------------------------------//
function sameName(name){
    return new RegExp('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i');
}
//--------------------------------------------------------------------------------------------------------------------//

module.exports = async (ctx) => {
    const input = ctx.input.procedure;
    const { imaging, modality, equipment } = ctx.resolved;
    const label = input.code ? 'code ' + input.code : 'name ' + input.name;

    //Base filter: same organization, branch and modality:
    const base = {
        'domain.organization'   : imaging.organization._id,
        'domain.branch'         : imaging.branch._id,
        fk_modality             : modality._id
    };

    //----------------------------------------------------------------------------------------------------------------//
    // SEARCH (by code if sent, otherwise by name):
    //----------------------------------------------------------------------------------------------------------------//
    const found = await procedures.Model.find({ ...base, ...(input.code ? { code: input.code } : { name: sameName(input.name) }) }).limit(2).exec();

    if(found.length > 1){
        return fail(422, 'procedure ambiguous (more than one procedure with ' + label + '), send the code.');
    }

    //----------------------------------------------------------------------------------------------------------------//
    // FOUND -> reuse:
    //----------------------------------------------------------------------------------------------------------------//
    if(found.length === 1){
        const procedure = found[0];

        if(procedure.status !== true){
            return fail(422, 'procedure is disabled: ' + label);
        }

        //The equipment must be allowed in the procedure:
        const allowed = procedure.equipments.find(e => helpers.sameId(e.fk_equipment, equipment._id));
        if(!allowed){
            return fail(422, 'procedure ' + label + ' does not allow the equipment ' + ctx.input.equipment + '.');
        }

        ctx.resolved.procedure = procedure;
        ctx.resolved.duration  = Number(allowed.duration);     // Existing procedure: its saved duration is kept.
        return ok();
    }

    //----------------------------------------------------------------------------------------------------------------//
    // NOT FOUND -> to create:
    //----------------------------------------------------------------------------------------------------------------//
    //Searched by code and not found: the name must not exist:
    if(input.code){
        const existing = await helpers.findDuplicated(procedures.Model, { ...base, name: sameName(input.name) }, { _id: 1, code: 1 });
        if(existing){
            return fail(422, 'procedure ' + input.name + ' already exists with another code (' + (existing.code || 'no code') + ').');
        }
    }

    const procedure = new procedures.Model({
        domain              : { organization: imaging.organization._id, branch: imaging.branch._id },
        fk_modality         : modality._id,
        name                : input.name,
        code                : input.code,
        equipments          : [ { fk_equipment: equipment._id, duration: input.duration } ],
        has_interview       : false,
        informed_consent    : false,
        status              : true
    });

    const invalid = helpers.validateNew(procedure, 'procedure');
    if(invalid){ return invalid; }

    ctx.toCreate.procedure = procedure;
    ctx.resolved.duration  = input.duration;     // New procedure: duration of the body.

    return ok();
};

