import { Router, Request, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth.middleware';

const router = Router();

// GET /api/announcements
router.get('/', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const { courseId } = req.query;
    const announcements = await prisma.announcement.findMany({
      where: courseId
        ? { OR: [{ courseId: String(courseId) }, { isGlobal: true }] }
        : { isGlobal: true },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    res.json(announcements);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/announcements — admin
router.post('/', authenticate, requireRole('TEACHER', 'ADMIN'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { title, content, courseId, isGlobal } = req.body;
    const announcement = await prisma.announcement.create({
      data: { title, content, courseId: courseId || null, isGlobal: isGlobal || false },
    });
    res.status(201).json(announcement);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// PATCH /api/announcements/:id
router.patch('/:id', authenticate, requireRole('TEACHER', 'ADMIN'), async (req: Request, res: Response): Promise<void> => {
  try {
    const a = await prisma.announcement.update({ where: { id: req.params.id }, data: req.body });
    res.json(a);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// DELETE /api/announcements/:id
router.delete('/:id', authenticate, requireRole('TEACHER', 'ADMIN'), async (req: Request, res: Response): Promise<void> => {
  try {
    await prisma.announcement.delete({ where: { id: req.params.id } });
    res.json({ message: 'Deleted' });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
