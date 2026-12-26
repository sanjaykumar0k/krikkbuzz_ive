import { Router } from 'express';
import { Role } from '@prisma/client';
import {
  createNewMatch,
  getBalls,
  getMatch,
  getMatches,
  getSummaries,
  listPolls,
  removeMatch,
  updateMatch,
  votePoll,
} from '../controllers/match.controller.js';
import {
  getInsights,
  listMyPredictions,
  submitPrediction,
} from '../controllers/prediction.controller.js';
import { getLeaderboard } from '../controllers/leaderboard.controller.js';
import {
  createChatMessage,
  getChatMessages,
  getFanZone,
  postReaction,
} from '../controllers/chat.controller.js';
import { askMatchQuestion } from '../controllers/ask.controller.js';
import { simulate } from '../controllers/admin.controller.js';
import {
  getPlayerBattleComparison,
  getPlayers,
  getPredictionAnalytics,
  getShotMap,
  getWinProbability,
} from '../controllers/intelligence.controller.js';
import { getBowlingSpells, getMatchHighlights } from '../services/highlights.service.js';
import {
  authenticate,
  optionalAuth,
  requireRole,
} from '../middleware/auth.middleware.js';
import { chatRateLimiter } from '../middleware/rateLimit.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  ballsQuerySchema,
  matchIdParamSchema,
} from '../validators/match.validator.js';
import { createPredictionSchema } from '../validators/prediction.validator.js';
import {
  chatQuerySchema,
  createChatMessageSchema,
} from '../validators/chat.validator.js';
import { askMatchSchema } from '../validators/ask.validator.js';
import { simulateActionSchema } from '../validators/admin.validator.js';

const router = Router();

// Match listing, admin creation & details
router.get('/', asyncHandler(getMatches));
router.post(
  '/',
  authenticate,
  requireRole(Role.ADMIN),
  asyncHandler(createNewMatch)
);
router.get('/:id', validate(matchIdParamSchema, 'params'), asyncHandler(getMatch));
router.patch(
  '/:id',
  authenticate,
  requireRole(Role.ADMIN),
  validate(matchIdParamSchema, 'params'),
  asyncHandler(updateMatch)
);
router.delete(
  '/:id',
  authenticate,
  requireRole(Role.ADMIN),
  validate(matchIdParamSchema, 'params'),
  asyncHandler(removeMatch)
);
router.get(
  '/:id/balls',
  validate(matchIdParamSchema, 'params'),
  validate(ballsQuerySchema, 'query'),
  asyncHandler(getBalls)
);
router.get(
  '/:id/summaries',
  validate(matchIdParamSchema, 'params'),
  asyncHandler(getSummaries)
);
router.get(
  '/:id/polls',
  optionalAuth,
  validate(matchIdParamSchema, 'params'),
  asyncHandler(listPolls)
);
router.post(
  '/:id/polls/vote',
  authenticate,
  validate(matchIdParamSchema, 'params'),
  asyncHandler(votePoll)
);

// Krikbuzz Live 2.0 Intelligence, Shot Map & Player Battle Analytics
router.get(
  '/:id/win-probability',
  validate(matchIdParamSchema, 'params'),
  asyncHandler(getWinProbability)
);
router.get(
  '/:id/prediction-analytics',
  validate(matchIdParamSchema, 'params'),
  asyncHandler(getPredictionAnalytics)
);
router.get(
  '/:id/shot-map',
  validate(matchIdParamSchema, 'params'),
  asyncHandler(getShotMap)
);
router.get(
  '/:id/players',
  validate(matchIdParamSchema, 'params'),
  asyncHandler(getPlayers)
);
router.get(
  '/:id/player-battle',
  validate(matchIdParamSchema, 'params'),
  asyncHandler(getPlayerBattleComparison)
);
router.get(
  '/:id/highlights',
  validate(matchIdParamSchema, 'params'),
  asyncHandler(async (req, res) => {
    const data = await getMatchHighlights(req.params.id);
    res.status(200).json(data);
  })
);
router.get(
  '/:id/bowling-spells',
  validate(matchIdParamSchema, 'params'),
  asyncHandler(async (req, res) => {
    const data = await getBowlingSpells(req.params.id);
    res.status(200).json(data);
  })
);

// Predictions (insights public with optional user stats; submission requires auth)
router.get(
  '/:id/predictions/insights',
  optionalAuth,
  validate(matchIdParamSchema, 'params'),
  asyncHandler(getInsights)
);
router.get(
  '/:id/predictions',
  authenticate,
  validate(matchIdParamSchema, 'params'),
  asyncHandler(listMyPredictions)
);
router.post(
  '/:id/predictions',
  authenticate,
  validate(matchIdParamSchema, 'params'),
  validate(createPredictionSchema),
  asyncHandler(submitPrediction)
);

// Leaderboard
router.get(
  '/:id/leaderboard',
  validate(matchIdParamSchema, 'params'),
  asyncHandler(getLeaderboard)
);

// Fan chat & Fan Zone summary/reactions
router.get(
  '/:id/fanzone',
  validate(matchIdParamSchema, 'params'),
  asyncHandler(getFanZone)
);
router.post(
  '/:id/reactions',
  optionalAuth,
  validate(matchIdParamSchema, 'params'),
  asyncHandler(postReaction)
);
router.get(
  '/:id/chat',
  validate(matchIdParamSchema, 'params'),
  validate(chatQuerySchema, 'query'),
  asyncHandler(getChatMessages)
);
router.post(
  '/:id/chat',
  authenticate,
  chatRateLimiter,
  validate(matchIdParamSchema, 'params'),
  validate(createChatMessageSchema),
  asyncHandler(createChatMessage)
);

// Ask the Match AI assistant
router.post(
  '/:id/ask',
  optionalAuth,
  validate(matchIdParamSchema, 'params'),
  validate(askMatchSchema),
  asyncHandler(askMatchQuestion)
);

// Admin match simulation control (ADMIN role enforced on backend)
router.post(
  '/:id/simulate',
  authenticate,
  requireRole(Role.ADMIN),
  validate(matchIdParamSchema, 'params'),
  validate(simulateActionSchema),
  asyncHandler(simulate)
);

export default router;

