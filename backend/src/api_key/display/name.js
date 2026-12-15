//--------------------------------------------------------------------------------------------------------------------//
// API KEY - DISPLAY: NAME FORMATS
// Each key of "formats" is an option the branch can choose. "default" is used when nothing is configured
// (it is also the branches schema default). Every field must have a "none" format (= do not show).
//--------------------------------------------------------------------------------------------------------------------//
const { join, initial } = require('./helpers');

module.exports = {
    default: 'none',
    formats: {
        none:               ()  => null,
        first_name_surname: (p) => join(p.name_01, p.surname_01),                              // Juan Pérez
        full_name:          (p) => join(p.name_01, p.name_02, p.surname_01, p.surname_02),     // Juan Carlos Pérez García
        surnames:           (p) => join(p.surname_01, p.surname_02),                           // Pérez García
        masked:             (p) => join(initial(p.name_01), p.surname_01, p.surname_02)        // J. Pérez García
    }
};
//--------------------------------------------------------------------------------------------------------------------//