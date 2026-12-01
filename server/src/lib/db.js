import {log} from '../observability/logger.js';
import "dotenv/config";
import pg from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const connectionString = process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/saraldocs";
// Prisma's pg adapter serializes DateTime values as UTC without an offset.
// Keep every connection in UTC, including database-generated cleanup timestamps.
const pool = new pg.Pool({ connectionString, options: '-c timezone=UTC' });
const schema = new URL(connectionString).searchParams.get("schema") || "public";
const adapter = new PrismaPg(pool, { schema });

export const prisma = new PrismaClient({ adapter });

/**
 * Append-only audit helper.
 * @param {import('@prisma/client').Prisma.TransactionClient} tx
 * @param {string|null} userId
 * @param {string} action
 * @param {string} entityType
 * @param {string|null} entityId
 */
export async function audit(tx, userId, action, entityType, entityId = null) {
  try {
    await tx.auditLog.create({
      data: {
        userId,
        action,
        entityType,
        entityId: entityId ? String(entityId) : null,
      },
    });
  } catch (err) {
    log('error','audit_failed',{code:err.code||'audit_failed'});
  }
}
