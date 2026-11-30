import rateLimit from 'express-rate-limit'

// General limit per IP. Default 1000 / 15 min (an admin dashboard makes many calls).
// Set API_MAX=5 in .env if you want to trigger the limit quickly for a screenshot.
const apiMax = Number(process.env.API_MAX) || 1000

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: apiMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests. Please try again in 15 minutes.' },
})

// Only FAILED logins count, so normal use is never blocked.
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many login attempts. Please try again in 15 minutes.' },
})
