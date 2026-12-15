//--------------------------------------------------------------------------------------------------------------------//
// API KEY - DISPLAY: DOCUMENT FORMATS
//--------------------------------------------------------------------------------------------------------------------//
const { maskDocument } = require('./helpers');

//Ensure the use of the main document
const mainDocument = (p) => (Array.isArray(p.documents) && p.documents.length > 0) ? p.documents[0].document : null;

module.exports = {
    default: 'masked',
    formats: {
        none:   ()  => null,
        masked: (p) => maskDocument(mainDocument(p)),                                          // *.***.567-8
        full:   (p) => mainDocument(p)                                                         // 12345678
    }
};
//--------------------------------------------------------------------------------------------------------------------//