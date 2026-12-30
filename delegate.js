import {lstatSync, readFileSync, realpathSync} from 'node:fs'
import {isAbsolute, join} from 'node:path'
import {prepare, run} from './deepseek.js'
import {z} from 'zod'

const line = z.number().int().positive()
export const input = {
  task: z.string().trim().min(1).max(4000).describe('独立编程子任务、约束和预期输出，不含密钥或对话历史'),
  files: z.array(z.object({
    path: z.string().min(1).describe('配置项目内的相对路径，用 / 分隔'),
    start: line.optional(), end: line.optional()
  })).max(8).optional().describe('只选允许外发的源文件，行号从 1 开始，含首尾'),
  preview: z.boolean().optional().describe('仅在本地检查范围，不发送请求')
}

function excerpt(root,{path,start=1,end}) {
  let name = root
  for (const part of path.split('/')) {
    if (!part || /^[. ]|[. ]$|[:\\\x00-\x1f]|secret|credential|password|token|private.key|^node_modules$/i.test(part))
      throw Error('路径无效或涉及敏感文件')
    name = join(name,part)
    if (lstatSync(name).isSymbolicLink()) throw Error('禁止符号链接')
  }
  const stat = lstatSync(name)
  if (!stat.isFile() || stat.size > 2_000_000 || !/\.(?:[cm]?[jt]sx?|vue|svelte|py|rs|go|java|kt|swift|cpp|c|h|hpp|cs|rb|php|sql|css|html|md|sh|dart|scala|lua)$/i.test(name))
    throw Error('只允许 2 MB 以内的源文件或 Markdown')
  const lines = readFileSync(name,'utf8').split(/\r?\n/)
  end ??= lines.length
  if (end < start || end > lines.length) throw Error('行号超出范围')
  return {path,start,end,text:lines.slice(start-1,end).join('\n')}
}

export function endpoint(base) {
  const url = new URL(base)
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
    throw Error('请填写不含凭据和参数的 HTTPS Base URL')
  url.pathname = url.pathname.replace(/\/+$/,'').replace(/\/chat\/completions$/,'') + '/chat/completions'
  return url.href
}

export async function delegate({task,files=[],preview},config,send) {
  const {root,baseUrl,model,apiKey} = config
  if (!isAbsolute(root)) throw Error('项目路径须为绝对路径')
  const dir = realpathSync(root)
  const snippets = files.map(file=>excerpt(dir,file))
  const material = JSON.stringify(snippets)
  if (/-----BEGIN [^\n]*PRIVATE KEY-----|\bsk-[\w-]{16,}|\bAKIA[A-Z0-9]{16}|\bgh[pousr]_\w{20,}/.test(task+material)
      || (apiKey && (task+material).includes(apiKey))) throw Error('发现疑似密钥，已阻止发送')
  const request = prepare(task,material)
  delete request.thinking
  request.model = model
  const summary = {model,chars:task.length+material.length,files:snippets.map(({path,start,end})=>({path,start,end}))}
  if (preview) return {...summary, sent:false}
  if (!apiKey?.trim() || !model?.trim()) throw Error('请在本机配置 apiKey 和 model')
  const result = await run(request,apiKey,send,endpoint(baseUrl))
  return {...summary,...result}
}
