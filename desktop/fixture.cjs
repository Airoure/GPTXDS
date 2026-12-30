const lines=require('node:readline').createInterface({input:process.stdin})
const emit=o=>console.log(JSON.stringify({jsonrpc:'2.0',...o}))
let pending
lines.on('line',line=>{
 const {method,id,params,result}=JSON.parse(line)
 const reply=result=>emit({id,result})
 const notify=text=>emit({method:'session/update',params:{sessionId:'local',update:{sessionUpdate:'agent_message_chunk',content:{type:'text',text}}}})
 if(method==='initialize')reply({protocolVersion:1,agentCapabilities:{}})
 if(method==='session/new')reply({sessionId:'local'})
 if(method==='session/prompt'){
   pending=id
   notify('收到：')
   notify(params.prompt[0].text)
   emit({id:500,method:'session/request_permission',params:{sessionId:'local',toolCall:{toolCallId:'demo',title:'模拟读取 README.md'},options:[{optionId:'yes',kind:'allow_once',name:'允许一次'}]}})
 }
 if(method==='session/cancel'||(id===500&&pending!=null)){
   notify(result?.outcome?.optionId==='yes'?' · 已允许':' · 已取消')
   emit({id:pending,result:{stopReason:method==='session/cancel'?'cancelled':'end_turn'}})
   pending=null
 }
})
