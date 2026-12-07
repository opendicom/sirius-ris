//--------------------------------------------------------------------------------------------------------------------//
// BRANCHES SCHEMAS:
//--------------------------------------------------------------------------------------------------------------------//
//Import modules:
const mongoose      = require('mongoose');
const { body }      = require('express-validator');

//Import app modules:
const mainServices  = require('../../main.services');                           // Main services
const mainSettings  = mainServices.getFileSettings();                           // File settings (YAML)
const currentLang   = require('../../main.languages')(mainSettings.language);   // Language Module
const display       = require('../../api_key/display');                         // API key display service (formats registry)

//Define Schema:
const Schema = new mongoose.Schema({
    fk_organization:            { type: mongoose.ObjectId, required: true },
    name:                       { type: String, required: true },
    short_name:                 { type: String, required: true },
    OID:                        { type: String },
    country_code:               { type: String, required: true },
    structure_id:               { type: String },
    suffix:                     { type: String },
    status:                     { type: Boolean, required: true, default: false },
    base64_logo:                { type: String }, //This parameter is created in backend server (not validate).
    appointment_footer:         { type: String },

    //API Key (Public check-in board):
    api_key_enabled:        { type: Boolean, default: false },
    api_key:                { type: String },
    //Display fields: stored only while the api key is enable:
    api_key_display_name:       { type: String },   // Name format key 
    api_key_display_document:   { type: String }    // Document format key 
},
{ timestamps: true },
{ versionKey: false });

//Define model:
const Model = mongoose.model('branches', Schema, 'branches');  //Specify collection name to prevent Mongoose pluralize.

//Add fk names (Sirius RIS logic):
const ForeignKeys = {
    Singular    : 'fk_branch',
    Plural      : 'fk_branches',
    Domain      : 'domain.branch',
    Imaging     : 'imaging.branch',
    Referring   : 'referring.branch',
    Reporting   : 'reporting.branch'
};

//Register allowed unset values:
const AllowedUnsetValues = ['OID', 'structure_id', 'suffix', 'base64_logo', 'appointment_footer'];
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// VALIDATION RULES (EXPRESS-VALIDATOR):
//--------------------------------------------------------------------------------------------------------------------//
const Validator = [
    body('fk_organization')
        .trim()
        .isMongoId()
        .withMessage(currentLang.ris.schema_validator.isMongoId + ' | "fk_organization" (ObjectId).'),

    body('name')
        .trim()
        .isLength({ min: 3, max: 64 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "name" (min: 3, max: 64 [chars]).'),

    body('short_name')
        .trim()
        .isLength({ min: 3, max: 32 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "short_name" (min: 3, max: 32 [chars]).'),

    body('OID')
        .optional()
        .trim()
        .isLength({ min: 1, max: 64 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "OID" (min: 1, max: 64 [chars]).'),

    body('country_code')
        .trim()
        .isLength({ min: 3, max: 3 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "country_code" (min: 3, max: 3 [chars]).')
        .toLowerCase(),

    body('structure_id')
        .optional()
        .trim()
        .isLength({ min: 1, max: 64 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "structure_id" (min: 1, max: 64 [chars]).'),

    body('suffix')
        .optional()
        .trim()
        .isLength({ min: 1, max: 64 })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "suffix" (min: 1, max: 64 [chars]).'),

    body('status')
        .trim()
        .isBoolean()
        .withMessage(currentLang.ris.schema_validator.isBoolean + ' | "status" (true or false).')
        .toBoolean(),

    body('base64_logo')
        .optional(),

    body('appointment_footer')
        .optional()
        .trim()
        .customSanitizer(mainServices.nullIfEmptyHtml)
        .custom(value => {
            if(mainServices.isEmptyHtml(value)){ return true; } //Empty value is valid (it is saved as null)
            const length = mainServices.getVisibleLength(value);
            return length >= 3 && length <= 3000;
        })
        .withMessage(currentLang.ris.schema_validator.isLength + ' | "appointment_footer" (min: 3, max: 3000 [chars]).'),

    body('api_key_enabled')
        .optional()
        .trim()
        .isBoolean()
        .withMessage(currentLang.ris.schema_validator.isBoolean + ' | "api_key_enabled" (true or false).')
        .toBoolean(),

    body('api_key')
        .optional()
        .trim()
        .matches(/^[0-9a-f]{64}$/)
        .withMessage(currentLang.ris.schema_validator.isString + ' | "api_key" (64 hexadecimal characters).'),

    body('api_key_display_name')
        .optional()
        .trim()
        .isIn(display.getFormats('name'))
        .withMessage(currentLang.ris.schema_validator.isIn + ' | "api_key_display_name" (' + display.getFormats('name').join(', ') + ').'),

    body('api_key_display_document')
        .optional()
        .trim()
        .isIn(display.getFormats('document'))
        .withMessage(currentLang.ris.schema_validator.isIn + ' | "api_key_display_document" (' + display.getFormats('document').join(', ') + ').')
        .custom((value, { req }) => !(value === 'none' && req.body.api_key_display_name === 'none'))
        .withMessage(currentLang.api_key.display_empty),
];
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
//Export Shcema, Model and Validation Rules:
module.exports = { Schema, Model, Validator, ForeignKeys, AllowedUnsetValues };
//--------------------------------------------------------------------------------------------------------------------//