//--------------------------------------------------------------------------------------------------------------------//
// BLOCK 2 - MODALITY / EQUIPMENT (read phase):
// Reads : ctx.input.modality.code_value | ctx.input.equipment (aet / name) | ctx.resolved.imaging.branch
// Saves : ctx.resolved.modality | ctx.resolved.equipment  (documents)
//--------------------------------------------------------------------------------------------------------------------//
//Import complete insert results and helpers:
const { ok, fail } = require('./result');
const helpers = require('./helpers');

//Import schemas:
const modalities = require('../../modalities/schemas');
const equipments = require('../../equipments/schemas');

//--------------------------------------------------------------------------------------------------------------------//
// EQUIPMENT FILTER:
// By AET and / or name (the validator requires at least one). If both are sent, the same equipment must have both.
//--------------------------------------------------------------------------------------------------------------------//
function equipmentFilter(input){
    const filter = {};
    const labels = [];

    if(input.aet) { filter.AET  = input.aet;  labels.push('AET ' + input.aet); }
    if(input.name){ filter.name = input.name; labels.push('name ' + input.name); }

    return { filter, label: labels.join(' | ') };
}
//--------------------------------------------------------------------------------------------------------------------//

module.exports = async (ctx) => {
    const input  = ctx.input;
    const branch = ctx.resolved.imaging.branch;
    const code   = input.modality.code_value;

    //----------------------------------------------------------------------------------------------------------------//
    // MODALITY (code_value):
    //----------------------------------------------------------------------------------------------------------------//
    const foundModalities = await modalities.Model.find({ code_value: code }).limit(2).exec();

    if(foundModalities.length === 0){ return fail(422, 'modality not found: ' + code); }
    if(foundModalities.length > 1){ return fail(422, 'modality ambiguous (more than one match): ' + code); }

    const modality = foundModalities[0];
    if(modality.status !== true){ return fail(422, 'modality is disabled: ' + code); }

    //----------------------------------------------------------------------------------------------------------------//
    // EQUIPMENT (AET and / or name):
    //----------------------------------------------------------------------------------------------------------------//
    const { filter, label } = equipmentFilter(input.equipment);
    const foundEquipments = await equipments.Model.find(filter).exec();

    if(foundEquipments.length === 0){ return fail(422, 'equipment not found (' + label + ').'); }

    //It must belong to the imaging branch:
    const inBranch = foundEquipments.filter(e => helpers.sameId(e.fk_branch, branch._id));

    if(inBranch.length === 0){ return fail(422, 'equipment (' + label + ') does not belong to the imaging branch ' + branch.short_name + '.'); }
    if(inBranch.length > 1){ return fail(422, 'equipment ambiguous (more than one equipment of the branch has ' + label + ').'); }

    const equipment = inBranch[0];
    if(equipment.status !== true){ return fail(422, 'equipment is disabled (' + label + ').'); }

    //It must have the modality:
    if(!equipment.fk_modalities.some(id => helpers.sameId(id, modality._id))){
        return fail(422, 'equipment (' + label + ') does not have the modality ' + code + '.');
    }

    //----------------------------------------------------------------------------------------------------------------//
    // SAVE IN CONTEXT:
    //----------------------------------------------------------------------------------------------------------------//
    ctx.resolved.modality  = modality;
    ctx.resolved.equipment = equipment;

    return ok();
};

