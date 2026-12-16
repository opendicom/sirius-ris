//--------------------------------------------------------------------------------------------------------------------//
// BLOCK 3 - SERVICE (read phase):
// Reads : ctx.input.*.service | ctx.resolved.imaging / referring / reporting / modality / equipment / sessionDomain
// Saves : ctx.resolved.imaging.service | ctx.resolved.reporting.service | ctx.resolved.referring.service
//--------------------------------------------------------------------------------------------------------------------//
//Import complete insert results and helpers:
const { ok, fail } = require('./result');
const helpers = require('./helpers');

//Import schemas:
const services = require('../../services/schemas');

//--------------------------------------------------------------------------------------------------------------------//
// FIND ONE SERVICE:
// Searches active services with the filter. 
//--------------------------------------------------------------------------------------------------------------------//
async function findOneService(filter, label){
    const found = await services.Model.find({ ...filter, status: true }).limit(2).exec();

    if(found.length === 0){
        return { error: fail(422, label + '.service not found.') };
    }
    if(found.length > 1){
        return { error: fail(422, label + '.service ambiguous (more than one service matches), send the service name.') };
    }
    return { doc: found[0] };
}
//--------------------------------------------------------------------------------------------------------------------//

module.exports = async (ctx) => {
    const input = ctx.input;
    const { imaging, referring, reporting, modality, equipment, sessionDomain } = ctx.resolved;

    //----------------------------------------------------------------------------------------------------------------//
    // IMAGING (required):
    //----------------------------------------------------------------------------------------------------------------//
    let imagingService;

    if(input.imaging.service){
        //By name:
        imagingService = await findOneService({ fk_branch: imaging.branch._id, name: input.imaging.service }, 'imaging');
        if(imagingService.error){ return imagingService.error; }

        //The named service must have the modality and the equipment of the study:
        const doc = imagingService.doc;
        const hasModality  = helpers.sameId(doc.fk_modality, modality._id);
        const hasEquipment = doc.fk_equipments.some(id => helpers.sameId(id, equipment._id));

        if(!hasModality || !hasEquipment){
            return fail(422, 'imaging.service ' + input.imaging.service + ' does not have the modality ' + modality.code_value + ' and the equipment ' + equipment.name + '.');
        }
    } else {
        //Deduced by branch + modality + equipment:
        imagingService = await findOneService({
            fk_branch       : imaging.branch._id,
            fk_modality     : modality._id,
            fk_equipments   : equipment._id         // Array field: matches if the array contains the equipment.
        }, 'imaging');
        if(imagingService.error){ return imagingService.error; }
    }

    imaging.service = imagingService.doc;

    //Session domain of type service: it must be the imaging service
    if(ctx.req.decoded.session.role != 1 && sessionDomain.type === 'services' && !helpers.sameId(sessionDomain.service, imaging.service._id)){
        return fail(401, 'imaging.service is outside the domain of the session.');
    }

    //----------------------------------------------------------------------------------------------------------------//
    // REPORTING (required):
    //----------------------------------------------------------------------------------------------------------------//
    if(input.reporting && input.reporting.service){
        //By name:
        const found = await findOneService({ fk_branch: reporting.branch._id, name: input.reporting.service }, 'reporting');
        if(found.error){ return found.error; }
        reporting.service = found.doc;

    } else if(helpers.sameId(reporting.branch._id, imaging.branch._id)){
        //Same branch as imaging -> same service:
        reporting.service = imaging.service;

    } else {
        //Other branch: deduced by branch + modality:
        const found = await findOneService({ fk_branch: reporting.branch._id, fk_modality: modality._id }, 'reporting');
        if(found.error){ return found.error; }
        reporting.service = found.doc;
    }

    //----------------------------------------------------------------------------------------------------------------//
    // REFERRING (optional):
    //----------------------------------------------------------------------------------------------------------------//
    if(input.referring && input.referring.service){
        //By name:
        const found = await findOneService({ fk_branch: referring.branch._id, name: input.referring.service }, 'referring');
        if(found.error){ return found.error; }
        referring.service = found.doc;

    } else if(helpers.sameId(referring.branch._id, imaging.branch._id)){
        //Same branch as imaging-> same service:
        referring.service = imaging.service;
    }
    //Other branch without name: referring.service stays undefined.

    return ok();
};

