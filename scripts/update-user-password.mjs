/**
 * Actualiza la contraseña de un usuario de Supabase Auth vía la Management API
 * (service role). Nunca exponer la SERVICE_ROLE_KEY al cliente.
 *
 * Uso:
 *   node scripts/update-user-password.mjs <USER_ID>
 *   node scripts/update-user-password.mjs <USER_ID> <NUEVA CONTRASEÑA>
 *
 * Requiere en .env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TEMP_PASSWORD
 */
import fs from 'fs'

const envPath = new URL('../.env', import.meta.url)
const envRaw = fs.readFileSync(envPath, 'utf8').replace(/^\uFEFF/, '')
const envLines = envRaw.split(/\r?\n/)
const readEnv = (key) => {
  for (const l of envLines) {
    if (l.startsWith(`${key}=`)) {
      const v = l.split('=').slice(1).join('=').trim().replace(/^["']|["']$/g, '')
      if (v) return v
    }
  }
  return ''
}

const SUPABASE_URL = readEnv('SUPABASE_URL') || readEnv('VITE_SUPABASE_URL')
const SERVICE_KEY = readEnv('SUPABASE_SERVICE_ROLE_KEY')
const TEMP_PASSWORD = readEnv('TEMP_PASSWORD')

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Faltan SUPABASE_URL y/o SUPABASE_SERVICE_ROLE_KEY en .env')
  process.exit(1)
}

const userId = process.argv[2]
const password = process.argv[3] || TEMP_PASSWORD

if (!userId) {
  console.error('Uso: node scripts/update-user-password.mjs <USER_ID> [contraseña]')
  process.exit(1)
}

const { createClient } = await import('@supabase/supabase-js')
const supabase = createClient(SUPABASE_URL, SERVICE_KEY)

const { data, error } = await supabase.auth.admin.updateUserById(userId, { password })

if (error) {
  console.error('Error actualizando contraseña:', error.message)
  process.exit(1)
}

console.log(`Password updated for ${data.user.id}`)