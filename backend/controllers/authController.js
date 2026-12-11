
const db = require("../config/db");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const crypto = require("crypto");

// EMAIL CONFIGURATION
const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

// REGISTER USER
const registerUser = async (req, res) => {
    try {
        const { full_name, email, password } = req.body;

        if (!full_name || !email || !password) {
            return res.status(400).json({
                message: "All fields are required."
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                message: "Password must be at least 8 characters."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const [existingUsers] = await db.promise().query(
            "SELECT id FROM users WHERE email = ?",
            [normalizedEmail]
        );

        if (existingUsers.length > 0) {
            return res.status(409).json({
                message: "This email is already registered."
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const [result] = await db.promise().query(
            `INSERT INTO users
            (full_name, email, password, role)
            VALUES (?, ?, ?, 'customer')`,
            [full_name.trim(), normalizedEmail, hashedPassword]
        );

        return res.status(201).json({
            message: "Registration successful!",
            user: {
                id: result.insertId,
                full_name: full_name.trim(),
                email: normalizedEmail,
                role: "customer"
            }
        });

    } catch (error) {
        console.error("Registration error:", error);

        return res.status(500).json({
            message: "Registration failed. Please try again."
        });
    }
};


// LOGIN USER
const loginUser = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                message: "Email and password are required."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const [users] = await db.promise().query(
            `SELECT id, full_name, email, password, role
             FROM users
             WHERE email = ?`,
            [normalizedEmail]
        );

        if (users.length === 0) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        const user = users[0];

        const passwordMatch = await bcrypt.compare(
            password,
            user.password
        );

        if (!passwordMatch) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        const token = jwt.sign(
            {
                id: user.id,
                email: user.email,
                role: user.role
            },
            process.env.JWT_SECRET,
            { expiresIn: "1d" }
        );

        return res.status(200).json({
            message: "Login successful!",
            token,
            user: {
                id: user.id,
                full_name: user.full_name,
                email: user.email,
                role: user.role
            }
        });

    } catch (error) {
        console.error("Login error:", error);

        return res.status(500).json({
            message: "Login failed. Please try again."
        });
    }
};


// FORGOT PASSWORD
const forgotPassword = async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({
                message: "Please provide your email address."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const [users] = await db.promise().query(
            "SELECT id, email FROM users WHERE email = ?",
            [normalizedEmail]
        );

        // Use the same response whether the account exists or not.
        if (users.length === 0) {
            return res.status(200).json({
                message: "If an account exists with that email, a reset link will be sent."
            });
        }

        // Generate a secure random token
        const resetToken = crypto.randomBytes(32).toString("hex");

        // Store only the hashed token in the database
        const hashedToken = crypto
            .createHash("sha256")
            .update(resetToken)
            .digest("hex");

        // Token expires after 15 minutes
        const expiry = new Date(Date.now() + 15 * 60 * 1000);

        await db.promise().query(
            `UPDATE users
             SET reset_token = ?, reset_token_expiry = ?
             WHERE email = ?`,
            [hashedToken, expiry, normalizedEmail]
        );

        const frontendUrl =
            process.env.FRONTEND_URL || "http://localhost:5173";

        const resetLink =
            `${frontendUrl}/reset-password?token=${resetToken}`;

        await transporter.sendMail({
            from: process.env.EMAIL_USER,
            to: normalizedEmail,
            subject: "Mercy Store - Password Reset",
            html: `
                <h2>Password Reset Request</h2>
                <p>You requested to reset your Mercy Store password.</p>
                <p>Click the link below to create a new password:</p>
                <a href="${resetLink}">Reset My Password</a>
                <p>This link expires in 15 minutes.</p>
                <p>If you did not request this, ignore this email.</p>
            `
        });

        return res.status(200).json({
            message: "If an account exists with that email, a reset link will be sent."
        });

    } catch (error) {
        console.error("Forgot password error:", error);

        return res.status(500).json({
            message: "Unable to send the reset email. Please try again."
        });
    }
};


// RESET PASSWORD
const resetPassword = async (req, res) => {
    try {
        const { token, password } = req.body;

        if (!token || !password) {
            return res.status(400).json({
                message: "Token and new password are required."
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                message: "Password must be at least 8 characters."
            });
        }

        const hashedToken = crypto
            .createHash("sha256")
            .update(token)
            .digest("hex");

        const [users] = await db.promise().query(
            `SELECT id FROM users
             WHERE reset_token = ?
             AND reset_token_expiry > NOW()`,
            [hashedToken]
        );

        if (users.length === 0) {
            return res.status(400).json({
                message: "This password reset link is invalid or has expired."
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        await db.promise().query(
            `UPDATE users
             SET password = ?,
                 reset_token = NULL,
                 reset_token_expiry = NULL
             WHERE id = ?`,
            [hashedPassword, users[0].id]
        );

        return res.status(200).json({
            message: "Your password has been reset successfully. You can now log in."
        });

    } catch (error) {
        console.error("Reset password error:", error);

        return res.status(500).json({
            message: "Password reset failed. Please try again."
        });
    }
};


module.exports = {
    registerUser,
    loginUser,
    forgotPassword,
    resetPassword
};
