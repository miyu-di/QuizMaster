// nodemailer підміняємо (virtual), щоб тест не залежав від SMTP і мережі.
const mockSendMail = jest.fn();
const mockCreateTransport = jest.fn();
jest.mock('nodemailer', () => ({ createTransport: (...args) => mockCreateTransport(...args) }), { virtual: true });

const ENV_KEYS = ['NODE_ENV', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM'];
const savedEnv = {};
let mailer;

const mail = {
  to: 'old@example.com',
  name: 'Alex',
  newEmail: 'new@example.com',
  link: 'https://api.example.com/api/users/email/confirm?token=abc',
  expiresInMinutes: 60
};

beforeEach(() => {
  ENV_KEYS.forEach((key) => {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  });
  process.env.NODE_ENV = 'test';
  mockSendMail.mockReset().mockResolvedValue({});
  mockCreateTransport.mockReset().mockImplementation(() => ({ sendMail: mockSendMail }));
  jest.resetModules();
  mailer = require('../src/services/mailer');
});

afterEach(() => {
  jest.restoreAllMocks();
  ENV_KEYS.forEach((key) => {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  });
});

describe('sendEmailChangeConfirmation', () => {
  it('prints the email to the console when SMTP is not configured outside production', async () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});

    await mailer.sendEmailChangeConfirmation(mail);

    expect(mockSendMail).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(expect.stringContaining(mail.link));
  });

  it('fails in production when SMTP is not configured, so the caller can roll back', async () => {
    process.env.NODE_ENV = 'production';

    await expect(mailer.sendEmailChangeConfirmation(mail)).rejects.toThrow('Email is not configured');
    expect(mockSendMail).not.toHaveBeenCalled();
  });

  it('sends the email through SMTP to the given address with the link and the new email', async () => {
    process.env.SMTP_HOST = 'smtp.example.com';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_USER = 'user';
    process.env.SMTP_PASS = 'pass';
    process.env.MAIL_FROM = 'QuizMaster <no-reply@example.com>';

    await mailer.sendEmailChangeConfirmation(mail);

    expect(mockCreateTransport).toHaveBeenCalledWith({
      host: 'smtp.example.com',
      port: 587,
      secure: false,
      auth: { user: 'user', pass: 'pass' }
    });
    expect(mockSendMail).toHaveBeenCalledTimes(1);
    const sent = mockSendMail.mock.calls[0][0];
    expect(sent).toMatchObject({
      from: 'QuizMaster <no-reply@example.com>',
      to: 'old@example.com',
      subject: 'Confirm your email change'
    });
    expect(sent.text).toContain(mail.link);
    expect(sent.text).toContain('new@example.com');
    expect(sent.text).toContain('60 minutes');
    expect(sent.html).toContain(mail.link);
  });

  it('uses a secure connection on port 465, falls back to SMTP_USER as sender and reuses the transport', async () => {
    process.env.SMTP_HOST = 'smtp.example.com';
    process.env.SMTP_PORT = '465';
    process.env.SMTP_USER = 'user@example.com';
    process.env.SMTP_PASS = 'pass';

    await mailer.sendEmailChangeConfirmation(mail);
    await mailer.sendEmailChangeConfirmation(mail);

    expect(mockCreateTransport).toHaveBeenCalledTimes(1);
    expect(mockCreateTransport.mock.calls[0][0]).toMatchObject({ port: 465, secure: true });
    expect(mockSendMail.mock.calls[0][0].from).toBe('user@example.com');
  });

  it('works with an SMTP server without authentication', async () => {
    process.env.SMTP_HOST = 'localhost';

    await mailer.sendEmailChangeConfirmation(mail);

    expect(mockCreateTransport.mock.calls[0][0]).toMatchObject({ host: 'localhost', port: 587, auth: undefined });
  });

  it('escapes the user name in the HTML part', async () => {
    process.env.SMTP_HOST = 'smtp.example.com';

    await mailer.sendEmailChangeConfirmation({ ...mail, name: '<script>alert(1)</script>' });

    const { html } = mockSendMail.mock.calls[0][0];
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('propagates SMTP errors', async () => {
    process.env.SMTP_HOST = 'smtp.example.com';
    mockSendMail.mockRejectedValueOnce(new Error('connection refused'));

    await expect(mailer.sendEmailChangeConfirmation(mail)).rejects.toThrow('connection refused');
  });
});
