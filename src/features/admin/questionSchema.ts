import { z } from 'zod';

export const questionFormSchema = z
  .object({
    subject_id: z.string().uuid('Choose a subject'),
    topic_id: z.string().optional(),
    difficulty: z.enum(['', 'easy', 'medium', 'hard']),
    stem: z.string().trim().min(10, 'Question text must be at least 10 characters').max(5000, 'Maximum 5000 characters'),
    option_a: z.string().trim().min(1, 'Option A is required').max(1000),
    option_b: z.string().trim().min(1, 'Option B is required').max(1000),
    option_c: z.string().trim().min(1, 'Option C is required').max(1000),
    option_d: z.string().trim().min(1, 'Option D is required').max(1000),
    correct_option: z.enum(['A', 'B', 'C', 'D'], { errorMap: () => ({ message: 'Select the correct answer' }) }),
    explanation: z.string().trim().max(10000, 'Maximum 10000 characters'),
    references: z
      .array(
        z.object({
          citation: z.string().trim().min(2, 'Enter the citation').max(500),
          url: z.string().trim().max(1000).refine((v) => !v || /^https?:\/\/\S+$/i.test(v), 'Enter a full http(s) URL').optional(),
        }),
      )
      .max(10, 'Up to 10 references'),
  })
  .superRefine((v, ctx) => {
    const opts = [v.option_a, v.option_b, v.option_c, v.option_d].map((o) => o.trim().toLowerCase());
    if (new Set(opts).size < 4) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['option_d'], message: 'All four options must be different' });
  });

export type QuestionFormValues = z.infer<typeof questionFormSchema>;
