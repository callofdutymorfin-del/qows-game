const destination =
  /^\/(?:home|practice|hangar|settings|history|queue|friends|join\/[a-zA-Z0-9]{6}|room\/[a-zA-Z0-9_-]{1,128}(?:\?code=[a-zA-Z0-9]{6})?|(?:match|result|replay)\/[a-zA-Z0-9_-]{1,128})$/;
export function safeReturn(path: string | null) {
  return path && destination.test(path) ? path : '/home';
}
export function returning(route: string, path: string) {
  const target = safeReturn(path);
  return target === '/home' ? route : route + '?returnTo=' + encodeURIComponent(target);
}

export function targetPath() {
  return safeReturn(new URLSearchParams(location.search).get('returnTo'));
}

// Consume provider parameters before routing or making requests. Never navigate
// to the external continueUrl or copy the action code into application storage.
export function consumeAction() {
  const params = new URLSearchParams(location.search);
  const mode = params.get('mode');
  if (!mode && !params.has('oobCode')) return;
  const route = mode === 'resetPassword' ? '/reset' : '/verify';
  let target = targetPath();
  let code = params.get('oobCode') || '';
  if (params.has('continueUrl')) {
    const raw = params.get('continueUrl')!;
    const next = URL.canParse(raw) ? new URL(raw) : null;
    if (!next || next.origin !== location.origin || next.pathname !== route) code = '';
    else target = safeReturn(next.searchParams.get('returnTo'));
  }
  history.replaceState(null, '', returning(route, target));
  return { route, code: mode === 'verifyEmail' || mode === 'resetPassword' ? code : '' };
}
