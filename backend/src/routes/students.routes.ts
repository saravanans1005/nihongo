import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth.middleware';
import { upload, uploadToCloudinary } from '../middleware/upload.middleware';

const router = Router();

// GET /api/students/me
router.get('/me', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: { id: true, name: true, email: true, role: true, avatar: true, phone: true, createdAt: true },
    });
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    const enrollments = await prisma.enrollment.count({ where: { userId: user.id } });
    const results = await prisma.result.count({ where: { userId: user.id } });

    res.json({ ...user, totalCourses: enrollments, totalTests: results });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// PATCH /api/students/me
router.patch('/me', authenticate, upload.single('avatar'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, phone } = req.body;
    const data: Record<string, string> = {};
    if (name) data.name = name;
    if (phone) data.phone = phone;

    if (req.file) {
      const result = await uploadToCloudinary(req.file.buffer, 'avatars');
      data.avatar = result.url;
    }

    const user = await prisma.user.update({
      where: { id: req.user!.userId },
      data,
      select: { id: true, name: true, email: true, avatar: true, phone: true },
    });
    res.json(user);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/students/change-password
router.post('/change-password', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });

    if (!user || !(await bcrypt.compare(currentPassword, user.password))) {
      res.status(400).json({ message: 'Current password is incorrect' });
      return;
    }

    const hashed = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({ where: { id: user.id }, data: { password: hashed } });
    res.json({ message: 'Password changed successfully' });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/students — admin
router.get('/', authenticate, requireRole('TEACHER', 'ADMIN'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { search } = req.query;
    const students = await prisma.user.findMany({
      where: {
        role: 'STUDENT',
        ...(search ? { OR: [{ name: { contains: String(search), mode: 'insensitive' } }, { email: { contains: String(search), mode: 'insensitive' } }] } : {}),
      },
      select: {
        id: true, name: true, email: true, avatar: true, createdAt: true,
        enrollments: { select: { courseId: true, progress: true, status: true } },
        _count: { select: { results: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(students);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/students/:id — admin
router.get('/:id', authenticate, requireRole('TEACHER', 'ADMIN'), async (req: Request, res: Response): Promise<void> => {
  try {
    const student = await prisma.user.findUnique({
      where: { id: req.params.id },
      include: {
        enrollments: { include: { course: true } },
        results: { include: { test: { select: { title: true } } }, orderBy: { createdAt: 'desc' } },
        attendance: { orderBy: { date: 'desc' } },
      },
    });
    if (!student) {
      res.status(404).json({ message: 'Student not found' });
      return;
    }
    // Remove password
    const { password: _p, ...safeStudent } = student as typeof student & { password: string };
    res.json(safeStudent);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/students/dashboard/stats - admin dashboard stats
router.get('/dashboard/stats', authenticate, requireRole('TEACHER', 'ADMIN'), async (req: Request, res: Response): Promise<void> => {
  try {
    const [totalStudents, totalCourses, enquiries, payments] = await Promise.all([
      prisma.user.count({ where: { role: 'STUDENT' } }),
      prisma.course.count(),
      prisma.enquiry.count({ where: { status: 'PENDING' } }),
      prisma.payment.aggregate({ where: { status: 'PAID' }, _sum: { amount: true } }),
    ]);

    const recentStudents = await prisma.user.findMany({
      where: { role: 'STUDENT' },
      take: 5,
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, email: true, createdAt: true },
    });

    res.json({
      totalStudents,
      totalCourses,
      pendingEnquiries: enquiries,
      totalRevenue: payments._sum.amount || 0,
      recentStudents,
    });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/students/notifications/me
router.get('/notifications/me', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user!.userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    const unreadCount = notifications.filter(n => !n.isRead).length;
    res.json({ notifications, unreadCount });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// PATCH /api/students/notifications/:id/read
router.patch('/notifications/:id/read', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    await prisma.notification.updateMany({
      where: { id: req.params.id, userId: req.user!.userId },
      data: { isRead: true },
    });
    res.json({ message: 'Marked as read' });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
