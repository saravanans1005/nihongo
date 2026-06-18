import { Router, Request, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth.middleware';

const router = Router();

// GET /api/tests/course/:courseId
router.get('/course/:courseId', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const tests = await prisma.test.findMany({
      where: { courseId: req.params.courseId, isPublished: true },
      include: { _count: { select: { questions: true, results: true } } },
    });
    res.json(tests);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/tests/:id (with questions – for taking the test)
router.get('/:id', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const test = await prisma.test.findUnique({
      where: { id: req.params.id },
      include: { questions: { orderBy: { order: 'asc' } } },
    });
    if (!test) {
      res.status(404).json({ message: 'Test not found' });
      return;
    }

    // Hide correct answers from students
    if (req.user!.role === 'STUDENT') {
      const sanitized = {
        ...test,
        questions: test.questions.map(({ correctAnswer: _ca, ...q }) => q),
      };
      res.json(sanitized);
      return;
    }

    res.json(test);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/tests — admin
router.post('/', authenticate, requireRole('TEACHER', 'ADMIN'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { courseId, title, description, type, timeLimit, totalMarks, questions } = req.body;

    const test = await prisma.test.create({
      data: {
        courseId,
        title,
        description,
        type,
        timeLimit: parseInt(timeLimit),
        totalMarks: parseInt(totalMarks),
        questions: {
          create: questions.map((q: { question: string; options: string[]; correctAnswer: number; marks: number }, i: number) => ({
            question: q.question,
            options: q.options,
            correctAnswer: q.correctAnswer,
            marks: q.marks || 1,
            order: i + 1,
          })),
        },
      },
      include: { questions: true },
    });
    res.status(201).json(test);
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

// PATCH /api/tests/:id
router.patch('/:id', authenticate, requireRole('TEACHER', 'ADMIN'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { title, description, timeLimit, totalMarks, isPublished } = req.body;
    const test = await prisma.test.update({
      where: { id: req.params.id },
      data: { title, description, timeLimit, totalMarks, isPublished },
    });
    res.json(test);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// DELETE /api/tests/:id
router.delete('/:id', authenticate, requireRole('TEACHER', 'ADMIN'), async (req: Request, res: Response): Promise<void> => {
  try {
    await prisma.test.delete({ where: { id: req.params.id } });
    res.json({ message: 'Test deleted' });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/tests/:id/submit — auto grading
router.post('/:id/submit', authenticate, requireRole('STUDENT'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { answers, timeTaken } = req.body; // answers: [{questionId, selectedOption}]

    const test = await prisma.test.findUnique({
      where: { id: req.params.id },
      include: { questions: true },
    });

    if (!test) {
      res.status(404).json({ message: 'Test not found' });
      return;
    }

    let score = 0;
    const gradedAnswers = answers.map((answer: { questionId: string; selectedOption: number }) => {
      const question = test.questions.find(q => q.id === answer.questionId);
      const isCorrect = question?.correctAnswer === answer.selectedOption;
      if (isCorrect) score += question?.marks || 1;
      return { questionId: answer.questionId, selectedOption: answer.selectedOption, isCorrect };
    });

    const percentage = Math.round((score / test.totalMarks) * 100);

    const result = await prisma.result.create({
      data: {
        userId: req.user!.userId,
        testId: test.id,
        score,
        totalMarks: test.totalMarks,
        percentage,
        answers: gradedAnswers,
        timeTaken,
      },
    });

    res.json({
      result,
      score,
      totalMarks: test.totalMarks,
      percentage,
      passed: percentage >= 60,
      gradedAnswers,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
