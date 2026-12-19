#!/usr/bin/env node
// Finds all rag_documents that have no chunks in rag_chunks and re-indexes them
// via the n8n indexing webhook.
// Usage: node src/scripts/sync_rag.js

const { pool } = require('../db')

const N8N_INDEXING_WEBHOOK = process.env.N8N_INDEXING_WEBHOOK
const limit_arg = process.argv.find(a => a.startsWith('--limit='))
const limit = limit_arg ? parseInt(limit_arg.split('=')[1]) : null

async function sync_rag() {
  if (!N8N_INDEXING_WEBHOOK) {
    console.error('N8N_INDEXING_WEBHOOK is not set')
    process.exit(1)
  }

  const { rows } = await pool.query(`
    SELECT d.id, d.filename, d.content
    FROM rag_documents d
    WHERE NOT EXISTS (
      SELECT 1 FROM rag_chunks c WHERE c.metadata->>'document_id' = d.id::text
    )
    ORDER BY d.size ASC
    ${limit ? `LIMIT ${limit}` : ''}
  `)

  if (rows.length === 0) {
    console.log('All documents are already indexed.')
    process.exit(0)
  }

  console.log(`Found ${rows.length} unindexed document(s). Indexing...`)

  for (const doc of rows) {
    try {
      const res = await fetch(N8N_INDEXING_WEBHOOK, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: doc.id, content: doc.content }),
      })
      const body = await res.text()
      console.log(`  [${res.ok ? 'OK' : 'FAIL'}] ${doc.filename} (id: ${doc.id}) — ${res.status} ${body}`)
    } catch (err) {
      console.error(`  [ERROR] ${doc.filename} (id: ${doc.id}): ${err.message}`)
    }
  }

  await pool.end()
  console.log('Done.')
}

sync_rag().catch((err) => {
  console.error(err)
  process.exit(1)
})
