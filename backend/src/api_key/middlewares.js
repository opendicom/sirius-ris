//--------------------------------------------------------------------------------------------------------------------//
// API KEY MIDDLEWARES:
//--------------------------------------------------------------------------------------------------------------------//
//Import external modules:
const crypto = require('crypto');

//Import app modules:
const mainServices  = require('../main.services');                          // Main services
const mainSettings  = mainServices.getFileSettings();                       // File settings (YAML)
const currentLang   = require('../main.languages')(mainSettings.language);  // Language Module

//Import schemas:
const boards   = require('../modules/boards/schemas');
const branches = require('../modules/branches/schemas');

//Set ObjectId regex (24 hex chars):
const regexObjectId = /^[0-9a-fA-F]{24}$/;

//--------------------------------------------------------------------------------------------------------------------//
// CHECK API KEY:
// Validates the API key received in the URL (:api_key) against the key defined in main.settings.yaml.
// Important: reqReceived is NOT used here because the URL contains the API key (prevent logging it).
//--------------------------------------------------------------------------------------------------------------------//
const checkApiKey = (req, res, next) => {
    const configuredKey = mainSettings.api_key ? String(mainSettings.api_key) : '';
    const receivedKey   = req.params.api_key ? String(req.params.api_key) : '';
    const clientIP      = mainServices.getIPClient(req);

    //Public routes disabled (API key not configured):
    if(configuredKey === ''){
        mainServices.sendConsoleMessage('WARN', '\napi_key: ' + currentLang.api_key.disabled + '\nfrom: ' + clientIP);
        return res.status(404).send({ success: false, message: currentLang.api_key.disabled });
    }

    //Compare keys in constant time (prevent timing attacks):
    const configuredBuffer = Buffer.from(configuredKey);
    const receivedBuffer   = Buffer.from(receivedKey);

    if(configuredBuffer.length !== receivedBuffer.length || !crypto.timingSafeEqual(configuredBuffer, receivedBuffer)){
        mainServices.sendConsoleMessage('INFO', '\napi_key: ' + currentLang.api_key.invalid + '\nfrom: ' + clientIP);
        return res.status(401).send({ success: false, message: currentLang.api_key.invalid });
    }

    //Valid API key, continue:
    next();
};
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// CHECK ACTIVE BOARD:
// Validates that the board (:_id) exists and is active, and that its branch is active.
// Saves both in req.board and req.branch (API key and display config) for the next middlewares/handlers.
//--------------------------------------------------------------------------------------------------------------------//
const checkActiveBoard = async (req, res, next) => {
    const { _id } = req.params;

    //Validate ObjectId:
    if(!regexObjectId.test(_id)){
        return res.status(400).send({ success: false, message: currentLang.db.invalid_id });
    }

    try {
        //Find active board:
        const board = await boards.Model.findOne({ _id: _id, status: true }, { name: 1, details: 1, fk_branch: 1 }).lean();

        if(!board){
            return res.status(404).send({ success: false, message: currentLang.api_key.board_not_found });
        }

        //Find active branch of the board (only API key and display config):
        const branch = await branches.Model.findOne(
            { _id: board.fk_branch, status: true },
            { api_key_enabled: 1, api_key: 1, api_key_display_name: 1, api_key_display_document: 1 }
        ).lean();

        if(!branch){
            return res.status(404).send({ success: false, message: currentLang.api_key.board_not_found });
        }

        //Save board and branch in request and continue:
        req.board  = board;
        req.branch = branch;
        next();

    } catch(err) {
        //Log full error but do NOT send error details on a public route:
        mainServices.sendConsoleMessage('ERROR', '\napi_key [checkActiveBoard]: ' + currentLang.db.query_error, err);
        return res.status(500).send({ success: false, message: currentLang.db.query_error });
    }
};
//--------------------------------------------------------------------------------------------------------------------//

//Export middlewares:
module.exports = { checkApiKey, checkActiveBoard };