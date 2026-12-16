//--------------------------------------------------------------------------------------------------------------------//
// COMPLETE INSERT BLOCKS:
// Each block is a file in this folder with the signature: async (ctx) => ok() | fail(status, message).
// To add a block, uncomment (or add) its line in the corresponding phase, keeping the order.
//--------------------------------------------------------------------------------------------------------------------//
//Read phase - read only (nothing is written to the database here):
const readBlocks = [
    require('./organization_branch'),       // 1: organization / branch (+ domain check against the session)
    require('./modality_equipment'),        // 2: modality + equipment (equipment <-> branch <-> modality)
    require('./service'),                   // 3: service (or deduce it by branch + modality + equipment) -> needs 2
    require('./patient'),                   // 4: person + user (patient)
    require('./procedure'),                 // 5: procedure
    require('./start_end'),                 // 6: start / end
    require('./slot'),                      // 7: slot, overbooking, urgency and duplicated appointment
    require('./appointment'),               // 9: study IUID + appointment
];

//Write phase - write in order:
const writeBlocks = [
    require('./create_marked'),             // 8: person > user > procedure > slot
    require('./performing'),                // 10: performing
];

//Rollback (block 12): only if write phase fails. Deletes ctx.created and reverts ctx.updated, both in reverse order.
//Returns what could not be undone (empty array = all undone):
const rollback = require('./rollback');     // 12: rollback

//--------------------------------------------------------------------------------------------------------------------//
// Export blocks:
module.exports = { readBlocks, writeBlocks, rollback };
//--------------------------------------------------------------------------------------------------------------------//