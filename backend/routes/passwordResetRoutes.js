
const express = require("express");
const router = express.Router();

const {
    forgotPassword,
    resetPassword
} = require("../controllers/passwordResetController");

// Request a password reset link
router.post("/forgot-password", forgotPassword);

// Reset password using the token
router.post("/reset-password", resetPassword);

module.exports = router;
