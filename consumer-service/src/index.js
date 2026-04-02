const amqp = require('amqplib');
const { processOrderCreated, processProductCreated } = require('./processor');

async function start() {
    try {
        const connection = await amqp.connect(process.env.BROKER_URL);
        const channel = await connection.createChannel();
        
        await channel.assertExchange('events', 'topic', { durable: true });
        
        const q = await channel.assertQueue('analytics-consumer-queue', { durable: true });
        await channel.bindQueue(q.queue, 'events', 'order-events');
        await channel.bindQueue(q.queue, 'events', 'product-events');
        
        console.log("Consumer Service started. Listening for events...");
        
        channel.prefetch(10);
        
        channel.consume(q.queue, async (msg) => {
            if (msg !== null) {
                try {
                    const payload = JSON.parse(msg.content.toString());
                    
                    if (payload.eventType === 'OrderCreated') {
                        await processOrderCreated(payload);
                    } else if (payload.eventType === 'ProductCreated') {
                        await processProductCreated(payload);
                    } else {
                        console.log("Unknown event type:", payload.eventType);
                    }
                    
                    channel.ack(msg);
                } catch (err) {
                    console.error("Error processing message:", err);
                    setTimeout(() => channel.nack(msg, false, true), 5000); 
                }
            }
        });
    } catch (err) {
        console.error("RabbitMQ connection error:", err);
        setTimeout(start, 5000);
    }
}

start();
