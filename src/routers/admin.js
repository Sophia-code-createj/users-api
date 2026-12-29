import { Router } from "express";
import { stats } from "../controllers/admin.js";
import { requireAdmin } from "../middleware/auth.js";

export const adminRouter = Router();
adminRouter.use(requireAdmin);
adminRouter.get("/stats", stats);
