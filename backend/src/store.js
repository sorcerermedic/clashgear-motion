import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

const path = process.env.DB_PATH || 'data/app.db'
mkdirSync(dirname(path), { recursive: true })
export const db = new DatabaseSync(path)
