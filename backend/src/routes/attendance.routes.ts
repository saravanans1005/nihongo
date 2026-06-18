import { Router, Request, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth.middleware';

const router = Router();

// GET /api/attendance/my/:courseId
router.get('/my/:courseId', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const records = await prisma.attendance.findMany({
      where: { userId: req.user!.userId, courseId: req.params.courseId },
      orderBy: { date: 'desc' },
    });
    const total = records.length;
    const present = records.filter(r => r.status === 'PRESENT').length;
    const percentage = total > 0 ? Math.round((present / total) * 100) : 0;
    res.json({ records, total, present, absent: total - present, percentage });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/attendance/mark — admin
router.post('/mark', authenticate, requireRole('TEACHER', 'ADMIN'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { records } = req.body; // [{userId, courseId, date, status}]
    const created = await prisma.attendance.createMany({
      data: records.map((r: { userId: string; courseId: string; date: string; status: string }) => ({
        userId: r.userId,
        courseId: r.courseId,
        date: new Date(r.date),
        status: r.status,
      })),
      skipDuplicates: true,
    });
    res.json({ message: `${created.count} attendance records marked` });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/attendance/course/:courseId — admin
router.get('/course/:courseId', authenticate, requireRole('TEACHER', 'ADMIN'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { date } = req.query;
    const records = await prisma.attendance.findMany({
      where: {
        courseId: req.params.courseId,
        ...(date ? { date: { gte: new Date(String(date)), lte: new Date(new Date(String(date)).setHours(23, 59, 59)) } } : {}),
      },
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { date: 'desc' },
    });
    res.json(records);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
