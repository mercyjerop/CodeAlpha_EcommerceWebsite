
const db = require("../config/db");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const nodemailer = require("nodemailer");

// Gmail configuration
const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

// FORGOT PASSWORD
const forgotPassword = async (req, res) => {
    try {
        const { email } = req.body;

        if (!email || !email.trim()) {
            return res.status(400).json({
                message: "Please enter your email address."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const [users] = await db.promise().query(
            "SELECT id, full_name, email FROM users WHERE email = ?",
            [normalizedEmail]
        );

        const responseMessage =
            "If an account exists with that email, a reset link will be sent.";

        if (users.length === 0) {
            return res.status(200).json({
                message: responseMessage
            });
        }

        const user = users[0];

        // Generate secure token
        const resetToken = crypto.randomBytes(32).toString("hex");

        // Hash token before storing it
        const tokenHash = crypto
            .createHash("sha256")
            .update(resetToken)
            .digest("hex");

        // Token expires in 15 minutes
        const expiry = new Date(Date.now() + 15 * 60 * 1000);

        // Delete previous reset tokens
        await db.promise().query(
            "DELETE FROM password_resets WHERE user_id = ?",
            [user.id]
        );

        // Save new reset token
        await db.promise().query(
            `INSERT INTO password_resets
            (user_id, token_hash, expires_at)
            VALUES (?, ?, ?)`,
            [user.id, tokenHash, expiry]
        );

        const frontendUrl =
            process.env.FRONTEND_URL || "http://localhost:5173";

        const resetLink =
            `${frontendUrl}/reset-password?token=${resetToken}`;

        // Send email
        await transporter.sendMail({
            from: `"Mercy Store" <${process.env.EMAIL_USER}>`,
            to: user.email,
            subject: "Mercy Store - Password Reset",
            html: `
                <h2>Hello ${user.full_name},</h2>
                <p>We received a request to reset your password.</p>
                <p>Click below to create a new password:</p>
                <a href="${resetLink}">Reset My Password</a>
                <p>This link expires in 15 minutes.</p>
                <p>If you did not request this, ignore this email.</p>
                <p>Mercy Store Team</p>
            `
        });

        return res.status(200).json({
            message: responseMessage
        });

    } catch (error) {
        console.error("Forgot password error:", error);

        return res.status(500).json({
            message: "Unable to send reset email. Please try again."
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

        const tokenHash = crypto
            .createHash("sha256")
            .update(token)
            .digest("hex");

        const [resetRecords] = await db.promise().query(
            `SELECT id, user_id
             FROM password_resets
             WHERE token_hash = ?
             AND expires_at > NOW()`,
            [tokenHash]
        );

        if (resetRecords.length === 0) {
            return res.status(400).json({
                message: "Reset link is invalid or has expired."
            });
        }

        const resetRecord = resetRecords[0];

        const hashedPassword = await bcrypt.hash(password, 10);

        await db.promise().query(
            "UPDATE users SET password = ? WHERE id = ?",
            [hashedPassword, resetRecord.user_id]
        );

        // Delete token after successful reset
        await db.promise().query(
            "DELETE FROM password_resets WHERE user_id = ?",
            [resetRecord.user_id]
        );

        return res.status(200).json({
            message: "Password reset successful! You can now log in."
        });

    } catch (error) {
        console.error("Reset password error:", error);

        return res.status(500).json({
            message: "Password reset failed. Please try again."
        });
    }
};

module.exports = {
    forgotPassword,
    resetPassword
};
