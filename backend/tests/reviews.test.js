process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.CLIENT_URL = 'http://localhost:5173';

const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../src/app');
const swaggerSpec = require('../src/config/swagger');
const Review = require('../src/models/Review');
const { collectErrors, responseSchema } = require('./helpers/matchesSchema');

let mongod;

function expectMatchesSwagger(body, status = '200') {
  const errors = collectErrors(body, responseSchema(swaggerSpec, '/api/reviews', 'get', status), swaggerSpec);
  expect(errors).toEqual([]);
}

// Відгуки створюємо напряму в базі з різними createdAt: перший — найстарший.
async function seedReviews(count) {
  const quiz = new mongoose.Types.ObjectId();
  const docs = Array.from({ length: count }, (_, index) => ({
    quiz,
    name: `Reviewer ${index + 1}`,
    avatar: '',
    rate: 5,
    comment: `Comment number ${index + 1}`,
    createdAt: new Date(2026, 0, 1, 0, index + 1)
  }));
  await Review.insertMany(docs);
}

const names = (res) => res.body.reviews.map((review) => review.name);

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

beforeEach(async () => {
  await Review.deleteMany({});
});

describe('GET /api/reviews', () => {
  it('returns an empty page with total 0 when there are no reviews', async () => {
    const res = await request(app).get('/api/reviews');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ reviews: [], total: 0, hasMore: false });
    expectMatchesSwagger(res.body);
  });

  it('uses page 1 and limit 4 by default, newest first, and returns total', async () => {
    await seedReviews(10);

    const res = await request(app).get('/api/reviews');

    expect(res.status).toBe(200);
    expect(names(res)).toEqual(['Reviewer 10', 'Reviewer 9', 'Reviewer 8', 'Reviewer 7']);
    expect(res.body.total).toBe(10);
    expect(res.body.hasMore).toBe(true);
    expectMatchesSwagger(res.body);
  });

  it('respects page and limit and keeps total equal to the number of all reviews', async () => {
    await seedReviews(10);

    const second = await request(app).get('/api/reviews?page=2&limit=4');
    const last = await request(app).get('/api/reviews?page=2&limit=8');

    expect(names(second)).toEqual(['Reviewer 6', 'Reviewer 5', 'Reviewer 4', 'Reviewer 3']);
    expect(second.body.total).toBe(10);
    expect(second.body.hasMore).toBe(true);
    expect(names(last)).toEqual(['Reviewer 2', 'Reviewer 1']);
    expect(last.body.total).toBe(10);
    expect(last.body.hasMore).toBe(false);
  });

  it('returns an empty list but the real total for a page beyond the last one', async () => {
    await seedReviews(5);

    const res = await request(app).get('/api/reviews?page=9&limit=4');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ reviews: [], total: 5, hasMore: false });
  });

  it('does not repeat or skip reviews across pages', async () => {
    await seedReviews(10);

    const pages = await Promise.all([1, 2, 3].map((page) => request(app).get(`/api/reviews?page=${page}&limit=4`)));
    const all = pages.flatMap(names);

    expect(all).toHaveLength(10);
    expect(new Set(all).size).toBe(10);
  });

  it('returns 400 for page below 1, limit outside 4-8 and non-numeric values', async () => {
    const responses = await Promise.all([
      request(app).get('/api/reviews?page=0'),
      request(app).get('/api/reviews?limit=3'),
      request(app).get('/api/reviews?limit=9'),
      request(app).get('/api/reviews?page=abc'),
      request(app).get('/api/reviews?limit=4.5')
    ]);

    responses.forEach((res) => expect(res.status).toBe(400));
    expectMatchesSwagger(responses[0].body, '400');
  });
});
