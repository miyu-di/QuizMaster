const Joi = require('joi');

// Ті самі правила, що й у registerSchema/loginSchema.
const changeEmailSchema = Joi.object({
  newEmail: Joi.string().trim().email().lowercase().required()
});

// Старий пароль лише порівнюємо з хешем, тому обмежуємо тільки максимум; новий — 8–64 символи.
const changePasswordSchema = Joi.object({
  oldPassword: Joi.string().max(64).required(),
  newPassword: Joi.string().min(8).max(64).required()
});

const confirmEmailQuerySchema = Joi.object({
  token: Joi.string().trim().required()
});

module.exports = { changeEmailSchema, changePasswordSchema, confirmEmailQuerySchema };
