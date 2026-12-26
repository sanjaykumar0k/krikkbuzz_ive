import bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { signAuthToken, type AuthUser } from '../middleware/auth.middleware.js';
import { AppError } from '../utils/appError.js';
import { getUserPredictions } from './prediction.service.js';
import type {
  LoginInput,
  SignupInput,
  UpdateProfileInput,
} from '../validators/auth.validator.js';

const SALT_ROUNDS = 10;

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export async function signupUser(input: SignupInput): Promise<AuthResponse> {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });

  if (existing) {
    throw new AppError(409, 'An account with this email already exists', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);

  // Public registrations always receive the FAN role; any caller-supplied role is ignored.
  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash,
      role: Role.FAN,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      avatarUrl: true,
    },
  });

  const token = signAuthToken(user);
  return { token, user };
}

export async function loginUser(input: LoginInput): Promise<AuthResponse> {
  const record = await prisma.user.findUnique({
    where: { email: input.email },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      avatarUrl: true,
      isSuspended: true,
      suspendedReason: true,
      passwordHash: true,
    },
  });

  if (!record) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const isValidPassword = await bcrypt.compare(input.password, record.passwordHash);
  if (!isValidPassword) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  if (record.isSuspended) {
    throw new AppError(
      403,
      record.suspendedReason
        ? `Account suspended: ${record.suspendedReason}`
        : 'Your account has been suspended by an administrator.',
      'ACCOUNT_SUSPENDED'
    );
  }

  const user: AuthUser = {
    id: record.id,
    name: record.name,
    email: record.email,
    role: record.role,
    avatarUrl: record.avatarUrl,
  };

  const token = signAuthToken(user);
  return { token, user };
}

export async function getUserProfile(userId: string, matchId = 'demo') {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      avatarUrl: true,
      phone: true,
      location: true,
      favoriteTeam: true,
      bio: true,
      dateOfBirth: true,
      createdAt: true,
    },
  });

  if (!user) {
    throw new AppError(404, 'User not found', 'NOT_FOUND');
  }

  const [totalChatMessages, recentMessages, matchExists] = await Promise.all([
    prisma.chatMessage.count({ where: { userId } }),
    prisma.chatMessage.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: {
        id: true,
        matchId: true,
        text: true,
        createdAt: true,
      },
    }),
    prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    }),
  ]);

  const predSummary = matchExists
    ? await getUserPredictions(matchId, userId)
    : {
        predictions: [],
        totalPoints: 0,
        stats: {
          totalPoints: 0,
          totalPredictions: 0,
          scoredCount: 0,
          pendingCount: 0,
          exactCount: 0,
          adjacentCount: 0,
          missedCount: 0,
          accuracy: 0,
          currentStreak: 0,
          bestStreak: 0,
          tier: 'Rookie' as const,
          rank: null,
          totalPlayers: 0,
        },
      };

  return {
    user,
    stats: {
      ...predSummary.stats,
      totalChatMessages,
    },
    recentPredictions: predSummary.predictions.slice(0, 10),
    recentMessages,
  };
}

export async function updateUserProfile(
  userId: string,
  input: UpdateProfileInput
) {
  const data: Record<string, string | null> = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.avatarUrl !== undefined) data.avatarUrl = input.avatarUrl || null;
  if (input.phone !== undefined) data.phone = input.phone || null;
  if (input.location !== undefined) data.location = input.location || null;
  if (input.favoriteTeam !== undefined) data.favoriteTeam = input.favoriteTeam || null;
  if (input.bio !== undefined) data.bio = input.bio || null;
  if (input.dateOfBirth !== undefined) data.dateOfBirth = input.dateOfBirth || null;

  return prisma.user.update({
    where: { id: userId },
    data,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      avatarUrl: true,
      phone: true,
      location: true,
      favoriteTeam: true,
      bio: true,
      dateOfBirth: true,
      createdAt: true,
    },
  });
}

export async function changeUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string
) {
  if (newPassword.length < 8) {
    throw new AppError(400, 'New password must be at least 8 characters.', 'WEAK_PASSWORD');
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, passwordHash: true },
  });
  if (!user) {
    throw new AppError(404, 'User not found', 'NOT_FOUND');
  }

  const ok = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!ok) {
    throw new AppError(400, 'Current password is incorrect.', 'INVALID_PASSWORD');
  }

  const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash },
  });

  return { updated: true };
}

/** Public user profile (never exposes email, phone, dateOfBirth, or passwordHash). */
export async function getPublicUserProfile(targetUserId: string) {
  const user = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: {
      id: true,
      name: true,
      role: true,
      avatarUrl: true,
      location: true,
      favoriteTeam: true,
      bio: true,
      xpPoints: true,
      fanLevel: true,
      isSuspended: true,
      createdAt: true,
      userAchievements: {
        orderBy: { awardedAt: 'desc' },
        include: {
          achievement: {
            select: { id: true, name: true, description: true, icon: true, xpReward: true },
          },
        },
      },
      _count: {
        select: { predictions: true, chatMessages: true },
      },
    },
  });

  if (!user) {
    throw new AppError(404, 'User not found', 'USER_NOT_FOUND');
  }

  return {
    id: user.id,
    name: user.name,
    role: user.role,
    avatarUrl: user.avatarUrl,
    location: user.location,
    favoriteTeam: user.favoriteTeam,
    bio: user.bio,
    xpPoints: user.xpPoints,
    fanLevel: user.fanLevel,
    isSuspended: user.isSuspended,
    createdAt: user.createdAt,
    stats: {
      totalPredictions: user._count.predictions,
      totalChatMessages: user._count.chatMessages,
    },
    badges: user.userAchievements.map((ua) => ({
      ...ua.achievement,
      awardedAt: ua.awardedAt,
    })),
  };
}
