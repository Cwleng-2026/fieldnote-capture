import { t } from './i18n';
import { Panel } from './panel';
import {
	App,
	Editor,
	MarkdownFileInfo,
	MarkdownView,
	Modal,
	Notice,
	Platform,
	Plugin,
	TFile,
} from 'obsidian';
import { buildLocationLine } from './coordinates';
import { getCurrentLocation } from './location';
import { CapturedMedia, dataUrlToMedia, fileToMedia, saveMedia } from './media';
import { FieldNoteSettingTab } from './settings';
import { DEFAULT_SETTINGS, FieldNoteSettings } from './types';

export default class FieldNotePlugin extends Plugin {
	settings!: FieldNoteSettings;
	panel: Panel | null = null;
	savingLocation = false;
	draft: {file: TFile; text: string} | null = null;

	openDesktopCamera(callback: (media: CapturedMedia) => Promise<void>): void {
		new CaptureModal(this.app, this, callback).open();
	}

	async onload(): Promise<void> {
		await this.loadSettings();
		const open = () => {
			const view = this.app.workspace.getActiveViewOfType(MarkdownView);
			if (!view?.file || view.getMode() !== 'source') {
				new Notice(t('openNote'));
				return;
			}
			if (!this.panel) {
				this.panel = new Panel(this, view);
				this.panel.open();
			}
		};
		this.addCommand({id:'quick-panel', name:t('quick'), icon:'camera', callback:open});
		this.addRibbonIcon('camera', 'FieldNote · '+t('quick'), open);
		this.register(() => this.panel?.close());

		// 命令 1：拍照（桌面摄像头 / 移动端系统相机）
		this.addCommand({
			id: 'take-picture',
			name: t('take'),
			icon: 'camera',
			editorCallback: (editor, ctx) => this.takePicture(editor, ctx),
		});

		// 命令 2：插入定位链接（不拍照）
		this.addCommand({
			id: 'insert-location-link',
			name: t('location'),
			icon: 'map-pin',
			editorCallback: (editor, ctx) => this.insertLocationLink(editor, ctx),
		});

		// 命令 3：从相册/文件选图并插入
		this.addCommand({
			id: 'insert-photo-with-gps',
			name: t('media'),
			icon: 'image-plus',
			editorCallback: (editor, ctx) => this.pickFiles(editor, ctx),
		});

		// 诊断命令：在移动端一眼看清环境能力，便于定位“没反应”的原因
		this.addCommand({
			id: 'diagnose',
			name: t('diagnose'),
			icon: 'stethoscope',
			callback: () => this.diagnose(),
		});

		// 右键菜单：与命令面板共用同一套处理逻辑
		this.registerEvent(
			this.app.workspace.on('editor-menu', (menu, editor, info) => {
				menu.addItem((item) =>
					item
						.setTitle(t('take'))
						.setIcon('camera')
						.onClick(() => this.takePicture(editor, info)),
				);
				menu.addItem((item) =>
					item
						.setTitle(t('location'))
						.setIcon('map-pin')
						.onClick(() => this.insertLocationLink(editor, info)),
				);
				menu.addItem((item) =>
					item
						.setTitle(t('media'))
						.setIcon('image')
						.onClick(() => this.pickFiles(editor, info)),
				);
			}),
		);

		this.addSettingTab(new FieldNoteSettingTab(this.app, this));
	}

	onunload(): void {
		// register* 注册的内容由 Obsidian 自动清理
	}

	/** 诊断：显示环境能力，并实测一次设备定位，把真实结果/错误码显示出来。 */
	private async diagnose(): Promise<void> {
		const view = this.app.workspace.getActiveViewOfType(MarkdownView);
		const hasNote = !!view?.file;
		const hasGeo = typeof navigator !== 'undefined' && !!navigator.geolocation;
		const hasMediaDevices = typeof navigator !== 'undefined' && !!navigator.mediaDevices;
		new Notice(t('checking'), 3000);
		const loc = await getCurrentLocation();
		const locText = loc.error
			? t('failure', loc.error)
			: t('success', loc.lat.toFixed(5), loc.lon.toFixed(5));
		const yesNo = (value: boolean) => t(value ? 'yes' : 'no');
		const lines = [
			t('diag'),
			t('version', this.manifest.version),
			t('mobile', yesNo(Platform.isMobile)),
			t('active', yesNo(hasNote)),
			t('geo', yesNo(hasGeo)),
			t('cameraApi', yesNo(hasMediaDevices)),
			t('gps', locText),
			t('target', this.settings.folder || t('defaultFolder')),
		];
		new Notice(lines.join('\n'), 20000);
	}

