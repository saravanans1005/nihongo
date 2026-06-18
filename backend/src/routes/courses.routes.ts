import { Router, Request, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth.middleware';
import { upload, uploadToCloudinary } from '../middleware/upload.middleware';

const router = Router();

// GET /api/courses — public
router.get('/', async (req: Request, res: Response): Promise<void> => {
  try {
    const courses = await prisma.course.findMany({
      where: { isPublished: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json(courses);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/courses/:id — public
router.get('/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const course = await prisma.course.findUnique({
      where: { id: req.params.id },
      include: { videos: { orderBy: { order: 'asc' } }, materials: true, tests: { where: { isPublished: true } } },
    });
    if (!course) {
      res.status(404).json({ message: 'Course not found' });
      return;
    }
    res.json(course);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/courses — admin only
router.post('/', authenticate, requireRole('TEACHER', 'ADMIN'), upload.single('thumbnail'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { title, description, price, duration, level, features } = req.body;
    let thumbnailUrl: string | undefined;

    if (req.file) {
      const result = await uploadToCloudinary(req.file.buffer, 'courses/thumbnails');
      thumbnailUrl = result.url;
    }

    const course = await prisma.course.create({
      data: {
        title,
        description,
        price: parseFloat(price),
        duration,
        level,
        thumbnail: thumbnailUrl,
        features: Array.isArray(features) ? features : JSON.parse(features || '[]'),
      },
    });
    res.status(201).json(course);
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

// PATCH /api/courses/:id — admin only
router.patch('/:id', authenticate, requireRole('TEACHER', 'ADMIN'), upload.single('thumbnail'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { title, description, price, duration, level, features, isPublished } = req.body;
    const data: Record<string, unknown> = {};

    if (title) data.title = title;
    if (description) data.description = description;
    if (price) data.price = parseFloat(price);
    if (duration) data.duration = duration;
    if (level) data.level = level;
    if (features) data.features = Array.isArray(features) ? features : JSON.parse(features);
    if (isPublished !== undefined) data.isPublished = isPublished === 'true' || isPublished === true;

    if (req.file) {
      const result = await uploadToCloudinary(req.file.buffer, 'courses/thumbnails');
      data.thumbnail = result.url;
    }

    const course = await prisma.course.update({ where: { id: req.params.id }, data });
    res.json(course);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// DELETE /api/courses/:id — admin only
router.delete('/:id', authenticate, requireRole('TEACHER', 'ADMIN'), async (req: Request, res: Response): Promise<void> => {
  try {
    await prisma.course.delete({ where: { id: req.params.id } });
    res.json({ message: 'Course deleted' });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
