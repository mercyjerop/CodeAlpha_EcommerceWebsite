
const db = require("../config/db");

// GET ALL PRODUCTS
const getProducts = (req, res) => {
    db.query(
        "SELECT * FROM products ORDER BY created_at DESC",
        (error, results) => {
            if (error) {
                console.error(error);
                return res.status(500).json({
                    message: "Failed to retrieve products."
                });
            }

            res.status(200).json({
                message: "Products retrieved successfully",
                products: results
            });
        }
    );
};

// GET ONE PRODUCT
const getProductById = (req, res) => {
    const productId = Number(req.params.id);

    if (!Number.isInteger(productId) || productId <= 0) {
        return res.status(400).json({
            message: "Invalid product ID."
        });
    }

    db.query(
        "SELECT * FROM products WHERE id = ?",
        [productId],
        (error, results) => {
            if (error) {
                return res.status(500).json({
                    message: "Failed to retrieve product."
                });
            }

            if (results.length === 0) {
                return res.status(404).json({
                    message: "Product not found."
                });
            }

            res.status(200).json({
                message: "Product retrieved successfully",
                product: results[0]
            });
        }
    );
};

// ADD NEW PRODUCT
const addProduct = async (req, res) => {
    try {
        const {
            name,
            description,
            category,
            price,
            image_url,
            stock
        } = req.body;

        if (
            !name ||
            price === undefined ||
            !Number.isFinite(Number(price)) ||
            Number(price) <= 0
        ) {
            return res.status(400).json({
                message: "Product name and a valid price are required."
            });
        }

        const quantity = stock === undefined ? 0 : Number(stock);

        if (!Number.isInteger(quantity) || quantity < 0) {
            return res.status(400).json({
                message: "Stock must be a whole number of zero or more."
            });
        }

        const [result] = await db.promise().query(
            `INSERT INTO products
            (name, description, category, price, image_url, stock)
            VALUES (?, ?, ?, ?, ?, ?)`,
            [
                name.trim(),
                description || "",
                category || "General",
                Number(price),
                image_url || "",
                quantity
            ]
        );

        res.status(201).json({
            message: "Product added successfully.",
            product_id: result.insertId
        });

    } catch (error) {
        console.error("Add product error:", error);

        res.status(500).json({
            message: "Failed to add product."
        });
    }
};

// UPDATE PRODUCT DETAILS
const updateProduct = async (req, res) => {
    try {
        const productId = Number(req.params.id);

        if (!Number.isInteger(productId) || productId <= 0) {
            return res.status(400).json({
                message: "Invalid product ID."
            });
        }

        const {
            name,
            description,
            category,
            price,
            image_url
        } = req.body;

        if (
            !name ||
            price === undefined ||
            !Number.isFinite(Number(price)) ||
            Number(price) <= 0
        ) {
            return res.status(400).json({
                message: "Product name and a valid price are required."
            });
        }

        const [result] = await db.promise().query(
            `UPDATE products
             SET name = ?,
                 description = ?,
                 category = ?,
                 price = ?,
                 image_url = ?
             WHERE id = ?`,
            [
                name.trim(),
                description || "",
                category || "General",
                Number(price),
                image_url || "",
                productId
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Product not found."
            });
        }

        res.status(200).json({
            message: "Product details updated successfully."
        });

    } catch (error) {
        console.error("Update product error:", error);

        res.status(500).json({
            message: "Failed to update product."
        });
    }
};

// UPDATE PRODUCT STOCK
const updateStock = async (req, res) => {
    try {
        const productId = Number(req.params.id);
        const { quantity, operation } = req.body;

        if (!Number.isInteger(productId) || productId <= 0) {
            return res.status(400).json({
                message: "Invalid product ID."
            });
        }

        const amount = Number(quantity);

        if (!Number.isInteger(amount) || amount < 0) {
            return res.status(400).json({
                message: "Enter a valid whole-number stock quantity."
            });
        }

        if (!["add", "subtract", "set"].includes(operation)) {
            return res.status(400).json({
                message: "Operation must be add, subtract or set."
            });
        }

        let sql;

        if (operation === "add") {
            sql = "UPDATE products SET stock = COALESCE(stock, 0) + ? WHERE id = ?";
        } else if (operation === "subtract") {
            sql = "UPDATE products SET stock = COALESCE(stock, 0) - ? WHERE id = ? AND COALESCE(stock, 0) >= ?";
        } else {
            sql = "UPDATE products SET stock = ? WHERE id = ?";
        }

        const values = operation === "subtract"
            ? [amount, productId, amount]
            : [amount, productId];

        const [result] = await db.promise().query(sql, values);

        if (result.affectedRows === 0) {
            return res.status(400).json({
                message: "Product not found or insufficient stock."
            });
        }

        const [products] = await db.promise().query(
            "SELECT id, name, stock FROM products WHERE id = ?",
            [productId]
        );

        res.status(200).json({
            message: "Stock updated successfully.",
            product: products[0]
        });

    } catch (error) {
        console.error("Stock update error:", error);

        res.status(500).json({
            message: "Failed to update stock."
        });
    }
};

module.exports = {
    getProducts,
    getProductById,
    addProduct,
    updateProduct,
    updateStock
};
