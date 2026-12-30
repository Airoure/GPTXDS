import test from 'node:test'
import assert from 'node:assert/strict'
import {Session} from './session.js'
import {setTimeout as sleep} from 'node:timers/promises'
test('ACP concurrent sessions, streaming, permission and cancel',{timeout:6000},async t=>{
 const make=()=>new Session({command:process.execPath,args:['desktop/fixture.cjs'],cwd:process.cwd()},()=>{})
 const a=make(),b=make()
 t.after(()=>{a.disconnect();b.disconnect()})
 await Promise.all([a.connect(),b.connect()])
 assert.equal(a.view.status,'就绪',JSON.stringify(a.view.messages))
 const p=a.send('A'),q=b.send('B')
 for(let i=0;i<100&&(!a.pending.size||!b.pending.size);i++)await sleep(15)
 assert.equal(a.view.messages.at(-1).text,'收到：A')
 assert.equal(b.view.messages.at(-1).text,'收到：B')
 a.answer(a.view.permissions[0].id,'yes')
 await b.cancel()
 await Promise.all([p,q])
 assert.match(a.view.messages.at(-1).text,/已允许/)
 assert.equal(b.view.status,'就绪')
 assert.equal(b.pending.size,0)
})
