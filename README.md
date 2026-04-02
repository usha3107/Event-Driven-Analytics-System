# CQRS and Event-Driven Analytics System

## Architecture
This project implements a CQRS (Command Query Responsibility Segregation) pattern with an Event-Driven Architecture (EDA) to power an e-commerce analytics system.

- **Command Service:** Handles incoming requests for creating products and orders. Uses a PostgreSQL database (`write_db`). Implements the Transactional Outbox Pattern to guarantee at-least-once delivery of events.
- **Message Broker:** RabbitMQ routes events from the outbox to consumers asynchronously.
- **Consumer Service:** Listens to `ProductCreated` and `OrderCreated` events and idempotently updates the materialized views.
- **Query Service:** Provides low-latency read endpoints to query the materialized views from a separate database schema (`read_db`).

## Setup Instructions
The entire system is containerized with Docker.

1. Make sure Docker and Docker Compose are installed.
2. Run `docker-compose up --build -d` in the root directory.
3. The services will be fully functional once RabbitMQ and PostgreSQL are ready.

Services ports:
- Command Service: `http://localhost:8080`
- Query Service: `http://localhost:8081`

## API Endpoints
### Command Service
- `POST /api/products`: Create a product
    - Body: `{"name": "Laptop", "category": "Electronics", "price": 1000, "stock": 50}`
- `POST /api/orders`: Create an order
    - Body: `{"customerId": 1, "items": [{"productId": 1, "quantity": 1}]}`

### Query Service
- `GET /api/analytics/products/:productId/sales`: Total product revenue and stock
- `GET /api/analytics/categories/:category/revenue`: Total category revenue
- `GET /api/analytics/customers/:customerId/lifetime-value`: Total customer LTV
- `GET /api/analytics/sync-status`: Event processing lag
