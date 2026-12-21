import { ApiError } from "../utils/ApiError.js";

const errorHandler = (err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    let statusCode = 500;
    let message = "Internal server error";
    let errors = [];

    if (err instanceof ApiError) {
        statusCode = err.statusCode;
        message = err.message;
        errors = err.errors;
    }

    if (err.name === "CastError") {
        statusCode = 400;
        message = "Invalid ID";
    }

    if (err.name === "ValidationError") {
        statusCode = 400;
        message = "Validation failed";

        errors = Object.values(err.errors).map((error) => error.message);
    }

    if (err.code === 11000) {
        statusCode = 409;
        message = "Record already exists";
    }

    if (err.type === "entity.parse.failed") {
        statusCode = 400;
        message = "Invalid JSON format";
    }

    if (err.type === "entity.too.large") {
        statusCode = 413;
        message = "Request body is too large";
    }

    if (statusCode >= 500) {
        console.error(err);
    }

    return res.status(statusCode).json({
        success: false,
        statusCode,
        message,
        errors,
    });
};

export { errorHandler };