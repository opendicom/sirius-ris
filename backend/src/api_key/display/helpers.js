//--------------------------------------------------------------------------------------------------------------------//
// API KEY - DISPLAY HELPERS:
// Pure text functions used by the display formats.
//--------------------------------------------------------------------------------------------------------------------//
//Join non-empty parts with a space (null if there is nothing to show):
const join = (...parts) => {
    const text = parts.filter(p => p !== undefined && p !== null && String(p).trim() !== '').map(p => String(p).trim()).join(' ');
    return text !== '' ? text : null;
};

//First letter + dot ('Pérez' → 'P.'):
const initial = (str) => (str && String(str).trim() !== '') ? String(str).trim().charAt(0).toUpperCase() + '.' : null;

//Mask a document keeping the last 3 digits and the check digit ('12345678' → '*.***.567-8'):
const maskDocument = (doc) => {
    if(doc === undefined || doc === null) return null;
    const clean = String(doc).replace(/[^0-9A-Za-z]/g, '');   // Remove dots, dashes and spaces
    if(clean.length === 0) return null;
    if(clean.length < 5) return '*'.repeat(clean.length);     // Too short to show anything
    const visible = clean.slice(-4);
    return '*.***.' + visible.slice(0, 3) + '-' + visible.slice(3);
};

module.exports = { join, initial, maskDocument };
//--------------------------------------------------------------------------------------------------------------------//