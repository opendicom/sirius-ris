//--------------------------------------------------------------------------------------------------------------------//
// PERFORMING SCHEMAS:
//--------------------------------------------------------------------------------------------------------------------//
//Import modules:
const mongoose      = require('mongoose');
const { body }      = require('express-validator');

//Import app modules:
const mainServices  = require('../../main.services');                           // Main services
const mainSettings  = mainServices.getFileSettings();                           // File settings (YAML)
const currentLang   = require('../../main.languages')(mainSettings.language);   // Language Module

//Define Anesthesia Sub-Schema:
const subSchemaAnesthesia = new mongoose.Schema({
    procedure:          { type: String, required: true },
    professional_id:    { type: String, required: true },
    document:           { type: String, required: true },
    name:               { type: String, required: true },
    surname:            { type: String, required: true }
},
{ _id : false });

//Define PET-CT Sub-Schema:
const subSchemaPETCT = new mongoose.Schema({
    batch:                  { type: String },
    syringe_activity_full:  { type: Number, required: true },
    syringe_activity_empty: { type: Number, required: true },
    administred_activity:   { type: Number, required: true },
    syringe_full_time:      { type: String, required: true },
    syringe_empty_time:     { type: String, required: true },
    laboratory_user:        { type: mongoose.ObjectId, required: true },
},
{ _id : false });

//Define Injection Sub-Schema:
const subSchemaInjection = new mongoose.Schema({
    administered_volume:    { type: Number, required: true },
    administration_time:    { type: String, required: true },
    injection_user:         { type: mongoose.ObjectId, required: true },
    pet_ct:                 { type: subSchemaPETCT }
},
{ _id : false });

//Define Acquisition Sub-Schema:
const subSchemaAcquisition = new mongoose.Schema({
    time:                   { type: String, required: true },
    console_technician:     { type: mongoose.ObjectId, required: true },
    observations:           { type: String }
},
{ _id : false });

//Define Schema:
const Schema = new mongoose.Schema({
    fk_appointment:         { type: mongoose.ObjectId, required: true },
    flow_state:             { type: String, required: true },
    date:                   { type: Date, required: true },
    fk_equipment:           { type: mongoose.ObjectId, required: true },
    fk_procedure:           { type: mongoose.ObjectId, required: true },
    extra_procedures:       { type: [mongoose.ObjectId] },
    cancellation_reasons:   { type: Number },
    urgency:                { type: Boolean, required: true },
    status:                 { type: Boolean, required: true, default: false },
    anesthesia:             { type: subSchemaAnesthesia },
    injection:              { type: subSchemaInjection },
    acquisition:            { type: subSchemaAcquisition },
    observations:           { type: String }
},
{ timestamps: true },
{ versionKey: false });

//Define model:
const Model = mongoose.model('performing', Schema, 'performing');  //Specify collection name to prevent Mongoose pluralize.

//Add fk names (Sirius RIS logic):
const ForeignKeys = {
    Singular    : 'fk_performing',
    Plural      : 'fk_performing'
};

