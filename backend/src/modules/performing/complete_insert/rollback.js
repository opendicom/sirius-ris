//--------------------------------------------------------------------------------------------------------------------//
// BLOCK 12 - ROLLBACK (write phase, only when a creation block fails):
// Undoes what write phase wrote in this request, in reverse order: first it deletes ctx.created (the last created first)
// and then it reverts ctx.updated (the last updated first). Today this is exactly the reverse of the write order:
// an updated user means the person already existed, so everything in ctx.created was saved after it.
// It stops at the first error: what comes next is what that element references (e.g. the person of a user that could
// not be deleted), so deleting it would leave a reference to nothing. Everything not undone is returned as pending.
// It never throws and it does not use res.
// Returns what could not be undone: [{ element, _id, action: 'delete' | 'revert', error | skipped }] (empty = all undone).
// Reads : ctx.created | ctx.updated | ctx.req (for the logs)
//--------------------------------------------------------------------------------------------------------------------//
//Import complete insert writes:
const writes = require('./writes');

module.exports = async (ctx) => {
    const steps = [
        ...[...ctx.created].reverse().map(entry => ({ entry: entry, action: 'delete', undo: writes.removeCreated })),
        ...[...ctx.updated].reverse().map(entry => ({ entry: entry, action: 'revert', undo: writes.revertUpdate }))
    ];

    for(let i = 0; i < steps.length; i++){
        const { entry, action, undo } = steps[i];
        let result;

        try {
            result = await undo(ctx, entry);
        } catch(err) {
            result = { success: false, error: err.message };
        }

        //Error: this step and the following ones are not undone (pending):
        if(!result.success){
            const failed = { element: entry.key, _id: entry._id, action: action, error: result.error || result.message };
            const skipped = steps.slice(i + 1).map(step => ({ element: step.entry.key, _id: step.entry._id, action: step.action, skipped: true }));
            return [failed, ...skipped];
        }
    }

    return [];
};
//--------------------------------------------------------------------------------------------------------------------//