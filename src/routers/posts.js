import { Router } from "express";
import * as posts from "../controllers/posts.js";
import { validateId, validatePost } from "../middleware/validation.js";

export const postsRouter = Router();
postsRouter.get("/", posts.listPosts);
postsRouter.post("/", validatePost, posts.createPost);
postsRouter.delete("/:id", validateId, posts.deletePost);
