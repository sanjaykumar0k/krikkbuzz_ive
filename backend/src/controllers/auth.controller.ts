import type { Request, Response } from 'express';
import {
  changeUserPassword,
  getPublicUserProfile,
  getUserProfile,
  loginUser,
  signupUser,
  updateUserProfile,
} from '../services/auth.service.js';
import { AppError } from '../utils/appError.js';
import type { AuthenticatedRequest } from '../middleware/auth.middleware.js';
import type {
  LoginInput,
  SignupInput,
  UpdateProfileInput,
} from '../validators/auth.validator.js';

export async function signup(req: Request, res: Response): Promise<void> {
  const result = await signupUser(req.body as SignupInput);
  res.status(201).json(result);
}

export async function login(req: Request, res: Response): Promise<void> {
  const result = await loginUser(req.body as LoginInput);
  res.status(200).json(result);
}

export async function getMe(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  res.status(200).json({ user: req.user });
}

export async function getProfile(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const matchId =
    typeof req.query.matchId === 'string' && req.query.matchId.trim()
      ? req.query.matchId.trim()
      : 'demo';
  const profile = await getUserProfile(req.user!.id, matchId);
  res.status(200).json(profile);
}

export async function updateMe(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const user = await updateUserProfile(
    req.user!.id,
    req.body as UpdateProfileInput
  );
  res.status(200).json({ user });
}

export async function changePassword(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const currentPassword =
    typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword =
    typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const result = await changeUserPassword(req.user!.id, currentPassword, newPassword);
  res.status(200).json(result);
}

export async function getPublicProfile(
  req: Request,
  res: Response
): Promise<void> {
  const user = await getPublicUserProfile(req.params.id);
  res.status(200).json({ user });
}

export async function updateUserById(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (req.params.id !== req.user!.id) {
    throw new AppError(
      403,
      'You can only edit your own profile.',
      'FORBIDDEN'
    );
  }
  const user = await updateUserProfile(req.user!.id, req.body as UpdateProfileInput);
  res.status(200).json({ user });
}

