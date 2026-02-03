import "dotenv/config";
import express from "express";

const app = express();

// 🚨 CRITICAL: no other imports yet
const port = Number(process.env.PORT);

if (!port) {
  console.error("PORT missing");
  process.exit(1);
}

// Absolute minimal route
app.get("/", (_req, res) => {
  console.log("Root health check hit");
  res.status(200).send("OK");
});

// DO NOT import auth, DB, knex, cors yet

app.listen(port, "0.0.0.0", () => {
  console.log("SERVER_STARTED", { port });
});
