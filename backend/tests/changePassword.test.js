process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.CLIENT_URL = 'http://localhost:5173';

// Лист тут не потрібен; підміна не дає підвантажувати nodemailer.
jest.mock('../src/services/mailer', () => ({
  sendEmailChangeConfirmation: jest.fn()
}));

const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../src/app');
const swaggerSpec = require('../src/config/swagger');
const User = require('../src/models/User');
const { collectErrors, responseSchema } = require('./helpers/matchesSchema');

let mongod;

const EMAIL = 'alex@example.com';
const OLD_PASSWORD = 'password123';
const NEW_PASSWORD = 'brand-new-password';

function expectMatchesSwagger(body, status) {
  const errors = collectErrors(body, responseSchema(swaggerSpec, '/api/users/password', 'patch', status), swaggerSpec);
  expect(errors).toEqual([]);
}

async function signUp(email = EMAIL) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ name: 'Alex', email, password: OLD_PASSWORD });
  expect(res.status).toBe(201);
  return { agent, id: res.body.user._id };
}

const login = (password, email = EMAIL) => request(app).post('/api/auth/login').send({ email, password });

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

beforeEach(async () => {
  await User.deleteMany({});
});

describe('PATCH /api/users/password', () => {
  it('returns 401 without a cookie and with an invalid cookie', async () => {
    const body = { oldPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD };

    const guest = await request(app).patch('/api/users/password').send(body);
    const invalid = await request(app).patch('/api/users/password').set('Cookie', 'token=not-a-jwt').send(body);

    expect(guest.status).toBe(401);
    expect(invalid.status).toBe(401);
    expectMatchesSwagger(guest.body, '401');
  });

  it('returns 400 for a wrong old password and does not change the password', async () => {
    const { agent, id } = await signUp();

    const res = await agent
      .patch('/api/users/password')
      .send({ oldPassword: 'wrong-password', newPassword: NEW_PASSWORD });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Old password is incorrect');
    expectMatchesSwagger(res.body, '400');

    expect((await login(OLD_PASSWORD)).status).toBe(200);
    expect((await login(NEW_PASSWORD)).status).toBe(401);
    const stored = await User.findById(id).select('+password');
    expect(await bcrypt.compare(OLD_PASSWORD, stored.password)).toBe(true);
  });

  it('keeps the session valid after a failed attempt (400, not a logout-style 401)', async () => {
    const { agent } = await signUp();

    await agent.patch('/api/users/password').send({ oldPassword: 'wrong-password', newPassword: NEW_PASSWORD });

    expect((await agent.get('/api/users/current')).status).toBe(200);
  });

  it.each([
    ['empty body', {}],
    ['missing oldPassword', { newPassword: NEW_PASSWORD }],
    ['missing newPassword', { oldPassword: OLD_PASSWORD }],
    ['empty oldPassword', { oldPassword: '', newPassword: NEW_PASSWORD }],
    ['too short new password', { oldPassword: OLD_PASSWORD, newPassword: 'short' }],
    ['too long new password', { oldPassword: OLD_PASSWORD, newPassword: 'x'.repeat(65) }],
    ['too long old password', { oldPassword: 'x'.repeat(65), newPassword: NEW_PASSWORD }],
    ['non-string password', { oldPassword: OLD_PASSWORD, newPassword: { $ne: '' } }]
  ])('returns 400 for %s and keeps the password', async (_label, body) => {
    const { agent } = await signUp();

    const res = await agent.patch('/api/users/password').send(body);

    expect(res.status).toBe(400);
    expect(res.body.message).toEqual(expect.any(String));
    expect((await login(OLD_PASSWORD)).status).toBe(200);
  });

  it('returns 400 when the new password equals the old one', async () => {
    const { agent } = await signUp();

    const res = await agent.patch('/api/users/password').send({ oldPassword: OLD_PASSWORD, newPassword: OLD_PASSWORD });

    expect(res.status).toBe(400);
    expectMatchesSwagger(res.body, '400');
    expect((await login(OLD_PASSWORD)).status).toBe(200);
  });

  it('changes the password: the old one stops working and the new one logs in', async () => {
    const { agent } = await signUp();

    const res = await agent.patch('/api/users/password').send({ oldPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'Password updated successfully' });
    expectMatchesSwagger(res.body, '200');

    expect((await login(OLD_PASSWORD)).status).toBe(401);
    expect((await login(NEW_PASSWORD)).status).toBe(200);
  });

  it('stores the new password as a bcrypt hash, never as plain text', async () => {
    const { agent, id } = await signUp();

    await agent.patch('/api/users/password').send({ oldPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD });

    const stored = await User.findById(id).select('+password');
    expect(stored.password).not.toBe(NEW_PASSWORD);
    expect(stored.password).toMatch(/^\$2[aby]\$/);
    expect(await bcrypt.compare(NEW_PASSWORD, stored.password)).toBe(true);
  });

  it('keeps the current session and the rest of the profile intact', async () => {
    const { agent } = await signUp();

    await agent.patch('/api/users/password').send({ oldPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD });
    const res = await agent.get('/api/users/current');

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ name: 'Alex', email: EMAIL });
    expect(res.body.user.password).toBeUndefined();
  });

  it('changes the password of the current user only', async () => {
    const { agent } = await signUp();
    await signUp('other@example.com');

    await agent.patch('/api/users/password').send({ oldPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD });

    expect((await login(OLD_PASSWORD, 'other@example.com')).status).toBe(200);
  });
});
