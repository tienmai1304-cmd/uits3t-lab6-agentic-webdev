/** `/pulse/dossier/64b0…` → `/pulse/dossier/:id`, so monitoring groups by page and not by dossier. */
export function routePattern(pathname: string): string {
  return pathname.replace(/\/[0-9a-f]{24}(?=\/|$)/gi, '/:id').replace(/(.)\/+$/, '$1');
}
