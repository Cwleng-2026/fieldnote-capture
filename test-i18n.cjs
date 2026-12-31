const assert=require('node:assert/strict')
const fs=require('node:fs')
const table=name=>JSON.parse(fs.readFileSync('src/i18n/'+name+'.ts','utf8').slice(15).trim().slice(0,-1))
const en=table('en'), zh=table('zh-CN')
assert.deepEqual(Object.keys(en),Object.keys(zh))
for(const k in en){
 assert(!/[\u4e00-\u9fff]/.test(en[k]))
 assert.deepEqual(en[k].match(/\{\d+\}/g),zh[k].match(/\{\d+\}/g))
}
async function check(lang,legacy){
 const expected=lang.startsWith('zh')?zh:en
 const log=[],labels=[],commands={}
 let tab
 class Setting{
  setName(s){labels.push(s);return this}
  setDesc(s){return this.setName(s)}
  setPlaceholder(s){return this.setName(s)}
  addOption(k,s){return this.setName(s)}
  setValue(){return this}
  onChange(){return this}
  addText(fn){fn(this);return this}
  addDropdown(fn){return this.addText(fn)}
  addToggle(fn){return this.addText(fn)}
 }
 const obs={Setting,Modal:class{},PluginSettingTab:class{},Platform:{isMobile:true},
  Plugin:class{
   addCommand(c){commands[c.id]=c} addSettingTab(t){tab=t}
   addRibbonIcon(){} register(){} registerEvent(){} async loadData(){}
  },Notice:class{constructor(text){log.push(text)}},
  getLanguage:legacy?undefined:()=>lang,moment:{locale:()=>legacy?lang:'en'}
 }
 const out={}
 new Function('module','require',fs.readFileSync('main.js','utf8'))(out,()=>obs)
 const plugin=new out.exports.default()
 plugin.app={workspace:{on(){},getActiveViewOfType(){return null}}}
 plugin.manifest={version:'1.1.3'}
 await plugin.onload()
 tab.containerEl={empty(){}}
 if(legacy) tab.display()
 else for(const item of tab.getSettingDefinitions()){
   const row=new Setting()
   row.setName(item.name);row.setDesc(item.desc);item.render(row,{})
 }
 assert.deepEqual(labels,['folder','folderDesc','example','tagging','tagDesc','map','mapDesc','cn','world','auto'].map(k=>expected[k]))
 await commands.diagnose.callback()
 assert.ok(log.at(-1).includes(expected.diag))
 assert.ok(log.at(-1).includes(expected.geoMissing))
 commands['quick-panel'].callback()
 assert.equal(log.at(-1),expected.openNote)
}
;(async()=>{for(const lang of ['zh-CN','zh-TW','en','fr'])for(const legacy of [false,true])await check(lang,legacy)
 console.log('PASS settings, diagnostics, language fallback, dictionaries',Object.keys(en).length)})()
