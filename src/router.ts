import { useEffect, useState } from 'react'

export function currentRoute(): string {
  return window.location.hash.replace(/^#\/?/, '')
}

export function navigate(path: string): void {
  window.location.hash = `#/${path.replace(/^\/+/, '')}`
}

export interface RouteInfo {
  page: string
  id?: string
}

export function parseRoute(route: string): RouteInfo {
  const [page, id] = route.split('/')
  return { page: page || 'dashboard', id }
}

export function useHashRoute(): string {
  const [route, setRoute] = useState(currentRoute)

  useEffect(() => {
    const onHashChange = () => setRoute(currentRoute())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  return route
}
