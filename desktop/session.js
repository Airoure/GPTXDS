import {spawn} from 'node:child_process'
import {Readable,Writable} from 'node:stream'
import {ClientSideConnection,ndJsonStream,PROTOCOL_VERSION} from '@agentclientprotocol/sdk'
import {randomUUID} from 'node:crypto'

export class Session {
  pending=new Map()
  constructor(profile,changed){
    this.profile=profile
    this.changed=changed
    this.view={...profile,status:'离线',messages:[],permissions:[]}
  }
  update(status){
    if(status)this.view.status=status
    this.view.permissions=[...this.pending.values()].map(p=>p.data)
    this.changed()
  }
  log(role,text,merge=false){
    const list=this.view.messages
    if(merge && list.at(-1)?.role===role) list.at(-1).text+=text
    else list.push({role,text})
    if(list.length>300)list.shift()
    this.update()
  }
  answer(id,optionId){
    const p=this.pending.get(id)
    if(!p)return
    this.pending.delete(id)
    p.resolve({outcome:p.data.options.some(o=>o.optionId===optionId)?{outcome:'selected',optionId}:{outcome:'cancelled'}})
    this.update()
  }
  disconnect(reason){
    const child=this.child
    this.child=null
    this.conn=null
    clearTimeout(this.timer)
    for(const id of this.pending.keys())this.answer(id)
    child?.kill()
    if(reason)this.log('连接提示',reason)
    this.update('离线')
  }
  async connect(){
    if(this.child)return
    const {command,args,cwd}=this.profile
    this.update('连接中')
    let child
    try{
      child=this.child=spawn(command,args,{cwd,windowsHide:true,shell:false})
      const active=()=>this.child===child
      let stderr=''
      child.stderr.on('data',b=>stderr=(stderr+b).slice(-600))
      const fail=e=>{if(active())this.disconnect(e.message)}
      child.on('error',fail)
      child.stdin.on('error',fail)
      child.on('exit',code=>fail(Error('进程退出 '+code+' '+stderr)))
      this.timer=setTimeout(()=>fail(Error('连接超时，请检查命令和登录状态')),45000)
      const stream=ndJsonStream(Writable.toWeb(child.stdin),Readable.toWeb(child.stdout))
      const conn=this.conn=new ClientSideConnection(()=>({
        sessionUpdate:async({update:u})=>{
          if(!active())return
          if(u.sessionUpdate==='agent_message_chunk' && u.content.type==='text')this.log('Agent',u.content.text,true)
          if(u.sessionUpdate.startsWith('tool_call'))this.log('工具',[u.title||u.toolCallId,u.status].filter(Boolean).join(' · '))
          if(u.sessionUpdate==='plan')this.log('计划',u.entries.map(e=>e.content).join('\n'))
        },
        requestPermission:async({options,toolCall})=>{
          if(!active())return {outcome:{outcome:'cancelled'}}
          return new Promise(resolve=>{
            const id=randomUUID()
            this.pending.set(id,{resolve,data:{id,title:toolCall.title||'权限请求',detail:JSON.stringify(toolCall.rawInput,null,2),options}})
            this.update()
          })
        }
      }),stream)
      const init=await conn.initialize({protocolVersion:PROTOCOL_VERSION,clientCapabilities:{},clientInfo:{name:'GPTXDS',version:'0.1.0'}})
      if(!active())return
      if(init.protocolVersion!==PROTOCOL_VERSION)throw Error('不支持该 ACP 版本')
      const session=await conn.newSession({cwd,mcpServers:[]})
      if(!active())return
      clearTimeout(this.timer)
      this.sessionId=session.sessionId
      this.log('系统','已建立新会话 · '+(init.agentInfo?.name||command))
      this.update('就绪')
    }catch(e){if(this.child===child || !child)this.disconnect(e.message)}
  }
  async send(text){
    if(this.view.status!=='就绪'||!text.trim())return
    const conn=this.conn
    this.log('你',text)
    this.update('运行中')
    try{
      const result=await conn.prompt({sessionId:this.sessionId,prompt:[{type:'text',text}]})
      if(this.conn===conn && result.stopReason!=='end_turn')this.log('系统',result.stopReason)
    }catch(e){if(this.conn===conn)this.log('错误',e.message)}
    finally{if(this.conn===conn)this.update('就绪')}
  }
  async cancel(){
    if(this.view.status!=='运行中')return
    for(const id of this.pending.keys())this.answer(id)
    const conn=this.conn
    try{await conn.cancel({sessionId:this.sessionId})}
    catch(e){if(conn===this.conn)this.disconnect(e.message)}
  }
}
