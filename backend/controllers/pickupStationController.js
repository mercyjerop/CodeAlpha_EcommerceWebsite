
const db = require("../config/db");

// Get all active pickup stations
const getPickupStations = (req, res) => {
    const sql = `
        SELECT id, station_name, address, town, contact_phone
        FROM pickup_stations
        WHERE is_active = TRUE
        ORDER BY town, station_name
    `;

    db.query(sql, (error, results) => {
        if (error) {
            console.error("Pickup station error:", error);

            return res.status(500).json({
                message: "Could not retrieve pickup stations."
            });
        }

        res.status(200).json({
            stations: results
        });
    });
};

module.exports = {
    getPickupStations
};
