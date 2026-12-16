// The first attempt uses Clerk's same-origin cookie. Only request a fresh
// session token if the server reports that the cookie has expired.
export async function collaborationAuth(refresh: () => Promise<string | null>) {
  let token: string | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetch('/api/liveblocks-auth', {
      method: 'POST',
      cache: 'no-store',
      headers: token ? { Authorization: 'Bearer ' + token } : {},
    }).catch(() => null);
    if (response?.ok) {
      const data = await response.json();
      if (typeof data?.token === 'string') return { token: data.token as string };
      throw Error('Unexpected collaboration authentication response.');
    }
    if (response?.status === 401 && !attempt) {
      token = await refresh();
      if (token) continue;
    }
    if (response && response.status < 500) {
      return { error: 'forbidden' as const, reason: 'Sign in again to collaborate.' };
    }
    if (!attempt) await new Promise(resolve => setTimeout(resolve, 400));
  }
  throw Error('Cannot connect to collaboration. Check your connection and retry.');
}
