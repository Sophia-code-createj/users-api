import { Router } from "express";
import * as users from "../controllers/users.js";
import { validateId, validateProfile } from "../middleware/validation.js";

export const usersRouter = Router();
// Keep literal paths ahead of the numeric ID route.
usersRouter.get("/profiles", users.listUsers);
usersRouter.get("/me", users.getMyProfile);
usersRouter.get("/", users.listUsers);
usersRouter.get("/:id", validateId, users.getUser);
usersRouter.post("/", validateProfile, users.createUser);
usersRouter.put("/:id", validateProfile, users.updateUser);
usersRouter.delete("/:id", validateId, users.deleteUser);
