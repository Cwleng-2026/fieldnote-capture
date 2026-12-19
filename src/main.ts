import {
	App,
	Editor,
	MarkdownFileInfo,
	MarkdownView,
	Modal,
	Notice,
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

	async onload(): Promise<void> {
		await this.loadSettings();

		// 命令 1：拍照（桌面摄像头 / 移动端系统相机）
		this.addCommand({
			id: 'take-picture',
			name: '拍照 / Take a picture',
			editorCallback: (editor, ctx) => this.takePicture(editor, ctx),
		});

		// 命令 2：插入定位链接（不拍照）
		this.addCommand({
			id: 'insert-location-link',
			name: 'Insert location link / 插入定位链接',
			editorCallback: (editor, ctx) => this.insertLocationLink(editor, ctx),
		});

		// 命令 3：从相册/文件选图并插入
		this.addCommand({
			id: 'insert-photo-with-gps',
			name: '插入照片/视频 / Insert photo or video',
			editorCallback: (editor, ctx) => this.pickFiles(editor, ctx),
		});

		// 右键菜单：与命令面板共用同一套处理逻辑
		this.registerEvent(
			this.app.workspace.on('editor-menu', (menu, editor, info) => {
				menu.addItem((item) =>
					item
						.setTitle('拍照 / Take a picture')
						.setIcon('camera')
						.onClick(() => this.takePicture(editor, info)),
				);
				menu.addItem((item) =>
					item
						.setTitle('插入定位链接 / Insert location link')
						.setIcon('map-pin')
						.onClick(() => this.insertLocationLink(editor, info)),
				);
			}),
		);

		this.addSettingTab(new FieldNoteSettingTab(this.app, this));
	}

	onunload(): void {
		// register* 注册的内容由 Obsidian 自动清理
	}

	/** 插入定位链接：校验笔记未被改动后写入，失败只提示不写笔记。 */
	async insertLocationLink(editor: Editor, ctx: MarkdownView | MarkdownFileInfo): Promise<void> {
		const file = ctx.file;
		if (!file) {
			new Notice('没有可编辑的笔记');
			return;
		}
		const snapshot = editor.getValue();
		const pos = editor.getCursor('from');

		new Notice('正在获取定位…');
		const loc = await getCurrentLocation();
		if (loc.error) {
			new Notice(`定位失败：${loc.error}`);
			return;
		}
		if (editor.getValue() !== snapshot) {
			new Notice('笔记已变化，未插入定位。');
			return;
		}

		const line = buildLocationLine(loc.lat, loc.lon, this.settings.mapRegion);
		editor.replaceRange(line, pos);
	}

	/** 拍照：桌面弹出摄像头预览 Modal；移动端用系统相机 input。 */
	async takePicture(editor: Editor, ctx: MarkdownView | MarkdownFileInfo): Promise<void> {
		const file = ctx.file;
		if (!file) {
			new Notice('没有可编辑的笔记');
			return;
		}
		const isMobile = (this.app as any).isMobile === true;
		if (isMobile) {
			this.openCameraInput(editor, file);
		} else {
			new CaptureModal(this.app, this, async (media) => {
				await this.commitMedia(editor, file, media);
			}).open();
		}
	}

	/** 移动端：用 capture 属性调起系统相机。 */
	private openCameraInput(editor: Editor, file: TFile): void {
		const input = document.createElement('input');
		input.type = 'file';
		input.accept = 'image/*';
		input.capture = 'environment';
		input.onchange = async () => {
			const picked = input.files?.[0];
			if (!picked) return;
			try {
				const media = await fileToMedia(picked);
				await this.commitMedia(editor, file, media);
			} catch (e) {
				new Notice(`处理照片失败：${(e as Error).message}`);
			}
		};
		input.click();
	}

	/** 选图：从相册/文件多选图片或视频。 */
	async pickFiles(editor: Editor, ctx: MarkdownView | MarkdownFileInfo): Promise<void> {
		const file = ctx.file;
		if (!file) {
			new Notice('没有可编辑的笔记');
			return;
		}
		const input = document.createElement('input');
		input.type = 'file';
		input.accept = 'image/*,video/*';
		input.multiple = true;
		input.onchange = async () => {
			const files = Array.from(input.files ?? []);
			for (const picked of files) {
				try {
					const media = await fileToMedia(picked);
					await this.commitMedia(editor, file, media, false);
				} catch (e) {
					new Notice(`处理 ${picked.name} 失败：${(e as Error).message}`);
				}
			}
		};
		input.click();
	}

	/**
	 * 把媒体写入库并插入到光标处；拍照时（withLocation）按需追加定位行。
	 * 定位在按键时刻请求，失败不影响照片保存。
	 */
	private async commitMedia(
		editor: Editor,
		noteFile: TFile,
		media: CapturedMedia,
		withLocation = true,
	): Promise<void> {
		const snapshot = editor.getValue();

		let locLine = '';
		if (withLocation && this.settings.addLocation) {
			const loc = await getCurrentLocation();
			if (!loc.error) {
				locLine = buildLocationLine(loc.lat, loc.lon, this.settings.mapRegion);
			} else {
				new Notice(`照片已保存；未添加定位：${loc.error}`);
			}
		}

		const { embed } = await saveMedia(this.app, media, this.settings.folder);
		if (editor.getValue() !== snapshot) {
			new Notice('笔记已变化，媒体已保存到库中但未插入，请手动插入。');
			return;
		}

		const pos = editor.getCursor('from');
		const insertion = locLine ? `${embed}\n${locLine}` : embed;
		editor.replaceRange(insertion, pos);
		// 光标移到插入内容之后，便于直接输入备注
		const lines = insertion.split('\n');
		const endLine = pos.line + lines.length - 1;
		const lastLen = lines[lines.length - 1].length;
		editor.setCursor({ line: endLine, ch: lines.length === 1 ? pos.ch + lastLen : lastLen });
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
		contentEl.createEl('h2', { text: '拍照 / Take a picture' });

		this.previewEl = contentEl.createEl('img', { cls: 'fieldnote-preview' });
		this.previewEl.style.display = 'none';

		this.videoEl = contentEl.createEl('video', { cls: 'fieldnote-video' });
		this.videoEl.setAttribute('playsinline', '');
		this.videoEl.muted = true;
		this.video = this.videoEl;

		this.actionsEl = contentEl.createEl('div', { cls: 'fieldnote-actions' });

		try {
			this.stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
			this.videoEl.srcObject = this.stream;
			await this.videoEl.play();
			this.showCaptureActions();
		} catch {
			this.videoEl.style.display = 'none';
			const p = contentEl.createEl('p', {
				text: '无法访问摄像头（macOS Obsidian 可能缺少相机权限）。请使用“选图”命令，或用系统相机拍好后插入。',
			});
			p.style.color = 'var(--text-muted)';
			this.showChooseAction();
		}
	}

	private showCaptureActions(): void {
		if (!this.actionsEl) return;
		this.actionsEl.empty();
		this.addButton(this.actionsEl, 'Capture / 拍摄', async () => {
			if (!this.video) return;
			const canvas = document.createElement('canvas');
			canvas.width = this.video.videoWidth || 1280;
			canvas.height = this.video.videoHeight || 720;
			const ctx = canvas.getContext('2d');
			if (!ctx) return;
			ctx.drawImage(this.video, 0, 0, canvas.width, canvas.height);
			this.dataUrl = canvas.toDataURL('image/jpeg', 0.9);
			this.stopStream();
			if (this.videoEl) this.videoEl.style.display = 'none';
			if (this.previewEl) {
				this.previewEl.src = this.dataUrl;
				this.previewEl.style.display = 'block';
			}
			this.showReviewActions();
		});
	}

	private showReviewActions(): void {
		if (!this.actionsEl) return;
		this.actionsEl.empty();
		this.addButton(this.actionsEl, 'Retake / 重拍', () => {
			this.dataUrl = null;
			if (this.previewEl) this.previewEl.style.display = 'none';
			if (this.videoEl) this.videoEl.style.display = 'block';
			void this.startCamera();
		});
		this.addButton(this.actionsEl, 'Insert / 插入', async () => {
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
			new Notice('无法重新访问摄像头');
		}
	}

	private showChooseAction(): void {
		if (!this.actionsEl) return;
		this.addButton(this.actionsEl, '选图 / Choose a photo', () => {
			const input = document.createElement('input');
			input.type = 'file';
			input.accept = 'image/*';
			input.onchange = async () => {
				const picked = input.files?.[0];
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
