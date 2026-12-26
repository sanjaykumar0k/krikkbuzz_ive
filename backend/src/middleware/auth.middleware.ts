import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { Role } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/appError.js';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  avatarUrl?: string | null;
  isSuspended?: boolean;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

interface JwtPayload {
  sub: string;
  role: Role;
  email: string;
}

export function signAuthToken(user: AuthUser): string {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      email: user.email,
    },
    env.JWT_SECRET,
    {
      expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
    }
  );
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  return token.trim();
}

async function resolveUserFromToken(token: string): Promise<AuthUser | null> {
  const payload = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
  if (!payload?.sub) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      avatarUrl: true,
      isSuspended: true,
    },
  });

  return user;
}

export function authenticate(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  const token = extractBearerToken(req);
  if (!token) {
    next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'));
    return;
  }

  resolveUserFromToken(token)
    .then((user) => {
      if (!user) {
        next(new AppError(401, 'Invalid authentication token', 'UNAUTHORIZED'));
        return;
      }
      if (user.isSuspended) {
        next(
          new AppError(
            403,
            'Your account has been suspended by an administrator.',
            'ACCOUNT_SUSPENDED'
          )
        );
        return;
      }
      req.user = user;
      next();
    })
    .catch(() => {
      next(new AppError(401, 'Invalid or expired token', 'UNAUTHORIZED'));
    });
}

export function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  const token = extractBearerToken(req);
  if (!token) {
    next();
    return;
  }

  resolveUserFromToken(token)
    .then((user) => {
      if (user && !user.isSuspended) {
        req.user = user;
      }
      next();
    })
    .catch(() => {
      next();
    });
}

export function requireRole(...allowedRoles: Role[]) {
  return (
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction
  ): void => {
    if (!req.user) {
      next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          'You do not have permission to perform this action',
          'FORBIDDEN'
        )
      );
      return;
    }

    next();
  };
}

