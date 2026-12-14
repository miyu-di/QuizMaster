const express = require('express');
const authenticate = require('../middlewares/authenticate');
const validateBody = require('../middlewares/validateBody');
const validateObjectId = require('../middlewares/validateObjectId');
const { uploadSingle } = require("../middlewares/upload");
const {
  updateQuestion,
  deleteQuestion,
  uploadQuestionImage,
  deleteQuestionImage,
} = require("../controllers/questionsController");
const { updateQuestionSchema } = require('../validators/questionValidators');

const router = express.Router();

/**
 * @swagger
 * /api/questions/{id}:
 *   patch:
 *     tags: [Questions]
 *     summary: Update a question (quiz owner only)
 *     description: |
 *       At least one field is required. `validAnswer` must match the id of one of the answers
 *       (the new ones if `answers` is sent, otherwise the stored ones).
 *     security:
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               type: { type: string, enum: [single-choice, true-false] }
 *               time: { type: integer, minimum: 0, maximum: 3600 }
 *               description: { type: string, minLength: 8, maxLength: 128 }
 *               answers:
 *                 type: array
 *                 minItems: 2
 *                 maxItems: 6
 *                 items:
 *                   type: object
 *                   required: [id, text]
 *                   properties:
 *                     id: { type: string, maxLength: 64 }
 *                     text: { type: string, minLength: 1, maxLength: 128 }
 *               validAnswer: { type: string }
 *     responses:
 *       200:
 *         description: Updated question.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 question: { $ref: '#/components/schemas/Question' }
 *       400:
 *         description: Invalid id, empty body or validation failed (including validAnswer not matching any answer).
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: Not authenticated.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       403:
 *         description: The quiz of this question belongs to another user.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       404:
 *         description: Question not found.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *   delete:
 *     tags: [Questions]
 *     summary: Delete a question (quiz owner only)
 *     description: The question image, if any, is not removed from Cloudinary; use `DELETE /api/questions/{id}/image` first.
 *     security:
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Question deleted.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message: { type: string, example: Question deleted successfully }
 *                 id: { type: string }
 *       400:
 *         description: Invalid id.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: Not authenticated.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       403:
 *         description: The quiz of this question belongs to another user.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       404:
 *         description: Question not found.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.patch('/:id', authenticate, validateObjectId('id'), validateBody(updateQuestionSchema), updateQuestion);
router.delete('/:id', authenticate, validateObjectId('id'), deleteQuestion);

/**
 * @swagger
 * /api/questions/{id}/image:
 *   post:
 *     tags: [Questions]
 *     summary: Upload question image (jpg/png/webp, max 2 MB)
 *     security:
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               image: { type: string, format: binary }
 *     responses:
 *       200:
 *         description: URL of the uploaded image.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 image: { type: string }
 *       400:
 *         description: Invalid id, missing file, wrong type or file is too large.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: Not authenticated.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       403:
 *         description: The quiz of this question belongs to another user.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       404:
 *         description: Question not found.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *   delete:
 *     tags: [Questions]
 *     summary: Delete question image (quiz owner only)
 *     description: |
 *       Clears the image URL of the question and deletes the file from Cloudinary
 *       using the stored `public_id`. If Cloudinary fails, the question is left unchanged.
 *     security:
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Image deleted.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message: { type: string, example: Question image deleted successfully }
 *                 question: { $ref: '#/components/schemas/Question' }
 *       400:
 *         description: Invalid id.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: Not authenticated.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       403:
 *         description: The quiz of this question belongs to another user.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       404:
 *         description: Question not found or it has no image.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       502:
 *         description: Cloudinary failed to delete the file.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.post('/:id/image', authenticate, validateObjectId('id'), uploadSingle('image'), uploadQuestionImage);
router.delete('/:id/image', authenticate, validateObjectId('id'), deleteQuestionImage);


module.exports = router;
