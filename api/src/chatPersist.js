const { pool } = require('./db')

const MAX_SESSION_ID_LEN = 256
const MAX_TAB_LABEL_LEN = 256
const MAX_CONTENT_LEN = 100000

function clip(str, max) {
  if (typeof str !== 'string') return ''
  const t = str.trim()
  return t.length > max ? t.slice(0, max) : t
}

function extract_assistant_text(data) {
  const raw_out = data.output ?? data.text
  if (typeof raw_out === 'string') return raw_out
  if (raw_out !== undefined && raw_out !== null) {
    return typeof raw_out === 'object' ? JSON.stringify(raw_out) : String(raw_out)
  }
  return JSON.stringify(data)
}

/**
 * Bewaar één user + één assistant-bericht voor admin-inzage (alleen voor student-accounts).
 * Faalt stil bij DB-fouten — antwoord aan client blijft geldig.
 */
async function persistStudentAtonExchange(req_user, body, parsed_json_response, upstream_ok) {
  if (!upstream_ok) return

  const user_text = clip(body?.chatInput ?? '', MAX_CONTENT_LEN)
  if (!user_text) return

  const assistant_text = clip(extract_assistant_text(parsed_json_response), MAX_CONTENT_LEN)

  const session_raw = body?.sessionId
  const session_id =
    typeof session_raw === 'string' && session_raw.trim()
      ? clip(session_raw, MAX_SESSION_ID_LEN)
      : 'unknown-session'

  const tab_raw = body?.aton_tab_label
  const tab_label =
    typeof tab_raw === 'string' && tab_raw.trim()
      ? clip(tab_raw, MAX_TAB_LABEL_LEN)
      : null

  const uid = Number(req_user.id)
  if (!Number.isFinite(uid)) return

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query(
      `INSERT INTO aton_chat_messages (user_id, session_id, tab_label, role, content)
       VALUES ($1, $2, $3, 'user', $4)`,
      [uid, session_id, tab_label, user_text]
    )
    await client.query(
      `INSERT INTO aton_chat_messages (user_id, session_id, tab_label, role, content)
       VALUES ($1, $2, $3, 'assistant', $4)`,
      [uid, session_id, tab_label, assistant_text]
    )
    await client.query('COMMIT')
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    console.error('aton_chat persist:', err.message)
  } finally {
    client.release()
  }
}

module.exports = { persistStudentAtonExchange, extract_assistant_text }
