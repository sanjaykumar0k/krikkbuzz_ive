import { z } from 'zod';

export const signupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(80, 'Name must be at most 80 characters'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address')
    .max(120, 'Email is too long'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must be at most 128 characters'),
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const avatarUrlSchema = z
  .string()
  .trim()
  .max(600000, 'Profile picture is too large')
  .refine(
    (val) =>
      val === '' ||
      /^https?:\/\/.+/i.test(val) ||
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(val),
    'Avatar must be an http(s) URL or a valid image file'
  )
  .nullable()
  .optional();

export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(80, 'Name must be at most 80 characters')
    .optional(),
  avatarUrl: avatarUrlSchema,
  phone: z.string().trim().max(24, 'Phone number is too long').nullable().optional(),
  location: z.string().trim().max(80, 'Location is too long').nullable().optional(),
  favoriteTeam: z
    .string()
    .trim()
    .max(60, 'Favorite team name is too long')
    .nullable()
    .optional(),
  bio: z.string().trim().max(240, 'Bio must be 240 characters or fewer').nullable().optional(),
  dateOfBirth: z
    .string()
    .trim()
    .refine(
      (val) => val === '' || /^\d{4}-\d{2}-\d{2}$/.test(val),
      'Date of birth must be in YYYY-MM-DD format'
    )
    .nullable()
    .optional(),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

