//--------------------------------------------------------------------------------------------------------------------//
// SLOTS TEMPLATES SCHEMA:
// A template is a typical day of one service, without date. Each equipment has its own list of slots, each slot with
// its suggested procedure.
//--------------------------------------------------------------------------------------------------------------------//
//Import modules:
const mongoose      = require('mongoose');
const { body }      = require('express-validator');

//Import app modules:
const mainServices  = require('../../main.services');                           // Main services
const mainSettings  = mainServices.getFileSettings();                           // File settings (YAML)
const currentLang   = require('../../main.languages')(mainSettings.language);   // Language Module

//Define Slots Sub-Schema (start and end are times without date, HH:MM):
const subSchemaSlots = new mongoose.Schema({
    start:          { type: String, required: true },
    end:            { type: String, required: true },
    fk_procedure:   { type: mongoose.ObjectId, required: true },
},
{ _id : false });

//Define Equipments Sub-Schema (an equipment without slots is allowed):
const subSchemaEquipments = new mongoose.Schema({
    fk_equipment:   { type: mongoose.ObjectId, required: true },
    slots:          { type: [subSchemaSlots], required: true },
},
{ _id : false });

//Define Schema:
const Schema = new mongoose.Schema({
    fk_service:     { type: mongoose.ObjectId, required: true },
    name:           { type: String, required: true },
    status:         { type: Boolean, required: true, default: false },
    equipments:     { type: [subSchemaEquipments], required: true },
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
    body('fk_service')
        .trim()
        .isMongoId()
        .withMessage(currentLang.ris.schema_validator.isMongoId + ' | "fk_service" (ObjectId).'),

    body('name')
        .trim()
        .isLength({ min: 3, max: 64 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "name" (min: 3, max: 64 [chars]).'),

    body('status')
        .trim()
        .isBoolean()
        .withMessage(currentLang.ris.schema_validator.isBoolean + ' | "status" (true or false).')
        .toBoolean(),

    body('equipments')
        .isArray({ min: 1 })
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "equipments" (Array, min: 1).')
        .bail()
        .custom(equipments => equipments.some(current => !Array.isArray(current?.slots) || current.slots.length > 0))   //A wrong list is already reported by its own rule.
        .withMessage(currentLang.ris.schema_validator.isRequired + ' | "equipments.*.slots" (min: 1 slot).'),

    //The message is a function to indicate which element is wrong (path example: equipments[0].slots[2].start):
    body('equipments.*.fk_equipment')
        .trim()
        .isMongoId()
        .withMessage((value, { path }) => currentLang.ris.schema_validator.isMongoId + ' | "' + path + '" (ObjectId).'),

    body('equipments.*.slots')
        .isArray()
        .withMessage((value, { path }) => currentLang.ris.schema_validator.isRequired + ' | "' + path + '" (Array).'),

    body('equipments.*.slots.*.start')
        .trim()
        .matches(timeRegex)
        .withMessage((value, { path }) => currentLang.ris.schema_validator.isRequiredTime + ' | "' + path + '" [Format: HH:MM | 24 hs].'),

    body('equipments.*.slots.*.end')
        .trim()
        .matches(timeRegex)
        .withMessage((value, { path }) => currentLang.ris.schema_validator.isRequiredTime + ' | "' + path + '" [Format: HH:MM | 24 hs].')
        .bail()
        .custom((end, { req, path }) => {
            //Get start of the same slot (HH:MM strings with leading 0 can be compared directly):
            const [ equipmentIndex, slotIndex ] = path.match(/\d+/g);
            const start = req.body.equipments[equipmentIndex].slots[slotIndex].start;
            return !timeRegex.test(start) || start < end;   //A wrong start is already reported by its own rule.
        })
        .withMessage((value, { path }) => currentLang.ris.validate.start_time_lte_end_time + ' | "' + path + '".'),

    body('equipments.*.slots.*.fk_procedure')
        .trim()
        .isMongoId()
        .withMessage((value, { path }) => currentLang.ris.schema_validator.isMongoId + ' | "' + path + '" (ObjectId).')
];
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// VALIDATION RULES - APPLY (EXPRESS-VALIDATOR):
// One day: only range_start. Repeat: day (Sunday to Saturday) and one end, range_end or occurrences.
//--------------------------------------------------------------------------------------------------------------------//
//Create date regex (YYYY-MM-DD, isISO8601 also allows other formats and checks that the date exists):
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const ApplyValidator = [
    body('_id')
        .trim()
        .isMongoId()
        .withMessage(currentLang.ris.schema_validator.isMongoId + ' | "_id" (ObjectId).'),

    body('range_start')
        .trim()
        .isISO8601({ strict: true })
        .withMessage(currentLang.ris.schema_validator.isRequiredDate + ' | "range_start" [Format: YYYY-MM-DD].')
        .bail()
        .matches(dateRegex)
        .withMessage(currentLang.ris.schema_validator.isRequiredDate + ' | "range_start" [Format: YYYY-MM-DD].'),

    body('range_end')
        .optional()
        .trim()
        .isISO8601({ strict: true })
        .withMessage(currentLang.ris.schema_validator.isRequiredDate + ' | "range_end" [Format: YYYY-MM-DD].')
        .bail()
        .matches(dateRegex)
        .withMessage(currentLang.ris.schema_validator.isRequiredDate + ' | "range_end" [Format: YYYY-MM-DD].')
        .bail()
        .custom((range_end, { req }) => !dateRegex.test(req.body.range_start) || req.body.range_start <= range_end)    //A wrong start is already reported by its own rule.
        .withMessage(currentLang.ris.validate.start_date_lte_end_date + ' | "range_end".'),

    body('occurrences')
        .optional()
        .trim()
        .isInt({ min: 1 })
        .withMessage(currentLang.ris.schema_validator.isRequiredInt + ' | "occurrences" (min: 1).')
        .toInt(),

    body('day')
        .optional()
        .isArray({ min: 7, max: 7 })
        .withMessage(currentLang.ris.schema_validator.isArray + ' | "day" (7 values, Sunday to Saturday).'),

    body('day.*')
        .trim()
        .isBoolean()
        .withMessage((value, { path }) => currentLang.ris.validate.weekday_boolean + ' | "' + path + '".')
        .toBoolean(),

    body('day')
        .optional()
        .custom(day => !Array.isArray(day) || day.includes(true))
        .withMessage(currentLang.ris.validate.weekday_required + ' | "day".'),

    //Without day there is no end, and with day there is only one:
    body()
        .custom(({ day, range_end, occurrences }) => {
            const ends = [ range_end, occurrences ].filter(current => current !== undefined).length;
            return ends === (day === undefined ? 0 : 1);
        })
        .withMessage(currentLang.ris.validate.wrong_repeat + ' | "day", "range_end", "occurrences".')
];
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
//Export Shcema, Model and Validation Rules:
module.exports = { Schema, Model, Validator, ApplyValidator, ForeignKeys, AllowedUnsetValues };
//--------------------------------------------------------------------------------------------------------------------//