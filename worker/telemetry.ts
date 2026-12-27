// Every action, with the address and device it came from. Kept in D1; nothing deletes it.
export const CLIENT_ACTIONS = ['share_x', 'share', 'copy_link', 'copy_image', 'download_image', 'sound_on', 'sound_off', 'tap_bob', 'share_memory']

const TABLE = 'CREATE TABLE IF NOT EXISTS events (at INTEGER NOT NULL, ip TEXT NOT NULL, device TEXT, visitor TEXT, country TEXT, user_agent TEXT, action TEXT NOT NULL, result TEXT)'

export function track(db: D1Database, request: Request, action: string, extra: { device?: string; visitor?: string; result?: string } = {}) {
  return db
    .batch([
      db.prepare(TABLE),
      db.prepare('INSERT INTO events VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(
        Date.now(),
        request.headers.get('cf-connecting-ip') ?? '127.0.0.1',
        extra.device ?? null,
        extra.visitor ?? null,
        String(request.cf?.country ?? 'XX'),
        (request.headers.get('user-agent') ?? '').slice(0, 300),
        action,
        extra.result ?? null,
      ),
    ])
    .catch((e) => console.error('telemetry write failed', e))
}
