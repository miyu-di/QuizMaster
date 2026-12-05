const Joi = require('joi');
const { paginationFields } = require('./paginationValidators');

// GET /api/reviews: page від 1, limit 4–8 (за замовчуванням 4) — як в інших колекціях.
const listReviewsSchema = Joi.object({
  page: paginationFields.page,
  limit: paginationFields.limit
});

module.exports = { listReviewsSchema };
