
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const db = require("./config/db");

const app = express();

// Import routes
const pickupStationRoutes = require("./routes/pickupStationRoutes");
const orderRoutes = require("./routes/orderRoutes");
const productRoutes = require("./routes/productRoutes");
const authRoutes = require("./routes/authRoutes");
const passwordResetRoutes = require("./routes/passwordResetRoutes");
const paymentRoutes = require("./routes/paymentRoutes");

// Middleware MUST come before routes
app.use(cors({
    origin: "http://localhost:5173"
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// API routes
app.use("/api/payments", paymentRoutes);
app.use("/api/products", productRoutes);
app.use("/api/auth", authRoutes);
app.use("/api", passwordResetRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/pickup-stations", pickupStationRoutes);

// Home route
app.get("/", (req, res) => {
    res.json({
        message: "Mercy Store API is running successfully!"
    });
});

// Database test
app.get("/api/test-db", (req, res) => {
    db.query("SELECT 1 AS result", (error, results) => {
        if (error) {
            return res.status(500).json({
                message: "Database test failed",
                error: error.message
            });
        }

        res.json({
            message: "Database is working!",
            result: results[0].result
        });
    });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