//Register allowed unset values:
const AllowedUnsetValues = [
    'extra_procedures',
    'cancellation_reasons',
    'observations',
    'anesthesia',
    'injection',
    'injection.pet_ct',
    'acquisition',
    'acquisition.observations'
];
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// VALIDATION RULES (EXPRESS-VALIDATOR):
//--------------------------------------------------------------------------------------------------------------------//
const Validator = [
    body('fk_appointment')
        .trim()
        .isMongoId()
        .withMessage(currentLang.ris.schema_validator.isMongoId + ' | "fk_appointment" (ObjectId).'),

    body('flow_state')
        .trim()
        .isLength({ min: 3, max: 3 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "flow_state" (min: 3, max: 3 [chars]).'),

    //Validate checkin_time and build performing date preserving the appointment date:
    body('checkin_time')
        .trim()
        .matches(/^([01][0-9]|2[0-3]):([0-5][0-9])$/)
        .withMessage(currentLang.ris.schema_validator.isRequiredTime + ' | "checkin_time" [Format: HH:MM | 24 hs].'),

    body('fk_equipment')
        .trim()
        .isMongoId()
        .withMessage(currentLang.ris.schema_validator.isMongoId + ' | "fk_equipment" (ObjectId).'),

    body('fk_procedure')
        .trim()
        .isMongoId()
        .withMessage(currentLang.ris.schema_validator.isMongoId + ' | "fk_procedure" (ObjectId).'),

    body('extra_procedures')
        .optional()
        .isArray()
        .withMessage(currentLang.ris.schema_validator.isArray + ' | "extra_procedures" (Array).'),

    body('extra_procedures.*')
        .if(body('extra_procedures').exists())   // Check if parent exists.
        .trim()
        .isMongoId()
        .withMessage(currentLang.ris.schema_validator.isMongoId + ' | "extra_procedures.*" (ObjectId).'),

    body('cancellation_reasons')
        .optional()
        .trim()
        .isInt()
        .withMessage(currentLang.ris.schema_validator.isInt + ' | "cancellation_reasons".'),

    body('urgency')
        .trim()
        .isBoolean()
        .withMessage(currentLang.ris.schema_validator.isBoolean + ' | "urgency" (true or false).')
        .toBoolean(),
    
    body('status')
        .trim()
        .isBoolean()
        .withMessage(currentLang.ris.schema_validator.isBoolean + ' | "status" (true or false).')
        .toBoolean(),

    body('observations')
        .optional()
        .trim()
        .customSanitizer(mainServices.nullIfEmptyHtml)
        .custom(value => {
            if(mainServices.isEmptyHtml(value)){ return true; } //Empty value is valid (it is saved as null)
            const length = mainServices.getVisibleLength(value);
            return length >= 3 && length <= 1000;
        })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "observations" (min: 3, max: 1000 [chars]).'),
        
    //----------------------------------------------------------------------------------------------------------------//
    // ANESTHESIA:
    //----------------------------------------------------------------------------------------------------------------//
    body('anesthesia').optional(),

    body('anesthesia.procedure')
        .if(body('anesthesia').exists())   // Check if parent exists.
        .trim()
        .custom(value => {
            const length = mainServices.getVisibleLength(value);
            return length >= 3 && length <= 1000;
        })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "anesthesia.procedure" (min: 3, max: 1000 [chars]).'),

    body('anesthesia.professional_id')
        .if(body('anesthesia').exists())   // Check if parent exists.
        .trim()
        .isLength({ min: 3, max: 30 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "anesthesia.professional_id" (min: 3, max: 30 [chars]).'),

    body('anesthesia.document')
        .if(body('anesthesia').exists())   // Check if parent exists.
        .trim()
        .isLength({ min: 3, max: 25 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "anesthesia.document" (min: 3, max: 25 [chars]).'),

    body('anesthesia.name')
        .if(body('anesthesia').exists())   // Check if parent exists.
        .trim()
        .isLength({ min: 3, max: 30 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "anesthesia.name" (min: 3, max: 30 [chars]).'),
    
    body('anesthesia.surname')
        .if(body('anesthesia').exists())   // Check if parent exists.
        .trim()
        .isLength({ min: 3, max: 30 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "anesthesia.surname" (min: 3, max: 30 [chars]).'),
    //----------------------------------------------------------------------------------------------------------------//


    //----------------------------------------------------------------------------------------------------------------//
    // INJECTION:
    //----------------------------------------------------------------------------------------------------------------//
    body('injection').optional(),

    body('injection.administered_volume')
        .if(body('injection').exists())   // Check if parent exists.
        .trim()
        .isInt()
        .withMessage(currentLang.ris.schema_validator.isInt + ' | "injection.administered_volume".'),

    body('injection.administration_time')
        .if(body('injection').exists())   // Check if parent exists.
        .trim()
        .matches(/^([01][0-9]|2[0-3]):([0-5][0-9])$/)
        .withMessage(currentLang.ris.schema_validator.isRequiredTime + ' | "injection.administration_time" [Format: HH:MM | 24 hs].'),

    body('injection.injection_user')
        .if(body('injection').exists())   // Check if parent exists.
        .trim()
        .isMongoId()
        .withMessage(currentLang.ris.schema_validator.isMongoId + ' | "injection.injection_user" (ObjectId).'),

    // PET-CT:
    body('injection.pet_ct').optional(),

    body('injection.pet_ct.laboratory_user')
        .if(body('injection.pet_ct').exists())   // Check if parent exists.
        .trim()
        .isMongoId()
        .withMessage(currentLang.ris.schema_validator.isMongoId + ' | "injection.pet_ct.laboratory_user" (ObjectId).'),

    body('injection.pet_ct.batch')
        .if(body('injection.pet_ct').exists())   // Check if parent exists.
        .optional()
        .trim()
        .isLength({ min: 3, max: 30 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "injection.pet_ct.batch" (min: 3, max: 30 [chars]).'),

    body('injection.pet_ct.syringe_activity_full')
        .if(body('injection.pet_ct').exists())   // Check if parent exists.
        .trim()
        .isDecimal()
        .withMessage(currentLang.ris.schema_validator.isDecimal + ' | "injection.pet_ct.syringe_activity_full".'),

    body('injection.pet_ct.syringe_activity_empty')
        .if(body('injection.pet_ct').exists())   // Check if parent exists.
        .trim()
        .isDecimal()
        .withMessage(currentLang.ris.schema_validator.isDecimal + ' | "injection.pet_ct.syringe_activity_empty".'),

    body('injection.pet_ct.administred_activity')
        .if(body('injection.pet_ct').exists())   // Check if parent exists.
        .trim()
        .isDecimal()
        .withMessage(currentLang.ris.schema_validator.isDecimal + ' | "injection.pet_ct.administred_activity".'),

    body('injection.pet_ct.syringe_full_time')
        .if(body('injection.pet_ct').exists())   // Check if parent exists.
        .trim()
        .matches(/^([01][0-9]|2[0-3]):([0-5][0-9])$/)
        .withMessage(currentLang.ris.schema_validator.isRequiredTime + ' | "injection.pet_ct.syringe_full_time" [Format: HH:MM | 24 hs].'),

    body('injection.pet_ct.syringe_empty_time')
        .if(body('injection.pet_ct').exists())   // Check if parent exists.
        .trim()
        .matches(/^([01][0-9]|2[0-3]):([0-5][0-9])$/)
        .withMessage(currentLang.ris.schema_validator.isRequiredTime + ' | "injection.pet_ct.syringe_empty_time" [Format: HH:MM | 24 hs].'),
    //----------------------------------------------------------------------------------------------------------------//


    //----------------------------------------------------------------------------------------------------------------//
    // ACQUISITION:
    //----------------------------------------------------------------------------------------------------------------//
    body('acquisition').optional(),

    body('acquisition.time')
        .if(body('acquisition').exists())   // Check if parent exists.
        .trim()
        .matches(/^([01][0-9]|2[0-3]):([0-5][0-9])$/)
        .withMessage(currentLang.ris.schema_validator.isRequiredTime + ' | "acquisition.time" [Format: HH:MM | 24 hs].'),

    body('acquisition.console_technician')
        .if(body('acquisition').exists())   // Check if parent exists.
        .trim()
        .isMongoId()
        .withMessage(currentLang.ris.schema_validator.isMongoId + ' | "acquisition.console_technician" (ObjectId).'),

    body('acquisition.observations')
        .optional()
        .trim()
        .customSanitizer(mainServices.nullIfEmptyHtml)
        .custom(value => {
            if(mainServices.isEmptyHtml(value)){ return true; } //Empty value is valid (it is saved as null)
            const length = mainServices.getVisibleLength(value);
            return length >= 3 && length <= 1000;
        })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "acquisition.observations" (min: 3, max: 1000 [chars]).'),
    //----------------------------------------------------------------------------------------------------------------//

];
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// COMPLETE INSERT - VALIDATION RULES (EXPRESS-VALIDATOR):
// Body of POST /performing/complete-insert (tentative body). Checks that the body brings everything
// the models need as required. Elements arrive by unique data, not by Mongo _id (they are resolved in read phase).
//--------------------------------------------------------------------------------------------------------------------//
//Validator messages:

//Treat empty objects as not sent (e.g. "referring": {}):
const emptyObjectToUndefined = (value) => {
    if(value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0){
        return undefined;
    }
    return value;
};

//ISO 8601 with date, time (seconds and fraction optional) and offset (Z or ±hh:mm):
const dateTimeRegex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/i;

//Date only (YYYY-MM-DD):
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

//DICOM UID: digits separated by dots (max 64 chars):
const dicomUIDRegex = /^[0-9]+(\.[0-9]+)*$/;

//Password already hashed with argon2 (what Sirius uses in hashPass): not accepted, it would be hashed twice:
const hashedPassRegex = /^\$argon2(id|i|d)\$/;

//Patient role:
const PATIENT_ROLE = 9;

//Date + time with offset (the cross checks only compare when their fields have this format):
const isDateTime = (value) => dateTimeRegex.test(String(value));

//Minutes between two ISO dates (NaN if one of them is not valid):
const minutesBetween = (start, end) => (new Date(end) - new Date(start)) / 60000;

//Message for date + time fields:
const dateTimeMessage = (field) => currentLang.ris.schema_validator.isRequired + ' | "' + field + '" (ISO 8601 with time and offset, e.g. 2026-12-10T10:30:00-03:00).';

//--------------------------------------------------------------------------------------------------------------------//
// DOMAIN RULES:
// organization / branch / service of a domain. Imaging: organization and branch required, service optional
// (block 3 deduces it by branch + modality + equipment). Referring and reporting: optional
// (block 1 takes the imaging values for what is not sent).
// Same lengths as their modules: organizations and branches short_name (3-32), services name (3-64).
//--------------------------------------------------------------------------------------------------------------------//
const domainLengths = { organization: { min: 3, max: 32 }, branch: { min: 3, max: 32 }, service: { min: 3, max: 64 } };

//True if the value has the length of its domain field (used to compare only valid values):
const isDomainValue = (field, value) => {
    const { min, max } = domainLengths[field];
    return typeof value === 'string' && value.length >= min && value.length <= max;
};

const domainRules = (prefix, required) => Object.keys(domainLengths).map(field => {
    const { min, max } = domainLengths[field];
    const rule = body(prefix + '.' + field);

    //imaging.service is optional: if it is not sent, block 3 deduces it (branch + modality + equipment):
    const isRequired = required && field !== 'service';

    return (isRequired ? rule : rule.optional({ checkFalsy: true }))
        .trim()
        .isLength({ min, max })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "' + prefix + '.' + field + '" (min: ' + min + ', max: ' + max + ' [chars]).');
});
//--------------------------------------------------------------------------------------------------------------------//

const CompleteInsertValidator = [
    //----------------------------------------------------------------------------------------------------------------//
    // DOMAIN DATA:
    //----------------------------------------------------------------------------------------------------------------//
    body('imaging')
        .isObject()
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "imaging" (Object).'),

    ...domainRules('imaging', true),

    body('referring')
        .customSanitizer(emptyObjectToUndefined)
        .optional()
        .isObject()
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "referring" (Object).'),

    ...domainRules('referring', false),

    body('referring.fk_referring')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ min: 3, max: 25 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "referring.fk_referring" (document | min: 3, max: 25 [chars]).')
        .toUpperCase(),

    body('reporting')
        .customSanitizer(emptyObjectToUndefined)
        .optional()
        .isObject()
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "reporting" (Object).'),

    ...domainRules('reporting', false),

    body('reporting.fk_reporting')
        .optional()
        .isArray()
        .withMessage(currentLang.ris.schema_validator.isArray + ' | "reporting.fk_reporting" (Array of documents).'),

    body('reporting.fk_reporting.*')
        .trim()
        .isLength({ min: 3, max: 25 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "reporting.fk_reporting.*" (document | min: 3, max: 25 [chars]).')
        .toUpperCase(),
    //----------------------------------------------------------------------------------------------------------------//

    //----------------------------------------------------------------------------------------------------------------//
    // SHARED DATA:
    //----------------------------------------------------------------------------------------------------------------//
    body('shared')
        .isObject()
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "shared" (Object).'),

    body('shared.start_datetime')
        .isISO8601({ strict: true })
        .withMessage(dateTimeMessage('shared.start_datetime'))
        .bail()
        .matches(dateTimeRegex)
        .withMessage(dateTimeMessage('shared.start_datetime')),

    body('shared.end_datetime')
        .isISO8601({ strict: true })
        .withMessage(dateTimeMessage('shared.end_datetime'))
        .bail()
        .matches(dateTimeRegex)
        .withMessage(dateTimeMessage('shared.end_datetime'))
        .bail()
        .custom((end, { req }) => {
            const shared = req.body.shared || {};
            if(!isDateTime(shared.start_datetime)){ return true; }      // The start error is already reported.

            if(!(minutesBetween(shared.start_datetime, end) > 0)){
                throw new Error(currentLang.ris.schema_validator.isRequired + ' | "shared.end_datetime" (must be after "shared.start_datetime").');
            }
            return true;
        }),

    body('shared.urgency')
        .default(false)
        .trim()
        .isBoolean()
        .withMessage(currentLang.ris.schema_validator.isBoolean + ' | "shared.urgency" (true or false).')
        .toBoolean(),

    //Without default: not sent = overbooking allowed | true = allowed | false = not allowed (block 7):
    body('shared.overbooking')
        .optional()
        .trim()
        .isBoolean()
        .withMessage(currentLang.ris.schema_validator.isBoolean + ' | "shared.overbooking" (true or false).')
        .toBoolean(),
    //----------------------------------------------------------------------------------------------------------------//

    //----------------------------------------------------------------------------------------------------------------//
    // PATIENT - PERSON (same rules and sanitizers as people, so searches by documents[0] match saved values):
    //----------------------------------------------------------------------------------------------------------------//
    body('patient')
        .isObject()
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "patient" (Object).'),

    body('patient.person')
        .isObject()
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "patient.person" (Object).'),

    body('patient.person.documents')
        .isArray({ min: 1 })
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "patient.person.documents" (Array, min: 1).'),

    body('patient.person.documents.*.doc_country_code')
        .trim()
        .isLength({ min: 3, max: 3 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "patient.person.documents.*.doc_country_code" (min: 3, max: 3 [chars]).')
        .toLowerCase(),

    body('patient.person.documents.*.doc_type')
        .trim()
        .isInt()
        .withMessage(currentLang.ris.schema_validator.isRequiredInt + ' | "patient.person.documents.*.doc_type".')
        .toInt(),

    body('patient.person.documents.*.document')
        .trim()
        .isLength({ min: 3, max: 25 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "patient.person.documents.*.document" (min: 3, max: 25 [chars]).')
        .toUpperCase(),

    body('patient.person.name_01')
        .trim()
        .isLength({ min: 3, max: 30 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "patient.person.name_01" (min: 3, max: 30 [chars]).')
        .toUpperCase(),

    body('patient.person.name_02')
        .optional({ checkFalsy: true })     // "" = not sent (E25).
        .trim()
        .isLength({ min: 3, max: 30 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "patient.person.name_02" (min: 3, max: 30 [chars]).')
        .toUpperCase(),

    body('patient.person.surname_01')
        .trim()
        .isLength({ min: 3, max: 30 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "patient.person.surname_01" (min: 3, max: 30 [chars]).')
        .toUpperCase(),

    body('patient.person.surname_02')
        .optional({ checkFalsy: true })     // "" = not sent (E25).
        .trim()
        .isLength({ min: 3, max: 30 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "patient.person.surname_02" (min: 3, max: 30 [chars]).')
        .toUpperCase(),

    body('patient.person.birth_date')
        .trim()
        .isISO8601({ strict: true })
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "patient.person.birth_date" (YYYY-MM-DD).')
        .bail()
        .matches(dateRegex)
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "patient.person.birth_date" (YYYY-MM-DD).'),

    body('patient.person.gender')
        .trim()
        .isInt()
        .withMessage(currentLang.ris.schema_validator.isRequiredInt + ' | "patient.person.gender".')
        .toInt(),

    body('patient.person.phone_numbers')
        .optional()
        .isArray()
        .withMessage(currentLang.ris.schema_validator.isArray + ' | "patient.person.phone_numbers".'),

    body('patient.person.phone_numbers.*')
        .trim()
        .isLength({ min: 3, max: 20 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "patient.person.phone_numbers.*" (min: 3, max: 20 [chars]).'),
    //----------------------------------------------------------------------------------------------------------------//

    //----------------------------------------------------------------------------------------------------------------//
    // PATIENT - USER:
    //----------------------------------------------------------------------------------------------------------------//
    body('patient.user')
        .customSanitizer(emptyObjectToUndefined)
        .optional()
        .isObject()
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "patient.user" (Object).'),

    //Not sent: block 4 generates it. Sent: plain text (hashed by the pre save of users):
    body('patient.user.password')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ min: 8 })
        .withMessage(currentLang.ris.schema_validator.isPassword)
        .not()
        .matches(hashedPassRegex)
        .withMessage(currentLang.ris.schema_validator.isPassword + ' | "patient.user.password" (plain text, not hashed).'),

    body('patient.user.email')
        .optional({ checkFalsy: true })
        .trim()
        .isEmail()
        .withMessage(currentLang.ris.schema_validator.isEmail + ' | "patient.user.email".')
        .normalizeEmail({ gmail_remove_dots: false })
        .toLowerCase(),

    body('patient.user.permissions')
        .optional()
        .isArray()
        .withMessage(currentLang.ris.schema_validator.isArray + ' | "patient.user.permissions".'),

    //Only the patient role, and the domain (if sent) must be the imaging one. The _id are resolved in block 4:
    body('patient.user.permissions.*')
        .custom((permission, { req }) => {
            if(!permission || Number(permission.role) !== PATIENT_ROLE){
                throw new Error(currentLang.ris.schema_validator.isIn + ' | "patient.user.permissions.*.role" (only ' + PATIENT_ROLE + ': patient).');
            }

            //Only compares what is sent in both (if the imaging field is missing or invalid, that error is already reported):
            const imaging = req.body.imaging || {};
            for(const field of Object.keys(domainLengths)){
                if(permission[field] === undefined || !isDomainValue(field, imaging[field])){ continue; }

                if(String(permission[field]).trim() !== imaging[field]){
                    throw new Error(currentLang.ris.schema_validator.isIn + ' | "patient.user.permissions.*.' + field + '" (must be the same as "imaging.' + field + '").');
                }
            }
            return true;
        }),
    //----------------------------------------------------------------------------------------------------------------//

    //----------------------------------------------------------------------------------------------------------------//
    // APPOINTMENT DATA:
    //----------------------------------------------------------------------------------------------------------------//
    body('appointments')
        .customSanitizer(emptyObjectToUndefined)
        .optional()
        .isObject()
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "appointments" (Object).'),

    //Required by the appointment: if not sent, the patient email is used (already normalized above):
    body('appointments.contact')
        .customSanitizer((contact, { req }) => {
            const user = (req.body.patient && req.body.patient.user) || {};
            return contact || user.email;
        })
        .trim()
        .isLength({ min: 3, max: 100 })
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "appointments.contact" (or "patient.user.email").'),

    body('appointments.study_iuid')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ min: 3, max: 64 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "appointments.study_iuid" (min: 3, max: 64 [chars]).')
        .bail()
        .matches(dicomUIDRegex)
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "appointments.study_iuid" (DICOM UID: digits separated by dots).'),

    body('appointments.report_before')
        .optional({ checkFalsy: true })
        .trim()
        .isISO8601({ strict: true })
        .withMessage(dateTimeMessage('appointments.report_before'))
        .bail()
        .matches(dateTimeRegex)
        .withMessage(dateTimeMessage('appointments.report_before')),

    //Contrast description (e.g. "Yodo"). Not sent = without contrast (block 9):
    body('appointments.contrast')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ min: 2, max: 64 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "appointments.contrast" (min: 2, max: 64 [chars]).'),

    body('appointments.private_health')
        .optional()
        .isObject()
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "appointments.private_health" (Object).'),

    body('appointments.private_health.height')
        .optional()
        .trim()
        .isDecimal()
        .withMessage(currentLang.ris.schema_validator.isDecimal + ' | "appointments.private_health.height".')
        .toFloat(),

    body('appointments.private_health.weight')
        .optional()
        .trim()
        .isDecimal()
        .withMessage(currentLang.ris.schema_validator.isDecimal + ' | "appointments.private_health.weight".')
        .toFloat(),

    body('appointments.outpatient')
        .default(false)
        .trim()
        .isBoolean()
        .withMessage(currentLang.ris.schema_validator.isBoolean + ' | "appointments.outpatient" (true or false).')
        .toBoolean(),
    //----------------------------------------------------------------------------------------------------------------//

    //----------------------------------------------------------------------------------------------------------------//
    // PERFORMING DATA (future use):
    //----------------------------------------------------------------------------------------------------------------//
    body('performing')
        .customSanitizer(emptyObjectToUndefined)
        .optional()
        .isObject()
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "performing" (Object).'),
    //----------------------------------------------------------------------------------------------------------------//

    //----------------------------------------------------------------------------------------------------------------//
    // MODALITY | EQUIPMENT (equipment fields pending definition):
    //----------------------------------------------------------------------------------------------------------------//
    body('modality')
        .isObject()
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "modality" (Object).'),

    body('modality.code_value')
        .trim()
        .isLength({ min: 2, max: 10 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "modality.code_value" (min: 2, max: 10 [chars]).')
        .toUpperCase(),

    //TEMPORARY: at least one of name / aet until it is defined which one identifies the equipment:
    body('equipment')
        .isObject()
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "equipment" (Object).')
        .bail()
        .custom(equipment => {
            if(!equipment.name && !equipment.aet){
                throw new Error(currentLang.ris.schema_validator.isRequired + ' | "equipment.name" or "equipment.aet".');
            }
            return true;
        }),

    body('equipment.name')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ min: 3, max: 64 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "equipment.name" (min: 3, max: 64 [chars]).'),

    //Same length as AET in equipments. Case sensitive (not converted):
    body('equipment.aet')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ min: 3, max: 32 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "equipment.aet" (min: 3, max: 32 [chars]).'),
    //----------------------------------------------------------------------------------------------------------------//

    //----------------------------------------------------------------------------------------------------------------//
    // PROCEDURE:
    //----------------------------------------------------------------------------------------------------------------//
    body('procedure')
        .isObject()
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "procedure" (Object).'),

    //Identification of the procedure (block 5 searches in this order): code (fixed, from the external RIS) > snomed > name.
    //Only the name is required (every procedure has one, but it can be edited)
    body('procedure.code')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ min: 3, max: 40 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "procedure.code" (min: 3, max: 40 [chars]).'),

    body('procedure.snomed')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ min: 3, max: 40 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "procedure.snomed" (min: 3, max: 40 [chars]).'),

    body('procedure.name')
        .trim()
        .isLength({ min: 3, max: 70 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "procedure.name" (min: 3, max: 70 [chars]).'),

    //Optional: if sent, it must match the minutes between start and end. If not, block 6 uses end - start:
    body('procedure.duration')
        .optional()
        .trim()
        .isInt({ min: 1 })
        .withMessage(currentLang.ris.schema_validator.isRequiredInt + ' | "procedure.duration" (minutes, min: 1).')
        .bail()
        .custom((duration, { req }) => {
            //Only compares with valid dates and end after start (otherwise those errors are already reported):
            const shared = req.body.shared || {};
            if(!isDateTime(shared.start_datetime) || !isDateTime(shared.end_datetime)){ return true; }

            const expected = minutesBetween(shared.start_datetime, shared.end_datetime);
            if(expected > 0 && Number(duration) !== expected){
                throw new Error(currentLang.ris.schema_validator.isRequiredInt + ' | "procedure.duration" (' + duration + ') must be the minutes between start and end (' + expected + ').');
            }
            return true;
        })
        .toInt()
    //----------------------------------------------------------------------------------------------------------------//
];
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
//Export Shcema, Model and Validation Rules:
module.exports = { Schema, Model, Validator, CompleteInsertValidator, ForeignKeys, AllowedUnsetValues };
//--------------------------------------------------------------------------------------------------------------------//