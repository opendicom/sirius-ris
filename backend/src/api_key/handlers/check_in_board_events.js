//--------------------------------------------------------------------------------------------------------------------//
// API KEY - CHECK-IN BOARD EVENTS HANDLER (Server-Sent Events):
// Keeps the connection open and sends "changed" each time the board has a new check-in, update or delete.
//--------------------------------------------------------------------------------------------------------------------//
//Import notifier:
const checkInBoardsNotifier = require('../../modules/check_in_boards/notifier');

//Heartbeat interval (Must be lower than nginx proxy_read_timeout: 60s by default):
const HEARTBEAT_INTERVAL = 25000;

module.exports = (req, res) => {
    //Current board (Validated by checkActiveBoard):
    const board_id = String(req.board._id);

    //Set SSE headers (X-Accel-Buffering: prevent nginx buffering):
    res.set({
        'Content-Type'      : 'text/event-stream',
        'Cache-Control'     : 'no-cache',
        'Connection'        : 'keep-alive',
        'X-Accel-Buffering' : 'no'
    });
    res.flushHeaders();

    //Set EventSource reconnection delay (ms):
    res.write('retry: 5000\n\n');

    //Subscribe to check_in_boards changes (null = any board):
    const unsubscribe = checkInBoardsNotifier.subscribe((fk_board) => {
        if(fk_board === null || fk_board === board_id){
            res.write('event: changed\ndata: {}\n\n');
        }
    });

    //Keep the connection alive (SSE comment lines are ignored by EventSource):
    const heartbeat = setInterval(() => {
        res.write(': heartbeat\n\n');
    }, HEARTBEAT_INTERVAL);

    //Screen disconnected: clean up (prevent memory leaks):
    req.on('close', () => {
        clearInterval(heartbeat);
        unsubscribe();
    });
};
//--------------------------------------------------------------------------------------------------------------------//