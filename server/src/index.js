import { config } from 'dotenv'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.js'
import { readConfig } from './config.js'

config({
  path: [
    fileURLToPath(new URL('../.env', import.meta.url)),
    fileURLToPath(new URL('../../.env', import.meta.url)),
  ],
})
const { port } = readConfig()
createApp().listen(port, () => {
  console.log(`DevPulse API listening on http://localhost:${port}`)
})
