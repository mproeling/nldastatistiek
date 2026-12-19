const express = require('express')
const multer = require('multer')
const pdfParse = require('pdf-parse')
const mammoth = require('mammoth')
const { pool } = require('../db')
const { require_auth, require_admin } = require('../middleware/auth')

const N8N_INDEXING_WEBHOOK = process.env.N8N_INDEXING_WEBHOOK

async function trigger_indexing(id, content) {
  if (!N8N_INDEXING_WEBHOOK) return
  try {
    await fetch(N8N_INDEXING_WEBHOOK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, content }),
    })
  } catch (err) {
    console.error(`Indexing webhook failed for document ${id}:`, err.message)
  }
}

const router = express.Router()

const ALLOWED_MIMETYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
])

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIMETYPES.has(file.mimetype)) {
      cb(null, true)
    } else {
      cb(new Error(`Bestandstype niet toegestaan: ${file.mimetype}`))
    }
  },
})

// Strips null bytes that PostgreSQL rejects in UTF-8 text columns.
function sanitize_text(text) {
  return text.replace(/\x00/g, '')
}

// Extracts plain text from a PDF, DOCX, or plain-text file buffer.
async function extract_text(file) {
  if (file.mimetype === 'application/pdf') {
    const data = await pdfParse(file.buffer)
    return sanitize_text(data.text)
  }
  if (file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    const { value } = await mammoth.extractRawText({ buffer: file.buffer })
    return sanitize_text(value)
  }
  return sanitize_text(file.buffer.toString('utf-8'))
}

// Accepts a single file upload, extracts its text content, and stores it along with the raw binary.
router.post('/upload', require_auth, require_admin, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Geen bestand ontvangen' })

    const { rowCount } = await pool.query(
      `SELECT 1 FROM rag_documents WHERE filename = $1`,
      [req.file.originalname]
    )
    if (rowCount > 0) {
      return res.status(409).json({ error: `"${req.file.originalname}" bestaat al.` })
    }

    const content = await extract_text(req.file)

    const { rows } = await pool.query(
      `INSERT INTO rag_documents (filename, mimetype, content, file_data, size)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, filename, mimetype, size, uploaded_at`,
      [req.file.originalname, req.file.mimetype, content, req.file.buffer, req.file.size]
    )

    trigger_indexing(rows[0].id, content)
    res.status(201).json(rows[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Serves the raw file binary with its original MIME type so the browser can render it natively.
router.get('/files/:id/raw', require_auth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT filename, mimetype, file_data FROM rag_documents WHERE id = $1`,
      [req.params.id]
    )
    if (rows.length === 0) return res.status(404).json({ error: 'Niet gevonden' })

    const { filename, mimetype, file_data } = rows[0]
    res.setHeader('Content-Type', mimetype)
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`)
    res.send(file_data)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Converts a DOCX file to HTML for in-browser rendering. PDF and TXT are redirected to /raw.
router.get('/files/:id/html', require_auth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT filename, mimetype, file_data FROM rag_documents WHERE id = $1`,
      [req.params.id]
    )
    if (rows.length === 0) return res.status(404).json({ error: 'Niet gevonden' })

    const { filename, mimetype, file_data } = rows[0]

    if (mimetype !== 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      res.setHeader('Content-Type', mimetype)
      res.setHeader('Content-Disposition', `inline; filename="${filename}"`)
      return res.send(file_data)
    }

    const { value: html } = await mammoth.convertToHtml({ buffer: file_data })
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.send(`<!DOCTYPE html><html><head><meta charset="utf-8">
      <style>body{font-family:sans-serif;padding:2rem;line-height:1.6;color:#e2e8f0;background:#0f172a}
      h1,h2,h3{color:#f8fafc}table{border-collapse:collapse;width:100%}
      td,th{border:1px solid #334155;padding:6px 10px}</style>
      </head><body>${html}</body></html>`)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Returns a single document including its extracted text content.
router.get('/files/:id', require_auth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, filename, mimetype, size, content, uploaded_at FROM rag_documents WHERE id = $1`,
      [req.params.id]
    )
    if (rows.length === 0) return res.status(404).json({ error: 'Niet gevonden' })
    res.json(rows[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Returns all uploaded documents ordered by most recent, without the extracted text content.
router.get('/files', require_auth, async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, filename, mimetype, size, uploaded_at FROM rag_documents ORDER BY uploaded_at DESC`
    )
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Deletes a document by id. Returns 404 if it doesn't exist.
router.delete('/files/:id', require_auth, require_admin, async (req, res) => {
  try {
    const { rowCount } = await pool.query(
      `DELETE FROM rag_documents WHERE id = $1`,
      [req.params.id]
    )
    if (rowCount === 0) return res.status(404).json({ error: 'Niet gevonden' })
    res.status(204).end()
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
