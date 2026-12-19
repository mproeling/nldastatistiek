/**
 * Genereert api/src/seed/builtin_catalog.json uit src/data/modules.ts en quizData.ts.
 * Run vanaf repo-root: node api/scripts/bundle-builtin-catalog.cjs
 */
const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..', '..')

function strip_and_load_modules(ts_path) {
  let s = fs.readFileSync(ts_path, 'utf8')
  s = s.replace(/^import[^\n]+\n/m, '')
  s = s.replace(/export const modules:\s*Module\[\]\s*=\s*/, 'module.exports = ')
  const tmp = path.join(__dirname, '._tmp_modules.cjs')
  fs.writeFileSync(tmp, s)
  try {
    return require(tmp)
  } finally {
    fs.unlinkSync(tmp)
    delete require.cache[require.resolve(tmp)]
  }
}

function strip_and_load_quizzes(ts_path) {
  let s = fs.readFileSync(ts_path, 'utf8')
  s = s.replace(/^import[^\n]+\n/m, '')
  s = s.replace(/^type QuizData[^\n]+\n/m, '')
  s = s.replace(/export const quizzes:\s*QuizData\s*=\s*/, 'module.exports = ')
  const tmp = path.join(__dirname, '._tmp_quizzes.cjs')
  fs.writeFileSync(tmp, s)
  try {
    return require(tmp)
  } finally {
    fs.unlinkSync(tmp)
    delete require.cache[require.resolve(tmp)]
  }
}

const modules = strip_and_load_modules(path.join(root, 'src', 'data', 'modules.ts'))
const quizzes = strip_and_load_quizzes(path.join(root, 'src', 'data', 'quizData.ts'))

const entries = modules.map(m => {
  const lid = Number(m.id)
  const { id: _i, progress: _p, ...rest } = m
  return {
    legacy_id: lid,
    payload: rest,
    quiz: quizzes[String(lid)],
  }
})

const out = path.join(__dirname, '..', 'src', 'seed', 'builtin_catalog.json')
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, JSON.stringify({ entries }, null, 0), 'utf8')
console.log('Wrote', out, `(${entries.length} modules)`)
