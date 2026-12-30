import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {delegate,endpoint} from './delegate.js'

const root = mkdtempSync(join(tmpdir(),'gptxds-'))
const config = {root,baseUrl:'https://relay.example/v1/',model:'ds-test',apiKey:'fake-test-key'}
writeFileSync(join(root,'main.js'),'first\nsecond\nthird')
const args = {task:'review',files:[{path:'main.js',start:2,end:2}]}
test('relay URL and minimal payload',async()=>{
  const result = await delegate(args,config,async(url,opts)=>{
    assert.equal(url,'https://relay.example/v1/chat/completions')
    assert.equal(opts.headers.Authorization,'Bearer fake-test-key')
    assert.match(opts.body,/second/)
    assert.doesNotMatch(opts.body,/first|third|thinking|fake-test-key/)
    assert.equal(JSON.parse(opts.body).model,config.model)
    return Response.json({choices:[{message:{content:'ok'}}]})
  })
  assert.equal(result.answer,'ok')
  assert.throws(()=>endpoint('http://relay.example'))
  assert.equal(endpoint('https://relay.example/v1/chat/completions'),endpoint(config.baseUrl))
})
test('block traversal, sensitive input and invalid ranges',async()=>{
  for (const path of ['../main.js','/main.js','.env','secret.js','C:\\test.js'])
    await assert.rejects(delegate({task:'x',files:[{path}],preview:true},config),/路径/)
  await assert.rejects(delegate({task:config.apiKey,preview:true},config),/密钥/)
  await assert.rejects(delegate({task:'x',files:[{path:'main.js',start:7}],preview:true},config),/行号/)
})
test('block links',{skip:process.platform==='win32'},async()=>{
  symlinkSync(join(root,'main.js'),join(root,'link.js'))
  await assert.rejects(delegate({task:'x',files:[{path:'link.js'}],preview:true},config),/链接/)
})
test('MCP stdio handshake, discovery and offline preview',async t=>{
  const file = join(root,'config.json')
  writeFileSync(file,JSON.stringify({...config,apiKey:''}))
  const client = new Client({name:'test',version:'1'})
  await client.connect(new StdioClientTransport({command:process.execPath,args:[resolve('mcp.js'),file]}))
  t.after(()=>client.close())
  const {tools} = await client.listTools()
  assert.equal(tools[0].name,'deepseek_delegate')
  const call = preview=>client.callTool({name:tools[0].name,arguments:{...args,preview}})
  const result = await call(true)
  assert.equal(JSON.parse(result.content[0].text).sent,false)
  assert.equal((await call(false)).isError,true)
})
