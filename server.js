const express = require("express");
const WebSocket = require("ws");

const app = express();
app.use(express.json());

let latestData = null;

// отримуємо дані з iPhone
app.post("/data", (req, res) => {
    latestData = req.body;
    console.log("DATA:", JSON.stringify(latestData, null, 2));
    res.sendStatus(200);
});

// WebSocket сервер
const wss = new WebSocket.Server({ port: 8080 });

wss.on("connection", (ws) => {
    console.log("Client connected");

    setInterval(() => {
        if (latestData) {
            ws.send(JSON.stringify(latestData));
        }
    }, 50); // кожні 50 мс
});

app.listen(3000, () => {
    console.log("HTTP server running on port 3000");
});