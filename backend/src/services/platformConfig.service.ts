import { prisma } from '../config/prisma.js';
import { broadcastGlobalEvent } from '../websocket/index.js';
import { recordAuditLog } from './audit.service.js';

export const CONTROLLABLE_PAGES = [
  'live',
  'intelligence',
  'predictions',
  'leaderboard',
  'analytics',
  'fan-zone',
  'ask',
] as const;

export type ControllablePageKey = (typeof CONTROLLABLE_PAGES)[number];
export type AnnouncementLevel = 'info' | 'warning' | 'danger';

export interface PlatformConfigDTO {
  announcement: string | null;
  announcementLevel: AnnouncementLevel;
  maintenanceMode: boolean;
  disabledPages: string[];
  featuredMatchId: string;
  updatedAt: string;
}

const DEFAULT_CONFIG: PlatformConfigDTO = {
  announcement: null,
  announcementLevel: 'info',
  maintenanceMode: false,
  disabledPages: [],
  featuredMatchId: 'demo',
  updatedAt: new Date().toISOString(),
};

function sanitizeLevel(raw?: string | null): AnnouncementLevel {
  if (raw === 'warning' || raw === 'danger') return raw;
  return 'info';
}

function toDto(row: {
  announcement: string | null;
  announcementLevel: string;
  maintenanceMode: boolean;
  disabledPages: string[];
  featuredMatchId: string;
  updatedAt: Date;
}): PlatformConfigDTO {
  return {
    announcement: row.announcement?.trim() || null,
    announcementLevel: sanitizeLevel(row.announcementLevel),
    maintenanceMode: row.maintenanceMode,
    disabledPages: row.disabledPages.filter((p) =>
      (CONTROLLABLE_PAGES as readonly string[]).includes(p)
    ),
    featuredMatchId: row.featuredMatchId || 'demo',
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getPlatformConfig(): Promise<PlatformConfigDTO> {
  try {
    const row = await prisma.siteSetting.upsert({
      where: { id: 'default' },
      update: {},
      create: {
        id: 'default',
        announcement: null,
        announcementLevel: 'info',
        maintenanceMode: false,
        disabledPages: [],
        featuredMatchId: 'demo',
      },
    });
    return toDto(row);
  } catch {
    return DEFAULT_CONFIG;
  }
}

export async function updatePlatformConfigAsAdmin(
  adminId: string,
  input: {
    announcement?: string | null;
    announcementLevel?: string;
    maintenanceMode?: boolean;
    disabledPages?: string[];
    featuredMatchId?: string;
  }
): Promise<PlatformConfigDTO> {
  const current = await getPlatformConfig();

  const nextAnnouncement =
    input.announcement === undefined
      ? current.announcement
      : input.announcement?.trim() || null;

  const nextLevel =
    input.announcementLevel === undefined
      ? current.announcementLevel
      : sanitizeLevel(input.announcementLevel);

  const nextMaintenance =
    typeof input.maintenanceMode === 'boolean'
      ? input.maintenanceMode
      : current.maintenanceMode;

  const nextDisabledPages = Array.isArray(input.disabledPages)
    ? Array.from(
        new Set(
          input.disabledPages.filter((p) =>
            (CONTROLLABLE_PAGES as readonly string[]).includes(p)
          )
        )
      )
    : current.disabledPages;

  const nextFeaturedMatchId =
    typeof input.featuredMatchId === 'string' && input.featuredMatchId.trim()
      ? input.featuredMatchId.trim()
      : current.featuredMatchId;

  const updated = await prisma.siteSetting.upsert({
    where: { id: 'default' },
    update: {
      announcement: nextAnnouncement,
      announcementLevel: nextLevel,
      maintenanceMode: nextMaintenance,
      disabledPages: nextDisabledPages,
      featuredMatchId: nextFeaturedMatchId,
    },
    create: {
      id: 'default',
      announcement: nextAnnouncement,
      announcementLevel: nextLevel,
      maintenanceMode: nextMaintenance,
      disabledPages: nextDisabledPages,
      featuredMatchId: nextFeaturedMatchId,
    },
  });

  const dto = toDto(updated);

  await recordAuditLog({
    adminId,
    action: 'PLATFORM_CONFIG_UPDATE',
    targetType: 'SiteSetting',
    targetId: 'default',
    description: `Updated platform controls: maintenance=${dto.maintenanceMode}, disabledPages=[${dto.disabledPages.join(', ')}], featured=${dto.featuredMatchId}, announcement=${dto.announcement ? `"${dto.announcement.slice(0, 60)}"` : 'none'}.`,
  });

  // Push instantaneously to all connected fan & admin pages.
  broadcastGlobalEvent('platform_config', { config: dto });

  return dto;
}

