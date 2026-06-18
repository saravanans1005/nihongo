import { Router, Request, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth.middleware';
import { upload, uploadToCloudinary } from '../middleware/upload.middleware';

const router = Router();

// GET /api/videos/course/:courseId
router.get('/course/:courseId', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const { courseId } = req.params;
    const enrollment = await prisma.enrollment.findFirst({
      where: { userId: req.user!.userId, courseId },
    });

    if (!enrollment && req.user!.role === 'STUDENT') {
      res.status(403).json({ message: 'Not enrolled in this course' });
      return;
    }

    const videos = await prisma.video.findMany({
      where: { courseId, isPublished: true },
      orderBy: { order: 'asc' },
    });
    res.json(videos);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/videos — admin
router.post('/', authenticate, requireRole('TEACHER', 'ADMIN'), upload.single('video'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { courseId, title, description, order, url } = req.body;
    let videoUrl = url;

    if (req.file) {
      const result = await uploadToCloudinary(req.file.buffer, 'courses/videos', 'video');
      videoUrl = result.url;
    }

    const video = await prisma.video.create({
      data: { courseId, title, description, url: videoUrl, order: parseInt(order), isPublished: true },
    });
    res.status(201).json(video);
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

// PATCH /api/videos/:id
router.patch('/:id', authenticate, requireRole('TEACHER', 'ADMIN'), async (req: Request, res: Response): Promise<void> => {
  try {
    const video = await prisma.video.update({
      where: { id: req.params.id },
      data: req.body,
    });
    res.json(video);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// DELETE /api/videos/:id
router.delete('/:id', authenticate, requireRole('TEACHER', 'ADMIN'), async (req: Request, res: Response): Promise<void> => {
  try {
    await prisma.video.delete({ where: { id: req.params.id } });
    res.json({ message: 'Video deleted' });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
