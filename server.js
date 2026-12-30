import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {prepare, run} from './deepseek.js'

const page = readFileSync(new URL('./index.html', import.meta.url))
const host = '127.0.0.1:3781'
createServer(async (req,res) => {
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Frame-Options','DENY')
  if (req.headers.host !== host) return res.writeHead(403).end()
  if (req.url === '/' && req.method === 'GET')
    return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(page)
  if (req.url !== '/ask' || req.method !== 'POST' || req.headers.origin !== 'http://' + host ||
      req.headers['content-type'] !== 'application/json') return res.writeHead(403).end()
  res.setHeader('Content-Type','application/json')
  try {
    let body = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      body += chunk
      if (body.length > 500000) throw Error('输入过长')
    }
    const {task,material,preview} = JSON.parse(body)
    const request = prepare(task,material)
    const result = preview ? {answer:JSON.stringify(request,null,2)} : await run(request)
    res.end(JSON.stringify(result))
  } catch (e) {
    res.writeHead(400).end(JSON.stringify({error:e.message}))
  }
}).listen(3781,'127.0.0.1',()=>console.log('http://' + host))
