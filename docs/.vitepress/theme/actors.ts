// The lifeline heads a unit can use. `icon` names a sprite in public/parts/; one kit serves every session.
export const ACTORS: Record<string, { label: string; icon: string }> = {
  user: { label: 'User', icon: 'user' },
  phone: { label: 'Phone', icon: 'phone' },
  browser: { label: 'Browser', icon: 'laptop' },
  app: { label: 'App server', icon: 'app' },
  lb: { label: 'Load balancer', icon: 'lb' },
  cache: { label: 'Cache', icon: 'cache' },
  db: { label: 'Database', icon: 'db' },
  replica: { label: 'Replica', icon: 'db' },
  shards: { label: 'Shards', icon: 'shards' },
  cdn: { label: 'CDN edge', icon: 'cdn' },
  dns: { label: 'DNS', icon: 'dns' },
  router: { label: 'Router', icon: 'router' },
  queue: { label: 'Queue', icon: 'queue' },
  store: { label: 'Object storage', icon: 'store' },
  dc: { label: 'Data centre', icon: 'dc' },
  transcoder: { label: 'Transcoder', icon: 'transcoder' },
  worker: { label: 'Worker', icon: 'worker' },
}

export type ActorSpec = string | { id: string; label?: string; icon?: string }

export function resolveActors(list: ActorSpec[] = []) {
  return list.map((a) => {
    const id = typeof a === 'string' ? a : a.id
    const base = ACTORS[(typeof a === 'string' ? a : a.icon) ?? id] ?? ACTORS[id] ?? { label: id, icon: 'app' }
    return { id, label: (typeof a === 'object' && a.label) || base.label, icon: (typeof a === 'object' && a.icon) || base.icon }
  })
}
