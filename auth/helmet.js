const helmet = require('helmet');

const baseHelmet = helmet();
const csp = helmet.contentSecurityPolicy({
    directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "https://s3.eu-west-1.amazonaws.com"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "https://s3.eu-west-1.amazonaws.com"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"]
    }
});

module.exports = (req, res, next) => {
    baseHelmet(req, res, (err) => {
        if (err) return next(err);
        csp(req, res, next);
    });
};