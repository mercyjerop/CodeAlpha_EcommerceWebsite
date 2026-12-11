
const express = require("express");
const router = express.Router();

const {
    getProducts,
    getProductById,
    addProduct,
    updateProduct,
    updateStock
} = require("../controllers/productController");

const {
    authenticateToken,
    isAdmin
} = require("../middleware/authMiddleware");

// Public product routes
router.get("/", getProducts);
router.get("/:id", getProductById);

// Administrator-only inventory routes
router.post("/", authenticateToken, isAdmin, addProduct);
router.put("/:id", authenticateToken, isAdmin, updateProduct);
router.patch("/:id/stock", authenticateToken, isAdmin, updateStock);

module.exports = router;
