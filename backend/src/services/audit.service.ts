import { prisma } from '../config/prisma.js';

export interface RecordAuditInput {
  adminId: string;
  action: string;
  targetType: string;
  targetId: string;
  description: string;
}

export async function recordAuditLog(input: RecordAuditInput) {
  return prisma.auditLog.create({
    data: {
      adminId: input.adminId,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      description: input.description,
    },
  });
}

export async function listAuditLogs(options?: {
  limit?: number;
  action?: string;
  targetType?: string;
}) {
  const limit = Math.min(200, Math.max(1, options?.limit ?? 100));
  return prisma.auditLog.findMany({
    where: {
      ...(options?.action ? { action: options.action } : {}),
      ...(options?.targetType ? { targetType: options.targetType } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      admin: {
        select: { id: true, name: true, email: true, role: true },
      },
    },
  });
}

