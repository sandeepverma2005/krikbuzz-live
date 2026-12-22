import { ApiError } from "../utils/ApiError.js";
import { PREDICTION_BUCKETS } from "../constants.js";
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

const validatePrediction = (req, res, next) => {
    const { innings, over, bucket } = req.body || {};
    const errors = [];

    if (!Number.isSafeInteger(innings) || innings < 1) {
        errors.push("innings must be a positive integer");
    }

    if (!Number.isSafeInteger(over) || over < 1) {
        errors.push("over must be a positive integer");
    }

    if (!PREDICTION_BUCKETS.includes(bucket)) {
        errors.push('bucket must be "0-5", "6-10", or "11+"');
    }

    if (errors.length > 0) {
        return next(new ApiError(400, "Invalid prediction details", errors));
    }

    next();
};

const validateChatMessage = (req, res, next) => {
    const body = getRequestBody(req.body);
    const text = body.text;

    if (typeof text !== "string" || text.trim().length === 0) {
        return next(new ApiError(400, "Chat text is required"));
    }

    const cleanText = text.trim();

    if (cleanText.length > 500) {
        return next(
            new ApiError(400, "Chat text must be 500 characters or fewer")
        );
    }

    req.body = {
        ...body,
        text: cleanText,
    };

    next();
};

const validateAskQuestion = (req, res, next) => {
    const body = getRequestBody(req.body);

    if (typeof body.question !== "string") {
        return next(new ApiError(400, "Question is required"));
    }

    const question = body.question.trim();

    if (question.length < 2 || question.length > 300) {
        return next(
            new ApiError(400, "Question must be between 2 and 300 characters")
        );
    }

    req.body = {
        ...body,
        question,
    };

    next();
};

export {
    validateSignup,
    validateLogin,
    validatePrediction,
    validateChatMessage,
    validateAskQuestion,
};