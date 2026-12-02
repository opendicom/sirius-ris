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
const boards = require('../modules/boards/schemas');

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
// Validates that the board (:_id) exists and is active. Saves it in req.board for the next handler.
//--------------------------------------------------------------------------------------------------------------------//
const checkActiveBoard = async (req, res, next) => {
    const { _id } = req.params;

    //Validate ObjectId:
    if(!regexObjectId.test(_id)){
        return res.status(400).send({ success: false, message: currentLang.db.invalid_id });
    }

    try {
        //Find active board:
        const board = await boards.Model.findOne({ _id: _id, status: true }, { name: 1, details: 1 }).lean();

        if(!board){
            return res.status(404).send({ success: false, message: currentLang.api_key.board_not_found });
        }

        //Save board in request and continue:
        req.board = board;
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