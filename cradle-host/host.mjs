import express from 'express'
import { AsyncLocalStorage } from 'node:async_hooks'
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createCradle } from './server/index.js'

// Only the Good Shepherd API shares this socket. No TCP listener or external network.
const socket = '/run/cradle/host.sock'
process.umask(0o077)
rmSync(socket, { force:true })
const app = express()
const snapshot = new AsyncLocalStorage()
const file = '/policy/roles.json'
const policyStore = {
  load() { return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null },
  save(value) {
    writeFileSync(file+'.next', JSON.stringify(value))
    renameSync(file+'.next', file)
  }
}
app.disable('x-powered-by')
app.use((req,res,next) => snapshot.run(req.get('X-GS-Status'), next))
app.use(createCradle({
  title:'Good Shepherd',
  guide:'Private home server. Only the checks granted for this visit are available. Chat stays in this visit. No network settings can be changed here.',
  origins:['http://cradle'],
  authenticate:req=>req.get('X-GS-Owner')==='verified' ? {id:'household-owner',role:'owner'} : null,
  policyStore,
  defaults:{visitor:['orientation'],owner:['orientation','inbox','reply','server_health']},
  tools:{
    server_health:{
      roles:['owner'],readOnly:true,
      description:'Read current Good Shepherd API, database, cache and test tunnel status.',
      run(){
        const value=snapshot.getStore()
        if (!value) throw Error('Missing service readings')
        return JSON.parse(value)
      }
    }
  }
}))
app.listen(socket)
