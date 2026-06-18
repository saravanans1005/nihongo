import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || 'smtp.gmail.com',
  port: Number(process.env.EMAIL_PORT) || 587,
  secure: false,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

export const sendVerificationEmail = async (email: string, name: string, token: string) => {
  const verifyUrl = `${process.env.FRONTEND_URL}/verify-email?token=${token}`;
  await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to: email,
    subject: 'Verify your email — Mr. Sundar Japanese Academy',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: #BC002D; padding: 20px; text-align: center; border-radius: 8px 8px 0 0;">
          <h1 style="color: white; margin: 0;">🇯🇵 Japanese Academy</h1>
        </div>
        <div style="padding: 30px; background: #fff; border: 1px solid #eee;">
          <h2>こんにちは ${name}!</h2>
          <p>Thank you for registering. Please verify your email address:</p>
          <a href="${verifyUrl}" style="display: inline-block; background: #BC002D; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; margin: 20px 0;">Verify Email</a>
          <p style="color: #666; font-size: 14px;">Link expires in 24 hours.</p>
        </div>
      </div>
    `,
  });
};

export const sendPasswordResetEmail = async (email: string, name: string, token: string) => {
  const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;
  await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to: email,
    subject: 'Reset your password — Mr. Sundar Japanese Academy',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: #BC002D; padding: 20px; text-align: center; border-radius: 8px 8px 0 0;">
          <h1 style="color: white; margin: 0;">🇯🇵 Japanese Academy</h1>
        </div>
        <div style="padding: 30px; background: #fff; border: 1px solid #eee;">
          <h2>Password Reset</h2>
          <p>Hi ${name}, you requested a password reset.</p>
          <a href="${resetUrl}" style="display: inline-block; background: #BC002D; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; margin: 20px 0;">Reset Password</a>
          <p style="color: #666; font-size: 14px;">Link expires in 1 hour. If you didn't request this, ignore this email.</p>
        </div>
      </div>
    `,
  });
};

export const sendEnquiryEmail = async (name: string, email: string, phone: string, message: string) => {
  await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to: process.env.TEACHER_EMAIL,
    subject: `New Enquiry from ${name}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #BC002D;">New Student Enquiry</h2>
        <table style="width: 100%; border-collapse: collapse;">
          <tr><td style="padding: 8px; font-weight: bold;">Name:</td><td>${name}</td></tr>
          <tr><td style="padding: 8px; font-weight: bold;">Email:</td><td>${email}</td></tr>
          <tr><td style="padding: 8px; font-weight: bold;">Phone:</td><td>${phone || 'N/A'}</td></tr>
          <tr><td style="padding: 8px; font-weight: bold;">Message:</td><td>${message}</td></tr>
        </table>
      </div>
    `,
  });
};

export default transporter;
