process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.CLIENT_URL = 'http://localhost:5173';

// Cloudinary не викликаємо: підміняємо завантаження й видалення файлу.
jest.mock('../src/helpers/uploadImage', () => ({
  uploadImage: jest.fn(),
  deleteImage: jest.fn()
}));

const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../src/app');
const swaggerSpec = require('../src/config/swagger');
const { uploadImage, deleteImage } = require('../src/helpers/uploadImage');
const Quiz = require('../src/models/Quiz');
const Question = require('../src/models/Question');
const User = require('../src/models/User');
const { collectErrors, responseSchema } = require('./helpers/matchesSchema');

const ROUTE = '/api/questions/{id}/image';
const IMAGE_URL = 'https://res.cloudinary.com/demo/image/upload/quizmaster/questions/abc123.png';
const PUBLIC_ID = 'quizmaster/questions/abc123';

let mongod;
let owner;
let stranger;
let quiz;

function expectMatchesSwagger(body, method, status) {
  const errors = collectErrors(body, responseSchema(swaggerSpec, ROUTE, method, status), swaggerSpec);
  expect(errors).toEqual([]);
}

async function signUp(name, email) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ name, email, password: 'password123' });
  expect(res.status).toBe(201);
  return agent;
}

function seedQuestion(overrides = {}) {
  return Question.create({
    quiz: quiz._id,
    type: 'single-choice',
    description: 'What is the capital of France?',
    answers: [
      { id: 'a', text: 'Paris' },
      { id: 'b', text: 'Rome' }
    ],
    validAnswer: 'a',
    ...overrides
  });
}

const seedQuestionWithImage = () => seedQuestion({ image: IMAGE_URL, imagePublicId: PUBLIC_ID });

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

beforeEach(async () => {
  jest.clearAllMocks();
  await Promise.all([Quiz.deleteMany({}), Question.deleteMany({}), User.deleteMany({})]);
  owner = await signUp('Owner', 'owner@example.com');
  stranger = await signUp('Stranger', 'stranger@example.com');
  quiz = (await owner.post('/api/quizzes').send({ quizTheme: 'Geography' })).body.quiz;
});

describe('POST /api/questions/:id/image', () => {
  it('stores both the image URL and the Cloudinary public_id', async () => {
    uploadImage.mockResolvedValue({ url: IMAGE_URL, publicId: PUBLIC_ID });
    const question = await seedQuestion();

    const res = await owner
      .post(`/api/questions/${question._id}/image`)
      .attach('image', Buffer.from('fake-png'), { filename: 'photo.png', contentType: 'image/png' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ image: IMAGE_URL });

    const saved = await Question.findById(question._id);
    expect(saved.image).toBe(IMAGE_URL);
    expect(saved.imagePublicId).toBe(PUBLIC_ID);
  });
});

describe('DELETE /api/questions/:id/image', () => {
  it('clears the URL and public_id, deletes the file from Cloudinary and matches the Swagger schema', async () => {
    const question = await seedQuestionWithImage();

    const res = await owner.delete(`/api/questions/${question._id}/image`);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Question image deleted successfully');
    expect(res.body.question).toMatchObject({ _id: String(question._id), image: '' });
    expect(res.body.question).not.toHaveProperty('imagePublicId');
    expectMatchesSwagger(res.body, 'delete', '200');

    expect(deleteImage).toHaveBeenCalledTimes(1);
    expect(deleteImage).toHaveBeenCalledWith(PUBLIC_ID);

    const saved = await Question.findById(question._id);
    expect(saved.image).toBe('');
    expect(saved.imagePublicId).toBeNull();
  });

  it('returns 403 for a user who is not the quiz owner and leaves the image untouched', async () => {
    const question = await seedQuestionWithImage();

    const res = await stranger.delete(`/api/questions/${question._id}/image`);

    expect(res.status).toBe(403);
    expectMatchesSwagger(res.body, 'delete', '403');
    expect(deleteImage).not.toHaveBeenCalled();

    const saved = await Question.findById(question._id);
    expect(saved.image).toBe(IMAGE_URL);
    expect(saved.imagePublicId).toBe(PUBLIC_ID);
  });

  it('returns 401 without a cookie', async () => {
    const question = await seedQuestionWithImage();

    const res = await request(app).delete(`/api/questions/${question._id}/image`);

    expect(res.status).toBe(401);
    expectMatchesSwagger(res.body, 'delete', '401');
    expect(deleteImage).not.toHaveBeenCalled();
  });

  it('returns 400 for an invalid id and 404 for a missing question', async () => {
    const invalid = await owner.delete('/api/questions/not-an-id/image');
    const missing = await owner.delete(`/api/questions/${new mongoose.Types.ObjectId()}/image`);

    expect(invalid.status).toBe(400);
    expect(missing.status).toBe(404);
    expectMatchesSwagger(missing.body, 'delete', '404');
  });

  it('returns 404 when the question has no image', async () => {
    const question = await seedQuestion();

    const res = await owner.delete(`/api/questions/${question._id}/image`);

    expect(res.status).toBe(404);
    expect(deleteImage).not.toHaveBeenCalled();
  });

  it('keeps the record when Cloudinary fails, so the request can be repeated', async () => {
    deleteImage.mockRejectedValueOnce(new Error('Cloudinary is down'));
    const question = await seedQuestionWithImage();

    const failed = await owner.delete(`/api/questions/${question._id}/image`);

    expect(failed.status).toBe(502);
    expectMatchesSwagger(failed.body, 'delete', '502');
    const afterFailure = await Question.findById(question._id);
    expect(afterFailure.image).toBe(IMAGE_URL);
    expect(afterFailure.imagePublicId).toBe(PUBLIC_ID);

    const retry = await owner.delete(`/api/questions/${question._id}/image`);

    expect(retry.status).toBe(200);
    expect((await Question.findById(question._id)).image).toBe('');
  });

  it('clears a legacy image without public_id without calling Cloudinary', async () => {
    const question = await seedQuestion({ image: IMAGE_URL });

    const res = await owner.delete(`/api/questions/${question._id}/image`);

    expect(res.status).toBe(200);
    expect(deleteImage).not.toHaveBeenCalled();
    expect((await Question.findById(question._id)).image).toBe('');
  });
});
