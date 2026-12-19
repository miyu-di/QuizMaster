const mongoose = require('mongoose');

const resultSchema = new mongoose.Schema(
  {
    quiz: { type: mongoose.Schema.Types.ObjectId, ref: 'Quiz', required: true },
    correctAnswers: { type: Number, required: true, min: 0 },
    totalQuestions: { type: Number, required: true, min: 0 },
    date: { type: Date, default: Date.now }
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 32 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },
    avatarURL: { type: String, default: '' },
    favorites: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Quiz' }],
    results: { type: [resultSchema], default: [] },
    // Запит на зміну email, який очікує підтвердження. email змінюється лише після переходу за посиланням:
    // у базі лежить тільки SHA-256 хеш токена (сам токен є лише в листі на старий email).
    emailChange: {
      newEmail: { type: String, lowercase: true, trim: true },
      tokenHash: { type: String, index: { sparse: true } },
      expiresAt: { type: Date }
    },
    // Запит на відновлення паролю: так само зберігаємо лише SHA-256 хеш токена з листа.
    passwordReset: {
      tokenHash: { type: String, index: { sparse: true } },
      expiresAt: { type: Date }
    }
  },
  { timestamps: true, versionKey: false }
);

module.exports = mongoose.model('User', userSchema);
