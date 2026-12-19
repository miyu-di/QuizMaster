const express = require('express');
const { register, login, logout, forgotPassword, resetPassword } = require('../controllers/authController');
const validateBody = require('../middlewares/validateBody');
const {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema
} = require('../validators/authValidators');

const router = express.Router();

/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     tags: [Auth]
 *     summary: Register a user and immediately sign them in
 *     description: Registration creates the account, sets the HttpOnly JWT cookie, and returns the public user object (without password).
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, password]
 *             properties:
 *               name: { type: string, minLength: 1, maxLength: 32, example: Alex }
 *               email: { type: string, format: email, example: alex@example.com }
 *               password: { type: string, minLength: 8, maxLength: 64, example: safe-demo-password }
 *     responses:
 *       201:
 *         description: User created and cookie set.
 *         headers:
 *           Set-Cookie:
 *             schema: { type: string }
 *             description: HttpOnly JWT cookie named token.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 user: { $ref: '#/components/schemas/PublicUser' }
 *       400:
 *         description: Validation failed.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       409:
 *         description: Email already registered.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.post('/register', validateBody(registerSchema), register);

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     tags: [Auth]
 *     summary: Log in and set the JWT cookie
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email: { type: string, format: email, example: alex@example.com }
 *               password: { type: string, minLength: 8, maxLength: 64, example: safe-demo-password }
 *     responses:
 *       200:
 *         description: Login succeeded and cookie was set.
 *         headers:
 *           Set-Cookie:
 *             schema: { type: string }
 *             description: HttpOnly JWT cookie named token.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 user: { $ref: '#/components/schemas/PublicUser' }
 *       400:
 *         description: Validation failed.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: Email or password is incorrect.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.post('/login', validateBody(loginSchema), login);

/**
 * @swagger
 * /api/auth/logout:
 *   post:
 *     tags: [Auth]
 *     summary: Log out by clearing the JWT cookie
 *     responses:
 *       200:
 *         description: Cookie cleared.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message: { type: string, example: Logged out successfully }
 */
router.post('/logout', logout);

/**
 * @swagger
 * /api/auth/forgot-password:
 *   post:
 *     tags: [Auth]
 *     summary: Request a password reset email
 *     description: |
 *       Public. If an account with this email exists, a one-time link to the frontend page
 *       `/auth/reset-password?token=...` is emailed to it (valid for 60 minutes; a new request
 *       cancels the previous link). The response is the same whether the account exists or not,
 *       so it cannot be used to find out who is registered.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email: { type: string, format: email, example: alex@example.com }
 *     responses:
 *       200:
 *         description: Request accepted.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message: { type: string, example: If an account with this email exists, a password reset link has been sent to it }
 *       400:
 *         description: Invalid email.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.post('/forgot-password', validateBody(forgotPasswordSchema), forgotPassword);

/**
 * @swagger
 * /api/auth/reset-password:
 *   post:
 *     tags: [Auth]
 *     summary: Set a new password with the token from the reset email
 *     description: |
 *       Public. The token from the link is single-use: after a successful reset it stops working.
 *       The user is not signed in automatically and has to log in with the new password.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [token, newPassword]
 *             properties:
 *               token: { type: string, description: Token from the `token` query parameter of the emailed link }
 *               newPassword: { type: string, minLength: 8, maxLength: 64, example: new-safe-password }
 *     responses:
 *       200:
 *         description: Password updated.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message: { type: string, example: Password has been reset successfully }
 *       400:
 *         description: Validation failed, or the token is invalid, already used or expired.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.post('/reset-password', validateBody(resetPasswordSchema), resetPassword);

module.exports = router;
