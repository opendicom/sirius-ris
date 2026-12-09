//--------------------------------------------------------------------------------------------------------------------//
// BLOCK 2 - MODALITY / EQUIPMENT (phase 1):
// Reads : ctx.input.modality | ctx.input.equipment | ctx.resolved.imaging.branch
// Saves : ctx.resolved.modality | ctx.resolved.equipment  (documents)
//--------------------------------------------------------------------------------------------------------------------//
//Import complete insert results and helpers:
const { ok, fail } = require('./result');
const helpers = require('./helpers');

//Import schemas:
const modalities = require('../../modalities/schemas');
const equipments = require('../../equipments/schemas');

module.exports = async (ctx) => {
    const input  = ctx.input;
    const branch = ctx.resolved.imaging.branch;

    //----------------------------------------------------------------------------------------------------------------//
    // MODALITY (code_value):
    //----------------------------------------------------------------------------------------------------------------//
    const foundModalities = await modalities.Model.find({ code_value: input.modality }).limit(2).exec();

    if(foundModalities.length === 0){ return fail(422, 'modality not found: ' + input.modality); }
    if(foundModalities.length > 1){ return fail(422, 'modality ambiguous (more than one match): ' + input.modality); }

    const modality = foundModalities[0];
    if(modality.status !== true){ return fail(422, 'modality is disabled: ' + input.modality); }

    //----------------------------------------------------------------------------------------------------------------//
    // EQUIPMENT (AET):
    //----------------------------------------------------------------------------------------------------------------//
    const foundEquipments = await equipments.Model.find({ AET: input.equipment }).exec();

    if(foundEquipments.length === 0){ return fail(422, 'equipment not found (AET): ' + input.equipment); }

    //It must belong to the imaging branch:
    const inBranch = foundEquipments.filter(e => helpers.sameId(e.fk_branch, branch._id));

    if(inBranch.length === 0){ return fail(422, 'equipment ' + input.equipment + ' does not belong to the imaging branch ' + branch.short_name + '.'); }
    if(inBranch.length > 1){ return fail(422, 'equipment ambiguous (more than one equipment of the branch has the AET): ' + input.equipment); }

    const equipment = inBranch[0];
    if(equipment.status !== true){ return fail(422, 'equipment is disabled: ' + input.equipment); }

    //It must have the modality:
    if(!equipment.fk_modalities.some(id => helpers.sameId(id, modality._id))){
        return fail(422, 'equipment ' + input.equipment + ' does not have the modality ' + input.modality + '.');
    }

    //----------------------------------------------------------------------------------------------------------------//
    // SAVE IN CONTEXT:
    //----------------------------------------------------------------------------------------------------------------//
    ctx.resolved.modality  = modality;
    ctx.resolved.equipment = equipment;

    return ok();
};

