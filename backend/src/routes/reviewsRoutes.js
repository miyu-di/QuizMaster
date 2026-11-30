const express = require("express");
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
 *     summary: Get all reviews, newest first
 *     responses:
 *       200: { description: List of reviews }
 */

router.post("/", createReview);
router.get("/", getReviews);

module.exports = router;