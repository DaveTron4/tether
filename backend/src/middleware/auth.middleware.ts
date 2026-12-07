// src/middleware/auth.middleware.ts
import type { Request, Response, NextFunction } from 'express';
import type { AuthRequest } from '../models/authRequest.interface.js';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';

// The Token Verifier
export const verifyToken = (req: AuthRequest, res: Response, next: NextFunction) => {
  const rawAuthHeader = (req.get && req.get('authorization')) || req.headers['authorization'];
  const authHeader = typeof rawAuthHeader === 'string' ? rawAuthHeader : Array.isArray(rawAuthHeader) ? rawAuthHeader[0] : undefined;
  const token = authHeader?.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access denied. No token provided.' });
  }

  try {
    const JWT_SECRET = process.env.JWT_SECRET;
    if (!JWT_SECRET) return res.status(500).json({ error: 'Server misconfigured: JWT secret missing' });
    
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    req.user = decoded;
    next(); 
  } catch (err: any) {
    if (err?.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired. Please log in again.' });
    }
    res.status(403).json({ error: 'Invalid token.' });
  }
};

// The Admin Check
export const isAdmin = (req: AuthRequest, res: Response, next: NextFunction) => {

  if (!req.user || (req.user.role !== 'admin' && req.user.role !== 'superadmin')) {
    return res.status(403).json({ error: 'Access denied. Admins only.' });
  }
  next();
};

// The Super Admin Check
// Fails closed: if SUPER_ADMIN_SECRET is not configured, nobody gets in.
export const isSuperAdmin = (req: AuthRequest, res: Response, next: NextFunction) => {
  const expected = process.env.SUPER_ADMIN_SECRET;
  const provided = req.headers['x-super-admin-secret'];

  if (!expected || typeof provided !== 'string' || !safeEqual(provided, expected)) {
    return res.status(403).json({ error: 'Access denied. Super admins only.' });
  }
  next();
};

// Constant-time comparison so the secret can't be guessed from response timing
const safeEqual = (a: string, b: string) => {
  const bufA = crypto.createHash('sha256').update(a).digest();
  const bufB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(bufA, bufB);
};
