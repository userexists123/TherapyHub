import "dotenv/config";
import express from "express";
import cors from "cors";
import { authRouter } from "./routes/auth.routes";

const app = express();
const port = Number(process.env.PORT);

if (!port) {
  throw new Error("PORT is not defined");
}

app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "api" });
});

app.use("/auth", authRouter);

app.listen(port, () => {
  console.log(`API server listening on port ${port}`);
});
