import { Router, Request, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth.middleware';
import { upload, uploadToCloudinary } from '../middleware/upload.middleware';

const router = Router();

// GET /api/materials/course/:courseId
router.get('/course/:courseId', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const materials = await prisma.material.findMany({
      where: { courseId: req.params.courseId },
      orderBy: { createdAt: 'desc' },
    });
    res.json(materials);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/materials — admin
router.post('/', authenticate, requireRole('TEACHER', 'ADMIN'), upload.single('file'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { courseId, title, type } = req.body;
    if (!req.file) {
      res.status(400).json({ message: 'File is required' });
      return;
    }

    const result = await uploadToCloudinary(req.file.buffer, 'courses/materials', 'raw');
    const material = await prisma.material.create({
      data: { courseId, title, fileUrl: result.url, type, size: req.file.size },
    });
    res.status(201).json(material);
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

// DELETE /api/materials/:id
router.delete('/:id', authenticate, requireRole('TEACHER', 'ADMIN'), async (req: Request, res: Response): Promise<void> => {
  try {
    await prisma.material.delete({ where: { id: req.params.id } });
    res.json({ message: 'Material deleted' });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
