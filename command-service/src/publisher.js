const amqp = require('amqplib');
const db = require('./db');

let channel = null;

async function connectRabbitMQ() {
    try {
        const connection = await amqp.connect(process.env.BROKER_URL);
        channel = await connection.createChannel();
        await channel.assertExchange('events', 'topic', { durable: true });
        console.log("Connected to RabbitMQ");
    } catch (err) {
        console.error("RabbitMQ connection error:", err);
        setTimeout(connectRabbitMQ, 5000);
    }
}

async function publishOutboxEvents() {
    if (!channel) return;
    
    try {
        const res = await db.query(`
            SELECT id, topic, payload FROM outbox 
            WHERE published_at IS NULL 
            ORDER BY created_at ASC LIMIT 50
        `);
        
        for (const row of res.rows) {
            const { id, topic, payload } = row;
            payload.eventId = id;
            const success = channel.publish('events', topic, Buffer.from(JSON.stringify(payload)), { persistent: true });
            if (success) {
                await db.query(`UPDATE outbox SET published_at = NOW() WHERE id = $1`, [id]);
            }
        }
    } catch (err) {
        console.error("Error publishing outbox events:", err);
    }
}

function startPublisher() {
    connectRabbitMQ().then(() => {
        setInterval(publishOutboxEvents, 1000);
    });
}

module.exports = { startPublisher };
