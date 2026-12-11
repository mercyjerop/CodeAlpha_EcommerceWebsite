
const express = require("express");

const router = express.Router();

const {
    createOrder
} = require("../controllers/orderController");

// Place a new order
router.post("/", createOrder);

module.exports = router;
