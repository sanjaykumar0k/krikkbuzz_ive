-- CreateTable
CREATE TABLE IF NOT EXISTS "SiteSetting" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "announcement" TEXT,
    "announcementLevel" TEXT NOT NULL DEFAULT 'info',
    "maintenanceMode" BOOLEAN NOT NULL DEFAULT false,
    "disabledPages" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "featuredMatchId" TEXT NOT NULL DEFAULT 'demo',
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SiteSetting_pkey" PRIMARY KEY ("id")
);

