import dns from "dns";

// ✅ Force IPv4 globally (Node 18+)
dns.setDefaultResultOrder("ipv4first");

import "dotenv/config";
import express from "express";
import cors from "cors";
import { authRouter } from "./routes/auth.routes";

const app = express();

// 🚨 CRITICAL: Railway controls the port
const port = Number(process.env.PORT);

if (!port) {
  console.error("PORT is not defined by the environment");
  process.exit(1);
}

app.use(cors());
app.use(express.json());

app.get("/", (_req, res) => {
  res.status(200).send("OK");
});

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "api" });
});

app.use("/auth", authRouter);

// 🚨 CRITICAL: bind to 0.0.0.0
app.listen(port, "0.0.0.0", () => {
  console.log(`API server listening on port ${port}`);
});
