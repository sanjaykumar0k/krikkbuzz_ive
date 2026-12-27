import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import userRoutes from './user.routes.js';
import matchRoutes from './match.routes.js';
import adminRoutes from './admin.routes.js';
import docsRoutes from './docs.routes.js';
import platformRoutes from './platform.routes.js';

const router = Router();

router.use('/', docsRoutes);
router.use('/health', healthRoutes);
router.use('/platform', platformRoutes);
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/matches', matchRoutes);
router.use('/admin', adminRoutes);

export default router;
