//--------------------------------------------------------------------------------------------------------------------//
// PERFORMING COMPLETE INSERT HANDLER:
// Creates a performing in cascade from other systems:
// person > user > procedure > slot > appointment > performing.
// Read phase: read only (resolve, validate and prepare what must be created).
// Write phase: write in order. If something fails, rollback of what was created in this request.
//--------------------------------------------------------------------------------------------------------------------//
//Import external modules:
const { validationResult } = require('express-validator');

//Import app modules:
const mainServices  = require('../../../main.services');                            // Main services
const mainSettings  = mainServices.getFileSettings();                               // File settings (YAML)
const currentLang   = require('../../../main.languages')(mainSettings.language);    // Language Module

//Import complete insert blocks and results:
const blocks        = require('../complete_insert/blocks');
const { fail }      = require('../complete_insert/result');
const buildResponse = require('../complete_insert/response');

module.exports = async (req, res) => {
    //Check validation result (express-validator).
    //It is checked here because this endpoint does not use moduleServices.insert():
    const errors = validationResult(req);

    if(!errors.isEmpty()){
        return res.status(422).send({
            success: false,
            message: currentLang.db.validate_error,
            validate_errors: errors.array().map(element => element.msg)
        });
    }

    //Create request context (shared by all blocks):
    const ctx = {
        req         : req,          // For blocks that need the session (req.decoded.session): domain, checkSlot, checkUrgency.
        input       : req.body,     // Validated and sanitized body.
        resolved    : {},           // Read phase: existing elements (key -> document).
        toCreate    : {},           // Read phase: documents to create in write phase (key -> new Model()).
        toUpdate    : {},           // Read phase: existing documents to update in write phase (key -> { Model, _id, update, revert }).
        created     : [],           // Write phase: created elements in creation order ({ key, Model, _id }) for rollback.
        updated     : []            // Write phase: applied updates ({ key, Model, _id, revert }) for rollback.
    };

    //READ PHASE:
    for(const block of blocks.readBlocks){
        const result = await runBlock(block, ctx);
        if(!result.success){ return sendFail(res, result); }
    }

    //WRITE PHASE:
    for(const block of blocks.writeBlocks){
        const result = await runBlock(block, ctx);

        if(!result.success){
            //Undo what was written in this request (block 12, reverse order).
            //If something could not be undone, it goes in the response (rollback_pending) with the original error:
            const pending = await runRollback(ctx);
            return sendFail(res, pending.length > 0 ? { ...result, rollback_pending: pending } : result);
        }
    }

    //RESPONSE (block 11): _id of each element + created / updated / reused:
    return res.status(200).send({ success: true, message: currentLang.db.insert_success, data: buildResponse(ctx) });
}

//--------------------------------------------------------------------------------------------------------------------//
// RUN BLOCK:
// Unexpected errors (exceptions) become a fail result, so the handler always responds only once.
//--------------------------------------------------------------------------------------------------------------------//
async function runBlock(block, ctx){
    try {
        return await block(ctx);
    } catch(err) {
        mainServices.sendConsoleMessage('ERROR', currentLang.db.query_error, err);
        return fail(500, currentLang.db.query_error, { error: err.message });
    }
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// RUN ROLLBACK:
// Returns what could not be undone (empty array = all undone) and reports it in the console.
// The rollback never throws, but if it did, everything written in this request is reported as pending.
//--------------------------------------------------------------------------------------------------------------------//
async function runRollback(ctx){
    let pending;

    try {
        pending = await blocks.rollback(ctx);
    } catch(err) {
        pending = [
            ...ctx.created.map(entry => ({ element: entry.key, _id: entry._id, action: 'delete', error: err.message })),
            ...ctx.updated.map(entry => ({ element: entry.key, _id: entry._id, action: 'revert', error: err.message }))
        ];
    }

    if(pending.length > 0){
        mainServices.sendConsoleMessage('ERROR', 'complete-insert rollback pending: ' + JSON.stringify(pending));
    }

    return pending;
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// SEND FAIL:
// Sends the fail result of a block with the backend format: { success: false, message, ...extra }.
//--------------------------------------------------------------------------------------------------------------------//
function sendFail(res, result){
    const { success, status, ...response } = result;
    return res.status(status).send({ success: false, ...response });
}
//--------------------------------------------------------------------------------------------------------------------//