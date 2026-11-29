const {
  EMAIL_CHANGE_TTL_MINUTES,
  EMAIL_CHANGE_TTL_MS,
  generateToken,
  hashToken,
  buildConfirmationLink
} = require('../src/helpers/emailChange');

const ENV_KEYS = ['API_BASE_URL', 'NODE_ENV'];
const savedEnv = {};

beforeEach(() => {
  ENV_KEYS.forEach((key) => {
    savedEnv[key] = process.env[key];
  });
});

afterEach(() => {
  ENV_KEYS.forEach((key) => {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  });
});

const req = { protocol: 'http', get: () => 'localhost:3000' };

describe('token helpers', () => {
  it('generates 64 hex characters and a different token every time', () => {
    const tokens = new Set(Array.from({ length: 20 }, generateToken));

    expect(tokens.size).toBe(20);
    tokens.forEach((token) => expect(token).toMatch(/^[0-9a-f]{64}$/));
  });

  it('hashes deterministically with SHA-256 and the hash differs from the token', () => {
    const token = generateToken();

    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).not.toBe(token);
    expect(hashToken('a')).not.toBe(hashToken('b'));
    expect(hashToken('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('keeps the link valid for 60 minutes', () => {
    expect(EMAIL_CHANGE_TTL_MINUTES).toBe(60);
    expect(EMAIL_CHANGE_TTL_MS).toBe(60 * 60 * 1000);
  });
});

describe('buildConfirmationLink', () => {
  it('uses API_BASE_URL and tolerates a trailing slash', () => {
    process.env.API_BASE_URL = 'https://api.example.com/';

    expect(buildConfirmationLink(req, 'abc')).toBe('https://api.example.com/api/users/email/confirm?token=abc');
  });

  it('falls back to the request host outside production', () => {
    process.env.NODE_ENV = 'development';
    delete process.env.API_BASE_URL;

    expect(buildConfirmationLink(req, 'abc')).toBe('http://localhost:3000/api/users/email/confirm?token=abc');
  });

  it('refuses to trust the Host header in production without API_BASE_URL', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.API_BASE_URL;

    expect(() => buildConfirmationLink(req, 'abc')).toThrow('API_BASE_URL');
  });
});
