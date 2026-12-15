import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

@Injectable()
export class MailerService implements OnModuleInit {
    private readonly logger = new Logger(MailerService.name);

    constructor(private configService: ConfigService) { }

    onModuleInit() {
        if (this.configService.get<string>('BREVO_API_KEY')) {
            this.logger.log('Brevo email delivery enabled');
        } else {
            this.logger.warn('---------------------------------------------------------');
            this.logger.warn('--- MailerService: Running in DEVELOPMENT MODE ---');
            this.logger.warn('--- No BREVO_API_KEY found in server/.env ---');
            this.logger.warn('--- OTP will be logged only to this terminal ---');
            this.logger.warn('---------------------------------------------------------');
        }
    }

    /** Parses EMAIL_FROM ("Name <addr@host>" or "addr@host") into Brevo's sender object. */
    private parseSender(from?: string): { name: string; email: string } {
        const match = from?.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
        if (match) return { name: match[1] || 'Verve', email: match[2].trim() };
        if (from?.includes('@')) return { name: 'Verve', email: from.trim() };
        return { name: 'Verve', email: 'no-reply@verve.com' };
    }

    async sendMail(to: string, subject: string, text: string, html?: string) {
        const apiKey = this.configService.get<string>('BREVO_API_KEY');

        // If Brevo isn't configured, just log to console for development
        if (!apiKey) {
            this.logger.warn('--- EMAIL NOT SENT (BREVO_API_KEY NOT CONFIGURED) ---');
            this.logger.warn(`Recipient: ${to}`);
            this.logger.warn(`OTP Code: ${text.match(/\d{6}/)?.[0] || 'Unknown'}`);
            this.logger.warn('To fix this, set BREVO_API_KEY in server/.env');
            this.logger.warn('------------------------------------------------------');
            return;
        }

        try {
            // Brevo is called over HTTPS (443); SMTP ports are blocked on Render's free tier.
            const response = await fetch(BREVO_API_URL, {
                method: 'POST',
                headers: {
                    'api-key': apiKey,
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                },
                body: JSON.stringify({
                    sender: this.parseSender(this.configService.get<string>('EMAIL_FROM')),
                    to: [{ email: to }],
                    subject,
                    textContent: text,
                    htmlContent: html || text,
                }),
            });

            if (!response.ok) {
                throw new Error(`Brevo responded ${response.status}: ${await response.text()}`);
            }
            this.logger.log(`Email sent successfully to ${to}`);
        } catch (error) {
            this.logger.error(`Failed to send email to ${to}`, error.stack);
            // Don't throw in development if it fails
            if (process.env.NODE_ENV === 'production') throw error;
        }
    }

    async sendVerificationOtp(to: string, otp: string) {
        const subject = 'Verve | Verify Your Identity';
        const text = `Your Verve verification code is: ${otp}. This code will expire in 10 minutes.`;
        const html = `
      <div style="font-family: sans-serif; text-align: center; padding: 20px; border: 1px solid #e2e8f0; border-radius: 10px;">
        <h2 style="color: #059669;">Welcome to Verve</h2>
        <p>Please use the following code to verify your identity:</p>
        <div style="font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #042f2e; margin: 20px 0;">${otp}</div>
        <p style="color: #64748b; font-size: 14px;">This code will expire in 10 minutes. If you didn't request this, you can safely ignore this email.</p>
      </div>
    `;
        await this.sendMail(to, subject, text, html);
    }

    async sendPasswordResetOtp(to: string, otp: string) {
        const subject = 'Verve | Reset Your Secure Key';
        const text = `Your Verve password reset code is: ${otp}. This code will expire in 10 minutes.`;
        const html = `
      <div style="font-family: sans-serif; text-align: center; padding: 20px; border: 1px solid #e2e8f0; border-radius: 10px;">
        <h2 style="color: #059669;">Password Reset Request</h2>
        <p>We received a request to reset your master key. Use this code to continue:</p>
        <div style="font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #042f2e; margin: 20px 0;">${otp}</div>
        <p style="color: #64748b; font-size: 14px;">This code will expire in 10 minutes. If you didn't request this, please secure your account immediately.</p>
      </div>
    `;
        await this.sendMail(to, subject, text, html);
    }

    async sendBoardInvitation(to: string, inviterName: string, boardName: string, acceptUrl: string) {
        const subject = `Verve | You've been invited to join "${boardName}"`;
        const text = `${inviterName} has invited you to collaborate on "${boardName}". Accept the invitation: ${acceptUrl}`;
        const html = `
      <div style="font-family: sans-serif; padding: 20px; border: 1px solid #e2e8f0; border-radius: 10px; max-width: 480px; margin: auto;">
        <h2 style="color: #059669;">Board Invitation</h2>
        <p><strong>${inviterName}</strong> has invited you to collaborate on <strong>${boardName}</strong>.</p>
        <a href="${acceptUrl}" style="display:inline-block;margin-top:16px;padding:12px 24px;background:#059669;color:#fff;border-radius:8px;text-decoration:none;font-weight:bold;">Accept Invitation</a>
        <p style="color:#64748b;font-size:13px;margin-top:16px;">This invitation expires in 7 days. If you didn't expect this, you can safely ignore it.</p>
      </div>
    `;
        await this.sendMail(to, subject, text, html);
    }
}