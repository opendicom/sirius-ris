//--------------------------------------------------------------------------------------------------------------------//
// COMPLETE INSERT WRITES:
// Shared writes of write phase and their undo (rollback, block 12).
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

//Log events (the same that moduleServices.insert / update / _delete use):
const LOG_INSERT = 2;
const LOG_UPDATE = 3;
const LOG_DELETE = 4;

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
// SAVE UNDO LOG (rollback):
// The undo is already done when its log is saved: if the log fails (or throws), it is only reported in the console.
//--------------------------------------------------------------------------------------------------------------------//
async function saveUndoLog(ctx, event, Model, _id, key){
    let saved = false;

    try {
        saved = await saveLog(ctx, event, Model, _id);
    } catch(err) {
        saved = false;
    }

    if(!saved){
        mainServices.sendConsoleMessage('ERROR', currentLang.db.insert_error_log + ' [complete-insert rollback: ' + key + ' ' + _id + ']');
    }
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// SAVE NEW:
// Saves a document marked "to create" in read phase (new Model() with its _id already generated).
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
// Applies an update marked in read phase: { Model, _id, update, revert }.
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

    //Found in read phase but not anymore (deleted between both phases): nothing was modified.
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
// REMOVE CREATED (rollback):
// Deletes a document saved in this request: { key, Model, _id } of ctx.created.
// Direct findOneAndDelete (not the legacy _delete): it responds by itself and checks references, and the rollback
// deletes in reverse order, so the documents of this request that referenced it are already deleted.
// If it is not there anymore, there is nothing to undo (ok, without log).
//--------------------------------------------------------------------------------------------------------------------//
async function removeCreated(ctx, entry){
    const { key, Model, _id } = entry;
    let doc;

    try {
        doc = await Model.findOneAndDelete({ _id: _id }).exec();
    } catch(err) {
        mainServices.sendConsoleMessage('ERROR', currentLang.db.delete_error + ' [complete-insert rollback: ' + key + ' ' + _id + ']', err);
        return fail(500, currentLang.db.delete_error, { element: key, error: err.message });
    }

    if(doc){ await saveUndoLog(ctx, LOG_DELETE, Model, _id, key); }

    return ok();
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// REVERT UPDATE (rollback):
// Applies the revert of an update of this request: { key, Model, _id, revert } of ctx.updated.
// If the document is not there anymore, there is nothing to undo (ok, without log).
//--------------------------------------------------------------------------------------------------------------------//
async function revertUpdate(ctx, entry){
    const { key, Model, _id, revert } = entry;
    let doc;

    try {
        doc = await Model.findOneAndUpdate({ _id: _id }, revert, { new: true }).exec();
    } catch(err) {
        mainServices.sendConsoleMessage('ERROR', currentLang.db.update_error + ' [complete-insert rollback: ' + key + ' ' + _id + ']', err);
        return fail(500, currentLang.db.update_error, { element: key, error: err.message });
    }

    if(doc){ await saveUndoLog(ctx, LOG_UPDATE, Model, _id, key); }

    return ok();
}
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// Export writes:
module.exports = { saveNew, applyUpdate, removeCreated, revertUpdate };
//--------------------------------------------------------------------------------------------------------------------//