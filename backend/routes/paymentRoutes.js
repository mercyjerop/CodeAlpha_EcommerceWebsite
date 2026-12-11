
const express = require("express");
const router = express.Router();

const {
    initiatePayment,
    mpesaCallback
} = require("../controllers/paymentController");

// Request an M-Pesa STK Push
router.post("/stkpush", initiatePayment);

// Safaricom sends payment results here
router.post("/callback", mpesaCallback);

module.exports = router;
