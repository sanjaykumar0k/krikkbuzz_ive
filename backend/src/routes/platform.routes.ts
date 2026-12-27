import { Router } from 'express';
import { getPlatformConfig } from '../services/platformConfig.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

// Public read so all user pages respect live admin controls immediately on load.
router.get(
  '/config',
  asyncHandler(async (_req, res) => {
    const config = await getPlatformConfig();
    res.status(200).json({ config });
  })
);

export default router;

