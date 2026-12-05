const Joi = require("joi");
const createError = require("http-errors");
const Review = require("../models/Review");
const Quiz = require("../models/Quiz");
const { DEFAULT_AVATAR_URL } = require("../config/constants");
const { getSkip, hasMorePages } = require("../helpers/pagination");

const createReviewSchema = Joi.object({
  quizId: Joi.string().hex().length(24).required(),
  name: Joi.string().trim().min(1).max(32).required(),
  avatar: Joi.string().uri().allow("", null),
  rate: Joi.number().min(0).max(5).required(),
  comment: Joi.string().trim().min(8).max(256).required(),
});

const createReview = async (req, res, next) => {
  try {
    const { error, value } = createReviewSchema.validate(req.body);
    if (error) throw createError(400, error.message);

    const { quizId, name, avatar, rate, comment } = value;

    const quizExists = await Quiz.exists({ _id: quizId });
    if (!quizExists) throw createError(404, "Quiz not found");

    const review = await Review.create({
      quiz: quizId,
      name,
      avatar: avatar || DEFAULT_AVATAR_URL,
      rate,
      comment,
    });

    const quiz = await Quiz.findByIdAndUpdate(
      quizId,
      [
        {
          $set: {
            rating: {
              $divide: [
                {
                  $add: [
                    {
                      $multiply: [
                        { $ifNull: ["$rating", 0] },
                        { $ifNull: ["$reviewsCount", 0] },
                      ],
                    },
                    rate,
                  ],
                },
                { $add: [{ $ifNull: ["$reviewsCount", 0] }, 1] },
              ],
            },
            reviewsCount: { $add: [{ $ifNull: ["$reviewsCount", 0] }, 1] },
          },
        },
      ],
      { new: true },
    );

    res.status(201).json({
      review,
      rating: quiz.rating,
      reviewsCount: quiz.reviewsCount,
    });
  } catch (error) {
    next(error);
  }
};

const getReviews = async (req, res, next) => {
  try {
    const { page, limit } = req.validatedQuery;

    const [reviews, total] = await Promise.all([
      Review.find()
        .sort({ createdAt: -1, _id: -1 })
        .skip(getSkip({ page, limit }))
        .limit(limit),
      Review.countDocuments(),
    ]);

    res.json({ reviews, total, hasMore: hasMorePages({ page, limit, total }) });
  } catch (error) {
    next(error);
  }
};

module.exports = { createReview, getReviews };