	/** 插入定位链接：校验笔记未被改动后写入，失败只提示不写笔记。 */
	async insertLocationLink(editor: Editor, ctx: MarkdownView | MarkdownFileInfo): Promise<void> {
		const file = ctx.file;
		if (!file) {
			new Notice(t('noEditor'));
			return;
		}
		const snapshot = editor.getValue();
		const pos = editor.getCursor('from');

		new Notice(t('locating'));
		const loc = await getCurrentLocation();
		if (loc.error) {
			new Notice(t('locFail', loc.error));
			return;
		}
		if (editor.getValue() !== snapshot) {
			new Notice(t('skipped'));
			return;
		}

		const line = buildLocationLine(loc.lat, loc.lon, this.settings.mapRegion);
		// 与媒体插入一致：callout 后空一行，光标落在空行行首，避免输入文字被吸进引用块
		const insertion = `${line}\n\n`;
		editor.replaceRange(insertion, pos);
		editor.setCursor({ line: pos.line + insertion.split('\n').length - 1, ch: 0 });
		// 等待定位期间命令面板会让编辑器失焦，插入后显式恢复，便于直接输入记录
		editor.focus();
	}

	/** 拍照：桌面弹出摄像头预览 Modal；移动端用系统相机 input。 */
	async takePicture(editor: Editor, ctx: MarkdownView | MarkdownFileInfo): Promise<void> {
		const file = ctx.file;
		if (!file) {
			new Notice(t('noEditor'));
			return;
		}
		if (Platform.isMobile) {
			this.openCameraInput(editor, file);
		} else {
			new CaptureModal(this.app, this, async (media) => {
				// canvas 抓帧无 EXIF → 设备当前 GPS；降级选图有拍摄 GPS → 用拍摄定位
				const locLine =
					this.buildCaptureLocLine(media) || (await this.buildLocLineIfNeeded());
				await this.commitMedia(editor, file, media, locLine);
			}).open();
		}
	}

	/**
	 * 打开文件选择器/相机。
	 * 关键（iOS）：游离于 DOM 之外的 input 调用 .click() 不会弹出系统选择器，
	 * 必须先挂到 document.body；点完立即移除，避免残留。
	 */
	private openFilePicker(
		accept: string,
		capture: boolean,
		multiple: boolean,
		onPicked: (files: File[]) => Promise<void>,
	): void {
		const input = activeDocument.body.createEl('input', {
			attr: { type: 'file', accept },
			cls: 'fieldnote-file-input',
		});
		if (capture) input.setAttribute('capture', 'environment');
		if (multiple) input.multiple = true;
		input.onchange = () => {
			const files = Array.from(input.files ?? []);
			input.remove();
			void onPicked(files);
		};
		// iOS 要求在用户手势的同步调用栈里触发 click
		input.click();
	}

	/** 移动端：用 capture 属性调起系统相机。 */
	private openCameraInput(editor: Editor, file: TFile): void {
		// 延续已验证成功的方案：定位请求在用户手势同步栈内立即发起，
		// 不读照片 EXIF（iOS 相机导出常剥离 EXIF，读它既慢又拿不到坐标）。
		// 与拍照流程并行，定位先返回则直接带上，晚返回则不阻塞照片写入。
		const locLinePromise = this.settings.addLocation ? this.buildLocLineIfNeeded() : Promise.resolve('');
		this.openFilePicker('image/*', true, false, async (files) => {
			// 选完照片回来第一时间恢复编辑器焦点（在 await 之前，iOS 更容易弹出键盘）
			editor.focus();
			const picked = files[0];
			if (!picked) return;
			new Notice(t('writing'));
			try {
				// readGps=false：跳过 EXIF 解析，恢复写入速度
				const media = await fileToMedia(picked, false);
				const locLine = await locLinePromise;
				await this.commitMedia(editor, file, media, locLine);
			} catch (e) {
				new Notice(t('photoFail', (e as Error).message));
			}
		});
	}

