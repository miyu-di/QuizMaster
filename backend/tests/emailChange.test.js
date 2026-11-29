process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.API_BASE_URL = 'https://api.example.com';

// Реальні листи не відправляємо: підміняємо сервіс. Фабрика не підвантажує nodemailer.
jest.mock('../src/services/mailer', () => ({
  sendEmailChangeConfirmation: jest.fn()
}));

const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../src/app');
const swaggerSpec = require('../src/config/swagger');
const User = require('../src/models/User');
const { sendEmailChangeConfirmation } = require('../src/services/mailer');
const { hashToken } = require('../src/helpers/emailChange');
const { collectErrors, responseSchema } = require('./helpers/matchesSchema');

let mongod;

const OLD_EMAIL = 'alex@example.com';
const NEW_EMAIL = 'new-alex@example.com';
const PASSWORD = 'password123';

function expectMatchesSwagger(body, route, method, status) {
  const errors = collectErrors(body, responseSchema(swaggerSpec, route, method, status), swaggerSpec);
  expect(errors).toEqual([]);
}

async function signUp(email = OLD_EMAIL) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ name: 'Alex', email, password: PASSWORD });
  expect(res.status).toBe(201);
  return { agent, id: res.body.user._id };
}

// Остання відправлена «поштою» інформація: адреса, на яку пішов лист, і токен із посилання.
function lastMail() {
  const { calls } = sendEmailChangeConfirmation.mock;
  const mail = calls[calls.length - 1][0];
  const token = new URL(mail.link).searchParams.get('token');
  return { ...mail, token };
}

const login = (email, password = PASSWORD) => request(app).post('/api/auth/login').send({ email, password });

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
  sendEmailChangeConfirmation.mockReset();
  sendEmailChangeConfirmation.mockResolvedValue();
});

describe('POST /api/users/email (request an email change)', () => {
  it('returns 401 without a cookie and with an invalid cookie', async () => {
    const guest = await request(app).post('/api/users/email').send({ newEmail: NEW_EMAIL });
    const invalid = await request(app)
      .post('/api/users/email')
      .set('Cookie', 'token=not-a-jwt')
      .send({ newEmail: NEW_EMAIL });

    expect(guest.status).toBe(401);
    expect(invalid.status).toBe(401);
    expect(sendEmailChangeConfirmation).not.toHaveBeenCalled();
    expectMatchesSwagger(guest.body, '/api/users/email', 'post', '401');
  });

  it.each([
    ['missing newEmail', {}],
    ['empty newEmail', { newEmail: '' }],
    ['invalid email format', { newEmail: 'not-an-email' }],
    ['email passed under a wrong field name', { email: NEW_EMAIL }]
  ])('returns 400 for %s and sends nothing', async (_label, body) => {
    const { agent } = await signUp();

    const res = await agent.post('/api/users/email').send(body);

    expect(res.status).toBe(400);
    expect(res.body.message).toEqual(expect.any(String));
    expect(sendEmailChangeConfirmation).not.toHaveBeenCalled();
    expectMatchesSwagger(res.body, '/api/users/email', 'post', '400');
  });

  it('returns 400 when the new email equals the current one (case-insensitively)', async () => {
    const { agent } = await signUp();

    const res = await agent.post('/api/users/email').send({ newEmail: '  Alex@Example.COM ' });

    expect(res.status).toBe(400);
    expect(sendEmailChangeConfirmation).not.toHaveBeenCalled();
  });

  it('returns 409 when the new email belongs to another user and stores no request', async () => {
    await signUp('taken@example.com');
    const { agent, id } = await signUp();

    const res = await agent.post('/api/users/email').send({ newEmail: 'Taken@Example.com' });

    expect(res.status).toBe(409);
    expect(sendEmailChangeConfirmation).not.toHaveBeenCalled();
    const user = await User.findById(id);
    expect(user.email).toBe(OLD_EMAIL);
    expect(user.emailChange.tokenHash).toBeUndefined();
    expectMatchesSwagger(res.body, '/api/users/email', 'post', '409');
  });

  it('sends the link to the OLD email and does not change the email yet', async () => {
    const { agent, id } = await signUp();

    const res = await agent.post('/api/users/email').send({ newEmail: NEW_EMAIL });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: expect.any(String) });
    expectMatchesSwagger(res.body, '/api/users/email', 'post', '200');

    expect(sendEmailChangeConfirmation).toHaveBeenCalledTimes(1);
    const mail = lastMail();
    expect(mail.to).toBe(OLD_EMAIL);
    expect(mail.newEmail).toBe(NEW_EMAIL);
    expect(mail.link).toMatch(/^https:\/\/api\.example\.com\/api\/users\/email\/confirm\?token=[0-9a-f]{64}$/);

    // До підтвердження нічого не змінилось: у профілі і для входу діє старий email.
    expect((await agent.get('/api/users/current')).body.user.email).toBe(OLD_EMAIL);
    expect((await login(OLD_EMAIL)).status).toBe(200);
    expect((await login(NEW_EMAIL)).status).toBe(401);
    expect((await User.findById(id)).email).toBe(OLD_EMAIL);
  });

  it('stores only the hash of the token, with an expiry about an hour ahead', async () => {
    const { agent, id } = await signUp();

    await agent.post('/api/users/email').send({ newEmail: NEW_EMAIL });

    const { token } = lastMail();
    const { emailChange } = await User.findById(id);
    expect(emailChange.newEmail).toBe(NEW_EMAIL);
    expect(emailChange.tokenHash).toBe(hashToken(token));
    expect(emailChange.tokenHash).not.toBe(token);
    const minutesAhead = (emailChange.expiresAt.getTime() - Date.now()) / 60000;
    expect(minutesAhead).toBeGreaterThan(58);
    expect(minutesAhead).toBeLessThanOrEqual(60);
  });

  it('does not leak the pending request through the public user object', async () => {
    const { agent } = await signUp();

    await agent.post('/api/users/email').send({ newEmail: NEW_EMAIL });
    const res = await agent.get('/api/users/current');

    expect(JSON.stringify(res.body)).not.toMatch(/tokenHash|emailChange/);
  });

  it('returns 502 and keeps no pending request when the email cannot be sent', async () => {
    const { agent, id } = await signUp();
    sendEmailChangeConfirmation.mockRejectedValueOnce(new Error('SMTP is down'));
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => {});

    const res = await agent.post('/api/users/email').send({ newEmail: NEW_EMAIL });

    errorLog.mockRestore();
    expect(res.status).toBe(502);
    expectMatchesSwagger(res.body, '/api/users/email', 'post', '502');
    const user = await User.findById(id);
    expect(user.email).toBe(OLD_EMAIL);
    expect(user.emailChange.tokenHash).toBeUndefined();
  });

  it('a newer request replaces the previous one: the first link stops working', async () => {
    const { agent } = await signUp();

    await agent.post('/api/users/email').send({ newEmail: 'first@example.com' });
    const first = lastMail();
    await agent.post('/api/users/email').send({ newEmail: NEW_EMAIL });
    const second = lastMail();

    expect((await request(app).get('/api/users/email/confirm').query({ token: first.token })).status).toBe(400);
    const ok = await request(app).get('/api/users/email/confirm').query({ token: second.token });
    expect(ok.status).toBe(200);
    expect(ok.body.email).toBe(NEW_EMAIL);
  });
});

