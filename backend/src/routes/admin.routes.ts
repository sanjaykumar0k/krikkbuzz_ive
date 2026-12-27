import { Router } from 'express';
import { Role } from '@prisma/client';
import {
  adminAdjustPrediction,
  adminAdjustXp,
  adminAuditLogs,
  adminChangeRole,
  adminCreateAchievement,
  adminCreatePoll,
  adminDeleteAchievement,
  adminDeleteChat,
  adminDeletePoll,
  adminListAchievements,
  adminListChat,
  adminListPolls,
  adminListPredictions,
  adminListUsers,
  adminSetUserStatus,
  adminStats,
  adminSystemAnalytics,
  adminUpdatePlatformConfig,
  adminUpdatePoll,
} from '../controllers/admin.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

// Every admin route requires BOTH valid non-suspended JWT and ADMIN role.
router.use(authenticate, requireRole(Role.ADMIN));

router.get('/stats', asyncHandler(adminStats));
router.get('/system', asyncHandler(adminSystemAnalytics));
router.get('/audit-logs', asyncHandler(adminAuditLogs));
router.patch('/platform/config', asyncHandler(adminUpdatePlatformConfig));

// User management
router.get('/users', asyncHandler(adminListUsers));
router.patch('/users/:id/role', asyncHandler(adminChangeRole));
router.patch('/users/:id/status', asyncHandler(adminSetUserStatus));
router.post('/users/:id/adjust-xp', asyncHandler(adminAdjustXp));

// Prediction monitoring & audited adjustments
router.get('/predictions', asyncHandler(adminListPredictions));
router.patch('/predictions/:id/adjust', asyncHandler(adminAdjustPrediction));

// Chat moderation
router.get('/chat', asyncHandler(adminListChat));
router.delete('/chat/:id', asyncHandler(adminDeleteChat));

// Poll management
router.get('/polls', asyncHandler(adminListPolls));
router.post('/polls', asyncHandler(adminCreatePoll));
router.patch('/polls/:id', asyncHandler(adminUpdatePoll));
router.delete('/polls/:id', asyncHandler(adminDeletePoll));

// Achievement management
router.get('/achievements', asyncHandler(adminListAchievements));
router.post('/achievements', asyncHandler(adminCreateAchievement));
router.delete('/achievements/:id', asyncHandler(adminDeleteAchievement));

export default router;
