import { Router, Request, Response } from 'express';
import Razorpay from 'razorpay';
import crypto from 'crypto';
import prisma from '../lib/prisma';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID!,
  key_secret: process.env.RAZORPAY_KEY_SECRET!,
});

// POST /api/payments/create-order
router.post('/create-order', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const { courseId } = req.body;
    const course = await prisma.course.findUnique({ where: { id: courseId } });
    if (!course) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }

    const existing = await prisma.enrollment.findFirst({
      where: { userId: req.user!.userId, courseId },
    });
    if (existing) {
      res.status(400).json({ message: 'Already enrolled' });
      return;
    }

    const receipt = `rcpt_${Date.now()}`;
    const order = await razorpay.orders.create({
      amount: Math.round(course.price * 100), // in paise
      currency: 'INR',
      receipt,
    });

    await prisma.payment.create({
      data: {
        userId: req.user!.userId,
        courseId,
        amount: course.price,
        gateway: 'razorpay',
        orderId: order.id,
        receipt,
        status: 'PENDING',
      },
    });

    res.json({ orderId: order.id, amount: order.amount, currency: order.currency, key: process.env.RAZORPAY_KEY_ID });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/payments/verify
router.post('/verify', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, courseId } = req.body;

    const body = razorpay_order_id + '|' + razorpay_payment_id;
    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
      .update(body)
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      res.status(400).json({ message: 'Payment verification failed' });
      return;
    }

    // Update payment and create enrollment
    await prisma.payment.updateMany({
      where: { orderId: razorpay_order_id },
      data: { status: 'PAID', transactionId: razorpay_payment_id },
    });

    await prisma.enrollment.upsert({
      where: { userId_courseId: { userId: req.user!.userId, courseId } },
      create: { userId: req.user!.userId, courseId },
      update: { status: 'ACTIVE' },
    });

    await prisma.notification.create({
      data: {
        userId: req.user!.userId,
        title: 'Enrollment Confirmed! 🎉',
        message: 'Your payment was successful. Start learning now!',
        type: 'success',
      },
    });

    res.json({ message: 'Payment verified and enrollment confirmed' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/payments/my
router.get('/my', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const payments = await prisma.payment.findMany({
      where: { userId: req.user!.userId },
      orderBy: { createdAt: 'desc' },
    });
    res.json(payments);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/payments/admin — admin only
router.get('/admin', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const payments = await prisma.payment.findMany({
      include: { user: { select: { name: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    });
    const revenue = payments.filter(p => p.status === 'PAID').reduce((sum, p) => sum + p.amount, 0);
    res.json({ payments, revenue });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
