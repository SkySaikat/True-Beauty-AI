import { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import migration from '../supabase/migrations/20261231000000_init.sql?raw'
import shim from './supabase-shim.sql?raw'

const A = '00000000-0000-0000-0000-00000000000a'
const B = '00000000-0000-0000-0000-00000000000b'
const SCAN = '00000000-0000-0000-0000-000000000001'
const JOB = '00000000-0000-0000-0000-000000000002'
const PAYMENT = '00000000-0000-0000-0000-000000000003'

const TABLES = [
  'profiles',
  'consents',
  'scans',
  'memories',
  'subscriptions',
  'payments',
  'generation_jobs',
  'credit_ledger',
  'ai_usage',
]

let db: PGlite

/** Runs one statement the way PostgREST would: that role, that JWT claim. */
function as(role: 'anon' | 'authenticated' | 'service_role', sub: string | null, sql: string) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(sub ? { sub, role } : { role })])
    await tx.exec(`set local role ${role}`)
    return tx.query<Record<string, unknown>>(sql)
  })
}

const count = async (table: string) =>
  (await db.query<{ n: number }>(`select count(*)::int as n from public.${table}`)).rows[0]?.n

// a database per test, seeded with one row of user A's in every table
beforeEach(async () => {
  db = await PGlite.create()
  await db.exec(shim)
  await db.exec(migration)
  await db.exec(`
    insert into auth.users values ('${A}'), ('${B}');
    insert into profiles (user_id) values ('${A}');
    insert into consents (user_id, kind, policy_version) values ('${A}', 'memory', 'v1');
    insert into scans (id, user_id, season) values ('${SCAN}', '${A}', 'deep autumn');
    insert into memories (user_id, key, value, source, scan_id) values ('${A}', 'undertone', 'cool', 'correction', '${SCAN}');
    insert into subscriptions (user_id, provider, provider_ref, status, period_start, period_end)
      values ('${A}', 'stripe', 'sub_1', 'active', now(), now() + interval '1 month');
    insert into payments (id, user_id, provider, provider_ref, package_id, amount_cents, currency, status)
      values ('${PAYMENT}', '${A}', 'stripe', 'pay_1', 'pack', 999, 'usd', 'paid');
    insert into generation_jobs (id, user_id, scan_id, look_kind, look_index, request_key, paid_by)
      values ('${JOB}', '${A}', '${SCAN}', 'haircut', 0, 'req_1', 'credit');
    insert into credit_ledger (user_id, delta, reason, payment_id) values ('${A}', 8, 'purchase', '${PAYMENT}');
    insert into credit_ledger (user_id, delta, reason, job_id) values ('${A}', -1, 'generation', '${JOB}');
    insert into ai_usage (user_id, period_start, kind, count) values ('${A}', now(), 'image', 1);
  `)
})

describe('row-level security', () => {
  it('lets the owner read their rows and shows another user none of them', async () => {
    for (const table of TABLES) {
      const own = await as('authenticated', A, `select * from ${table}`)
      const other = await as('authenticated', B, `select * from ${table}`)
      expect(own.rows.length, table).toBeGreaterThan(0)
      expect(other.rows, table).toEqual([])
    }
  })

  it("does not let B update or delete A's scan", async () => {
    const updated = await as('authenticated', B, `update scans set season = 'stolen' where id = '${SCAN}'`)
    const deleted = await as('authenticated', B, `delete from scans where id = '${SCAN}'`)
    expect(updated.affectedRows).toBe(0)
    expect(deleted.affectedRows).toBe(0)
    expect((await db.query('select season from scans')).rows).toEqual([{ season: 'deep autumn' }])
  })

  it("does not let B insert a scan carrying A's id", async () => {
    await expect(as('authenticated', B, `insert into scans (user_id) values ('${A}')`)).rejects.toThrow(
      /row-level security/,
    )
  })

  it("does not let B attach a memory to A's scan", async () => {
    const sql = `insert into memories (user_id, key, value, source, scan_id) values ('${B}', 'k', 'v', 'chat', '${SCAN}')`
    await expect(as('authenticated', B, sql)).rejects.toThrow(/foreign key/)
  })

  it('does not let a signed-in user write credits or payments, even their own', async () => {
    await expect(
      as('authenticated', A, `insert into credit_ledger (user_id, delta, reason) values ('${A}', 100, 'purchase')`),
    ).rejects.toThrow(/permission denied/)
    await expect(
      as(
        'authenticated',
        A,
        `insert into payments (user_id, provider, provider_ref, package_id, amount_cents, currency, status)
         values ('${A}', 'stripe', 'fake', 'pack', 0, 'usd', 'paid')`,
      ),
    ).rejects.toThrow(/permission denied/)
  })

  it('lets a user withdraw a consent but not rewrite what they agreed to', async () => {
    const withdrawn = await as('authenticated', A, 'update consents set revoked_at = now()')
    expect(withdrawn.affectedRows).toBe(1)
    await expect(as('authenticated', A, `update consents set policy_version = 'v0'`)).rejects.toThrow(
      /permission denied/,
    )
  })

  it('does not let anon read scans', async () => {
    await expect(as('anon', null, 'select * from scans')).rejects.toThrow(/permission denied/)
  })
})

describe('credit ledger', () => {
  it('rejects a second row with the same job and reason', async () => {
    const sql = `insert into credit_ledger (user_id, delta, reason, job_id) values ('${A}', -1, 'generation', '${JOB}')`
    await expect(as('service_role', null, sql)).rejects.toThrow(/duplicate key/)
  })

  it('rejects an update, even from the server', async () => {
    await expect(as('service_role', null, 'update credit_ledger set delta = 50')).rejects.toThrow(/append-only/)
  })
})

describe('deletion', () => {
  it('removes every row of a deleted user', async () => {
    await db.exec(`delete from auth.users where id = '${A}'`)
    for (const table of TABLES) expect(await count(table), table).toBe(0)
  })

  it('really removes a forgotten memory', async () => {
    await as('authenticated', A, 'delete from memories')
    expect(await count('memories')).toBe(0)
  })

  it('lets a user delete a scan that a paid job used, keeping the job and the ledger', async () => {
    const deleted = await as('authenticated', A, `delete from scans where id = '${SCAN}'`)
    expect(deleted.affectedRows).toBe(1)
    expect((await db.query('select scan_id from generation_jobs')).rows).toEqual([{ scan_id: null }])
    expect((await db.query('select scan_id from memories')).rows).toEqual([{ scan_id: null }])
    expect(await count('credit_ledger')).toBe(2)
  })
})
