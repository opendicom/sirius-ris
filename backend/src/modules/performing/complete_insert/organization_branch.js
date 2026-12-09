//--------------------------------------------------------------------------------------------------------------------//
// BLOCK 1 - ORGANIZATION / BRANCH (phase 1):
// Resolves organization and branch of imaging, referring and reporting.
//--------------------------------------------------------------------------------------------------------------------//
//Import complete insert results and helpers:
const { ok, fail } = require('./result');
const helpers = require('./helpers');

//Import schemas:
const organizations = require('../../organizations/schemas');
const branches      = require('../../branches/schemas');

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

module.exports = async (ctx) => {
    const input = ctx.input;

    //IMAGING (required):
    const imaging = await resolvePair(input.imaging, 'imaging');
    if(imaging.error){ return imaging.error; }
    ctx.resolved.imaging = imaging.value;

    //REFERRING (optional, same as imaging if not sent):
    if(input.referring){
        const referring = await resolvePair(input.referring, 'referring');
        if(referring.error){ return referring.error; }
        ctx.resolved.referring = referring.value;
    } else {
        ctx.resolved.referring = { ...imaging.value };    // Copy: the service block adds .service to each one.
    }

    //REPORTING (optional, same as imaging if not sent):
    if(input.reporting){
        const reporting = await resolvePair(input.reporting, 'reporting');
        if(reporting.error){ return reporting.error; }
        ctx.resolved.reporting = reporting.value;
    } else {
        ctx.resolved.reporting = { ...imaging.value };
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
