const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('desk',{
  action:(...args)=>ipcRenderer.invoke('action',...args),
  listen:fn=>ipcRenderer.on('state',(_,data)=>fn(data))
})
