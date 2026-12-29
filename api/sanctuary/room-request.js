// Bound only to the installed admin module. Never send the dashboard key to an agent URL.
export async function roomRequest(path, init = {}) {
  const url = new URL(path, location.origin);
  if (url.origin !== location.origin || !url.pathname.startsWith('/cradle/') ||
      url.pathname === '/cradle/mcp' || !token) throw Error('Invalid dashboard request.');
  const session = token;
  const response = await window.fetch(url, {
    ...init,
    headers:{...init.headers, 'X-DS':'dashboard', Authorization:'Bearer '+session},
    signal: AbortSignal.timeout(12000)
  });
  if (token !== session) throw Error('Session changed.');
  if (response.status === 401) lockDashboard();
  if (response.status === 503) throw Error('Cradle is unavailable. Check the cradle service in Docker.');
  return response;
}
