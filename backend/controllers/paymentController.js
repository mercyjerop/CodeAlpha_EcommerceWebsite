
const db = require("../config/db");

// Convert Kenyan phone numbers to 254 format
function formatPhoneNumber(phone) {
    let number = String(phone || "").replace(/\D/g, "");

    if (number.startsWith("0")) {
        number = "254" + number.substring(1);
    } else if (number.startsWith("7") || number.startsWith("1")) {
        number = "254" + number;
    }

    if (!/^254[17]\d{8}$/.test(number)) {
        throw new Error("Enter a valid Kenyan M-Pesa phone number.");
    }

    return number;
}

// Generate Daraja timestamp
function getTimestamp() {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Africa/Nairobi",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23"
    }).formatToParts(new Date());

    const values = {};

    parts.forEach(part => {
        values[part.type] = part.value;
    });

    return (
        values.year +
        values.month +
        values.day +
        values.hour +
        values.minute +
        values.second
    );
}

// Get Daraja access token
async function getAccessToken() {
    const environment = process.env.MPESA_ENVIRONMENT || "sandbox";

    const baseUrl =
        environment === "production"
            ? "https://api.safaricom.co.ke"
            : "https://sandbox.safaricom.co.ke";

    const consumerKey = process.env.MPESA_CONSUMER_KEY;
    const consumerSecret = process.env.MPESA_CONSUMER_SECRET;

    if (!consumerKey || !consumerSecret) {
        throw new Error("M-Pesa consumer credentials are missing in .env.");
    }

    const credentials = Buffer.from(
        `${consumerKey}:${consumerSecret}`
    ).toString("base64");

    const response = await fetch(
        `${baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
        {
            method: "GET",
            headers: {
                Authorization: `Basic ${credentials}`
            }
        }
    );

    const data = await response.json();

    if (!response.ok || !data.access_token) {
        console.error("Daraja authentication error:", data);

        throw new Error(
            data.errorMessage ||
            data.error_description ||
            "Could not obtain M-Pesa access token."
        );
    }

    return {
        token: data.access_token,
        baseUrl
    };
}

// Restore reserved stock for an order that has failed payment.
// The order row is locked and payment_status is changed to Failed
// in the same transaction, so repeated callbacks cannot restore twice.
function releaseReservedStock(orderId, checkoutRequestID, callback) {
    db.getConnection((connectionError, connection) => {
        if (connectionError) {
            return callback(connectionError);
        }

        connection.beginTransaction(transactionError => {
            if (transactionError) {
                connection.release();
                return callback(transactionError);
            }

            const rollback = error => {
                connection.rollback(() => {
                    connection.release();
                    callback(error);
                });
            };

            let sql = `
                SELECT id, payment_status
                FROM orders
                WHERE id = ?
            `;

            const params = [orderId];

            if (checkoutRequestID) {
                sql += " AND mpesa_checkout_request_id = ?";
                params.push(checkoutRequestID);
            }

            sql += " FOR UPDATE";

            connection.query(sql, params, (orderError, orders) => {
                if (orderError) {
                    return rollback(orderError);
                }

                if (!orders || orders.length === 0) {
                    return rollback(new Error("Order not found for stock restoration."));
                }

                const order = orders[0];

                // Only restore stock for an order still awaiting payment.
                if (order.payment_status !== "Pending") {
                    return connection.rollback(() => {
                        connection.release();
                        callback(null, false);
                    });
                }

                connection.query(
                    `SELECT product_id, quantity
                     FROM order_items
                     WHERE order_id = ?`,
                    [orderId],
                    (itemsError, items) => {
                        if (itemsError) {
                            return rollback(itemsError);
                        }

                        let index = 0;

                        const restoreNextItem = () => {
                            if (index >= items.length) {
                                return markOrderFailed();
                            }

                            const item = items[index++];

                            // A product may have been deleted after the order.
                            // In that case, continue restoring the other items.
                            if (!item.product_id) {
                                return restoreNextItem();
                            }

                            connection.query(
                                `UPDATE products
                                 SET stock = stock + ?
                                 WHERE id = ?`,
                                [Number(item.quantity), item.product_id],
                                (stockError) => {
                                    if (stockError) {
                                        return rollback(stockError);
                                    }

                                    restoreNextItem();
                                }
                            );
                        };

                        const markOrderFailed = () => {
                            connection.query(
                                `UPDATE orders
                                 SET payment_status = 'Failed'
                                 WHERE id = ?
                                   AND payment_status = 'Pending'`,
                                [orderId],
                                (updateError, result) => {
                                    if (updateError) {
                                        return rollback(updateError);
                                    }

                                    if (result.affectedRows !== 1) {
                                        return rollback(
                                            new Error("Could not mark order as failed.")
                                        );
                                    }

                                    connection.commit(commitError => {
                                        if (commitError) {
                                            return rollback(commitError);
                                        }

                                        connection.release();
                                        callback(null, true);
                                    });
                                }
                            );
                        };

                        restoreNextItem();
                    }
                );
            });
        });
    });
}

// Initiate M-Pesa STK Push
const initiatePayment = async (req, res) => {
    try {
        const body = req.body || {};

        const order_id =
            body.order_id ||
            body.orderId ||
            body.orderID ||
            body.order?.id;

        const phone =
            body.phone ||
            body.phoneNumber ||
            body.mpesaPhone;

        console.log("Payment request received:", {
            order_id,
            phone_received: Boolean(phone)
        });

        if (!order_id || !phone) {
            return res.status(400).json({
                message: "Order ID and phone number are required."
            });
        }

        const formattedPhone = formatPhoneNumber(phone);

        db.query(
            `SELECT id, total_amount, payment_status
             FROM orders
             WHERE id = ?`,
            [order_id],
            async (error, results) => {
                if (error) {
                    console.error("Order lookup failed:", error.message);

                    return res.status(500).json({
                        message: "Could not retrieve order."
                    });
                }

                if (!results || results.length === 0) {
                    return res.status(404).json({
                        message: "Order not found."
                    });
                }

                const order = results[0];

                if (order.payment_status === "Paid") {
                    return res.status(400).json({
                        message: "This order has already been paid."
                    });
                }

                if (order.payment_status === "Failed") {
                    return res.status(400).json({
                        message: "This order's payment has failed. Please place a new order."
                    });
                }

                const amount = Math.round(Number(order.total_amount));

                if (!Number.isFinite(amount) || amount < 1) {
                    return res.status(400).json({
                        message: "Invalid order amount."
                    });
                }

                try {
                    const { token, baseUrl } = await getAccessToken();

                    const shortcode = process.env.MPESA_SHORTCODE;
                    const passkey = process.env.MPESA_PASSKEY;
                    const callbackUrl = process.env.MPESA_CALLBACK_URL;

                    if (!shortcode || !passkey || !callbackUrl) {
                        throw new Error(
                            "M-Pesa shortcode, passkey or callback URL is missing."
                        );
                    }

                    if (!callbackUrl.startsWith("https://")) {
                        throw new Error(
                            "M-Pesa callback URL must use HTTPS."
                        );
                    }

                    const timestamp = getTimestamp();

                    const password = Buffer.from(
                        `${shortcode}${passkey}${timestamp}`
                    ).toString("base64");

                    const stkResponse = await fetch(
                        `${baseUrl}/mpesa/stkpush/v1/processrequest`,
                        {
                            method: "POST",
                            headers: {
                                Authorization: `Bearer ${token}`,
                                "Content-Type": "application/json"
                            },
                            body: JSON.stringify({
                                BusinessShortCode: shortcode,
                                Password: password,
                                Timestamp: timestamp,
                                TransactionType: "CustomerPayBillOnline",
                                Amount: amount,
                                PartyA: formattedPhone,
                                PartyB: shortcode,
                                PhoneNumber: formattedPhone,
                                CallBackURL: callbackUrl,
                                AccountReference: `ORDER${order.id}`,
                                TransactionDesc: `Mercy Store Order ${order.id}`
                            })
                        }
                    );

                    const stkData = await stkResponse.json();

                    console.log("Daraja STK response:", stkData);

                    if (
                        !stkResponse.ok ||
                        !stkData.CheckoutRequestID
                    ) {
                        // Safaricom explicitly rejected the request.
                        releaseReservedStock(order.id, null, restoreError => {
                            if (restoreError) {
                                console.error(
                                    "Could not restore stock after STK rejection:",
                                    restoreError.message
                                );
                            }
                        });

                        return res.status(400).json({
                            message:
                                stkData.errorMessage ||
                                stkData.ResponseDescription ||
                                stkData.CustomerMessage ||
                                "M-Pesa payment request failed.",
                            details: stkData
                        });
                    }

                    db.query(
                        `UPDATE orders
                         SET mpesa_checkout_request_id = ?
                         WHERE id = ?`,
                        [stkData.CheckoutRequestID, order.id],
                        updateError => {
                            if (updateError) {
                                console.error(
                                    "Could not save checkout request:",
                                    updateError.message
                                );

                                return res.status(500).json({
                                    message:
                                        "STK Push was accepted, but the payment reference could not be saved.",
                                    checkoutRequestID:
                                        stkData.CheckoutRequestID
                                });
                            }

                            return res.status(200).json({
                                message:
                                    "M-Pesa payment request accepted. Check your phone or sandbox test instructions.",
                                order_id: order.id,
                                checkoutRequestID:
                                    stkData.CheckoutRequestID,
                                customerMessage:
                                    stkData.CustomerMessage
                            });
                        }
                    );
                } catch (paymentError) {
                    console.error(
                        "Payment initiation error:",
                        paymentError.message
                    );

                    // A network or timeout error can be ambiguous:
                    // Safaricom may have received the request.
                    // Do not release stock automatically in that case.
                    return res.status(500).json({
                        message: paymentError.message
                    });
                }
            }
        );
    } catch (error) {
        console.error("STK Push validation error:", error.message);

        return res.status(400).json({
            message: error.message
        });
    }
};

// Receive payment result from Safaricom
const mpesaCallback = (req, res) => {
    const callback = req.body?.Body?.stkCallback;

    // Acknowledge callback immediately
    res.status(200).json({
        ResultCode: 0,
        ResultDesc: "Accepted"
    });

    if (!callback) {
        console.error("Invalid M-Pesa callback received.");
        return;
    }

    const checkoutRequestID = callback.CheckoutRequestID;
    const resultCode = Number(callback.ResultCode);

    if (!checkoutRequestID) {
        console.error("Callback has no CheckoutRequestID.");
        return;
    }

    // Failed, cancelled or timed-out payment
    if (resultCode !== 0) {
        console.log(
            "M-Pesa payment unsuccessful:",
            callback.ResultDesc
        );

        db.query(
            `SELECT id
             FROM orders
             WHERE mpesa_checkout_request_id = ?`,
            [checkoutRequestID],
            (error, results) => {
                if (error || !results || results.length === 0) {
                    console.error("Could not find order for failed payment callback.");
                    return;
                }

                releaseReservedStock(
                    results[0].id,
                    checkoutRequestID,
                    restoreError => {
                        if (restoreError) {
                            console.error(
                                "Failed payment stock restoration error:",
                                restoreError.message
                            );
                        } else {
                            console.log(
                                `Stock restoration processed for order ${results[0].id}.`
                            );
                        }
                    }
                );
            }
        );

        return;
    }

    const metadata = callback.CallbackMetadata?.Item || [];

    const receiptItem = metadata.find(
        item => item.Name === "MpesaReceiptNumber"
    );

    const amountItem = metadata.find(
        item => item.Name === "Amount"
    );

    const phoneItem = metadata.find(
        item => item.Name === "PhoneNumber"
    );

    const receiptNumber = receiptItem?.Value;
    const paidAmount = amountItem?.Value;
    const paidPhone = phoneItem?.Value;

    if (
        !receiptNumber ||
        paidAmount === undefined ||
        !paidPhone
    ) {
        console.error(
            "Payment callback is missing required transaction details."
        );
        return;
    }

    console.log("M-Pesa success callback received:", {
        checkoutRequestID,
        receiptNumber,
        paidAmount,
        paidPhone
    });

    // Lock the order while verifying and marking payment as paid.
    db.getConnection((connectionError, connection) => {
        if (connectionError) {
            console.error("Payment verification connection error:", connectionError);
            return;
        }

        connection.beginTransaction(transactionError => {
            if (transactionError) {
                connection.release();
                console.error("Could not start payment verification transaction.");
                return;
            }

            connection.query(
                `SELECT id, total_amount, phone, payment_status
                 FROM orders
                 WHERE mpesa_checkout_request_id = ?
                 FOR UPDATE`,
                [checkoutRequestID],
                (error, results) => {
                    if (error || !results || results.length === 0) {
                        return connection.rollback(() => {
                            connection.release();
                            console.error("Could not match payment callback to an order.");
                        });
                    }

                    const order = results[0];

                    if (order.payment_status === "Paid") {
                        return connection.rollback(() => {
                            connection.release();
                            console.log(`Order ${order.id} was already paid.`);
                        });
                    }

                    if (order.payment_status === "Failed") {
                        return connection.rollback(() => {
                            connection.release();
                            console.error(
                                `Payment success received after order ${order.id} was marked failed. Manual review is required.`
                            );
                        });
                    }

                    const expectedAmount = Math.round(
                        Number(order.total_amount)
                    );

                    const callbackAmount = Number(paidAmount);

                    let expectedPhone;

                    try {
                        expectedPhone = formatPhoneNumber(order.phone);
                    } catch {
                        return connection.rollback(() => {
                            connection.release();
                            console.error("Stored order phone number is invalid.");
                        });
                    }

                    if (
                        expectedAmount !== callbackAmount ||
                        expectedPhone !== String(paidPhone)
                    ) {
                        return connection.rollback(() => {
                            connection.release();
                            console.error(
                                "Payment callback details do not match the order."
                            );
                        });
                    }

                    connection.query(
                        `UPDATE orders
                         SET payment_status = 'Paid'
                         WHERE id = ?
                           AND mpesa_checkout_request_id = ?
                           AND payment_status = 'Pending'`,
                        [order.id, checkoutRequestID],
                        (updateError, updateResult) => {
                            if (updateError || updateResult.affectedRows !== 1) {
                                return connection.rollback(() => {
                                    connection.release();
                                    console.error("Could not update payment status.");
                                });
                            }

                            connection.commit(commitError => {
                                if (commitError) {
                                    return connection.rollback(() => {
                                        connection.release();
                                        console.error("Payment confirmation commit failed.");
                                    });
                                }

                                connection.release();

                                console.log(
                                    `Payment confirmed for order ${order.id}. Receipt: ${receiptNumber}`
                                );
                            });
                        }
                    );
                }
            );
        });
    });
};

module.exports = {
    initiatePayment,
    mpesaCallback
};
