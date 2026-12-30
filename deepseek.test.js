import test from 'node:test'
import assert from 'node:assert/strict'
import {prepare,run} from './deepseek.js'
test('reject blank and oversized submissions',()=>{
 assert.throws(()=>prepare(' '))
 assert.throws(()=>prepare('x','a'.repeat(80000)))
})
test('missing key never calls provider',async()=>{
 await assert.rejects(run(prepare('test'),'',()=>assert.fail()),/DEEPSEEK_API_KEY/)
})
test('request, usage and truncation',async()=>{
 const request=prepare('分析','日志')
 const result=await run(request,'dummy',async(url,opts)=>{
  assert.equal(url,'https://api.deepseek.com/chat/completions')
  assert.deepEqual(JSON.parse(opts.body),request)
  return Response.json({choices:[{message:{content:'结果'},finish_reason:'length'}],usage:{total_tokens:99}})
 })
 assert.deepEqual(result,{answer:'结果',truncated:true,usage:{total_tokens:99}})
})
test('rate limit',async()=>{
 await assert.rejects(run(prepare('test'),'dummy',async()=>new Response(null,{status:429})),/429/)
})
