import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { test } from 'node:test'
import { serverApiRequest } from '../src/lib/server-api-request.ts'

test('private HTTP requests reach HTTPS-configured API without redirects and generate public media URLs', async () => {
  const server = createServer((request, response) => {
    if (request.headers['x-forwarded-proto'] !== 'https') {
      response.writeHead(301, { Location: `https://${request.headers.host}${request.url}` }).end()
      return
    }
    response.setHeader('Content-Type', 'application/json')
    response.end(JSON.stringify({ image: `https://${request.headers['x-forwarded-host'] || request.headers.host}/media/products/test.png`, path: request.url }))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const address = server.address()
    const request = serverApiRequest('/products/?slug=shoe%20name', { headers: { Accept: 'application/json', Host: 'injected.test', 'X-Forwarded-Proto': 'http' } }, {
      publicApiUrl: 'https://api.example.test/api/v1', internalApiUrl: `http://127.0.0.1:${address.port}/api/v1`,
    })
    const response = await fetch(request.url, request.init)
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { image: 'https://api.example.test/media/products/test.png', path: '/api/v1/products/?slug=shoe%20name' })
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) }
})

test('public API requests do not forward private proxy headers and preserve caller options', () => {
  const request = serverApiRequest('/auth/storefront/', { cache: 'no-store', headers: { Accept: 'application/json', Host: 'backend:8000', 'X-Forwarded-Proto': 'https', 'X-Forwarded-Host': 'backend:8000' } }, { publicApiUrl: 'http://localhost:8000/api/v1/' })
  assert.equal(request.url, 'http://localhost:8000/api/v1/auth/storefront/')
  assert.equal(request.init.headers.get('host'), null)
  assert.equal(request.init.headers.get('x-forwarded-proto'), null)
  assert.equal(request.init.headers.get('x-forwarded-host'), null)
  assert.equal(request.init.headers.get('accept'), 'application/json')
  assert.equal(request.init.cache, 'no-store')
  assert.equal(request.init.redirect, 'manual')
})

test('local private requests preserve the configured public HTTP scheme and port', () => {
  const request = serverApiRequest('/products/', {}, { publicApiUrl: 'http://127.0.0.1:18000/api/v1', internalApiUrl: 'http://backend:8000/api/v1' })
  assert.equal(request.init.headers.get('x-forwarded-host'), '127.0.0.1:18000')
  assert.equal(request.init.headers.get('x-forwarded-proto'), 'http')
})

test('API paths cannot replace the configured origin or escape its base path', () => {
  const config = { publicApiUrl: 'https://api.example.test/api/v1', internalApiUrl: 'http://backend:8000/api/v1' }
  for (const path of ['https://evil.test/', '//evil.test/', '/../admin/', '/%2e%2e/admin/', '/\\evil.test/', '/products/#fragment']) {
    assert.throws(() => serverApiRequest(path, {}, config), /API path/)
  }
})

test('redirects are returned to callers rather than followed with trusted proxy headers', async () => {
  let requests = 0
  const server = createServer((request, response) => {
    requests++
    response.writeHead(302, { Location: '/another-origin' }).end()
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const request = serverApiRequest('/auth/storefront/', {}, { publicApiUrl: 'https://api.example.test/api/v1', internalApiUrl: `http://127.0.0.1:${server.address().port}/api/v1` })
    assert.equal((await fetch(request.url, request.init)).status, 302)
    assert.equal(requests, 1)
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) }
})
