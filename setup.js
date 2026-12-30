import {homedir} from 'node:os'
import {mkdirSync,realpathSync,writeFileSync,statSync} from 'node:fs'
import {join,parse} from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'

if (!process.argv[2]) throw Error('用法：npm run setup -- "目标项目目录"')
const root = realpathSync(process.argv[2])
if (!statSync(root).isDirectory() || root === parse(root).root || root === homedir())
  throw Error('请选择具体项目目录')
const folder = join(homedir(),'.gptxds')
mkdirSync(folder,{recursive:true,mode:0o700})
const config = join(folder,createHash('sha256').update(root).digest('hex').slice(0,16)+'.json')
try {
  writeFileSync(config,JSON.stringify({root,baseUrl:'',model:'',apiKey:''},null,2),{flag:'wx',mode:0o600})
} catch(e) { if (e.code !== 'EEXIST') throw e }
const script = fileURLToPath(new URL('./mcp.js',import.meta.url))
console.log('在本机编辑配置，已有文件会保留：',config)
console.log('将以下内容合并到',join(root,'.codex','config.toml'))
console.log(`
[mcp_servers.gptxds]
command = ${JSON.stringify(process.execPath)}
args = ${JSON.stringify([script,config])}
tool_timeout_sec = 110
`)
