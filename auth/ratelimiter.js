const rateLimit = require("express-rate-limit");

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: {
    error: "Terlalu banyak request, coba lagi nanti"
    },
    standardHeaders: true,
    legacyHeaders: false
});

module.exports = apiLimiter;