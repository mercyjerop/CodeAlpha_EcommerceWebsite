
const express = require("express");

const router = express.Router();

const {
    getPickupStations
} = require("../controllers/pickupStationController");

// Get available pickup stations
router.get("/", getPickupStations);

module.exports = router;
