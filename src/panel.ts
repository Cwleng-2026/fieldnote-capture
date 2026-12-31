import { t } from './i18n';
import * as obs from 'obsidian'
import type FieldNotePlugin from './main'
import { getCurrentLocation as locate } from './location'
import { buildLocationLine as mapLink } from './coordinates'
import { fileToMedia as decode, saveMedia, type CapturedMedia } from './media'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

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
    catch (err) { this.status(errorMessage(err)) }
    finally {
      this.busy = false
      this.renderLocation()
      this.controls.forEach(b => b.disabled = false)
    }
  }
  onOpen() {
    this.live = true
    this.modalEl.addClass('fieldnote-panel')
    this.titleEl.setText('FieldNote')
    const root = this.contentEl
    const name = root.createDiv({text:this.file.basename})
    name.addClass('fieldnote-filename')
    const grid = this.grid = root.createDiv()
    grid.addClass('fieldnote-grid')
    this.controls = []
    const button = (label: string, icon: string, variant: 'camera' | 'note' | 'secondary', action: () => void) => {
      const b = grid.createEl('button')
      b.addClass('fieldnote-action')
      if (variant !== 'secondary') b.addClass('fieldnote-' + variant)
      obs.setIcon(b.createSpan(), icon)
      b.createSpan({text:label})
      b.onclick = action
      this.controls.push(b)
      return b
    }
    button(t('take'),'camera','camera',()=>this.pick(true)).addClass('mod-cta')
    button(t('memo'),'pencil','note',()=>this.memo())
    button(t('location'),'map-pin','secondary',()=>void this.run(async()=>{
      this.status(t('locating'))
      const point = await locate()
      if (point.error) throw Error(t('failed')+' · '+point.error)
      this.insert(mapLink(point.lat, point.lon, this.plugin.settings.mapRegion))
      this.status(t('located'))
    }))
    button(t('media'),'image-plus','secondary',()=>this.pick(false))
    const row = grid.createDiv()
    row.addClass('fieldnote-location-row')
    row.createSpan({text:t('tagging')})
    const sw = row.createEl('button',{attr:{type:'button',role:'switch','aria-label':t('tagging')}})
    sw.addClass('fieldnote-switch')
    const knob = sw.createSpan()
    knob.addClass('fieldnote-knob')
    const render = ()=>{
      const on = !!this.plugin.settings.addLocation
      sw.setAttribute('aria-checked', String(on))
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
      } catch {
        plugin.settings.addLocation = old
        new obs.Notice(t('rollback'))
        if (this.live) this.status(t('restore'))
      } finally {
        plugin.savingLocation = false
        plugin.panel?.renderLocation?.()
      }
    }
    this.feedback = root.createDiv({attr:{role:'status','aria-live':'polite'}})
    this.feedback.addClass('fieldnote-feedback')
    this.status(t('ready'))
    this.exit = root.createEl('button',{text:t('close'),cls:'mod-muted'})
    this.exit.addClass('fieldnote-close')
    this.exit.onclick = ()=>this.close()
  }
  memo() {
    this.grid.hide()
    this.exit.hide()
    const form = this.contentEl.createDiv()
    this.status(t('memo'))
    const area = form.createEl('textarea',{attr:{placeholder:t('placeholder'), 'aria-label':t('memo')}})
    area.addClass('fieldnote-memo')
    area.value = this.plugin.draft?.file === this.file ? this.plugin.draft.text : ''
    area.oninput = ()=>this.plugin.draft = {file:this.file,text:area.value}
    const done = ()=>{
      this.plugin.draft = null
      area.blur()
      form.remove()
      this.grid.show()
      this.exit.show()
    }
    const bar = form.createDiv()
    bar.addClass('fieldnote-memo-actions')
    bar.createEl('button',{text:t('cancel')}).onclick = ()=>{ done(); this.status(t('cancelMemo')) }
    bar.createEl('button',{text:t('save'),cls:'mod-cta'}).onclick = ()=>{
      if (!area.value.trim()) { area.focus(); return }
      try { this.insert(area.value.replace(/\n+$/,'')); done(); this.status(t('added')) }
      catch(err) { this.status(errorMessage(err)+t('draft')) }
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
        void this.run(()=>this.importFiles(files,camera,gps,false))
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
      } catch(err) { this.check(); failure = errorMessage(err) }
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
