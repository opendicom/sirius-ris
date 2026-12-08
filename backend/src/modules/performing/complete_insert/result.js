//--------------------------------------------------------------------------------------------------------------------//
// COMPLETE INSERT RESULTS:
// Every block returns one of these results and never uses res (the handler responds only once).
// Data is not returned here: blocks save it in the context (ctx.resolved, ctx.toCreate, ctx.created).
//--------------------------------------------------------------------------------------------------------------------//
//Block finished OK:
const ok = () => ({ success: true });

//Block failed: HTTP status, message and optional extra fields for the response (e.g. validate_errors):
const fail = (status, message, extra = {}) => ({ success: false, status: status, message: message, ...extra });

//--------------------------------------------------------------------------------------------------------------------//
// Export results:
module.exports = { ok, fail };
//--------------------------------------------------------------------------------------------------------------------//