import { USER_ROLES } from "../constants.js";
import { ApiError } from "../utils/ApiError.js";

const requireAdmin = (req, res, next) => {
    if (!req.user) {
        return next(new ApiError(401, "Authentication is required"));
    }

    if (req.user.role !== USER_ROLES.ADMIN) {
        return next(new ApiError(403, "Admin access is required"));
    }

    next();
};

export { requireAdmin };