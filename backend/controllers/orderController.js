
const db = require("../config/db");
const crypto = require("crypto");

// Place a new order and reserve available stock
const createOrder = (req, res) => {
    const {
        customer_name,
        email,
        phone,
        delivery_address,
        pickup_station_id,
        items
    } = req.body;

    if (
        !customer_name?.trim() ||
        !email?.trim() ||
        !phone?.trim() ||
        !delivery_address?.trim() ||
        !pickup_station_id ||
        !Array.isArray(items) ||
        items.length === 0
    ) {
        return res.status(400).json({
            message: "Please provide all customer details, a pickup station and at least one product."
        });
    }

    const stationId = Number(pickup_station_id);

    if (!Number.isInteger(stationId) || stationId <= 0) {
        return res.status(400).json({
            message: "Please select a valid pickup station."
        });
    }

    for (const item of items) {
        if (
            !Number.isInteger(Number(item.product_id)) ||
            Number(item.product_id) <= 0 ||
            !Number.isInteger(Number(item.quantity)) ||
            Number(item.quantity) <= 0
        ) {
            return res.status(400).json({
                message: "Invalid product or quantity."
            });
        }
    }

    const productIds = items.map(item => Number(item.product_id));

    if (new Set(productIds).size !== productIds.length) {
        return res.status(400).json({
            message: "Duplicate products were found in your cart."
        });
    }

    db.getConnection((connectionError, connection) => {
        if (connectionError) {
            console.error("Database connection error:", connectionError);
            return res.status(500).json({
                message: "Could not connect to the database."
            });
        }

        const rollback = (status, message) => {
            connection.rollback(() => {
                connection.release();
                return res.status(status).json({ message });
            });
        };

        connection.beginTransaction(transactionError => {
            if (transactionError) {
                connection.release();
                return res.status(500).json({
                    message: "Could not start order transaction."
                });
            }

            // Verify pickup station inside the transaction
            connection.query(
                `SELECT id
                 FROM pickup_stations
                 WHERE id = ? AND is_active = 1`,
                [stationId],
                (stationError, stations) => {
                    if (stationError) {
                        console.error("Pickup station error:", stationError);
                        return rollback(500, "Could not verify pickup station.");
                    }

                    if (stations.length === 0) {
                        return rollback(400, "Selected pickup station is unavailable.");
                    }

                    const placeholders = productIds.map(() => "?").join(",");

                    // Lock product rows until the transaction completes
                    connection.query(
                        `SELECT id, name, price, stock
                         FROM products
                         WHERE id IN (${placeholders})
                         ORDER BY id
                         FOR UPDATE`,
                        productIds,
                        (productError, products) => {
                            if (productError) {
                                console.error("Product lookup error:", productError);
                                return rollback(500, "Could not verify products.");
                            }

                            if (products.length !== items.length) {
                                return rollback(400, "One or more products could not be found.");
                            }

                            const productMap = new Map(
                                products.map(product => [
                                    Number(product.id),
                                    product
                                ])
                            );

                            let totalAmount = 0;
                            const orderItems = [];

                            for (const item of items) {
                                const product = productMap.get(Number(item.product_id));
                                const quantity = Number(item.quantity);
                                const availableStock = Number(product.stock ?? 0);

                                if (availableStock < quantity) {
                                    return rollback(
                                        400,
                                        `Insufficient stock for ${product.name}. Only ${availableStock} available.`
                                    );
                                }

                                const price = Number(product.price);

                                totalAmount += price * quantity;

                                orderItems.push({
                                    product_id: product.id,
                                    product_name: product.name,
                                    quantity,
                                    price
                                });
                            }

                            const collectionCode =
                                "MS-" + crypto.randomBytes(4).toString("hex").toUpperCase();

                            const insertOrder = `
                                INSERT INTO orders
                                (
                                    customer_name,
                                    email,
                                    phone,
                                    delivery_address,
                                    total_amount,
                                    status,
                                    payment_status,
                                    pickup_station_id,
                                    collection_code
                                )
                                VALUES (?, ?, ?, ?, ?, 'Pending', 'Pending', ?, ?)
                            `;

                            connection.query(
                                insertOrder,
                                [
                                    customer_name.trim(),
                                    email.trim(),
                                    phone.trim(),
                                    delivery_address.trim(),
                                    totalAmount,
                                    stationId,
                                    collectionCode
                                ],
                                (orderError, orderResult) => {
                                    if (orderError) {
                                        console.error("Order insert error:", orderError);
                                        return rollback(500, "Failed to save your order.");
                                    }

                                    const orderId = orderResult.insertId;

                                    // Reserve the ordered stock
                                    const reserveStock = (index) => {
                                        if (index >= orderItems.length) {
                                            return saveOrderItems();
                                        }

                                        const item = orderItems[index];

                                        connection.query(
                                            `UPDATE products
                                             SET stock = stock - ?
                                             WHERE id = ? AND stock >= ?`,
                                            [
                                                item.quantity,
                                                item.product_id,
                                                item.quantity
                                            ],
                                            (stockError, stockResult) => {
                                                if (stockError) {
                                                    console.error("Stock reservation error:", stockError);
                                                    return rollback(500, "Could not reserve product stock.");
                                                }

                                                if (stockResult.affectedRows !== 1) {
                                                    return rollback(
                                                        400,
                                                        `Insufficient stock for ${item.product_name}.`
                                                    );
                                                }

                                                reserveStock(index + 1);
                                            }
                                        );
                                    };

                                    const saveOrderItems = () => {
                                        const itemValues = orderItems.map(item => [
                                            orderId,
                                            item.product_id,
                                            item.product_name,
                                            item.quantity,
                                            item.price
                                        ]);

                                        connection.query(
                                            `INSERT INTO order_items
                                             (order_id, product_id, product_name, quantity, price)
                                             VALUES ?`,
                                            [itemValues],
                                            itemsError => {
                                                if (itemsError) {
                                                    console.error("Order items insert error:", itemsError);
                                                    return rollback(500, "Failed to save order products.");
                                                }

                                                connection.commit(commitError => {
                                                    if (commitError) {
                                                        console.error("Order commit error:", commitError);
                                                        return rollback(500, "Could not complete your order.");
                                                    }

                                                    connection.release();

                                                    return res.status(201).json({
                                                        message: "Order placed successfully!",
                                                        order_id: orderId,
                                                        total_amount: totalAmount,
                                                        pickup_station_id: stationId,
                                                        collection_code: collectionCode
                                                    });
                                                });
                                            }
                                        );
                                    };

                                    reserveStock(0);
                                }
                            );
                        }
                    );
                }
            );
        });
    });
};

module.exports = {
    createOrder
};
