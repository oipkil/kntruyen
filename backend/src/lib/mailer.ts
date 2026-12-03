import nodemailer from 'nodemailer';

export interface SendMailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface SendMailResult {
  sent: boolean;
  mode: 'smtp' | 'fallback';
  messageId?: string;
}

export interface MailerTransport {
  sendMail(options: {
    from: string;
    to: string;
    subject: string;
    text: string;
    html?: string;
  }): Promise<{ messageId?: string } | unknown>;
}

export interface MailerDeps {
  env?: NodeJS.ProcessEnv;
  transport?: MailerTransport;
  logger?: (message: string) => void;
}

export interface MailerService {
  readonly isConfigured: boolean;
  sendMail(input: SendMailInput): Promise<SendMailResult>;
  sendPasswordResetEmail(to: string, resetUrl: string): Promise<SendMailResult>;
}

function getTrimmedEnv(env: NodeJS.ProcessEnv, key: string): string {
  return (env[key] ?? '').trim();
}

export function isSmtpConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return (
    getTrimmedEnv(env, 'SMTP_HOST').length > 0 &&
    getTrimmedEnv(env, 'SMTP_USER').length > 0 &&
    getTrimmedEnv(env, 'SMTP_PASS').length > 0
  );
}

function resolveFromAddress(env: NodeJS.ProcessEnv): string {
  const from = getTrimmedEnv(env, 'SMTP_FROM');
  if (from.length > 0) {
    return from;
  }
  const user = getTrimmedEnv(env, 'SMTP_USER');
  if (user.length > 0) {
    return `WedTruyen <${user}>`;
  }
  return 'WedTruyen <no-reply@wedtruyen.local>';
}

function extractMessageId(result: unknown): string | undefined {
  if (
    typeof result === 'object' &&
    result !== null &&
    'messageId' in result &&
    typeof (result as { messageId?: unknown }).messageId === 'string'
  ) {
    return (result as { messageId: string }).messageId;
  }
  return undefined;
}

export function createMailer(deps?: MailerDeps): MailerService {
  const env = deps?.env ?? process.env;
  const logger = deps?.logger ?? ((msg: string) => console.info(msg));
  const configured = Boolean(deps?.transport) || isSmtpConfigured(env);

  let cachedTransport: MailerTransport | null = deps?.transport ?? null;

  function getTransport(): MailerTransport | null {
    if (cachedTransport) {
      return cachedTransport;
    }
    if (!isSmtpConfigured(env)) {
      return null;
    }

    const host = getTrimmedEnv(env, 'SMTP_HOST');
    const parsedPort = Number.parseInt(getTrimmedEnv(env, 'SMTP_PORT') || '587', 10);
    const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 587;
    const user = getTrimmedEnv(env, 'SMTP_USER');
    const pass = getTrimmedEnv(env, 'SMTP_PASS');

    cachedTransport = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });

    return cachedTransport;
  }

  async function sendMail(input: SendMailInput): Promise<SendMailResult> {
    const transport = getTransport();
    if (!transport) {
      // Safe fallback: never log tokens or secrets
      logger(`[mailer:fallback] SMTP not configured; skipped sending "${input.subject}" to ${input.to}`);
      return { sent: false, mode: 'fallback' };
    }

    const from = resolveFromAddress(env);
    const info = await transport.sendMail({
      from,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });

    return {
      sent: true,
      mode: 'smtp',
      messageId: extractMessageId(info),
    };
  }

  async function sendPasswordResetEmail(to: string, resetUrl: string): Promise<SendMailResult> {
    const subject = '[WedTruyen] Yêu cầu đặt lại mật khẩu';
    const text = [
      'Xin chào,',
      '',
      'Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản WedTruyen của bạn.',
      `Vui lòng truy cập đường dẫn sau để đặt mật khẩu mới (có hiệu lực trong 15 phút):`,
      resetUrl,
      '',
      'Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này.',
    ].join('\n');

    const html = [
      '<p>Xin chào,</p>',
      '<p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản WedTruyen của bạn.</p>',
      `<p><a href="${resetUrl}">Nhấn vào đây để đặt lại mật khẩu</a> (liên kết có hiệu lực trong 15 phút).</p>`,
      '<p>Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này.</p>',
    ].join('');

    return sendMail({ to, subject, text, html });
  }

  return {
    isConfigured: configured,
    sendMail,
    sendPasswordResetEmail,
  };
}
