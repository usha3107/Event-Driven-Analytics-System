const express = require('express');
const router = express.Router();
const db = require('./db');

router.get('/health', (req, res) => res.status(200).send('OK'));

router.get('/analytics/products/:productId/sales', async (req, res) => {
    try {
        const { productId } = req.params;
        const result = await db.query('SELECT total_quantity_sold, total_revenue, order_count FROM product_sales_view WHERE product_id = $1', [productId]);
        
        if (result.rowCount === 0) {
            return res.status(200).json({
                productId: parseInt(productId),
                totalQuantitySold: 0,
                totalRevenue: 0,
                orderCount: 0
            });
        }
        
        const row = result.rows[0];
        res.status(200).json({
            productId: parseInt(productId),
            totalQuantitySold: parseInt(row.total_quantity_sold),
            totalRevenue: parseFloat(row.total_revenue),
            orderCount: parseInt(row.order_count)
        });
    } catch (err) {
        console.error("Error fetching product sales:", err);
        res.status(500).json({ error: "Internal server error" });
    }
});

router.get('/analytics/categories/:category/revenue', async (req, res) => {
    try {
        const category = req.params.category;
        const result = await db.query('SELECT total_revenue, total_orders FROM category_metrics_view WHERE category_name = $1', [category]);
        
        if (result.rowCount === 0) {
            return res.status(200).json({
                category,
                totalRevenue: 0,
                totalOrders: 0
            });
        }
        
        const row = result.rows[0];
        res.status(200).json({
            category,
            totalRevenue: parseFloat(row.total_revenue),
            totalOrders: parseInt(row.total_orders)
        });
    } catch (err) {
        console.error("Error fetching category revenue:", err);
        res.status(500).json({ error: "Internal server error" });
    }
});

router.get('/analytics/customers/:customerId/lifetime-value', async (req, res) => {
    try {
        const { customerId } = req.params;
        const result = await db.query('SELECT total_spent, order_count, last_order_date FROM customer_ltv_view WHERE customer_id = $1', [customerId]);
        
        if (result.rowCount === 0) {
            return res.status(200).json({
                customerId: parseInt(customerId),
                totalSpent: 0,
                orderCount: 0,
                lastOrderDate: null
            });
        }
        
        const row = result.rows[0];
        res.status(200).json({
            customerId: parseInt(customerId),
            totalSpent: parseFloat(row.total_spent),
            orderCount: parseInt(row.order_count),
            lastOrderDate: row.last_order_date ? new Date(row.last_order_date).toISOString() : null
        });
    } catch (err) {
        console.error("Error fetching customer LTV:", err);
        res.status(500).json({ error: "Internal server error" });
    }
});

router.get('/analytics/sync-status', async (req, res) => {
    try {
        const result = await db.query('SELECT last_processed_event_timestamp FROM sync_status WHERE id = 1');
        const lastProcessedEventTimestamp = result.rowCount > 0 && result.rows[0].last_processed_event_timestamp 
            ? new Date(result.rows[0].last_processed_event_timestamp).toISOString() 
            : null;
            
        let lagSeconds = 0;
        if (lastProcessedEventTimestamp) {
            const now = new Date();
            const lastProcessed = new Date(lastProcessedEventTimestamp);
            lagSeconds = Math.max(0, (now.getTime() - lastProcessed.getTime()) / 1000);
        }
        
        res.status(200).json({
            lastProcessedEventTimestamp,
            lagSeconds
        });
    } catch (err) {
        console.error("Error fetching sync status:", err);
        res.status(500).json({ error: "Internal server error" });
    }
});

module.exports = router;
