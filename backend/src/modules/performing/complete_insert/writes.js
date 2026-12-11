//--------------------------------------------------------------------------------------------------------------------//
// COMPLETE INSERT WRITES:
// Shared writes of phase 2.
// Each write is registered in ctx.created / ctx.updated (for the rollback) BEFORE its log, and the saved document
// goes to ctx.resolved[key], so the next blocks read everything from ctx.resolved.
// They return ok() or fail().
//--------------------------------------------------------------------------------------------------------------------//
//Import app modules:
const mainServices      = require('../../../main.services');                            // Main services
const mainSettings      = mainServices.getFileSettings();                               // File settings (YAML)
const currentLang       = require('../../../main.languages')(mainSettings.language);    // Language Module
const moduleServices    = require('../../modules.services');                            // Legacy helpers (insertLog)

//Import complete insert results and helpers:
const { ok, fail } = require('./result');
const helpers = require('./helpers');

//Log events (the same that moduleServices.insert / update use):
const LOG_INSERT = 2;
const LOG_UPDATE = 3;

//--------------------------------------------------------------------------------------------------------------------//
// SAVE LOG:
// Legacy insertLog with the fake res of runLegacy: if the log fails, insertLog "sends" a 500 by itself,
// so with the real res it would respond before the handler. Returns true if the log was saved.
// moduleServices.insertLog is read here (not when the file is loaded), so it can be replaced in the tests.
//--------------------------------------------------------------------------------------------------------------------//
async function saveLog(ctx, event, Model, _id){
    const element = { type: Model.modelName, _id: _id };
    const { result } = await helpers.runLegacy(moduleServices.insertLog, ctx, ctx.req.body, event, element);
    return result === true;
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// SAVE NEW:
// Saves a document marked "to create" in phase 1 (new Model() with its _id already generated).
// It uses save() so the pre save hooks run (e.g. the password hash of users).
//--------------------------------------------------------------------------------------------------------------------//
async function saveNew(ctx, key, doc){
    const Model = doc.constructor;

    try {
        await doc.save();
    } catch(err) {
        mainServices.sendConsoleMessage('ERROR', currentLang.db.insert_error + ' [complete-insert: ' + key + ']', err);
        return fail(500, currentLang.db.insert_error, { element: key, error: err.message });
    }

    //Saved: registered for the rollback before the log (if the log fails, the document must be deleted too):
    ctx.created.push({ key: key, Model: Model, _id: doc._id });
    ctx.resolved[key] = doc;

    if(!await saveLog(ctx, LOG_INSERT, Model, doc._id)){
        return fail(500, currentLang.db.insert_error_log, { element: key });
    }

    return ok();
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// APPLY UPDATE:
// Applies an update marked in phase 1: { Model, _id, update, revert }.
//--------------------------------------------------------------------------------------------------------------------//
async function applyUpdate(ctx, key, change){
    const { Model, _id, update, revert } = change;
    let doc;

    try {
        doc = await Model.findOneAndUpdate({ _id: _id }, update, { new: true }).exec();
    } catch(err) {
        mainServices.sendConsoleMessage('ERROR', currentLang.db.update_error + ' [complete-insert: ' + key + ']', err);
        return fail(500, currentLang.db.update_error, { element: key, error: err.message });
    }

    //Found in phase 1 but not anymore (deleted between both phases): nothing was modified.
    if(!doc){
        return fail(500, currentLang.db.update_error, { element: key, error: currentLang.db.id_no_results });
    }

    //Updated: registered for the rollback before the log:
    ctx.updated.push({ key: key, Model: Model, _id: _id, revert: revert });
    ctx.resolved[key] = doc;

    if(!await saveLog(ctx, LOG_UPDATE, Model, _id)){
        return fail(500, currentLang.db.insert_error_log, { element: key });
    }

    return ok();
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// Export writes:
module.exports = { saveNew, applyUpdate };
//--------------------------------------------------------------------------------------------------------------------//