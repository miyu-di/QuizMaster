const express = require("express");
const validateQuery = require("../middlewares/validateQuery");
const { listReviewsSchema } = require("../validators/reviewValidators");
const {
  createReview,
  getReviews,
} = require("../controllers/reviewsController");

const router = express.Router();

/**
 * @swagger
 * /api/reviews:
 *   post:
 *     tags: [Reviews]
 *     summary: Add a review and recalculate the quiz rating
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [quizId, name, rate, comment]
 *             properties:
 *               quizId: { type: string }
 *               name: { type: string, minLength: 1, maxLength: 32 }
 *               avatar: { type: string, format: uri }
 *               rate: { type: number, minimum: 0, maximum: 5 }
 *               comment: { type: string, minLength: 8, maxLength: 256 }
 *     responses:
 *       201: { description: Created review with new quiz rating and reviewsCount }
 *       400: { description: Validation error }
 *       404: { description: Quiz not found }
 *   get:
 *     tags: [Reviews]
 *     summary: Get reviews, newest first (paginated)
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 4, maximum: 8, default: 4 }
 *     responses:
 *       200:
 *         description: A page of reviews with the total number of reviews.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 reviews:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       _id: { type: string }
 *                       quiz: { type: string }
 *                       name: { type: string }
 *                       avatar: { type: string }
 *                       rate: { type: number }
 *                       comment: { type: string }
 *                       createdAt: { type: string, format: date-time }
 *                 total: { type: integer, description: Total number of reviews }
 *                 hasMore: { type: boolean, description: Whether there are more reviews after this page }
 *       400:
 *         description: Invalid page or limit.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */

router.post("/", createReview);
router.get("/", validateQuery(listReviewsSchema), getReviews);

module.exports = router;