const express = require("express");
const authenticate = require("../middlewares/authenticate");
const { uploadSingle } = require("../middlewares/upload");
const {
  getCurrentUser,
  updateProfile,
  getFavorites,
  addFavorite,
  removeFavorite,
  uploadAvatar,
  getUserStats,
  requestEmailChange,
  confirmEmailChange,
  changePassword
} = require("../controllers/usersController");
const validateQuery = require('../middlewares/validateQuery');
const validateBody = require('../middlewares/validateBody');
const { privateListSchema } = require('../validators/quizValidators');
const {
  changeEmailSchema,
  changePasswordSchema,
  confirmEmailQuerySchema
} = require('../validators/userValidators');

const router = express.Router();

/**
 * @swagger
 * /api/users/current:
 *   get:
 *     tags: [Users]
 *     summary: Get the currently authenticated user
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Public user data (password is never returned).
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 user: { $ref: '#/components/schemas/PublicUser' }
 *       401:
 *         description: Cookie missing, invalid, expired, or user not found.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.get("/current", authenticate, getCurrentUser);

/**
 * @swagger
 * /api/users:
 *   patch:
 *     tags: [Users]
 *     summary: Update the current user's profile (name, avatarURL)
 *     description: |
 *       At least one field is required. Other fields (for example `email` or `password`) are rejected
 *       with 400: use `POST /api/users/email` and `PATCH /api/users/password` for them.
 *       `avatarURL` may also be an empty string or null (clears the avatar).
 *     security:
 *       - cookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name: { type: string, minLength: 1, maxLength: 32 }
 *               avatarURL: { type: string, format: uri }
 *     responses:
 *       200:
 *         description: Updated public user data.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 user: { $ref: '#/components/schemas/PublicUser' }
 *       400:
 *         description: Validation error.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: Cookie missing, invalid, expired, or user not found.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.patch("/", authenticate, updateProfile);

/**
 * @swagger
 * /api/users/avatar:
 *   post:
 *     tags: [Users]
 *     summary: Upload user avatar (jpg, png or webp, max 2 MB)
 *     security:
 *       - cookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               avatar: { type: string, format: binary }
 *     responses:
 *       200:
 *         description: Updated user with new avatarURL
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 user: { $ref: '#/components/schemas/PublicUser' }
 *       400:
 *         description: Missing file, wrong type or too large
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: Unauthorized
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.post("/avatar", authenticate, uploadSingle("avatar"), uploadAvatar);

/**
 * @swagger
 * /api/users/favorites/{quizId}:
 *   post:
 *     tags: [Users]
 *     summary: Add a quiz to the current user's favorites
 *     security:
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: quizId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Updated list of favorite quiz ids (no duplicates).
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 favorites:
 *                   type: array
 *                   items: { type: string }
 *       400:
 *         description: Invalid quiz id.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: Cookie missing, invalid, expired, or user not found.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       404:
 *         description: Quiz not found.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *   delete:
 *     tags: [Users]
 *     summary: Remove a quiz from the current user's favorites
 *     security:
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: quizId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Updated favorites list
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 favorites:
 *                   type: array
 *                   items: { type: string }
 *       400:
 *         description: Invalid quiz id
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: Unauthorized
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.post("/favorites/:quizId", authenticate, addFavorite);
router.delete("/favorites/:quizId", authenticate, removeFavorite);

/**
 * @swagger
 * /api/users/favorites:
 *   get:
 *     tags: [Users]
 *     summary: Favorite quizzes of the current user
 *     description: |
 *       Private. The most recently added favorite comes first. Items have the same fields as
 *       `GET /api/quizzes/filter`; `isFavorite` is always true. Quizzes that no longer exist are skipped.
 *
 *       Pagination: `limit` 4-8 (default 8), `page` from 1. `total` is the number of favorites,
 *       `hasMore` is `page * limit < total`. No favorites: `quizzes: []`, `total: 0`.
 *     security:
 *       - cookieAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         description: Portion size (4-8).
 *         schema: { type: integer, minimum: 4, maximum: 8, default: 8 }
 *     responses:
 *       200:
 *         description: One portion of favorite quizzes
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [quizzes, total, hasMore]
 *               properties:
 *                 quizzes:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/FilteredQuiz' }
 *                 total: { type: integer, example: 3 }
 *                 hasMore: { type: boolean, example: false }
 *       400:
 *         description: Invalid query parameter
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: Not authenticated
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.get('/favorites', authenticate, validateQuery(privateListSchema), getFavorites);

/**
 * @swagger
 * /api/users/stats:
 *   get:
 *     tags: [Users]
 *     summary: Pass statistics of the current user (for UserStats on the home page)
 *     description: |
 *       Private. Calculated from the quiz results saved in the profile (one best result per quiz,
 *       see `POST /api/quizzes/{id}/stats`).
 *
 *       - `passedCount` - number of different quizzes the user has passed.
 *       - `successRate` - percentage of those quizzes passed successfully, rounded to an integer.
 *         A pass is successful when at least 50% of the answers are correct.
 *
 *       No results yet: `passedCount: 0`, `successRate: 0`.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Statistics of the current user.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [passedCount, successRate]
 *               properties:
 *                 passedCount: { type: integer, minimum: 0, example: 8 }
 *                 successRate: { type: integer, minimum: 0, maximum: 100, example: 75 }
 *       401:
 *         description: Not authenticated.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.get('/stats', authenticate, getUserStats);

/**
 * @swagger
 * /api/users/email:
 *   post:
 *     tags: [Users]
 *     summary: Request an email change (step 1 of 2)
 *     description: |
 *       Private. Accepts the new email and sends a confirmation link to the **current** email.
 *       The email of the account is **not** changed by this request: it changes only after the link
 *       from the letter is opened (`GET /api/users/email/confirm`). Until then the user keeps signing in
 *       with the old email.
 *
 *       - The new email must not be used by another account (409) and must differ from the current one (400).
 *       - The link is valid for 60 minutes and works once. A new request replaces the previous one,
 *         so the previous link stops working.
 *       - If the letter cannot be sent, no change request is kept and 502 is returned.
 *     security:
 *       - cookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [newEmail]
 *             properties:
 *               newEmail: { type: string, format: email, example: new-alex@example.com }
 *     responses:
 *       200:
 *         description: The confirmation link has been sent to the current email.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [message]
 *               properties:
 *                 message: { type: string, example: A confirmation link has been sent to your current email address }
 *       400:
 *         description: Invalid email, or it is the same as the current one.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: Not authenticated.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       409:
 *         description: The new email is already used by another account.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       502:
 *         description: The confirmation email could not be sent.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.post('/email', authenticate, validateBody(changeEmailSchema), requestEmailChange);

/**
 * @swagger
 * /api/users/email/confirm:
 *   get:
 *     tags: [Users]
 *     summary: Confirm an email change (step 2 of 2, the link from the letter)
 *     description: |
 *       Public; no cookie needed, because the letter can be opened in another browser. The random
 *       one-time `token` from the link is the proof. On success the email of the account becomes the
 *       requested one and the link stops working.
 *
 *       The new email is checked for uniqueness once more at this moment: if someone has taken it in the
 *       meantime, the email is not changed and 409 is returned.
 *     parameters:
 *       - in: query
 *         name: token
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Email changed.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [message, email]
 *               properties:
 *                 message: { type: string, example: Email has been changed successfully }
 *                 email: { type: string, format: email, example: new-alex@example.com }
 *       400:
 *         description: Token is missing, unknown, already used or expired.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       409:
 *         description: The requested email has been taken by another account in the meantime.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.get('/email/confirm', validateQuery(confirmEmailQuerySchema), confirmEmailChange);

/**
 * @swagger
 * /api/users/password:
 *   patch:
 *     tags: [Users]
 *     summary: Change the password of the current user
 *     description: |
 *       Private. Accepts the old and the new password. The old password is checked against the stored
 *       bcrypt hash; if it is wrong, the password is not changed and 400 is returned (not 401, because
 *       the user is authenticated: the error is in the submitted data). The new password must differ from the
 *       old one. The current session stays valid.
 *     security:
 *       - cookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [oldPassword, newPassword]
 *             properties:
 *               oldPassword: { type: string, maxLength: 64, example: safe-demo-password }
 *               newPassword: { type: string, minLength: 8, maxLength: 64, example: even-safer-password }
 *     responses:
 *       200:
 *         description: Password updated.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [message]
 *               properties:
 *                 message: { type: string, example: Password updated successfully }
 *       400:
 *         description: Old password is incorrect, validation failed, or the new password equals the old one.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: Not authenticated.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.patch('/password', authenticate, validateBody(changePasswordSchema), changePassword);

module.exports = router;
