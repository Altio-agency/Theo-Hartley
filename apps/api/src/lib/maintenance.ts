import { prisma } from '../db.js';
import { completeFinished, expireStaleHolds } from '../services/booking.js';

/** Runs every minute from server.ts: releases the seats of holds that ran out, completes finished journeys, removes dead sessions and used-up tokens. */
export async function runMaintenance() {
  const expired = await expireStaleHolds();
  const completed = await completeFinished();
  await prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await prisma.downloadToken.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 30 * 86_400_000) } } });
  await prisma.user.updateMany({ where: { verifyExpires: { lt: new Date() } }, data: { verifyHash: null, verifyExpires: null } });
  return { expired, completed };
}
