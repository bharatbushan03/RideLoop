const SESSION_TTL_MS = 30 * 60 * 1000;

export function createSessionStore({ now = Date.now, ttlMs = SESSION_TTL_MS } = {}) {
  const sessions = new Map();

  function empty(generation) {
    return {
      generation,
      slots: null,
      points: { pickup: null, destination: null },
      results: [],
      requests: [],
      pending: null,
      updatedAt: now(),
    };
  }

  return {
    peek(userId) {
      const current = sessions.get(userId);
      if (!current || now() - current.updatedAt > ttlMs) return null;
      return current;
    },
    load(userId, generation = 0) {
      const current = sessions.get(userId);
      if (!current || now() - current.updatedAt > ttlMs || current.generation !== generation) {
        const fresh = empty(generation);
        sessions.set(userId, fresh);
        return fresh;
      }
      current.updatedAt = now();
      return current;
    },
    save(userId, session) {
      session.updatedAt = now();
      sessions.set(userId, session);
      return session;
    },
  };
}
