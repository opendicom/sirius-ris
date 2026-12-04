//--------------------------------------------------------------------------------------------------------------------//
// API KEY - CHECK-IN BOARD HANDLER (Public waiting room screen data):
//--------------------------------------------------------------------------------------------------------------------//
//Import external modules:
const mongoose  = require('mongoose');
const moment    = require('moment');

//Import app modules:
const mainServices  = require('../../main.services');                           // Main services
const mainSettings  = mainServices.getFileSettings();                           // File settings (YAML)
const currentLang   = require('../../main.languages')(mainSettings.language);   // Language Module

//Import schemas:
const check_in_boards = require('../../modules/check_in_boards/schemas');

//Import display service (which patient data is shown and how):
const display = require('../display');

module.exports = async (req, res) => {
    //Validate date (Optional, YYYY-MM-DD). Frontend sends its local date (Sirius stores local datetime as Z):
    let { date } = req.query;
    if(date !== undefined && (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date))){
        return res.status(400).send({ success: false, message: currentLang.http.bad_request });
    }
    if(date === undefined){ date = moment().format('YYYY-MM-DD'); }

    try {
        //Find check-in board entries of the day (req.board and req.branch were validated by checkActiveBoard):
        const rows = await check_in_boards.Model.aggregate([
            { $match: {
                fk_board: new mongoose.Types.ObjectId(req.board._id),
                date: { $gte: new Date(date + 'T00:00:00.000Z'), $lte: new Date(date + 'T23:59:59.999Z') }
            }},

            //Patient -> Person (Lookup & Unwind):
            { $lookup: { from: 'users', localField: 'fk_patient', foreignField: '_id', as: 'patient' }},
            { $unwind: { path: '$patient', preserveNullAndEmptyArrays: true } },
            { $lookup: { from: 'people', localField: 'patient.fk_person', foreignField: '_id', as: 'person' }},
            { $unwind: { path: '$person', preserveNullAndEmptyArrays: true } },

            //Last call first (an update moves the patient to the top):
            { $sort: { date: -1 } },

            //Internal projection (raw person data for the display service, NEVER sent as is):
            { $project: {
                _id         : 0,
                date        : 1,
                room_place  : 1,
                person      : {
                    name_01     : '$person.name_01',
                    name_02     : '$person.name_02',
                    surname_01  : '$person.surname_01',
                    surname_02  : '$person.surname_02',
                    documents   : '$person.documents'
                }
            }}
        ]);

        //Display config of the branch ({ name: 'masked', document: 'none' }):
        const config = display.configFromBranch(req.branch);

        //Public response (whitelist: only date, room_place and the built display texts):
        const data = rows.map(row => ({
            date        : row.date,
            room_place  : row.room_place,
            display     : display.buildDisplay(row.person, config)
        }));

        //Send response:
        res.status(200).send({ success: true, board: { name: req.board.name, details: req.board.details }, data: data });

    } catch(err) {
        //Log full error but do NOT send error details on a public route:
        mainServices.sendConsoleMessage('ERROR', '\napi_key [check_in_board]: ' + currentLang.db.query_error, err);
        res.status(500).send({ success: false, message: currentLang.db.query_error });
    }
};
//--------------------------------------------------------------------------------------------------------------------//