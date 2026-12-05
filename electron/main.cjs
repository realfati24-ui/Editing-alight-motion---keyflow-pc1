const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const { spawn } = require('node:child_process');
const ffmpegPath = require('ffmpeg-static');
let win;
function createWindow(){ win = new BrowserWindow({width:1500,height:940,minWidth:1100,minHeight:700,backgroundColor:'#050b19',title:'Jayden Edit',webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false}}); if(!app.isPackaged) win.loadURL('http://localhost:5173'); else win.loadFile(path.join(__dirname,'../dist/index.html')); }
app.whenReady().then(()=>{createWindow();app.on('activate',()=>{if(BrowserWindow.getAllWindows().length===0)createWindow()})});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()});
ipcMain.handle('media:open',async()=>{const r=await dialog.showOpenDialog(win,{properties:['openFile','multiSelections'],filters:[{name:'Media',extensions:['mp4','mov','mkv','webm','avi','mp3','wav','m4a','aac','png','jpg','jpeg','webp','gif']} ]});return r.canceled?[]:r.filePaths.map(p=>({path:p,name:path.basename(p),url:pathToFileURL(p).href}))});
ipcMain.handle('project:save',async(_,data)=>{const r=await dialog.showSaveDialog(win,{defaultPath:`${data.name||'Jayden Project'}.jedit`,filters:[{name:'Jayden Edit Project',extensions:['jedit','json']}]});if(r.canceled||!r.filePath)return false;await fs.writeFile(r.filePath,JSON.stringify(data,null,2),'utf8');return r.filePath});
ipcMain.handle('project:open',async()=>{const r=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'Jayden Edit Project',extensions:['jedit','json']}]});if(r.canceled||!r.filePaths[0])return null;return JSON.parse(await fs.readFile(r.filePaths[0],'utf8'))});
ipcMain.handle('export:choose',async()=>{const r=await dialog.showSaveDialog(win,{defaultPath:'Jayden-Edit-Export.mp4',filters:[{name:'MP4 Video',extensions:['mp4']}]});return r.canceled?null:r.filePath});
ipcMain.handle('app:version',()=>app.getVersion());

ipcMain.handle('export:render',async(event,{clips,output})=>{
  const usable=(clips||[]).filter(c=>c.kind==='video'&&c.path&&c.duration>0).sort((a,b)=>a.start-b.start);
  if(!usable.length)throw new Error('Tambahkan minimal satu klip video ke timeline sebelum export.');
  const args=[]; usable.forEach(c=>args.push('-i',c.path));
  const filters=usable.map((c,i)=>`[${i}:v]trim=duration=${Math.max(.1,Number(c.duration))},setpts=PTS-STARTPTS,scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30[v${i}]`).join(';');
  const concat=usable.map((_,i)=>`[v${i}]`).join('')+`concat=n=${usable.length}:v=1:a=0[outv]`;
  args.push('-filter_complex',`${filters};${concat}`,'-map','[outv]','-an','-c:v','libx264','-preset','medium','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart','-y',output);
  return await new Promise((resolve,reject)=>{const proc=spawn(ffmpegPath,args,{windowsHide:true});let err='';proc.stderr.on('data',d=>{err+=d.toString();if(err.length>12000)err=err.slice(-8000)});proc.on('error',reject);proc.on('close',code=>code===0?resolve({ok:true,output}):reject(new Error(err.slice(-1800)||`FFmpeg exit ${code}`)));});
});
