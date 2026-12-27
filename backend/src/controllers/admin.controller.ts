import type { Request, Response } from 'express';
import { Role } from '@prisma/client';
import type { AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { controlSimulation, getAdminStats } from '../services/admin.service.js';
import { listAuditLogs } from '../services/audit.service.js';
import { updatePlatformConfigAsAdmin } from '../services/platformConfig.service.js';
import {
  adjustPredictionScore,
  adjustUserXp,
  changeUserRole,
  createAchievementAsAdmin,
  createPollAsAdmin,
  deleteAchievementAsAdmin,
  deleteChatMessageAsAdmin,
  deletePollAsAdmin,
  getSystemAnalyticsForAdmin,
  listAchievementsForAdmin,
  listAllPredictionsForAdmin,
  listAllUsersForAdmin,
  listChatForModeration,
  listPollsForAdmin,
  setUserSuspensionStatus,
  updatePollAsAdmin,
} from '../services/rbacAdmin.service.js';
import type { SimulateActionInput } from '../validators/admin.validator.js';
import { AppError } from '../utils/appError.js';

export async function simulate(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const result = await controlSimulation(
    req.params.id,
    (req.body ?? { action: 'step' }) as SimulateActionInput,
    req.user?.id
  );
  res.status(200).json(result);
}

export async function adminStats(req: Request, res: Response): Promise<void> {
  const matchId = typeof req.query.matchId === 'string' ? req.query.matchId : 'demo';
  const stats = await getAdminStats(matchId);
  res.status(200).json(stats);
}

export async function adminListUsers(_req: Request, res: Response): Promise<void> {
  const users = await listAllUsersForAdmin();
  res.status(200).json({ users });
}

export async function adminChangeRole(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const roleRaw = req.body?.role;
  if (roleRaw !== Role.FAN && roleRaw !== Role.ADMIN) {
    throw new AppError(400, 'Role must be FAN or ADMIN.', 'INVALID_ROLE');
  }
  const user = await changeUserRole(req.user!.id, req.params.id, roleRaw);
  res.status(200).json({ user });
}

export async function adminSetUserStatus(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const isSuspended = Boolean(req.body?.isSuspended);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
  const user = await setUserSuspensionStatus(
    req.user!.id,
    req.params.id,
    isSuspended,
    reason
  );
  res.status(200).json({ user });
}

export async function adminAdjustXp(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const delta = Number(req.body?.delta);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
  const user = await adjustUserXp(req.user!.id, req.params.id, delta, reason);
  res.status(200).json({ user });
}

export async function adminListPredictions(req: Request, res: Response): Promise<void> {
  const matchId = typeof req.query.matchId === 'string' && req.query.matchId ? req.query.matchId : undefined;
  const predictions = await listAllPredictionsForAdmin(matchId);
  res.status(200).json({ predictions });
}

export async function adminAdjustPrediction(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const points = Number(req.body?.points);
  const isCorrect = Boolean(req.body?.isCorrect);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
  const prediction = await adjustPredictionScore(
    req.user!.id,
    req.params.id,
    points,
    isCorrect,
    reason
  );
  res.status(200).json({ prediction });
}

export async function adminListChat(req: Request, res: Response): Promise<void> {
  const matchId = typeof req.query.matchId === 'string' && req.query.matchId ? req.query.matchId : undefined;
  const messages = await listChatForModeration(matchId);
  res.status(200).json({ messages });
}

export async function adminDeleteChat(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
  const result = await deleteChatMessageAsAdmin(req.user!.id, req.params.id, reason);
  res.status(200).json(result);
}

export async function adminListPolls(req: Request, res: Response): Promise<void> {
  const matchId = typeof req.query.matchId === 'string' && req.query.matchId ? req.query.matchId : undefined;
  const polls = await listPollsForAdmin(matchId);
  res.status(200).json({ polls });
}

export async function adminCreatePoll(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const poll = await createPollAsAdmin(req.user!.id, {
    matchId: typeof req.body?.matchId === 'string' ? req.body.matchId : 'demo',
    question: typeof req.body?.question === 'string' ? req.body.question : '',
    options: Array.isArray(req.body?.options) ? req.body.options.map(String) : [],
  });
  res.status(201).json({ poll });
}

export async function adminUpdatePoll(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const status = req.body?.status === 'CLOSED' ? 'CLOSED' : req.body?.status === 'OPEN' ? 'OPEN' : undefined;
  const question = typeof req.body?.question === 'string' ? req.body.question : undefined;
  const poll = await updatePollAsAdmin(req.user!.id, req.params.id, { question, status });
  res.status(200).json({ poll });
}

export async function adminDeletePoll(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const result = await deletePollAsAdmin(req.user!.id, req.params.id);
  res.status(200).json(result);
}

export async function adminListAchievements(_req: Request, res: Response): Promise<void> {
  const achievements = await listAchievementsForAdmin();
  res.status(200).json({ achievements });
}

export async function adminUpdatePlatformConfig(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const config = await updatePlatformConfigAsAdmin(req.user!.id, {
    announcement:
      req.body?.announcement === null
        ? null
        : typeof req.body?.announcement === 'string'
          ? req.body.announcement
          : undefined,
    announcementLevel:
      typeof req.body?.announcementLevel === 'string'
        ? req.body.announcementLevel
        : undefined,
    maintenanceMode:
      typeof req.body?.maintenanceMode === 'boolean'
        ? req.body.maintenanceMode
        : undefined,
    disabledPages: Array.isArray(req.body?.disabledPages)
      ? req.body.disabledPages.map(String)
      : undefined,
    featuredMatchId:
      typeof req.body?.featuredMatchId === 'string'
        ? req.body.featuredMatchId
        : undefined,
  });
  res.status(200).json({ config });
}

export async function adminCreateAchievement(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const achievement = await createAchievementAsAdmin(req.user!.id, {
    id: typeof req.body?.id === 'string' ? req.body.id : undefined,
    name: typeof req.body?.name === 'string' ? req.body.name : '',
    description: typeof req.body?.description === 'string' ? req.body.description : '',
    icon: typeof req.body?.icon === 'string' ? req.body.icon : '🏅',
    requiredCondition:
      typeof req.body?.requiredCondition === 'string' ? req.body.requiredCondition : '',
    xpReward: typeof req.body?.xpReward === 'number' ? req.body.xpReward : Number(req.body?.xpReward ?? 50),
  });
  res.status(201).json({ achievement });
}

export async function adminDeleteAchievement(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const result = await deleteAchievementAsAdmin(req.user!.id, req.params.id);
  res.status(200).json(result);
}

export async function adminAuditLogs(req: Request, res: Response): Promise<void> {
  const limit = Number(req.query.limit ?? 100);
  const action = typeof req.query.action === 'string' && req.query.action ? req.query.action : undefined;
  const targetType =
    typeof req.query.targetType === 'string' && req.query.targetType ? req.query.targetType : undefined;
  const logs = await listAuditLogs({
    limit: Number.isFinite(limit) ? limit : 100,
    action,
    targetType,
  });
  res.status(200).json({ logs });
}

export async function adminSystemAnalytics(_req: Request, res: Response): Promise<void> {
  const system = await getSystemAnalyticsForAdmin();
  res.status(200).json(system);
}
