//--------------------------------------------------------------------------------------------------------------------//
// API KEY ROUTES:
// Public routes protected by API key (NOT by JWT).
//--------------------------------------------------------------------------------------------------------------------//
//Import external modules:
const express = require('express');

//Import middlewares:
const mainMiddlewares   = require('../main.middlewares');
const apiKeyMiddlewares = require('./middlewares');

//Import handlers:
const checkInBoardHandler = require('./handlers/check_in_board');
const checkInBoardEventsHandler = require('./handlers/check_in_board_events');

//Create Router:
const router = express.Router();

//CHECK-IN BOARD (Waiting room screen data):
router.get(
    '/check_in_boards/:api_key/:_id',
    mainMiddlewares.checkDBConnection,
    apiKeyMiddlewares.checkActiveBoard,     
    apiKeyMiddlewares.checkApiKey,
    checkInBoardHandler
);

//CHECK-IN BOARD EVENTS (Server-Sent Events: real-time updates for the screen):
router.get(
    '/check_in_boards/:api_key/:_id/events',
    mainMiddlewares.checkDBConnection,
    apiKeyMiddlewares.checkActiveBoard,     
    apiKeyMiddlewares.checkApiKey,
    checkInBoardEventsHandler
);

//--------------------------------------------------------------------------------------------------------------------//
// Export module routes:
module.exports = router;
//--------------------------------------------------------------------------------------------------------------------//