const express = require('express');
const routes = require('./routes');

const app = express();
app.use(express.json());

app.use('/api', routes);

app.get('/health', (req, res) => res.status(200).send('OK'));

const PORT = process.env.PORT || 8081;

app.listen(PORT, () => {
    console.log(`Query Service running on port ${PORT}`);
});
