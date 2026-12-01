import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { createClient } from '@supabase/supabase-js'
import type { IncomingMessage, ServerResponse } from 'http'
import { fileURLToPath } from 'url'
import { dirname, resolve } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolveBody, rejectBody) => {
    let raw = ''
    req.on('data', chunk => { raw += chunk })
    req.on('end', () => {
      try {
        resolveBody(raw ? (JSON.parse(raw) as Record<string, unknown>) : {})
      } catch (err) {
        rejectBody(err)
      }
    })
    req.on('error', rejectBody)
  })
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(payload))
}

function isLoopback(remoteAddress?: string): boolean {
  if (!remoteAddress) return false
  return (
    remoteAddress === '127.0.0.1' ||
    remoteAddress === '::1' ||
    remoteAddress === '::ffff:127.0.0.1'
  )
}

function localAdminPlugin(): Plugin {
  return {
    name: 'sru-local-admin-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/__local-admin/')) {
          next()
          return
        }

        if (!isLoopback(req.socket.remoteAddress)) {
          sendJson(res, 403, { ok: false, error: 'Local access only' })
          return
        }

        const env = loadEnv(server.config.mode, process.cwd(), '')
        const expectedPassword = env.ADMIN_PASSWORD || env.VITE_ADMIN_PASSWORD || ''
        const supabaseUrl = env.VITE_SUPABASE_URL || ''
        const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY || ''

        const adminClient = supabaseUrl && serviceRoleKey
          ? createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } })
          : null

        const route = req.url.split('?')[0]

        if (route === '/__local-admin/status' && req.method === 'GET') {
          sendJson(res, 200, {
            configured: Boolean(expectedPassword),
            hasServiceRole: Boolean(adminClient),
          })
          return
        }

        if (route === '/__local-admin/login' && req.method === 'POST') {
          if (!expectedPassword) {
            sendJson(res, 500, { ok: false, error: 'ADMIN_PASSWORD is not set in local .env' })
            return
          }
          const body = await readJsonBody(req)
          if (body.password === expectedPassword) {
            sendJson(res, 200, { ok: true })
          } else {
            sendJson(res, 401, { ok: false, error: 'Incorrect password. Access denied.' })
          }
          return
        }

        const providedPassword = req.headers['x-admin-password']
        if (!expectedPassword || providedPassword !== expectedPassword) {
          sendJson(res, 401, { ok: false, error: 'Unauthorized admin session' })
          return
        }

        if (!adminClient) {
          sendJson(res, 200, { ok: false, fallback: true })
          return
        }

        try {
          if (route === '/__local-admin/reports' && req.method === 'GET') {
            const { data, error } = await adminClient
              .from('reports')
              .select('*')
              .order('created_at', { ascending: false })
            if (error) {
              sendJson(res, 400, { ok: false, error: error.message })
              return
            }
            sendJson(res, 200, { ok: true, data: data || [] })
            return
          }

          if (route === '/__local-admin/update-report' && req.method === 'POST') {
            const body = await readJsonBody(req)
            const reportId = String(body.reportId || '')
            const resolved = Boolean(body.resolved)
            const { error } = await adminClient.from('reports').update({ resolved }).eq('id', reportId)
            if (error) {
              sendJson(res, 400, { ok: false, error: error.message })
              return
            }
            sendJson(res, 200, { ok: true })
            return
          }

          if (route === '/__local-admin/delete-content' && req.method === 'POST') {
            const body = await readJsonBody(req)
            const table = body.table === 'resources' ? 'resources' : 'papers'
            const id = String(body.id || '')
            const fileUrl = typeof body.fileUrl === 'string' ? body.fileUrl : ''

            const { error: dbErr } = await adminClient.from(table).delete().eq('id', id)
            if (dbErr) {
              sendJson(res, 400, { ok: false, error: dbErr.message })
              return
            }

            if (fileUrl) {
              const bucket = table === 'papers' ? 'papers' : 'resources'
              const marker = `/object/public/${bucket}/`
              const idx = fileUrl.indexOf(marker)
              if (idx !== -1) {
                const path = decodeURIComponent(fileUrl.slice(idx + marker.length))
                await adminClient.storage.from(bucket).remove([path]).catch(() => {})
              }
            }

            await adminClient
              .from('reports')
              .update({ resolved: true })
              .eq('item_type', table === 'papers' ? 'paper' : 'resource')
              .eq('item_id', id)

            sendJson(res, 200, { ok: true })
            return
          }

          if (route === '/__local-admin/update-content' && req.method === 'POST') {
            const body = await readJsonBody(req)
            const table = body.table === 'resources' ? 'resources' : 'papers'
            const id = String(body.id || '')
            const patch = (body.patch && typeof body.patch === 'object') ? body.patch as Record<string, unknown> : {}
            const { data, error } = await adminClient.from(table).update(patch).eq('id', id).select().single()
            if (error) {
              sendJson(res, 400, { ok: false, error: error.message })
              return
            }
            sendJson(res, 200, { ok: true, data })
            return
          }

          if (route === '/__local-admin/duplicate-content' && req.method === 'POST') {
            const body = await readJsonBody(req)
            const table = body.table === 'resources' ? 'resources' : 'papers'
            const rows = Array.isArray(body.rows) ? body.rows : []
            const { data, error } = await adminClient.from(table).insert(rows).select()
            if (error) {
              sendJson(res, 400, { ok: false, error: error.message })
              return
            }
            sendJson(res, 200, { ok: true, data: data || [] })
            return
          }

          if (route === '/__local-admin/update-settings' && req.method === 'POST') {
            const body = await readJsonBody(req)
            const rows: Array<{ key: string; value: string }> = []
            if (body.maintenance_mode !== undefined) {
              rows.push({ key: 'maintenance_mode', value: String(body.maintenance_mode) })
            }
            if (body.maintenance_message !== undefined) {
              rows.push({ key: 'maintenance_message', value: String(body.maintenance_message) })
            }
            if (body.announcement !== undefined) {
              rows.push({ key: 'announcement', value: String(body.announcement) })
            }
            for (const row of rows) {
              const { error } = await adminClient.from('site_settings').upsert(row, { onConflict: 'key' })
              if (error) {
                sendJson(res, 400, { ok: false, error: error.message })
                return
              }
            }
            sendJson(res, 200, { ok: true })
            return
          }

          sendJson(res, 404, { ok: false, error: 'Unknown admin endpoint' })
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Server error'
          sendJson(res, 500, { ok: false, error: msg })
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), localAdminPlugin()],
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('recharts')) return 'charts'
          if (id.includes('@supabase')) return 'supabase'
          if (id.includes('@tanstack')) return 'query'
          if (id.includes('node_modules')) return 'vendor'
        },
      },
    },
  },
})