	/** 选图：从相册/文件多选图片或视频，每个文件后跟它"拍摄时"自带的定位。 */
	async pickFiles(editor: Editor, ctx: MarkdownView | MarkdownFileInfo): Promise<void> {
		const file = ctx.file;
		if (!file) {
			new Notice(t('noEditor'));
			return;
		}
		this.openFilePicker('image/*,video/*', false, true, async (files) => {
			editor.focus();
			new Notice(t('writeMany', files.length));
			for (const picked of files) {
				try {
					const media = await fileToMedia(picked);
					// 关键：相册媒体定位只认文件拍摄时的位置，绝不回退设备当前定位
					const locLine = this.buildCaptureLocLine(media);
					if (this.settings.addLocation && !locLine) {
						new Notice(t('noGps', picked.name));
					}
					await this.commitMedia(editor, file, media, locLine);
				} catch (e) {
					new Notice(t('fileError', picked.name, (e as Error).message));
				}
			}
		});
	}

	/**
	 * 用媒体自身记录的拍摄定位（EXIF / QuickTime ISO6709）生成定位行。
	 * 读不到返回空串——绝不回退设备当前定位，避免把"拍摄地"错写成"此刻所在地"。
	 */
	buildCaptureLocLine(media: CapturedMedia): string {
		if (!this.settings.addLocation || !media.captureGps) return '';
		return buildLocationLine(media.captureGps.lat, media.captureGps.lon, this.settings.mapRegion);
	}

	/**
	 * 取一次设备当前 GPS 生成定位行；失败只提示，不影响媒体写入。
	 * 用于桌面 canvas 拍照（无 EXIF）与移动端系统相机无 EXIF 时的兜底。
	 */
	async buildLocLineIfNeeded(): Promise<string> {
		if (!this.settings.addLocation) return '';
		const loc = await getCurrentLocation();
		if (loc.error) {
			new Notice(t('noLoc', loc.error));
			return '';
		}
		return buildLocationLine(loc.lat, loc.lon, this.settings.mapRegion);
	}

	/**
	 * 把媒体写入库并插入到光标处；locLine 由调用方预先取好并按需追加。
	 */
	private async commitMedia(
		editor: Editor,
		noteFile: TFile,
		media: CapturedMedia,
		locLine = '',
	): Promise<void> {
		const snapshot = editor.getValue();

		const { embed } = await saveMedia(this.app, media, this.settings.folder);
		if (editor.getValue() !== snapshot) {
			new Notice(t('conflict'));
			return;
		}

		const pos = editor.getCursor('from');
		// 定位行是 [!location] callout（> 引用块），光标紧贴其后输入文字会被吸进块里。
		// 每个媒体块后固定留一个空行，光标放在空行行首：
		//  - 拍照后可立即输入记录文字，不必手动调光标
		//  - 批量插入时，每张媒体/视频之间自动空一行再放下一条
		const insertion = locLine ? `${embed}\n${locLine}\n\n` : `${embed}\n\n`;
		editor.replaceRange(insertion, pos);
		const lines = insertion.split('\n');
		editor.setCursor({ line: pos.line + lines.length - 1, ch: 0 });
		// 移动端：选照片时点过 file input 会让编辑器失焦，setCursor 只移动逻辑光标，
		// 编辑器不激活则光标不可见、键盘不弹。显式 focus 让光标真正落到空行行首等待输入。
		editor.focus();
	}

	async loadSettings(): Promise<void> {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, (await this.loadData()) as Partial<FieldNoteSettings>);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}

