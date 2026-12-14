export function isPublicPath(path: string) {
  return path === '/' || ['/despre', '/contact', '/proiecte', '/congres', '/termeni-si-conditii', '/politica-de-confidentialitate'].some(prefix => path === prefix || path.startsWith(`${prefix}/`))
}

// Workshop detail pages render the registration button, which reads the signed-in
// user through Clerk hooks, so they need the account provider even though they
// sit under the public /congres surface.
export function needsAccountProvider(path: string) {
  return !isPublicPath(path) || path.startsWith('/congres/workshops/')
}

// Workshop pages read per-user registration state and must retain auth context.
export function canRenderWithoutAuth(path: string, method: string) {
  return (method === 'GET' || method === 'HEAD') && isPublicPath(path) &&
    path !== '/congres/workshops' && !path.startsWith('/congres/workshops/')
}
