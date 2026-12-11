//--------------------------------------------------------------------------------------------------------------------//
// BLOCK 11 - RESPONSE:
// Builds the data of the only 200 response: the _id of each element and if it was created, reused or updated.
// Reads : ctx.resolved (person / user / procedure / slot / appointment / performing) | ctx.created | ctx.updated
//--------------------------------------------------------------------------------------------------------------------//
//Elements of the cascade, in creation order:
const ELEMENTS = ['person', 'user', 'procedure', 'slot', 'appointment', 'performing'];

//--------------------------------------------------------------------------------------------------------------------//
// ELEMENT STATE:
// created: saved in this request | updated: existing and modified (e.g. patient permission) | reused: existing.
//--------------------------------------------------------------------------------------------------------------------//
function elementState(ctx, key){
    if(ctx.created.some(element => element.key === key)){ return 'created'; }
    if(ctx.updated.some(element => element.key === key)){ return 'updated'; }
    return 'reused';
}
//--------------------------------------------------------------------------------------------------------------------//

module.exports = (ctx) => {
    const data = {};

    for(const key of ELEMENTS){
        const doc = ctx.resolved[key];
        if(doc){ data[key] = { _id: doc._id, state: elementState(ctx, key) }; }
    }

    //Study data of the appointment:
    if(data.appointment){
        data.appointment.study_iuid       = ctx.resolved.appointment.study_iuid;
        data.appointment.accession_number = ctx.resolved.appointment.accession_number;
    }

    if(data.performing){
        data.performing.flow_state = ctx.resolved.performing.flow_state;
    }

    return data;
};