/** 桌面摄像头预览 Modal：Capture → Retake / Insert。 */
class CaptureModal extends Modal {
	private stream: MediaStream | null = null;
	private video: HTMLVideoElement | null = null;
	private dataUrl: string | null = null;
	private videoEl: HTMLVideoElement | null = null;
	private previewEl: HTMLImageElement | null = null;
	private actionsEl: HTMLElement | null = null;

	constructor(
		app: App,
		private plugin: FieldNotePlugin,
		private onCapture: (media: CapturedMedia) => Promise<void>,
	) {
		super(app);
	}

	async onOpen(): Promise<void> {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.createEl('h2', { text: t('take') });

		this.previewEl = contentEl.createEl('img', { cls: 'fieldnote-preview' });
		this.previewEl.hide();

		this.videoEl = contentEl.createEl('video', { cls: 'fieldnote-video' });
		this.videoEl.setAttribute('playsinline', '');
		this.videoEl.muted = true;
		this.video = this.videoEl;

		this.actionsEl = contentEl.createDiv({ cls: 'fieldnote-actions' });

		try {
			this.stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
			this.videoEl.srcObject = this.stream;
			await this.videoEl.play();
			this.showCaptureActions();
		} catch {
			this.videoEl.hide();
			contentEl.createEl('p', {
				cls: 'fieldnote-hint',
				text: t('cameraError'),
			});
			this.showChooseAction();
		}
	}

	private showCaptureActions(): void {
		if (!this.actionsEl) return;
		this.actionsEl.empty();
		this.addButton(this.actionsEl, t('capture'), async () => {
			if (!this.video) return;
			const canvas = createEl('canvas');
			canvas.width = this.video.videoWidth || 1280;
			canvas.height = this.video.videoHeight || 720;
			const ctx = canvas.getContext('2d');
			if (!ctx) return;
			ctx.drawImage(this.video, 0, 0, canvas.width, canvas.height);
			this.dataUrl = canvas.toDataURL('image/jpeg', 0.9);
			this.stopStream();
			if (this.videoEl) this.videoEl.hide();
			if (this.previewEl) {
				this.previewEl.src = this.dataUrl;
				this.previewEl.show();
			}
			this.showReviewActions();
		});
	}

	private showReviewActions(): void {
		if (!this.actionsEl) return;
		this.actionsEl.empty();
		this.addButton(this.actionsEl, t('retake'), () => {
			this.dataUrl = null;
			if (this.previewEl) this.previewEl.hide();
			if (this.videoEl) this.videoEl.show();
			void this.startCamera();
		});
		this.addButton(this.actionsEl, t('insert'), async () => {
			if (!this.dataUrl) return;
			const media = await dataUrlToMedia(this.dataUrl, 0.9);
			await this.onCapture(media);
			this.close();
		}, true);
	}

	private async startCamera(): Promise<void> {
		try {
			this.stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
			if (this.videoEl) {
				this.videoEl.srcObject = this.stream;
				await this.videoEl.play();
			}
			this.showCaptureActions();
		} catch {
			new Notice(t('retry'));
		}
	}

	private showChooseAction(): void {
		if (!this.actionsEl) return;
		this.addButton(this.actionsEl, t('choose'), () => {
			const input = activeDocument.body.createEl('input', {
				attr: { type: 'file', accept: 'image/*' },
				cls: 'fieldnote-file-input',
			});
			input.onchange = async () => {
				const picked = input.files?.[0];
				input.remove();
				if (!picked) return;
				await this.onCapture(await fileToMedia(picked));
				this.close();
			};
			input.click();
		});
	}

	private addButton(container: HTMLElement, label: string, onClick: () => void | Promise<void>, primary = false): void {
		const btn = container.createEl('button', { text: label });
		if (primary) btn.addClass('mod-cta');
		btn.addEventListener('click', () => void onClick());
	}

	private stopStream(): void {
		this.stream?.getTracks().forEach((track) => track.stop());
		this.stream = null;
	}

	onClose(): void {
		this.stopStream();
		this.contentEl.empty();
	}
}
