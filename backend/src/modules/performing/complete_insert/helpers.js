//--------------------------------------------------------------------------------------------------------------------//
// COMPLETE INSERT HELPERS:
// Pure functions shared by the blocks. They never use res and never write to the database.
// Here are:
//   - Pure versions (return data, the block decides ok/fail).
//   - runLegacy(): adapter to reuse a legacy helper capturing what it would have sent.
//--------------------------------------------------------------------------------------------------------------------//
//Import external modules:
const mongoose = require('mongoose');
const moment   = require('moment');
const slots         = require('../../slots/schemas');
const appointments  = require('../../appointments/schemas');

//Import complete insert results:
const { fail } = require('./result');

//--------------------------------------------------------------------------------------------------------------------//
// SAME ID:
// Compares two ObjectIds / strings (ObjectId == ObjectId is false in JS).
//--------------------------------------------------------------------------------------------------------------------//
function sameId(a, b){
    if(a === undefined || a === null || b === undefined || b === null){ return false; }
    return String(a) === String(b);
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// FIND DUPLICATED (pure isDuplicated):
// Returns the existing document (or null). The block decides if it is reused or if it is an error.
//--------------------------------------------------------------------------------------------------------------------//
async function findDuplicated(Model, filter, proj = {}){
    return await Model.findOne(filter, proj).exec();
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// FIND BY CODE:
// Organizations and branches arrive by short_name or OID (both are accepted).
// Returns { doc } if there is only one match, or { error: fail() } if there are none or more than one.
//--------------------------------------------------------------------------------------------------------------------//
async function findByCode(Model, code, extraFilter = {}, label = 'element'){
    const docs = await Model.find({ ...extraFilter, $or: [ { short_name: code }, { OID: code } ] }).limit(2).exec();

    if(docs.length === 0){ return { error: fail(422, label + ' not found: ' + code) }; }
    if(docs.length > 1){ return { error: fail(422, label + ' ambiguous (more than one match): ' + code) }; }
    if(docs[0].status !== true){ return { error: fail(422, label + ' is disabled: ' + code) }; }

    return { doc: docs[0] };
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// GET SESSION DOMAIN (pure domainIs + getCompleteDomain):
// Returns { type, organization, branch, service } of the authenticated user (strings, undefined if not apply).
//--------------------------------------------------------------------------------------------------------------------//
async function getSessionDomain(session){
    const organizations = require('../../organizations/schemas');
    const branches      = require('../../branches/schemas');
    const services      = require('../../services/schemas');

    const domain = session.domain;

    if(await organizations.Model.exists({ _id: domain })){
        return { type: 'organizations', organization: String(domain) };
    }

    const branch = await branches.Model.findById(domain, { fk_organization: 1 }).exec();
    if(branch){
        return { type: 'branches', organization: String(branch.fk_organization), branch: String(branch._id) };
    }

    const service = await services.Model.findById(domain, { fk_branch: 1 }).exec();
    if(service){
        const serviceBranch = await branches.Model.findById(service.fk_branch, { fk_organization: 1 }).exec();
        return {
            type        : 'services',
            organization: serviceBranch ? String(serviceBranch.fk_organization) : undefined,
            branch      : String(service.fk_branch),
            service     : String(service._id)
        };
    }

    return { type: undefined };
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// VALIDATE NEW DOCUMENT:
// Runs the mongoose validation of a document marked "to create" without saving it (read phase).
// Returns fail(422) with the errors, or null if it is valid.
//--------------------------------------------------------------------------------------------------------------------//
function validateNew(doc, label){
    const err = doc.validateSync();
    if(err){
        return fail(422, label + ' is not valid.', { validate_errors: Object.values(err.errors).map(e => e.message) });
    }
    return null;
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// RUN LEGACY (adapter):
// Calls a helper of modules.services that uses (req, res), with a fake res that captures the response.
// body: the req.body that the helper expects.
// Returns { result, response } -> response is { status, body } if the helper "sent" something, otherwise null.
//--------------------------------------------------------------------------------------------------------------------//
async function runLegacy(helper, ctx, body, ...args){
    let response = null;

    const fakeRes = {
        status(code){ response = { status: code, body: undefined }; return this; },
        send(data){ if(!response){ response = { status: 200 }; } response.body = data; return this; },
        json(data){ return this.send(data); }
    };

    //Copy of req with the body that the helper expects:
    const fakeReq = Object.assign(Object.create(Object.getPrototypeOf(ctx.req)), ctx.req, { body: body });

    const result = await helper(fakeReq, fakeRes, ...args);
    return { result, response };
}

//Converts the captured response of runLegacy into a block fail (or null if nothing was sent):
function legacyToFail(response){
    if(!response){ return null; }
    const { success, message, ...extra } = response.body || {};
    return fail(response.status || 500, message, extra);
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// CAN OVERBOOK (pure overbooking condition of checkSlot):
// True if overbooking was requested and the user can force it (role 1 / 2 or concession 23).
//--------------------------------------------------------------------------------------------------------------------//
function canOverbook(overbooking, session){
    const concession = Array.isArray(session.concession) ? session.concession : [];
    return overbooking === true && (session.role == 1 || session.role == 2 || concession.includes(23));
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// ALLOWS URGENCY (pure checkUrgency, insert):
// Urgent appointments can be coordinated in any slot. Not urgent appointments cannot be in an urgency slot.
//--------------------------------------------------------------------------------------------------------------------//
function allowsUrgency(slot, urgency){
    return urgency === true || slot.urgency !== true;
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// FIND OVERLAPPED (pure checkSlot):
// Returns the first A01 appointment of the slot that overlaps [start, end), or null. Same three cases as checkSlot,
// but comparing Date objects (without datetimeFulCalendarFormater, that mixes local and UTC time and assumes
// that end is on the same day).
//--------------------------------------------------------------------------------------------------------------------//
async function findOverlapped(slotId, start, end){
    const appointments = require('../../appointments/schemas');

    return await appointments.Model.findOne({
        fk_slot     : slotId,
        flow_state  : 'A01',        // Only coordinated appointments, not canceled or suspended.
        $or: [
            // Case 1: the existing appointment starts inside the new one.
            { start: { $gte: start, $lt: end } },
            // Case 2: the existing appointment ends inside the new one.
            { end: { $gt: start, $lte: end } },
            // Case 3: the existing appointment contains the new one.
            { start: { $lt: start }, end: { $gt: end } }
        ]
    }, { _id: 1 }).exec();
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// FIND OVERLAPPED BY EQUIPMENT:
// A01 appointment of the equipment that overlaps [start, end], in any slot of that equipment.
// Appointments do not save the equipment: first the slots of the equipment that touch the range, then their appointments.
// "start < end AND end > start" is the same as the 3 cases of the legacy, with open borders (consecutive ones do not overlap).
//--------------------------------------------------------------------------------------------------------------------//
async function findOverlappedByEquipment(equipmentId, start, end){
    const touching = await slots.Model.find({
        fk_equipment    : equipmentId,
        start           : { $lt: end },
        end             : { $gt: start }
    }, { _id: 1 }).exec();

    if(touching.length === 0){ return null; }

    return await appointments.Model.findOne({
        fk_slot     : { $in: touching.map(element => element._id) },
        flow_state  : 'A01',        // Only coordinated appointments, not canceled or suspended.
        start       : { $lt: end },
        end         : { $gt: start }
    }, { _id: 1 }).exec();
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// BUILD STUDY IUID (pure setStudyIUID):
// Same structure as the legacy: 2.16.<country_code>.2.<structure_id>.72769.<timestamp>.<accession_number>[.suffixes]
// The branch overrides country_code / structure_id of the organization and adds its suffix after the organization one.
// Uses the documents resolved in read phase (no queries). Returns { study_iuid, accession_number, valid }.
//--------------------------------------------------------------------------------------------------------------------//
//Same regex as setStudyIUID, without the g flag (a global regex keeps lastIndex between calls):
const STUDY_IUID_REGEX = /^([0-9].([0-9]){2}.([0-9]){3}.[0-9].([0-9]){8}.([0-9]){5}.([0-9]){14})/;

function buildStudyIUID(organization, branch){
    const filled = (value) => value !== undefined && value !== null && value !== '';

    let country_code = filled(organization.country_code) ? organization.country_code : undefined;
    let structure_id = filled(organization.structure_id) ? organization.structure_id : undefined;
    let suffix       = filled(organization.suffix) ? '.' + organization.suffix : '';

    if(branch){
        if(filled(branch.country_code)){ country_code = branch.country_code; }
        if(filled(branch.structure_id)){ structure_id = branch.structure_id; }
        if(filled(branch.suffix)){ suffix = suffix + '.' + branch.suffix; }
    }

    //Accession number [OBR-18] (00080050): 16 chars max, four digits of fractional seconds (like the legacy):
    const now              = moment();
    const timestamp        = now.format('YYYYMMDDHHmmss', { trim: false });
    const accession_number = now.format('YYMMDDHHmmssSSSS', { trim: false });

    const study_iuid = '2.16.' + country_code + '.2.' + structure_id + '.72769.' + timestamp + '.' + accession_number + suffix;

    return { study_iuid: study_iuid, accession_number: accession_number, valid: STUDY_IUID_REGEX.test(study_iuid) };
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// TO OBJECT ID:
//--------------------------------------------------------------------------------------------------------------------//
function toObjectId(id){
    return new mongoose.Types.ObjectId(String(id));
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// Export helpers:
module.exports = {
    sameId,
    findDuplicated,
    findByCode,
    getSessionDomain,
    validateNew,
    runLegacy,
    legacyToFail,
    toObjectId,
    canOverbook,
    allowsUrgency,
    findOverlapped,
    findOverlappedByEquipment,
    buildStudyIUID
};
//--------------------------------------------------------------------------------------------------------------------//
