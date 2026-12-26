import { Router } from 'express';
import { getPublicProfile, updateUserById } from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { updateProfileSchema } from '../validators/auth.validator.js';

const router = Router();

router.get('/:id/public', asyncHandler(getPublicProfile));
router.patch(
  '/:id',
  authenticate,
  validate(updateProfileSchema),
  asyncHandler(updateUserById)
);

export default router;

