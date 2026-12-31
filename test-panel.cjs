const assert=require('node:assert/strict')
const source=require('fs').readFileSync('main.js','utf8')
let buttons={}, area, toggle
class El {
 classes=new Set()
 get style(){throw Error('Inline style access')}
 createEl(tag,opt={}){ const el=new El();if(opt.attr?.role==='switch')toggle=el;if(tag==='textarea')area=el;if(opt.text)buttons[opt.text]=el;return el }
 createSpan(){return new El()}
 createDiv(){return new El()}
 setText(t){this.text=t}
 empty(){} hide(){} show(){} addClass(name){this.classes.add(name)} remove(){} focus(){} blur(){} click(){} setAttribute(k,v){this[k]=v}
}
const cmds={}
const lang=process.argv[2] || 'zh'
const zh=/^zh([-_]|$)/i.test(lang)
const obs={
 getLanguage:()=>lang,
 TFile:class{},Notice:class{},Platform:{isMobile:true},setIcon(){},normalizePath:p=>p,
 Plugin:class {addCommand(c){cmds[c.id]=c}registerEvent(){}register(){}addSettingTab(){}addRibbonIcon(){}async loadData(){}async saveData(){}},
 PluginSettingTab:class{},Modal:class{constructor(app){this.app=app;this.modalEl=new El();this.contentEl=new El();this.titleEl=new El()}open(){this.onOpen()}close(){this.onClose()}},
 Setting:class{setName(){return this}addToggle(cb){cb(toggle={toggleEl:{},setValue(){return this},onChange(fn){this.change=fn}})}}
}
const out={}
new Function('module','require',source)(out,()=>obs)
const plugin=new out.exports.default()
let content='前文\n后文',pos={line:1,ch:0},saved=[]
const view={file:{basename:'现场'},getMode:()=>'source',editor:{
 getValue:()=>content,getCursor:()=>pos,setCursor:p=>pos=p,
 replaceRange(t,p){assert.deepEqual(p,pos);const lines=content.split('\n');lines.splice(p.line,0,...t.split('\n').slice(0,-1));content=lines.join('\n')}
}}
plugin.app={workspace:{on(){},getActiveViewOfType:()=>view},vault:{getConfig:()=>'',getAbstractFileByPath:()=>null,createBinary:async path=>{saved.push(path);return {path}}}}
;(async()=>{
 await plugin.onload()
 assert.equal(Object.keys(cmds).length,5)
 cmds['quick-panel'].callback()
 const p=plugin.panel
 assert.ok(p.modalEl.classes.has('fieldnote-panel'))
 assert.ok(toggle.classes.has('fieldnote-switch'))
 assert.ok(p.controls[0].classes.has('fieldnote-camera'))
 assert.ok(p.controls[1].classes.has('fieldnote-note'))
 await p.run(async()=>{throw 'failure'})
 assert.equal(p.feedback.text,'failure')
 p.status(zh?'准备就绪':'Ready')
 assert.equal(cmds['quick-panel'].name,zh?'操作面板':'Quick Panel')
 assert.equal(cmds['take-picture'].name,zh?'拍照':'Take Photo')
 assert.equal(p.feedback.text,zh?'准备就绪':'Ready')
 assert.equal(toggle['aria-checked'],'true')
 console.log('Locale:',lang)
 plugin.buildLocLineIfNeeded=async()=>'GPS'
 for(const name of ['a.jpg','b.jpg']){
  p.controls[0].onclick()
  p.input.files=[{name,type:'image/jpeg',arrayBuffer:async()=>new ArrayBuffer(0)}]
  p.input.onchange()
  await new Promise(resolve=>setImmediate(resolve))
  assert.match(p.feedback.text,zh?/照片及定位已插入/:/Photo and location inserted/)
  p.controls[1].onclick()
  area.value='语音\n第二行'
  buttons[zh?'保存':'Save'].onclick()
 }
 assert.equal(content.replace(/ \d{4}-\d{2}-\d{2} \d{6}/g,''),'前文\n![[a.jpg]]\nGPS\n\n语音\n第二行\n\n![[b.jpg]]\nGPS\n\n语音\n第二行\n\n后文')
 const previous=content
 p.pick(true);p.input.oncancel()
 p.memo();buttons[zh?'取消':'Cancel'].onclick()
 assert.equal(content,previous)
 let writes=0
 plugin.saveSettings=async()=>{writes++}
 for(let i=1;i<=101;i++){
   await toggle.onclick()
   assert.equal(writes,i)
   assert.equal(toggle['aria-checked'],String(i%2===0))
 }
 plugin.saveSettings=async()=>{throw Error('disk')}
 await toggle.onclick()
 assert.equal(toggle['aria-checked'],'false')
 assert.equal(toggle.disabled,false)
 let release
 plugin.saveSettings=()=>new Promise(resolve=>{writes++;release=resolve})
 const pending=toggle.onclick()
 await toggle.onclick()
 assert.equal(writes,102)
 assert.equal(toggle.disabled,true)
 assert.ok(p.controls.every(b=>!b.disabled))
 p.memo();buttons[zh?'取消':'Cancel'].onclick()
 release();await pending
 assert.equal(toggle.disabled,false)
 plugin.saveSettings=async()=>{}
 await toggle.onclick()
 console.log('PASS 101 toggles, rollback, delayed save, double click, memo while saving')
 assert.equal(plugin.settings.addLocation,false)
 await p.importFiles(['c.jpg','d.mp4'].map(name=>({name,type:name==='c.jpg'?'image/jpeg':'video/mp4',arrayBuffer:async()=>new ArrayBuffer(0)})),false,null,false)
 assert.match(content,/c.*jpg.*\n\n.*d.*mp4/)
 view.file={basename:'另一篇'}
 assert.throws(()=>p.insert('误写'),zh?/笔记已变化/:/The note changed/)
 p.close()
 assert.equal(plugin.panel,null)
 console.log('PASS commands, repeated capture, multiline memo, cursor, cancel, settings, media batch, note change, close')
})()
