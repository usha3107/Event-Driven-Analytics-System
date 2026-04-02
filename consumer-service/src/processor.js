const db = require('./db');

async function processOrderCreated(payload) {
    const { eventId, orderId, customerId, items, total, timestamp } = payload;
    
    const client = await db.getClient();
    try {
        await client.query('BEGIN');
        
        const checkRes = await client.query('SELECT 1 FROM processed_events WHERE id = $1', [eventId]);
        if (checkRes.rowCount > 0) {
            console.log(`Event ${eventId} already processed.`);
            await client.query('ROLLBACK');
            return;
        }

        await client.query('INSERT INTO processed_events (id) VALUES ($1)', [eventId]);
        
        await client.query(`
            INSERT INTO customer_ltv_view (customer_id, total_spent, order_count, last_order_date)
            VALUES ($1, $2, 1, $3)
            ON CONFLICT (customer_id) DO UPDATE SET
            total_spent = customer_ltv_view.total_spent + EXCLUDED.total_spent,
            order_count = customer_ltv_view.order_count + 1,
            last_order_date = GREATEST(customer_ltv_view.last_order_date, EXCLUDED.last_order_date)
        `, [customerId, total, timestamp]);
        
        for (const item of items) {
            const itemRevenue = item.price * item.quantity;
            
            await client.query(`
                INSERT INTO product_sales_view (product_id, total_quantity_sold, total_revenue, order_count)
                VALUES ($1, $2, $3, 1)
                ON CONFLICT (product_id) DO UPDATE SET
                total_quantity_sold = product_sales_view.total_quantity_sold + EXCLUDED.total_quantity_sold,
                total_revenue = product_sales_view.total_revenue + EXCLUDED.total_revenue,
                order_count = product_sales_view.order_count + 1
            `, [item.productId, item.quantity, itemRevenue]);
            
            if (item.category) {
                await client.query(`
                    INSERT INTO category_metrics_view (category_name, total_revenue, total_orders)
                    VALUES ($1, $2, 1)
                    ON CONFLICT (category_name) DO UPDATE SET
                    total_revenue = category_metrics_view.total_revenue + EXCLUDED.total_revenue,
                    total_orders = category_metrics_view.total_orders + 1
                `, [item.category, itemRevenue]);
            }
        }
        
        const eventDate = new Date(timestamp);
        eventDate.setMinutes(0, 0, 0);
        
        await client.query(`
            INSERT INTO hourly_sales_view (hour_timestamp, total_orders, total_revenue)
            VALUES ($1, 1, $2)
            ON CONFLICT (hour_timestamp) DO UPDATE SET
            total_orders = hourly_sales_view.total_orders + 1,
            total_revenue = hourly_sales_view.total_revenue + EXCLUDED.total_revenue
        `, [eventDate, total]);
        
        await client.query(`
            UPDATE sync_status 
            SET last_processed_event_timestamp = $1 
            WHERE id = 1 AND (last_processed_event_timestamp IS NULL OR last_processed_event_timestamp < $1)
        `, [timestamp]);

        await client.query('COMMIT');
        console.log(`Successfully processed OrderCreated event ${eventId} (Order ${orderId})`);
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

async function processProductCreated(payload) {
    const { eventId, productId, name, category, price, stock, timestamp } = payload;
    const client = await db.getClient();
    try {
        await client.query('BEGIN');
        
        const checkRes = await client.query('SELECT 1 FROM processed_events WHERE id = $1', [eventId]);
        if (checkRes.rowCount > 0) {
            await client.query('ROLLBACK');
            return;
        }

        await client.query('INSERT INTO processed_events (id) VALUES ($1)', [eventId]);
        
        await client.query(`
            INSERT INTO product_sales_view (product_id, total_quantity_sold, total_revenue, order_count)
            VALUES ($1, 0, 0, 0)
            ON CONFLICT DO NOTHING
        `, [productId]);

        await client.query(`
            UPDATE sync_status 
            SET last_processed_event_timestamp = $1 
            WHERE id = 1 AND (last_processed_event_timestamp IS NULL OR last_processed_event_timestamp < $1)
        `, [timestamp]);

        await client.query('COMMIT');
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

module.exports = {
    processOrderCreated,
    processProductCreated
};
