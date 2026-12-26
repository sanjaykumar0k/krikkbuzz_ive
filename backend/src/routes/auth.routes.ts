import { Router } from 'express';
import {
  changePassword,
  getMe,
  getProfile,
  login,
  signup,
  updateMe,
} from '../controllers/auth.controller.js';
import { getMyAchievements } from '../controllers/intelligence.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  loginSchema,
  signupSchema,
  updateProfileSchema,
} from '../validators/auth.validator.js';

const router = Router();

router.post('/signup', validate(signupSchema), asyncHandler(signup));
router.post('/login', validate(loginSchema), asyncHandler(login));
router.get('/me', authenticate, asyncHandler(getMe));
router.patch(
  '/me',
  authenticate,
  validate(updateProfileSchema),
  asyncHandler(updateMe)
);
router.get('/profile', authenticate, asyncHandler(getProfile));
router.get('/achievements', authenticate, asyncHandler(getMyAchievements));
router.post('/change-password', authenticate, asyncHandler(changePassword));

export default router;

