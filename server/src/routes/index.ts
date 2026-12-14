import express, { Request, Response } from 'express';
import { healthRouter } from './health';

import { authRouter } from './auth';
import { licenseRouter, subscriptionRouter } from './license';
import { paymentRequestRouter } from './payment-requests';
import { syncRouter } from './sync';

export const apiRouter = express.Router();

// Information racine de l'API
apiRouter.get('/', (req: Request, res: Response) => {
  res.status(200).json({
    name: 'Campus360 Central REST API',
    version: '1.0.0',
    status: 'running',
    documentation: '/api/v1/health',
    timestamp: new Date().toISOString(),
  });
});

// Montage du sous-routeur de santé : /api/v1/health
apiRouter.use(healthRouter);

// Auth, License, Subscription, Payment Requests
apiRouter.use('/auth', authRouter);
apiRouter.use('/license', licenseRouter);
apiRouter.use('/subscription', subscriptionRouter);
apiRouter.use('/payment-requests', paymentRequestRouter);
apiRouter.use('/sync', syncRouter);
// apiRouter.use('/establishments', establishmentsRouter);

