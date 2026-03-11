import { Router } from "express";
import { register, login, logout, me, getcsrf } from "../controllers/auth.controller";

export const authRouter = Router();

authRouter.post("/register", register);
authRouter.post("/login", login);
authRouter.post("/logout", logout);
authRouter.get("/me", me);
authRouter.get("/csrf", getcsrf);