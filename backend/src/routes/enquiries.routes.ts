import { Router, Request, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth.middleware';
import { sendEnquiryEmail } from '../lib/email';

const router = Router();

// POST /api/enquiries — public
router.post('/', async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, email, phone, message } = req.body;
    if (!name || !email || !message) {
      res.status(400).json({ message: 'Name, email, and message are required' });
      return;
    }

    const enquiry = await prisma.enquiry.create({ data: { name, email, phone, message } });
    await sendEnquiryEmail(name, email, phone, message).catch(console.error);

    res.status(201).json({ message: 'Enquiry submitted successfully', enquiry });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/enquiries — admin
router.get('/', authenticate, requireRole('TEACHER', 'ADMIN'), async (req: Request, res: Response): Promise<void> => {
  try {
    const enquiries = await prisma.enquiry.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(enquiries);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// PATCH /api/enquiries/:id — admin reply
router.patch('/:id', authenticate, requireRole('TEACHER', 'ADMIN'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { status, reply } = req.body;
    const enquiry = await prisma.enquiry.update({
      where: { id: req.params.id },
      data: { status, reply, repliedAt: reply ? new Date() : undefined },
    });
    res.json(enquiry);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
