import jwt from "jsonwebtoken";
import mongoose from "mongoose";

import User from "../models/user.model.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const verifyJWT = asyncHandler(async (req, res, next) => {
    const authorization = req.get("authorization");
    const bearerToken = authorization?.match(/^Bearer\s+(.+)$/i);

    if (!bearerToken) {
        throw new ApiError(401, "Bearer token is required");
    }

    const secret = process.env.ACCESS_TOKEN_SECRET;

    if (!secret) {
        throw new Error("ACCESS_TOKEN_SECRET is missing from backend/.env");
    }

    let decodedToken;

    try {
        decodedToken = jwt.verify(bearerToken[1], secret, {
            algorithms: ["HS256"],
        });
    } catch {
        throw new ApiError(401, "Invalid or expired token");
    }

    if (
        !decodedToken.sub ||
        !mongoose.isValidObjectId(decodedToken.sub)
    ) {
        throw new ApiError(401, "Invalid or expired token");
    }

    // Database se latest user aur role lete hain; token mein role par bharosa nahi karte.
    const user = await User.findById(decodedToken.sub);

    if (!user) {
        throw new ApiError(401, "User no longer exists");
    }

    req.user = user;
    next();
});

export { verifyJWT };