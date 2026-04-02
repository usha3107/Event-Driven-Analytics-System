const express = require('express');
const router = express.Router();
const db = require('./db');

router.get('/health', (req, res) => res.status(200).send('OK'));

router.post('/products', async (req, res) => {
    const { name, category, price, stock } = req.body;
    
    if (!name || !category || price === undefined || stock === undefined) {
        return res.status(400).json({ error: "Missing required fields" });
    }

    const client = await db.getClient();
    try {
        await client.query('BEGIN');
        
        const result = await client.query(
            `INSERT INTO products (name, category, price, stock) VALUES ($1, $2, $3, $4) RETURNING id`,
            [name, category, price, stock]
        );
        const productId = result.rows[0].id;
        
        const eventPayload = {
            eventType: 'ProductCreated',
            productId,
            name,
            category,
            price,
            stock,
            timestamp: new Date().toISOString()
        };
        
        await client.query(
            `INSERT INTO outbox (topic, payload) VALUES ($1, $2)`,
            ['product-events', eventPayload]
        );
        
        await client.query('COMMIT');
        res.status(201).json({ productId });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error("Error creating product:", err);
        res.status(500).json({ error: "Internal server error" });
    } finally {
        client.release();
    }
});

router.post('/orders', async (req, res) => {
    const { items } = req.body;
    const customerId = req.body.customerId;
    
    if (!customerId || !items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: "Invalid order data" });
    }

    const client = await db.getClient();
    try {
        await client.query('BEGIN');
        
        let total = 0;
        for (const item of items) {
            const productRes = await client.query('SELECT price, stock, category FROM products WHERE id = $1', [item.productId]);
            if (productRes.rowCount === 0) throw new Error(`Product ${item.productId} not found`);
            if (productRes.rows[0].stock < item.quantity) throw new Error(`Insufficient stock for product ${item.productId}`);
            
            const price = parseFloat(productRes.rows[0].price);
            item.price = price;
            item.category = productRes.rows[0].category;
            total += price * item.quantity;
            
            await client.query('UPDATE products SET stock = stock - $1 WHERE id = $2', [item.quantity, item.productId]);
        }
        
        const orderRes = await client.query(
            `INSERT INTO orders (customer_id, total, status) VALUES ($1, $2, 'CREATED') RETURNING id`,
            [customerId, total]
        );
        const orderId = orderRes.rows[0].id;
        
        for (const item of items) {
            await client.query(
                `INSERT INTO order_items (order_id, product_id, quantity, price) VALUES ($1, $2, $3, $4)`,
                [orderId, item.productId, item.quantity, item.price]
            );
        }
        
        const eventPayload = {
            eventType: 'OrderCreated',
            orderId,
            customerId,
            items: items.map(item => ({
                productId: item.productId,
                quantity: item.quantity,
                price: item.price,
                category: item.category
            })),
            total,
            timestamp: new Date().toISOString()
        };
        
        await client.query(
            `INSERT INTO outbox (topic, payload) VALUES ($1, $2)`,
            ['order-events', eventPayload]
        );
        
        await client.query('COMMIT');
        res.status(201).json({ orderId });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error("Error creating order:", err);
        res.status(400).json({ error: err.message });
    } finally {
        client.release();
    }
});

module.exports = router;
