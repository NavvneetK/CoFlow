export function uniqueBranches(names: string[], active = 'main') {
  return Array.from(new Set(['main', ...names, active]));
}

export function validBranch(name: unknown): name is string {
  return typeof name === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,39}$/.test(name)
    && name.toLowerCase() !== 'main';
}
