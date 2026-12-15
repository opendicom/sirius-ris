//--------------------------------------------------------------------------------------------------------------------//
// API KEY - DISPLAY SERVICE:
// Decides which patient data is shown on public screens and how (formats registry).
// Single place that knows the display fields: branches schema, validator and handlers are built from here.
//--------------------------------------------------------------------------------------------------------------------//
//Display fields registry (add a field = add a file + one line here):
const fields = {
    name:     require('./name'),
    document: require('./document')
};

//Branch fields prefix (flat fields: they work with JSON and multipart saves):
const BRANCH_PREFIX = 'api_key_display_';

//Format key that means "do not show" (every field must have it):
const NONE = 'none';

//Field names ('name', 'document', ...):
const fieldNames = () => Object.keys(fields);

//Allowed format keys of a field (validator):
const getFormats = (field) => Object.keys(fields[field].formats);

//Default format key of a field (branches schema default):
const getDefault = (field) => fields[field].default;

//Branch field name of a display field ('name' → 'api_key_display_name'):
const branchKey = (field) => BRANCH_PREFIX + field;

//All branch field names (projections):
const branchKeys = () => fieldNames().map(branchKey);

//Resolve the format key to use (unknown or missing → default; hasOwnProperty prevents keys like 'constructor'):
const resolveKey = (field, key) => Object.prototype.hasOwnProperty.call(fields[field].formats, key) ? key : getDefault(field);

//Get display config from an object with flat branch fields (a branch document or a request body):
const configFromBranch = (branch) => {
    const source = branch || {};
    return Object.fromEntries(fieldNames().map(field => [field, source[branchKey(field)]]));
};

//True if at least one field shows something (a format different from "none"):
const showsSomething = (config = {}) => fieldNames().some(field => resolveKey(field, config[field]) !== NONE);

//Build the public display texts of a person according to the config:
const buildDisplay = (person, config = {}) => {
    const currentPerson = person || {};
    return Object.fromEntries(fieldNames().map(field => [field, fields[field].formats[resolveKey(field, config[field])](currentPerson)]));
};

module.exports = { fieldNames, getFormats, getDefault, branchKey, branchKeys, configFromBranch, showsSomething, buildDisplay };
//--------------------------------------------------------------------------------------------------------------------//