//--------------------------------------------------------------------------------------------------------------------//
// BRANCHES ROUTES:
// In this file the routes of the module are declared.
//--------------------------------------------------------------------------------------------------------------------//
//Import external modules
const express = require('express');
const multer  = require('multer');

//Import app modules:
const mainServices  = require('../../main.services');                           // Main services
const mainSettings  = mainServices.getFileSettings();                           // File settings (YAML)
const currentLang   = require('../../main.languages')(mainSettings.language);   // Language Module

//Import middlewares:
const mainMiddlewares = require('../../main.middlewares');

//Import Handlers:
const findHandler   = require('./handlers/find');
const saveHandler   = require('./handlers/save');
const apiKeyHandler = require('./handlers/api_key');

//Import Module Services:
const moduleServices = require('../modules.services');

//Import schemas:
const branches = require('./schemas');

//Get keys from current schema:
const allSchemaKeys     = mainServices.getSchemaKeys(branches);            //All.
const allowedSchemaKeys = mainServices.getSchemaKeys(branches, true);      //No parameters that cannot be modified.

//Set storage parameters (file_max_size: 10 MB):
const upload = multer({
  storage: mainServices.setStorage(),
  limits: { fileSize: mainSettings.file_max_size || 10 * 1024 * 1024 }
});

//Create Router.
const router = express.Router();

//Routes:
//FIND:
router.get(
    '/find',
    mainMiddlewares.checkJWT,
    mainMiddlewares.checkDBConnection,
    mainMiddlewares.roleAccessBasedControl,
    (req, res) => {
        //Send to handler:
        findHandler(req, res, branches);
    }
);

//FIND ONE:
router.get(
    '/findOne',
    mainMiddlewares.checkJWT,
    mainMiddlewares.checkDBConnection,
    mainMiddlewares.roleAccessBasedControl,
    (req, res) => {
        //Force limit to one result:
        req.query.skip = 0;                                 //No skip
        req.query.limit = 1;                                //One document
        if(req.query.pager) { delete req.query.pager };     //No pager

        //Send to handler:
        findHandler(req, res, branches);
    }
);

//INSERT:
router.post(
    '/insert',
    mainMiddlewares.checkJWT,
    mainMiddlewares.checkDBConnection,
    upload.any(),
    mainMiddlewares.roleAccessBasedControl,
    branches.Validator,
    (req, res) => {
        //Send to handler:
        saveHandler(req, res, branches, 'insert');
    }
);

//UPDATE:
router.post(
    '/update',
    mainMiddlewares.checkJWT,
    mainMiddlewares.checkDBConnection,
    upload.any(),
    mainMiddlewares.roleAccessBasedControl,
    mainMiddlewares.allowedValidate(allowedSchemaKeys, branches.AllowedUnsetValues),
    branches.Validator,
    (req, res) => { 
        //Send to handler:
        saveHandler(req, res, branches, 'update');
    }
);

//GENERATE API KEY. It is not saved: the form sends it when saving:
router.post(
    '/generateApiKey',
    mainMiddlewares.checkJWT,
    mainMiddlewares.checkDBConnection,
    mainMiddlewares.roleAccessBasedControl,
    (req, res) => {
        //Send to handler:
        apiKeyHandler.generate(req, res);
    }
);

//DELETE:
router.post(
    '/delete',
    mainMiddlewares.checkJWT,
    mainMiddlewares.checkDBConnection,
    mainMiddlewares.roleAccessBasedControl,
    mainMiddlewares.checkDeleteCode,
    (req, res) => {
        //Send to module service:
        moduleServices._delete(req, res, branches);
    }
);
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// Handling specific file upload errors (Multer):
//--------------------------------------------------------------------------------------------------------------------//
router.use(mainMiddlewares.fileUploadControl);
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// Export module routes:
module.exports = router;
//--------------------------------------------------------------------------------------------------------------------//