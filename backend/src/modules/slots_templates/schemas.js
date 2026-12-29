//--------------------------------------------------------------------------------------------------------------------//
// SLOTS TEMPLATES SCHEMA:
// A template is a typical day of one equipment, without date. It's a list of slots, each one with its suggested procedure.
//--------------------------------------------------------------------------------------------------------------------//
//Import modules:
const mongoose      = require('mongoose');
const { body }      = require('express-validator');

//Import app modules:
const mainServices  = require('../../main.services');                           // Main services
const mainSettings  = mainServices.getFileSettings();                           // File settings (YAML)
const currentLang   = require('../../main.languages')(mainSettings.language);   // Language Module

//Define Domain Sub-Schema:
const subSchemaDomain = new mongoose.Schema({
    organization:   { type: mongoose.ObjectId, required: true },
    branch:         { type: mongoose.ObjectId, required: true },
    service:        { type: mongoose.ObjectId, required: true },
},
{ _id : false });

//Define Slots Sub-Schema (start and end are times without date, HH:MM):
const subSchemaSlots = new mongoose.Schema({
    start:          { type: String, required: true },
    end:            { type: String, required: true },
    fk_procedure:   { type: mongoose.ObjectId, required: true },
},
{ _id : false });

//Define Schema:
const Schema = new mongoose.Schema({
    domain:         { type: subSchemaDomain, required: true },
    fk_equipment:   { type: mongoose.ObjectId, required: true },
    name:           { type: String, required: true },
    slots:          { type: [subSchemaSlots], required: true },
},
{ timestamps: true },
{ versionKey: false });

//Define model:
const Model = mongoose.model('slots_templates', Schema, 'slots_templates');  //Specify collection name to prevent Mongoose pluralize.

//Add fk names:
const ForeignKeys = {
    Singular    : 'fk_slots_template',
    Plural      : 'fk_slots_templates'
};

//Register allowed unset values:
const AllowedUnsetValues = [];
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// VALIDATION RULES (EXPRESS-VALIDATOR):
//--------------------------------------------------------------------------------------------------------------------//
//Create time regex (HH:MM 24-hour with leading 0):
const timeRegex = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

const Validator = [
    body('domain.organization')
        .trim()
        .isMongoId()
        .withMessage(currentLang.ris.schema_validator.isMongoId + ' | "domain.organization" (ObjectId).'),

    body('domain.branch')
        .trim()
        .isMongoId()
        .withMessage(currentLang.ris.schema_validator.isMongoId + ' | "domain.branch" (ObjectId).'),

    body('domain.service')
        .trim()
        .isMongoId()
        .withMessage(currentLang.ris.schema_validator.isMongoId + ' | "domain.service" (ObjectId).'),

    body('fk_equipment')
        .trim()
        .isMongoId()
        .withMessage(currentLang.ris.schema_validator.isMongoId + ' | "fk_equipment" (ObjectId).'),

    body('name')
        .trim()
        .isLength({ min: 3, max: 64 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "name" (min: 3, max: 64 [chars]).'),

    body('slots')
        .isArray({ min: 1 })
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "slots" (Array, min: 1).'),

    //The message is a function to indicate which slot is wrong (path example: slots[2].start):
    body('slots.*.start')
        .trim()
        .matches(timeRegex)
        .withMessage((value, { path }) => currentLang.ris.schema_validator.isRequiredTime + ' | "' + path + '" [Format: HH:MM | 24 hs].'),

    body('slots.*.end')
        .trim()
        .matches(timeRegex)
        .withMessage((value, { path }) => currentLang.ris.schema_validator.isRequiredTime + ' | "' + path + '" [Format: HH:MM | 24 hs].')
        .bail()
        .custom((end, { req, path }) => {
            //Get start of the same slot (HH:MM strings with leading 0 can be compared directly):
            const start = req.body.slots[path.match(/\d+/)[0]].start;
            return !timeRegex.test(start) || start < end;   //A wrong start is already reported by its own rule.
        })
        .withMessage((value, { path }) => currentLang.ris.validate.start_time_lte_end_time + ' | "' + path + '".'),

    body('slots.*.fk_procedure')
        .trim()
        .isMongoId()
        .withMessage((value, { path }) => currentLang.ris.schema_validator.isMongoId + ' | "' + path + '" (ObjectId).')
];
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
//Export Shcema, Model and Validation Rules:
module.exports = { Schema, Model, Validator, ForeignKeys, AllowedUnsetValues };
//--------------------------------------------------------------------------------------------------------------------//