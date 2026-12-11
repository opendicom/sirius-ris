//--------------------------------------------------------------------------------------------------------------------//
// COMPLETE INSERT BLOCKS:
// Each block is a file in this folder with the signature: async (ctx) => ok() | fail(status, message).
// To add a block, uncomment (or add) its line in the corresponding phase, keeping the order.
//--------------------------------------------------------------------------------------------------------------------//
//Phase 1 - read only (nothing is written to the database here):
const phase1 = [
    require('./organization_branch'),       // 1: organization / branch (+ domain check against the session)
    require('./modality_equipment'),        // 2: modality + equipment (equipment <-> branch <-> modality)
    require('./service'),                   // 3: service (or deduce it by branch + modality + equipment) -> needs 2
    require('./patient'),                   // 4: person + user (patient)
    require('./procedure'),                 // 5: procedure
    require('./start_end'),                 // 6: start / end
    require('./slot'),                      // 7: slot, overbooking, urgency and duplicated appointment
    require('./appointment'),               // 9: study IUID + appointment
];

//Phase 2 - write in order:
const phase2 = [
    require('./create_marked'),             // 8: person > user > procedure > slot
    require('./performing'),                // 10: performing
];

//Rollback (block 12): reverts ctx.updated (applies each revert) and deletes ctx.created, both in reverse order.
//Empty until block 12 is done:
const rollback = async (ctx) => {};

//--------------------------------------------------------------------------------------------------------------------//
// Export blocks:
module.exports = { phase1, phase2, rollback };
//--------------------------------------------------------------------------------------------------------------------//