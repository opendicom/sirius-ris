//--------------------------------------------------------------------------------------------------------------------//
// CHECK_IN_BOARDS NOTIFIER:
// Internal event bus to notify changes on check_in_boards (Used by public screens through SSE).
// Important: Events live in the memory of this process (Valid while the backend runs as a single instance).
//--------------------------------------------------------------------------------------------------------------------//
//Import external modules:
const EventEmitter = require('events');

//Create emitter (No listeners limit: one listener per connected screen):
const emitter = new EventEmitter();
emitter.setMaxListeners(0);

//Event name:
const EVENT_NAME = 'check_in_boards_changed';

//--------------------------------------------------------------------------------------------------------------------//
// NOTIFY:
// fk_board = null means "any board" (e.g. delete only receives the _id of the check-in).
//--------------------------------------------------------------------------------------------------------------------//
const notify = (fk_board = null) => {
    emitter.emit(EVENT_NAME, fk_board ? String(fk_board) : null);
};
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// SUBSCRIBE:
// Returns the unsubscribe function (Must be called when the listener is no longer needed).
//--------------------------------------------------------------------------------------------------------------------//
const subscribe = (listener) => {
    emitter.on(EVENT_NAME, listener);
    return () => emitter.off(EVENT_NAME, listener);
};
//--------------------------------------------------------------------------------------------------------------------//

//--------------------------------------------------------------------------------------------------------------------//
// NOTIFY ON SUCCESS (Middleware):
// Notifies after a successful response (2xx) of insert, update or delete.
//--------------------------------------------------------------------------------------------------------------------//
const notifyOnSuccess = (req, res, next) => {
    res.on('finish', () => {
        if(res.statusCode >= 200 && res.statusCode < 300){
            notify(req.body && req.body.fk_board ? req.body.fk_board : null);
        }
    });
    next();
};
//--------------------------------------------------------------------------------------------------------------------//

//Export notifier:
module.exports = { notify, subscribe, notifyOnSuccess };