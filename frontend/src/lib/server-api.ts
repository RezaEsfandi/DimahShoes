import 'server-only'
import { serverApiRequest } from './server-api-request'

export function fetchServerApi(path: string, options: RequestInit = {}): Promise<Response> {
  const request = serverApiRequest(path, options, {
    publicApiUrl: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8300/api/v1',
    internalApiUrl: process.env.INTERNAL_API_URL || undefined,
  })
  return fetch(request.url, request.init)
}
