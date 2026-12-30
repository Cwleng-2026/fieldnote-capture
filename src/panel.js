// Loaded after the verified 1.0.8 bundle. Keep its media processing and map conversion.
;(function installPanel(Base, obs, decode, saveMedia, locate, mapLink, Camera) {
  class Panel extends obs.Modal {
    constructor(plugin, view) {
      super(plugin.app)
      this.plugin = plugin
      this.view = view
      this.file = view.file
      this.editor = view.editor
      this.expected = this.editor.getValue()
      this.pos = this.editor.getCursor('from')
    }
    check() {
      if (!this.live || this.view.file !== this.file ||
          this.app.workspace.getActiveViewOfType(obs.MarkdownView) !== this.view ||
          this.view.editor !== this.editor || this.editor.getValue() !== this.expected)
        throw Error('笔记已变化，请重新打开面板')
    }
    insert(text) {
      this.check()
      const value = text + '\n\n'
      const end = {line: this.pos.line + value.split('\n').length - 1, ch: 0}
      this.editor.replaceRange(value, this.pos)
      this.expected = this.editor.getValue()
      this.pos = end
      this.editor.setCursor(end)
    }
    status(message) { this.feedback.setText(message) }
    async run(job) {
      if (this.busy) return
      this.busy = true
      this.renderLocation()
      this.controls.forEach(b => b.disabled = true)
      try { this.check(); await job() }
      catch (err) { this.status(err.message || String(err)) }
      finally {
        this.busy = false
        this.renderLocation()
        this.controls.forEach(b => b.disabled = false)
      }
    }
    onOpen() {
      this.live = true
      this.modalEl.style.width = 'min(410px, 94vw)'
      this.titleEl.setText('FieldNote')
      const root = this.contentEl
      const name = root.createDiv({text:this.file.basename})
      name.style.cssText = 'color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:14px'
      const grid = this.grid = root.createDiv()
      grid.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:12px'
      this.controls = []
      const button = (label, icon, height, wide, action) => {
        const b = grid.createEl('button')
        b.style.cssText = 'width:100%;font-size:16px;gap:8px;border-radius:12px;height:'+height+'px;flex-direction:'+(height>70?'column':'row')
        if (wide) b.style.gridColumn = '1 / -1'
        obs.setIcon(b.createSpan(), icon)
        b.createSpan({text:label})
        b.onclick = action
        this.controls.push(b)
        return b
      }
      button('拍照','camera',108,true,()=>this.pick(true)).addClass('mod-cta')
      button('文字备注','pencil',58,true,()=>this.memo())
      button('插入定位','map-pin',84,false,()=>this.run(async()=>{
        this.status('正在获取当前位置…')
        const point = await locate()
        if (point.error) throw Error('定位失败 · '+point.error)
        this.insert(mapLink(point.lat, point.lon, this.plugin.settings.mapRegion))
        this.status('已插入当前位置')
      }))
      button('照片/视频','image-plus',84,false,()=>this.pick(false))
      const row = grid.createDiv()
      row.style.gridColumn = '1 / -1'
      row.style.cssText = 'grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;min-height:48px'
      row.createSpan({text:'附加定位'})
      const sw = row.createEl('button',{attr:{type:'button',role:'switch','aria-label':'附加定位'}})
      const knob = sw.createSpan()
      knob.style.cssText = 'display:block;width:24px;height:24px;background:white;border-radius:50%'
      const render = ()=>{
        const on = !!this.plugin.settings.addLocation
        sw.setAttribute('aria-checked', String(on))
        sw.style.cssText = 'width:54px;height:30px;border-radius:16px;padding:3px;display:flex;justify-content:'+
          (on?'flex-end':'flex-start')+';background:'+(on?'var(--interactive-accent)':'var(--background-modifier-border-hover)')
        sw.disabled = !!this.busy || !!this.plugin.savingLocation
      }
      this.renderLocation = render
      render()
      sw.onclick = async ()=>{
        const plugin = this.plugin
        if (!this.live || this.busy || plugin.savingLocation) return
        const old = plugin.settings.addLocation
        plugin.savingLocation = true
        plugin.settings.addLocation = !old
        render()
        this.status('正在保存定位设置…')
        try {
          await plugin.saveSettings()
          if (this.live) this.status(old?'已关闭附加定位':'已开启附加定位')
        } catch (err) {
          plugin.settings.addLocation = old
          new obs.Notice('附加定位保存失败，已恢复原设置')
          if (this.live) this.status('保存失败，已恢复原设置')
        } finally {
          plugin.savingLocation = false
          plugin.panel?.renderLocation?.()
        }
      }
      this.feedback = root.createDiv({attr:{role:'status','aria-live':'polite'}})
      this.feedback.style.cssText = 'color:var(--text-muted);text-align:center;font-size:14px;margin:10px 0;overflow-wrap:anywhere'
      this.status('准备就绪')
      this.exit = root.createEl('button',{text:'关闭面板',cls:'mod-muted'})
      this.exit.style.width = '100%'
      this.exit.onclick = ()=>this.close()
    }
    memo() {
      this.grid.hide()
      this.exit.hide()
      const form = this.contentEl.createDiv()
      this.status('文字备注')
      const area = form.createEl('textarea',{attr:{placeholder:'输入文字或使用键盘听写', 'aria-label':'文字备注'}})
      area.style.cssText = 'width:100%;height:clamp(96px,22vh,180px);font-size:16px;resize:vertical'
      area.value = this.plugin.draft?.file === this.file ? this.plugin.draft.text : ''
      area.oninput = ()=>this.plugin.draft = {file:this.file,text:area.value}
      const done = ()=>{
        this.plugin.draft = null
        area.blur()
        form.remove()
        this.grid.show()
        this.grid.style.display = 'grid'
        this.exit.show()
      }
      const bar = form.createDiv()
      bar.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px'
      bar.createEl('button',{text:'取消'}).onclick = ()=>{ done(); this.status('已取消备注') }
      bar.createEl('button',{text:'保存',cls:'mod-cta'}).onclick = ()=>{
        if (!area.value.trim()) { area.focus(); return }
        try { this.insert(area.value.replace(/\n+$/,'')); done(); this.status('文字备注已插入') }
        catch(err) { this.status(err.message+'，备注暂存在内存中') }
      }
      area.focus()
    }
    pick(camera) {
      if (this.busy) return
      this.input?.remove()
      const enabled = this.plugin.settings.addLocation
      if (camera && !obs.Platform.isMobile) {
        new Camera(this.app,this.plugin,media=>this.run(()=>this.importFiles([media],true,null,true))).open()
        return
      }
      const input = this.input = this.contentEl.createEl('input',{attr:{type:'file',accept:camera?'image/*':'image/*,video/*'},cls:'fieldnote-file-input'})
      if (camera) input.setAttribute('capture','environment')
      else input.multiple = true
      const gps = camera && enabled ? this.plugin.buildLocLineIfNeeded().catch(()=>'') : null
      input.oncancel = ()=>{ input.remove(); this.status(camera?'已取消拍照':'已取消选择') }
      input.onchange = ()=>{
        const files = Array.from(input.files || [])
        if (!files.length) return input.oncancel()
        input.remove()
        if (input === this.input && this.live)
          this.run(()=>this.importFiles(files,camera,gps,false))
      }
      input.click()
    }
    async importFiles(files,camera,gps,desktop) {
      let count = 0, located = 0, failure = ''
      for (const file of files) {
        this.check()
        this.status('正在插入 '+(count+1)+' / '+files.length+'…')
        try {
          const media = desktop ? file : await decode(file,!camera)
          const line = desktop ? this.plugin.buildCaptureLocLine(media) || await this.plugin.buildLocLineIfNeeded()
            : camera ? await gps : this.plugin.buildCaptureLocLine(media)
          this.check()
          const {embed} = await saveMedia(this.app,media,this.plugin.settings.folder)
          try { this.insert(embed + (line?'\n'+line:'')) }
          catch(err) {
            new obs.Notice('附件已保存，未插入：'+embed,10000)
            throw err
          }
          count++
          if (line) located++
        } catch(err) { this.check(); failure = err.message || String(err) }
      }
      this.status(failure ? '成功 '+count+' / '+files.length+'，失败：'+failure :
        camera ? (located?'照片及定位已插入':this.plugin.settings.addLocation?'照片已插入，未获取到定位':'照片已插入') :
        '已插入 '+count+' 个文件，其中 '+located+' 个带定位')
    }
    onClose() {
      this.live = false
      this.input?.remove()
      this.contentEl.empty()
      this.plugin.panel = null
    }
  }
  class FieldNote extends Base {
    async onload() {
      await super.onload()
      const open = ()=>{
        const view = this.app.workspace.getActiveViewOfType(obs.MarkdownView)
        if (!view?.file || view.getMode() !== 'source') return new obs.Notice('请先打开可编辑的 Markdown 笔记')
        if (!this.panel) {
          this.panel = new Panel(this,view)
          this.panel.open()
        }
      }
      this.addCommand({id:'quick-panel',name:'操作面板 / Quick Panel',icon:'camera',callback:open})
      this.addRibbonIcon('camera','FieldNote · 操作面板',open)
      this.register(()=>this.panel?.close())
    }
  }
  module.exports = {__esModule:true,default:FieldNote}
})(ft,f,ut,pe,Z,J,Bt)