describe('GET /api/users/email/confirm (the link from the letter)', () => {
  async function requestChange() {
    const { agent, id } = await signUp();
    const res = await agent.post('/api/users/email').send({ newEmail: NEW_EMAIL });
    expect(res.status).toBe(200);
    return { agent, id, ...lastMail() };
  }

  it('changes the email only after the link is opened, with no cookie needed', async () => {
    const { agent, token } = await requestChange();
    expect((await agent.get('/api/users/current')).body.user.email).toBe(OLD_EMAIL);

    // Окремий запит без cookie: лист можуть відкрити в іншому браузері.
    const res = await request(app).get('/api/users/email/confirm').query({ token });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: expect.any(String), email: NEW_EMAIL });
    expectMatchesSwagger(res.body, '/api/users/email/confirm', 'get', '200');

    expect((await agent.get('/api/users/current')).body.user.email).toBe(NEW_EMAIL);
    expect((await login(NEW_EMAIL)).status).toBe(200);
    expect((await login(OLD_EMAIL)).status).toBe(401);
  });

  it('works only once: the pending request is removed and the second click gives 400', async () => {
    const { id, token } = await requestChange();

    const first = await request(app).get('/api/users/email/confirm').query({ token });
    const second = await request(app).get('/api/users/email/confirm').query({ token });

    expect(first.status).toBe(200);
    expect(second.status).toBe(400);
    expectMatchesSwagger(second.body, '/api/users/email/confirm', 'get', '400');
    const user = await User.findById(id);
    expect(user.email).toBe(NEW_EMAIL);
    expect(user.emailChange.tokenHash).toBeUndefined();
  });

  it('returns 400 without a token and for an unknown token, and changes nothing', async () => {
    const { id } = await requestChange();

    const missing = await request(app).get('/api/users/email/confirm');
    const unknown = await request(app).get('/api/users/email/confirm').query({ token: 'a'.repeat(64) });
    const array = await request(app).get('/api/users/email/confirm?token=a&token=b');

    expect(missing.status).toBe(400);
    expect(unknown.status).toBe(400);
    expect(array.status).toBe(400);
    expect((await User.findById(id)).email).toBe(OLD_EMAIL);
  });

  it('does not accept the stored hash in place of the token', async () => {
    const { id, token } = await requestChange();

    const res = await request(app).get('/api/users/email/confirm').query({ token: hashToken(token) });

    expect(res.status).toBe(400);
    expect((await User.findById(id)).email).toBe(OLD_EMAIL);
  });

  it('returns 400 for an expired link and keeps the old email', async () => {
    const { id, token } = await requestChange();
    await User.updateOne({ _id: id }, { $set: { 'emailChange.expiresAt': new Date(Date.now() - 1000) } });

    const res = await request(app).get('/api/users/email/confirm').query({ token });

    expect(res.status).toBe(400);
    expect((await User.findById(id)).email).toBe(OLD_EMAIL);
    expect((await login(OLD_EMAIL)).status).toBe(200);
  });

  it('returns 409 and keeps the old email if the new one was taken in the meantime', async () => {
    const { id, token } = await requestChange();
    await signUp(NEW_EMAIL);

    const res = await request(app).get('/api/users/email/confirm').query({ token });

    expect(res.status).toBe(409);
    expectMatchesSwagger(res.body, '/api/users/email/confirm', 'get', '409');
    const user = await User.findById(id);
    expect(user.email).toBe(OLD_EMAIL);
    expect(user.emailChange.tokenHash).toBeUndefined();
    expect(await User.countDocuments({ email: NEW_EMAIL })).toBe(1);
  });

  it('does not change the email of another user', async () => {
    const other = await signUp('other@example.com');
    const { token } = await requestChange();

    await request(app).get('/api/users/email/confirm').query({ token });

    expect((await User.findById(other.id)).email).toBe('other@example.com');
  });
});
