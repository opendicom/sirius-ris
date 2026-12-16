//--------------------------------------------------------------------------------------------------------------------//
// BLOCK 5 - PROCEDURE (read phase):
// Searched in imaging organization + branch + modality. Priority: code > snomed > name (case insensitive).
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

//--------------------------------------------------------------------------------------------------------------------//
// SEARCH KEY:
// The first identifier sent is the one used: code > snomed > name.
//--------------------------------------------------------------------------------------------------------------------//
function searchKey(input){
    if(input.code)  { return { field: 'code',   filter: { code: input.code },           label: 'code ' + input.code }; }
    if(input.snomed){ return { field: 'snomed', filter: { snomed: input.snomed },       label: 'snomed ' + input.snomed }; }
    return                   { field: 'name',   filter: { name: sameName(input.name) }, label: 'name ' + input.name };
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// BODY DURATION (minutes):
// procedure.duration if sent (the validator checks it matches start/end), otherwise deduced from end - start.
//--------------------------------------------------------------------------------------------------------------------//
function bodyDuration(input){
    if(input.procedure.duration !== undefined){ return Number(input.procedure.duration); }

    const shared = input.shared || {};
    return Math.round((new Date(shared.end_datetime) - new Date(shared.start_datetime)) / 60000);
}
//--------------------------------------------------------------------------------------------------------------------//

module.exports = async (ctx) => {
    const input = ctx.input.procedure;
    const { imaging, modality, equipment } = ctx.resolved;
    const key = searchKey(input);
    const label = key.label;

    //Base filter: same organization, branch and modality:
    const base = {
        'domain.organization'   : imaging.organization._id,
        'domain.branch'         : imaging.branch._id,
        fk_modality             : modality._id
    };

    //----------------------------------------------------------------------------------------------------------------//
    // SEARCH (code > snomed > name):
    //----------------------------------------------------------------------------------------------------------------//
    const found = await procedures.Model.find({ ...base, ...key.filter }).limit(2).exec();

    if(found.length > 1){
        return fail(422, 'procedure ambiguous (more than one procedure with ' + label + ')' + (key.field === 'code' ? '.' : ', send the code.'));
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
            return fail(422, 'procedure ' + label + ' does not allow the equipment ' + equipment.AET + '.');
        }

        ctx.resolved.procedure = procedure;
        ctx.resolved.duration  = Number(allowed.duration);     // Existing procedure: its saved duration is kept.
        return ok();
    }

    //----------------------------------------------------------------------------------------------------------------//
    // NOT FOUND -> to create:
    //----------------------------------------------------------------------------------------------------------------//
    //Searched by code or snomed and not found: the name must not exist:
    if(key.field !== 'name'){
        const existing = await helpers.findDuplicated(procedures.Model, { ...base, name: sameName(input.name) }, { _id: 1, code: 1, snomed: 1 });
        if(existing){
            return fail(422, 'procedure ' + input.name + ' already exists with another ' + key.field + ' (' + (existing[key.field] || 'no ' + key.field) + ').');
        }
    }

    const duration = bodyDuration(ctx.input);
    if(!Number.isInteger(duration) || duration < 1){
        return fail(422, 'procedure duration is not valid: send "procedure.duration" or a valid start/end.');
    }

    const procedure = new procedures.Model({
        domain              : { organization: imaging.organization._id, branch: imaging.branch._id },
        fk_modality         : modality._id,
        name                : input.name,
        code                : input.code,
        snomed              : input.snomed,
        equipments         : [ { fk_equipment: equipment._id, duration: duration } ],
        has_interview       : false,
        informed_consent    : false,
        status              : true
    });

    const invalid = helpers.validateNew(procedure, 'procedure');
    if(invalid){ return invalid; }

    ctx.toCreate.procedure = procedure;
    ctx.resolved.duration  = duration;     // New procedure: duration of the body (sent or deduced from start/end).

    return ok();
};

