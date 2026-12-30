import { t } from './i18n';
import * as obs from 'obsidian'
import type FieldNotePlugin from './main'
import { getCurrentLocation as locate } from './location'
import { buildLocationLine as mapLink } from './coordinates'
import { fileToMedia as decode, saveMedia, type CapturedMedia } from './media'

export class Panel extends obs.Modal {
  private live = false
  private busy = false
  private readonly file: obs.TFile
  private readonly editor: obs.Editor
  private expected: string
  private pos: obs.EditorPosition
  private controls: HTMLButtonElement[] = []
  private grid!: HTMLDivElement
  private feedback!: HTMLDivElement
  private exit!: HTMLButtonElement
  private input?: HTMLInputElement
  renderLocation!: () => void

  constructor(private plugin: FieldNotePlugin, private view: obs.MarkdownView) {
    super(plugin.app)
    if (!view.file) throw Error(t('openNote'))
    this.file = view.file
    this.editor = view.editor
    this.expected = this.editor.getValue()
    this.pos = this.editor.getCursor('from')
  }
  check() {
    if (!this.live || this.view.file !== this.file ||
        this.app.workspace.getActiveViewOfType(obs.MarkdownView) !== this.view ||
        this.view.editor !== this.editor || this.editor.getValue() !== this.expected)
      throw Error(t('changed'))
  }
  insert(text: string) {
    this.check()
    const value = text + '\n\n'
    const end = {line: this.pos.line + value.split('\n').length - 1, ch: 0}
    this.editor.replaceRange(value, this.pos)
    this.expected = this.editor.getValue()
    this.pos = end
    this.editor.setCursor(end)
  }
  status(message: string) { this.feedback.setText(message) }
  async run(job: () => Promise<void>) {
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
    const button = (label: string, icon: string, height: number, wide: boolean, action: () => void) => {
      const b = grid.createEl('button')
      b.style.cssText = 'width:100%;min-width:0;white-space:normal;text-align:center;line-height:1.2;font-size:16px;gap:8px;border-radius:12px;height:'+height+'px;flex-direction:'+(height>70?'column':'row')
      if (wide) b.style.gridColumn = '1 / -1'
      obs.setIcon(b.createSpan(), icon)
      b.createSpan({text:label})
      b.onclick = action
      this.controls.push(b)
      return b
    }
    button(t('take'),'camera',108,true,()=>this.pick(true)).addClass('mod-cta')
    button(t('memo'),'pencil',58,true,()=>this.memo())
    button(t('location'),'map-pin',84,false,()=>this.run(async()=>{
      this.status(t('locating'))
      const point = await locate()
      if (point.error) throw Error(t('failed')+' · '+point.error)
      this.insert(mapLink(point.lat, point.lon, this.plugin.settings.mapRegion))
      this.status(t('located'))
    }))
    button(t('media'),'image-plus',84,false,()=>this.pick(false))
    const row = grid.createDiv()
    row.style.gridColumn = '1 / -1'
    row.style.cssText = 'grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;min-height:48px'
    row.createSpan({text:t('tagging')})
    const sw = row.createEl('button',{attr:{type:'button',role:'switch','aria-label':t('tagging')}})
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
      this.status(t('saving'))
      try {
        await plugin.saveSettings()
        if (this.live) this.status(old?t('off'):t('on'))
      } catch (err) {
        plugin.settings.addLocation = old
        new obs.Notice(t('rollback'))
        if (this.live) this.status(t('restore'))
      } finally {
        plugin.savingLocation = false
        plugin.panel?.renderLocation?.()
      }
    }
    this.feedback = root.createDiv({attr:{role:'status','aria-live':'polite'}})
    this.feedback.style.cssText = 'color:var(--text-muted);text-align:center;font-size:14px;margin:10px 0;overflow-wrap:anywhere'
    this.status(t('ready'))
    this.exit = root.createEl('button',{text:t('close'),cls:'mod-muted'})
    this.exit.style.width = '100%'
    this.exit.onclick = ()=>this.close()
  }
  memo() {
    this.grid.hide()
    this.exit.hide()
    const form = this.contentEl.createDiv()
    this.status(t('memo'))
    const area = form.createEl('textarea',{attr:{placeholder:t('placeholder'), 'aria-label':t('memo')}})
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
    bar.createEl('button',{text:t('cancel')}).onclick = ()=>{ done(); this.status(t('cancelMemo')) }
    bar.createEl('button',{text:t('save'),cls:'mod-cta'}).onclick = ()=>{
      if (!area.value.trim()) { area.focus(); return }
      try { this.insert(area.value.replace(/\n+$/,'')); done(); this.status(t('added')) }
      catch(err) { this.status(err.message+t('draft')) }
    }
    area.focus()
  }
  pick(camera: boolean) {
    if (this.busy) return
    this.input?.remove()
    const enabled = this.plugin.settings.addLocation
    if (camera && !obs.Platform.isMobile) {
      this.plugin.openDesktopCamera(media=>this.run(()=>this.importFiles([media],true,null,true)))
      return
    }
    const input = this.input = this.contentEl.createEl('input',{attr:{type:'file',accept:camera?'image/*':'image/*,video/*'},cls:'fieldnote-file-input'})
    if (camera) input.setAttribute('capture','environment')
    else input.multiple = true
    const gps = camera && enabled ? this.plugin.buildLocLineIfNeeded().catch(()=>'') : null
    const cancel = ()=>{ input.remove(); this.status(camera?t('cancelCamera'):t('cancelPicker')) }
    input.oncancel = cancel
    input.onchange = ()=>{
      const files = Array.from(input.files || [])
      if (!files.length) return cancel()
      input.remove()
      if (input === this.input && this.live)
        this.run(()=>this.importFiles(files,camera,gps,false))
    }
    input.click()
  }
  async importFiles(files: (File | CapturedMedia)[],camera: boolean,gps: Promise<string> | null,desktop: boolean) {
    let count = 0, located = 0, failure = ''
    for (const file of files) {
      this.check()
      this.status(t('progress', count+1, files.length))
      try {
        const media = 'data' in file ? file : await decode(file,!camera)
        const line = desktop ? this.plugin.buildCaptureLocLine(media) || await this.plugin.buildLocLineIfNeeded()
          : camera ? await gps : this.plugin.buildCaptureLocLine(media)
        this.check()
        const {embed} = await saveMedia(this.app,media,this.plugin.settings.folder)
        try { this.insert(embed + (line?'\n'+line:'')) }
        catch(err) {
          new obs.Notice(t('orphan')+embed,10000)
          throw err
        }
        count++
        if (line) located++
      } catch(err) { this.check(); failure = err.message || String(err) }
    }
    this.status(failure ? t('partial', count, files.length, failure) :
      camera ? (located?t('photoGps'):this.plugin.settings.addLocation?t('photoOnly'):t('photo')) :
      t('total', count, located))
  }
  onClose() {
    this.live = false
    this.input?.remove()
    this.contentEl.empty()
    this.plugin.panel = null
  }
}
