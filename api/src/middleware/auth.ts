import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { db } from '../database';
import type { JwtPayload, Machine } from '../types';

const JWT_SECRET = process.env.JWT_SECRET || 'certjem-dev-secret-change-in-production';

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'No token provided' });
    return;
  }
  try {
    const token = header.slice(7);
    req.user = jwt.verify(token, JWT_SECRET) as JwtPayload;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

export function requireMachine(req: Request, res: Response, next: NextFunction) {
  const key = req.headers['x-api-key'] as string;
  if (!key) {
    res.status(401).json({ error: 'No API key provided' });
    return;
  }
  const machine = db.prepare('SELECT * FROM machines WHERE api_key = ?').get(key) as Machine | undefined;
  if (!machine) {
    res.status(401).json({ error: 'Invalid API key' });
    return;
  }
  // Update last seen and IP
  db.prepare('UPDATE machines SET last_seen_at = CURRENT_TIMESTAMP, ip_address = ? WHERE id = ?').run(
    req.ip ?? null,
    machine.id
  );
  req.machine = machine;
  next();
}

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}
