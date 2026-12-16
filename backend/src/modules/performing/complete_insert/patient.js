//--------------------------------------------------------------------------------------------------------------------//
// BLOCK 4 - PATIENT: PERSON + USER (read phase):
// Reads : ctx.input.patient.person | ctx.input.patient.user | ctx.resolved.imaging.organization
// Saves : ctx.resolved.person or ctx.toCreate.person | ctx.resolved.user (+ alias ctx.resolved.patient, used by block 7)
//         or ctx.toCreate.user | ctx.toUpdate.user
//--------------------------------------------------------------------------------------------------------------------//
//Import external modules:
const crypto = require('crypto');

//Import complete insert results and helpers:
const { ok, fail } = require('./result');
const helpers = require('./helpers');

//Import schemas:
const people = require('../../people/schemas');
const users  = require('../../users/schemas');

//Patient role:
const PATIENT_ROLE = 9;

module.exports = async (ctx) => {
    const patient      = ctx.input.patient.person;
    const userInput    = ctx.input.patient.user || {};
    const organization = ctx.resolved.imaging.organization._id;

    //Patient permission: always at organization level.
    //(patient permission exception in modules.services). patient.user.permissions only is checked by the validator:
    const permission = { organization: organization, role: PATIENT_ROLE };

    //----------------------------------------------------------------------------------------------------------------//
    // PERSON (documents[0]):
    // $elemMatch: the 3 fields must be of the SAME document of the array.
    //----------------------------------------------------------------------------------------------------------------//
    const doc = patient.documents[0];
    const foundPeople = await people.Model.find({
        documents: { $elemMatch: { doc_country_code: doc.doc_country_code, doc_type: doc.doc_type, document: doc.document } }
    }).limit(2).exec();

    if(foundPeople.length > 1){
        return fail(422, 'patient: more than one person has the document ' + doc.document + '.');
    }

    let person;

    if(foundPeople.length === 1){
        //Found -> reuse
        person = foundPeople[0];
        ctx.resolved.person = person;
    } else {
        //Not found -> to create (new Model() already has its _id, so the user can reference it):
        person = new people.Model({
            documents       : patient.documents,
            name_01         : patient.name_01,
            name_02         : patient.name_02,
            surname_01      : patient.surname_01,
            surname_02      : patient.surname_02,
            birth_date      : new Date(patient.birth_date),
            gender          : patient.gender,
            phone_numbers   : patient.phone_numbers
        });

        const invalid = helpers.validateNew(person, 'patient (person)');
        if(invalid){ return invalid; }

        ctx.toCreate.person = person;
    }

    //----------------------------------------------------------------------------------------------------------------//
    // USER (role 9 in the imaging organization):
    // A new person is only searched when the person already existed.
    //----------------------------------------------------------------------------------------------------------------//
    const user = ctx.resolved.person ? await users.Model.findOne({ fk_person: person._id }).exec() : null;

    if(user){
        //Found -> reuse:
        ctx.resolved.user    = user;
        ctx.resolved.patient = user;

        //Without patient permission in this organization -> add it (revert in rollback):
        const hasPermission = user.permissions.some(p => p.role === PATIENT_ROLE && helpers.sameId(p.organization, organization));

        if(!hasPermission){
            ctx.toUpdate.user = {
                Model   : users.Model,
                _id     : user._id,
                update  : { $push: { permissions: permission } },
                revert  : { $pull: { permissions: permission } }
            };
        }
    } else {
        //Not found -> to create:
        const newUser = new users.Model({
            fk_person   : person._id,
            password    : userInput.password || crypto.randomBytes(24).toString('base64url'),
            email       : userInput.email || undefined,
            permissions : [ permission ],
            status      : true
        });

        const invalid = helpers.validateNew(newUser, 'patient (user)');
        if(invalid){ return invalid; }

        ctx.toCreate.user = newUser;
    }

    return ok();
};
