import jwt from "jsonwebtoken";

import User from "../models/user.model.js";
import { USER_ROLES } from "../constants.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const createAccessToken = (userId) => {
    const secret = process.env.ACCESS_TOKEN_SECRET;

    if (!secret) {
        throw new Error("ACCESS_TOKEN_SECRET is missing from backend/.env");
    }

    return jwt.sign(
        { sub: userId.toString() },
        secret,
        {
            expiresIn: process.env.ACCESS_TOKEN_EXPIRY || "1d",
            algorithm: "HS256",
        }
    );
};

const getPublicUser = (user) => ({
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
});

const registerUser = asyncHandler(async (req, res) => {
    const { name, email, password } = req.body;

    const existingUser = await User.findOne({ email });

    if (existingUser) {
        throw new ApiError(409, "An account with this email already exists");
    }

    // Public signup se har user fan hi banta hai.
    // Request body se bheja gaya role yahan use nahi hota.
    const user = await User.create({
        name,
        email,
        password,
        role: USER_ROLES.FAN,
    });

    const token = createAccessToken(user._id);

    return res.status(201).json({
        token,
        user: getPublicUser(user),
    });
});

const loginUser = asyncHandler(async (req, res) => {
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select("+password");

    if (!user || !(await user.isPasswordCorrect(password))) {
        throw new ApiError(401, "Invalid email or password");
    }

    const token = createAccessToken(user._id);

    return res.status(200).json({
        token,
        user: getPublicUser(user),
    });
});

const getCurrentUser = asyncHandler(async (req, res) => {
    return res.status(200).json({
        user: getPublicUser(req.user),
    });
});

export { registerUser, loginUser, getCurrentUser };