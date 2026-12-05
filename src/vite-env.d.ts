/// <reference types="vite/client" />
interface Window { jayden: { openMedia:()=>Promise<MediaItem[]>; saveProject:(d:ProjectData)=>Promise<string|false>; openProject:()=>Promise<ProjectData|null>; chooseExport:()=>Promise<string|null>; version:()=>Promise<string> } }
interface MediaItem {path:string;name:string;url:string}
interface Clip extends MediaItem {id:string;kind:'video'|'audio'|'image';start:number;duration:number}
interface ProjectData {name:string;fps:number;width:number;height:number;clips:Clip[]}
