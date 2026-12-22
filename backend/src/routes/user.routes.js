import { Router } from "express";

import {
    registerUser,
    loginUser,
    getCurrentUser,
} from "../controllers/user.controller.js";

import {
    validateSignup,
    validateLogin,
} from "../middlewares/validate.middleware.js";

import { verifyJWT } from "../middlewares/auth.middleware.js";

const router = Router();

router.route("/signup").post(validateSignup, registerUser);
router.route("/login").post(validateLogin, loginUser);

// Token check karne ke liye helpful protected endpoint.
router.route("/me").get(verifyJWT, getCurrentUser);

export default router;