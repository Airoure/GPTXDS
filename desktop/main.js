import {app,BrowserWindow,ipcMain,dialog} from 'electron'
import {randomUUID} from 'node:crypto'
import {join,isAbsolute} from 'node:path'
import {existsSync,readFileSync,writeFileSync,statSync} from 'node:fs'
import {Session} from './session.js'

const sessions=new Map(),windows=new Map()
const config=join(app.getPath('userData'),'agents.json')
const snapshot=()=>Array.from(sessions.values(),s=>s.view)
const save=()=>writeFileSync(config,JSON.stringify(Array.from(sessions.values(),s=>s.profile)),{mode:0o600})
let refresh
function changed(){
  refresh??=setTimeout(()=>{
    refresh=null
    const data=snapshot()
    for(const win of windows.values())if(!win.isDestroyed())win.webContents.send('state',data)
  },40)
}
function open(id=''){
  if(windows.has(id)){windows.get(id).focus();return}
  const win=new BrowserWindow({width:id?640:1360,height:880,minWidth:420,minHeight:560,
    autoHideMenuBar:true,backgroundColor:'#f5f6fa',webPreferences:{
      preload:join(import.meta.dirname,'bridge.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false
    }})
  windows.set(id,win)
  win.on('closed',()=>windows.delete(id))
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',e=>e.preventDefault())
  win.loadFile(join(import.meta.dirname,'board.html'),{query:{id}})
}
ipcMain.handle('action',async(e,op,id,data)=>{
  if(![...windows.values()].some(w=>w.webContents.mainFrame===e.senderFrame))throw Error('无效窗口')
  if(op==='list')return snapshot()
  if(op==='folder')return (await dialog.showOpenDialog({properties:['openDirectory']})).filePaths[0]
  if(op==='home')return open()
  const s=sessions.get(id)
  if(op==='save'){
    if(!data.name || !data.command || !Array.isArray(data.args)||!data.args.every(a=>typeof a==='string')
      || !isAbsolute(data.cwd)||!statSync(data.cwd).isDirectory())throw Error('请检查名称、命令、参数和项目目录')
    if(s?.child)throw Error('请先断开连接')
    const key=s?id:randomUUID()
    sessions.set(key,new Session({...data,id:key},changed))
    save();changed();return key
  }
  if(!s)return
  switch(op){
    case 'move': {
      const entries=[...sessions]
      const target=entries.findIndex(([key])=>key===data)
      if(target<0)return
      entries.splice(entries.findIndex(([key])=>key===id),1)
      entries.splice(target,0,[id,s])
      sessions.clear()
      for(const [key,value] of entries)sessions.set(key,value)
      save();changed();return
    }
    case 'pop':return open(id)
    case 'connect':return s.connect()
    case 'disconnect':return s.disconnect()
    case 'cancel':return s.cancel()
    case 'send':return s.send(data)
    case 'answer':return s.answer(...data)
    case 'remove':
      s.disconnect();windows.get(id)?.close();sessions.delete(id);save();changed()
  }
})
app.whenReady().then(()=>{
if(existsSync(config))for(const p of JSON.parse(readFileSync(config,'utf8')))sessions.set(p.id,new Session(p,changed))
open()
app.on('activate',()=>open())
app.on('window-all-closed',()=>app.quit())
app.on('before-quit',()=>{for(const s of sessions.values())s.disconnect()})
})
