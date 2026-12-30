const $=q=>document.querySelector(q)
$('#jump').onchange=e=>focusAgent(e.target.value)
const pop=new URLSearchParams(location.search).get('id')
const panels=new Map()
let agents=[],active=pop||localStorage.last,count=pop?1:Number(localStorage.layout||2),editing
const call=(...args)=>desk.action(...args).catch(e=>alert(e.message))
function el(tag,text){
  const node=document.createElement(tag)
  node.textContent=text
  return node
}
function button(text,fn){
  const b=el('button',text)
  b.onclick=fn
  return b
}
function edit(a={}){
  if(a.id && a.status!=='离线')return alert('请先断开连接')
  editing=a.id
  $('#label').value=a.name||''
  $('#command').value=a.command||'opencode'
  $('#cwd').value=a.cwd||''
  $('#args').value=JSON.stringify(a.args||['acp'])
  $('dialog').showModal()
}
$('#settings').onsubmit=async e=>{
  e.preventDefault()
  try{
    const id=await desk.action('save',editing,{name:$('#label').value.trim(),cwd:$('#cwd').value.trim(),
      command:$('#command').value.trim(),args:JSON.parse($('#args').value)})
    $('dialog').close()
    render(await call('list'),id)
  }catch(err){alert(err.message)}
}
$('#close').onclick=()=>$('dialog').close()
$('#pick').onclick=async()=>$('#cwd').value=await call('folder')||$('#cwd').value
$('#add').onclick=()=>edit()
$('#quick').onclick=()=>pop?call('home'):edit()
if(pop){
  document.body.className='pop'
  $('#quick').textContent='工作台'
}
for(const b of $('#layout').children)b.onclick=()=>{
  count=Number(b.dataset.n)
  localStorage.layout=count
  render(agents)
}
function create(id){
  const p=$('#panel').content.firstElementChild.cloneNode(true)
  panels.set(id,p)
  const get=()=>agents.find(a=>a.id===id)
  p.onpointerdown=()=>{if(active!==id)select(id)}
  for(const b of p.querySelectorAll('[data-op]'))b.onclick=()=>{
    const op=b.dataset.op
    if(op==='remove'&&!confirm('结束会话并移除此配置？'))return
    if(op==='edit')return edit(get())
    if(op==='toggle'){
      if(get().status==='离线')return call('connect',id)
      if(confirm('断开将结束此 Agent 会话，确认断开？'))call('disconnect',id)
    }else call(op,id)
  }
  const form=p.querySelector('form'),input=p.querySelector('textarea')
  form.onsubmit=e=>{
    e.preventDefault()
    if(get().status==='运行中')return call('cancel',id)
    if(get().status==='就绪'&&input.value.trim()){
      call('send',id,input.value)
      input.value=''
      const feed=p.querySelector('.feed')
      feed.scrollTop=feed.scrollHeight
    }
  }
  input.onkeydown=e=>{
    if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing&&get().status==='就绪')form.requestSubmit()
  }
  return p
}
function update(a,p){
  const q=s=>p.querySelector(s)
  q('.avatar').textContent=a.name[0].toUpperCase()
  q('strong').textContent=a.name
  q('small').textContent=a.cwd
  q('small').title=a.cwd
  q('span').textContent=statusOf(a)
  q('span').className=a.permissions.length?'wait':a.status==='离线'?'off':''
  q('[data-op=toggle]').textContent=a.status==='离线'?'连接':'断开'
  q('.primary').textContent=a.status==='运行中'?'停止':'发送'
  q('.primary').disabled=!['运行中','就绪'].includes(a.status)
  const feed=q('.feed')
  const key=JSON.stringify(a.messages)
  if(key!==p.historyKey){
    const bottom=feed.scrollHeight-feed.clientHeight-feed.scrollTop<45
    p.historyKey=key
    feed.replaceChildren()
    if(!a.messages.length)feed.append(el('p','点击「连接」启动 '+a.command+'，在当前项目创建独立会话。'))
    for(const m of a.messages){
      const block=el('section','')
      block.append(el('b',m.role),el('div',m.text))
      feed.append(block)
    }
    if(bottom)feed.scrollTop=feed.scrollHeight
  }
  const req=a.permissions[0]
  if(p.req!==req?.id){
    p.req=req?.id
    const box=q('.permit')
    box.replaceChildren()
    if(req){
      const answer=choice=>call('answer',a.id,[req.id,choice])
      box.append(el('strong',req.title),el('pre',req.detail||''))
      for(const o of req.options)box.append(button(o.name,()=>answer(o.optionId)))
      box.append(button('取消授权',()=>answer(null)))
    }
  }
}
const statusOf=a=>a.permissions.length?'待审批':a.status
function select(id){
  active=id
  $('#jump').value=id
  if(!pop)localStorage.last=id
  for(const [key,p] of panels)p.classList.toggle('selected',key===id)
  for(const b of $('nav').children)b.classList.toggle('current',b.dataset.id===id)
}
function render(data,id=active){
  agents=data
  const grid=$('#grid')
  const idx=Math.max(0,data.findIndex(a=>a.id===(pop||id)))
  const start=Math.floor(idx/count)*count
  const shown=pop?data.filter(a=>a.id===pop):data.slice(start,start+count)
  for(const [key,p] of panels){
    if(!data.some(a=>a.id===key)){p.remove();panels.delete(key)}
    else p.hidden=!shown.some(a=>a.id===key)
  }
  $('#heading').textContent=pop?shown[0]?.name:'多智能体工作台'
  $('#stats').textContent=pop?'':data.filter(a=>a.status==='运行中').length+' 运行中 · '+data.filter(a=>a.permissions.length).length+' 待审批'
  $('nav').replaceChildren()
  $('#jump').replaceChildren(...data.map(a=>new Option(a.name,a.id)))
  data.forEach((a,i)=>{
    const b=button('',()=>focusAgent(a.id))
    b.dataset.id=a.id
    b.append(el('strong',(i+1)+'　'+a.name),el('small',statusOf(a)))
    b.draggable=true
    b.ondragstart=e=>e.dataTransfer.setData('application/x-agent-id',a.id)
    b.ondragover=e=>e.preventDefault()
    b.ondrop=e=>{
      e.preventDefault()
      const from=e.dataTransfer.getData('application/x-agent-id')
      if(from&&from!==a.id)call('move',from,a.id)
    }
    b.title='拖动以调整面板顺序'
    $('nav').append(b)
  })
  for(const b of $('#layout').children)b.classList.toggle('current',Number(b.dataset.n)===count)
  grid.className='size'+(shown.length<=1?1:shown.length<=2?2:4)
  grid.querySelector('.empty')?.remove()
  if(!shown.length&&!pop){
    const box=el('div','')
    box.className='empty'
    box.append(el('b','✳'),el('h2','连接第一个 Agent'),el('p','选择项目和本地 ACP 程序，在这里并排跟进多个任务。'),button('＋ 添加 Agent',()=>edit()))
    grid.append(box)
  }
  for(const a of shown){
    const p=panels.get(a.id)||create(a.id)
    if(!p.isConnected)grid.append(p)
    p.style.order=agents.indexOf(a)
    p.hidden=false
    update(a,p)
  }
  select(pop||data[idx]?.id)
}
function focusAgent(id){
  render(agents,id)
  panels.get(id)?.querySelector('textarea').focus()
}
document.onkeydown=e=>{
  if(!(e.metaKey||e.ctrlKey)||$('dialog').open)return
  if(!pop&&/^[1-9]$/.test(e.key)&&agents[e.key-1]){
    e.preventDefault();focusAgent(agents[e.key-1].id)
  }
  if(e.shiftKey&&e.code==='KeyO'&&active)call('pop',active)
}
desk.listen(data=>render(data))
render(await call('list'))
