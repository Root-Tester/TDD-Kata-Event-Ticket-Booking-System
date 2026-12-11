import { z } from 'zod';

export const registrationSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),

  email: z.string().trim().toLowerCase().email('Invalid email address'),

  password: z.string().min(8, 'Password must contain at least 8 characters'),
});
