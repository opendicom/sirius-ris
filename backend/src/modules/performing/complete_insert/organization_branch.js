//--------------------------------------------------------------------------------------------------------------------//
// BLOCK 1 - ORGANIZATION / BRANCH (read phase):
// Resolves organization and branch of imaging, referring and reporting, and the referring / reporting doctors.
// Reads : ctx.input.imaging | ctx.input.referring | ctx.input.reporting
// Saves : ctx.resolved.imaging / referring / reporting ({ organization, branch } documents)
//         ctx.resolved.referring.fk_referring (user _id) | ctx.resolved.reporting.fk_reporting ([user _id])
//--------------------------------------------------------------------------------------------------------------------//
//Import complete insert results and helpers:
const { ok, fail } = require('./result');
const helpers = require('./helpers');

//Import schemas:
const organizations = require('../../organizations/schemas');
const branches      = require('../../branches/schemas');
const people        = require('../../people/schemas');
const users         = require('../../users/schemas');

//--------------------------------------------------------------------------------------------------------------------//
// RESOLVE PAIR:
// Resolves one { organization, branch } pair. The branch is searched only inside the organization.
// Returns { value: { organization, branch } } or { error: fail() }.
//--------------------------------------------------------------------------------------------------------------------//
async function resolvePair(pair, label){
    const organization = await helpers.findByCode(organizations.Model, pair.organization, {}, label + '.organization');
    if(organization.error){ return { error: organization.error }; }

    const branch = await helpers.findByCode(branches.Model, pair.branch, { fk_organization: organization.doc._id }, label + '.branch');
    if(branch.error){ return { error: branch.error }; }

    return { value: { organization: organization.doc, branch: branch.doc } };
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// RESOLVE DOMAIN (referring / reporting):
// organization and branch are optional one by one: the missing ones are taken from imaging.
//--------------------------------------------------------------------------------------------------------------------//
async function resolveDomain(input, imagingInput, imagingValue, label){
    if(!input || (!input.organization && !input.branch)){
        return { value: { ...imagingValue } };
    }

    return await resolvePair({
        organization    : input.organization || imagingInput.organization,
        branch          : input.branch       || imagingInput.branch
    }, label);
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// RESOLVE DOCTOR:
// Doctors arrive by document (without country or type). They must already exist:
// person by document > user of that person (active). Returns { value: user _id } or { error: fail() }.
//--------------------------------------------------------------------------------------------------------------------//
async function resolveDoctor(document, label){
    const foundPeople = await people.Model.find({ 'documents.document': document }, { _id: 1 }).limit(2).exec();

    if(foundPeople.length === 0){ return { error: fail(422, label + ' not found (document): ' + document) }; }
    if(foundPeople.length > 1){ return { error: fail(422, label + ' ambiguous (more than one person has the document): ' + document) }; }

    const user = await users.Model.findOne({ fk_person: foundPeople[0]._id }, { _id: 1, status: 1 }).exec();

    if(!user){ return { error: fail(422, label + ' has no user (document): ' + document) }; }
    if(user.status !== true){ return { error: fail(422, label + ' user is disabled (document): ' + document) }; }

    return { value: user._id };
}
//--------------------------------------------------------------------------------------------------------------------//

module.exports = async (ctx) => {
    const input = ctx.input;

    //IMAGING (required):
    const imaging = await resolvePair(input.imaging, 'imaging');
    if(imaging.error){ return imaging.error; }
    ctx.resolved.imaging = imaging.value;

    //REFERRING (optional, the missing fields are taken from imaging):
    const referring = await resolveDomain(input.referring, input.imaging, imaging.value, 'referring');
    if(referring.error){ return referring.error; }
    ctx.resolved.referring = referring.value;

    //REPORTING (optional, the missing fields are taken from imaging):
    const reporting = await resolveDomain(input.reporting, input.imaging, imaging.value, 'reporting');
    if(reporting.error){ return reporting.error; }
    ctx.resolved.reporting = reporting.value;

    //REFERRING DOCTOR (optional):
    if(input.referring && input.referring.fk_referring){
        const doctor = await resolveDoctor(input.referring.fk_referring, 'referring.fk_referring');
        if(doctor.error){ return doctor.error; }
        ctx.resolved.referring.fk_referring = doctor.value;
    }

    //REPORTING DOCTORS (optional, without duplicates):
    if(input.reporting && Array.isArray(input.reporting.fk_reporting) && input.reporting.fk_reporting.length > 0){
        ctx.resolved.reporting.fk_reporting = [];

        for(const document of new Set(input.reporting.fk_reporting)){
            const doctor = await resolveDoctor(document, 'reporting.fk_reporting');
            if(doctor.error){ return doctor.error; }
            ctx.resolved.reporting.fk_reporting.push(doctor.value);
        }
    }

    //DOMAIN CHECK:
    const session = ctx.req.decoded.session;
    const sessionDomain = await helpers.getSessionDomain(session);
    ctx.resolved.sessionDomain = sessionDomain;

    //Superuser has no domain restriction:
    if(session.role != 1){
        const imagingOrganization = ctx.resolved.imaging.organization._id;
        const imagingBranch       = ctx.resolved.imaging.branch._id;

        let allowed = false;
        switch(sessionDomain.type){
            case 'organizations':
                allowed = helpers.sameId(sessionDomain.organization, imagingOrganization);
                break;
            case 'branches':
            case 'services':
                //Services: the exact service is checked in the service block.
                allowed = helpers.sameId(sessionDomain.branch, imagingBranch);
                break;
        }

        if(!allowed){
            return fail(401, 'imaging is outside the domain of the session.');
        }
    }

    return ok();
};
