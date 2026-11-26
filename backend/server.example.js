// Example host: boots Fastify with the Motion routes. Run `node server.example.js`, then mint an admin key with
//   node -e "import('./src/host/db.js').then(m => console.log(m.createKey('owner').secret))"
import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import multipart from '@fastify/multipart'
import { registerAuth } from './src/auth.js'
import { registerMotion } from './src/motion/index.js'

const app = Fastify({ trustProxy: '127.0.0.1', bodyLimit: 100 * 1024 * 1024 })
await app.register(cookie)
await app.register(multipart)
registerAuth(app)
await registerMotion(app)
await app.listen({ host: '127.0.0.1', port: Number(process.env.PORT || 8787) })
console.log('motion backend on', process.env.PORT || 8787)
