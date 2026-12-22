import { ApiError } from "../utils/ApiError.js";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const getRequestBody = (body) => {
    if (body && typeof body === "object" && !Array.isArray(body)) {
        return body;
    }

    return {};
};

const validateSignup = (req, res, next) => {
    const body = getRequestBody(req.body);
    const { name, email, password } = body;
    const errors = [];

    if (
        typeof name !== "string" ||
        name.trim().length < 2 ||
        name.trim().length > 50
    ) {
        errors.push("Name must be between 2 and 50 characters");
    }

    if (typeof email !== "string" || !emailPattern.test(email.trim())) {
        errors.push("Please provide a valid email address");
    }

    if (
        typeof password !== "string" ||
        password.length < 8 ||
        Buffer.byteLength(password, "utf8") > 72
    ) {
        errors.push("Password must be at least 8 characters and no more than 72 bytes");
    }

    if (errors.length > 0) {
        return next(new ApiError(400, "Invalid signup details", errors));
    }

    req.body = {
        ...body,
        name: name.trim(),
        email: email.trim().toLowerCase(),
    };

    next();
};

const validateLogin = (req, res, next) => {
    const body = getRequestBody(req.body);
    const { email, password } = body;
    const errors = [];

    if (typeof email !== "string" || !emailPattern.test(email.trim())) {
        errors.push("Please provide a valid email address");
    }

    if (
        typeof password !== "string" ||
        password.length < 8 ||
        Buffer.byteLength(password, "utf8") > 72
    ) {
        errors.push("Please provide a valid password");
    }

    if (errors.length > 0) {
        return next(new ApiError(400, "Invalid login details", errors));
    }

    req.body = {
        ...body,
        email: email.trim().toLowerCase(),
    };

    next();
};

export { validateSignup, validateLogin };