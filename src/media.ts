import { t } from './i18n';
import { App, normalizePath, TFile, Vault } from 'obsidian';
import { readCaptureGps } from './media-gps';
import type { CaptureGps } from './types';

/** 相机/相册采集到的媒体数据 */
export interface CapturedMedia {
	data: ArrayBuffer;
	extension: string;
	/** 原始文件名（选图时保留，拍照时为 null） */
	originalName?: string;
	/** 媒体自身记录的拍摄定位（EXIF / QuickTime），仅相册选图/视频时有 */
	captureGps?: CaptureGps;
}

const IMAGE_EXTS: Record<string, string> = {
	'image/jpeg': 'jpg',
	'image/jpg': 'jpg',
	'image/png': 'png',
	'image/heic': 'heic',
	'image/heif': 'heif',
	'image/webp': 'webp',
	'image/gif': 'gif',
	'video/mp4': 'mp4',
	'video/quicktime': 'mov',
};

function extForMime(mime: string): string {
	return IMAGE_EXTS[mime.toLowerCase()] ?? mime.split('/')[1] ?? 'bin';
}

/** 生成带时分秒的文件名，秒级重名时追加序号，绝不覆盖已有文件。 */
function uniqueFileName(app: App, folder: string, base: string, ext: string): string {
	const d = new Date();
	const pad = (n: number) => String(n).padStart(2, '0');
	const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
	const stem = `${base} ${stamp}`;

	let candidate = `${stem}.${ext}`;
	let i = 1;
	while (app.vault.getAbstractFileByPath(normalizePath(`${folder}/${candidate}`)) instanceof TFile) {
		candidate = `${stem} ${i}.${ext}`;
		i++;
	}
	return candidate;
}

/** 确保文件夹存在（Obsidian 不自动创建中间目录）。 */
async function ensureFolder(app: App, folder: string): Promise<void> {
	if (!folder) return;
	const normalized = normalizePath(folder);
	const parts = normalized.split('/');
	let current = '';
	for (const part of parts) {
		current = current ? `${current}/${part}` : part;
		if (!app.vault.getAbstractFileByPath(current)) {
			await app.vault.createFolder(current);
		}
	}
}

/**
 * 读取 Obsidian 内部配置项（getConfig 未在公开类型中声明）。
 * 用 unknown 中转并逐项收窄，避免 any 的 unsafe 告警。
 */
function readAppConfig(app: App, key: string): unknown {
	const vaultWithConfig = app.vault as Vault & {
		getConfig?: (name: string) => unknown;
	};
	return vaultWithConfig.getConfig?.(key);
}

/** 解析目标文件夹：设置值优先，留空则用 Obsidian 默认附件位置。 */
function resolveFolder(app: App, settingFolder: string): string {
	if (settingFolder.trim()) return normalizePath(settingFolder.trim());
	// Obsidian 默认附件位置配置（'/' 表示库根）
	const configured = readAppConfig(app, 'attachmentFolderPath');
	if (typeof configured === 'string' && configured && configured !== '/') {
		return normalizePath(configured);
	}
	return '';
}

/**
 * 把采集到的媒体写入库，返回保存的文件与嵌入语法链接。
 * 链接格式遵循 Obsidian 的 Markdown/wikilink 偏好。
 */
export async function saveMedia(
	app: App,
	media: CapturedMedia,
	settingFolder: string,
): Promise<{ file: TFile; embed: string }> {
	const folder = resolveFolder(app, settingFolder);
	await ensureFolder(app, folder);

	const ext = media.originalName
		? (media.originalName.split('.').pop()?.toLowerCase() ?? media.extension)
		: media.extension || extForMime('image/jpeg');
	const name = media.originalName
		? uniqueFileName(app, folder, media.originalName.replace(/\.[^.]+$/, ''), ext)
		: uniqueFileName(app, folder, 'Photo', ext);
	const path = normalizePath(folder ? `${folder}/${name}` : name);

	const file = await app.vault.createBinary(path, media.data);
	const useMarkdownLinks = readAppConfig(app, 'useMarkdownLinks') === true;
	const link = useMarkdownLinks
		? `![](${encodeURI(file.path)})`
		: `![[${file.path}]]`;

	return { file, embed: link };
}

/**
 * 从 <input type="file"> 的 File 读取为 CapturedMedia。
 * readGps=true 时读取媒体自带拍摄定位（图片 EXIF / 视频 QuickTime ISO6709），
 * 用于相册选图；拍照命令传 false，跳过 EXIF 解析（iOS 相机图 EXIF 常被剥离，
 * 读它无用且拖慢写入），拍照定位改用设备当前 GPS。
 */
export async function fileToMedia(file: File, readGps = true): Promise<CapturedMedia> {
	const data = await file.arrayBuffer();
	const extension = extForMime(file.type);
	const captureGps = readGps ? await readCaptureGps(data, extension) : undefined;
	return {
		data,
		extension,
		originalName: file.name,
		captureGps,
	};
}

/** 把 canvas 拍到的 dataURL（JPEG）转成 ArrayBuffer。 */
export function dataUrlToMedia(dataUrl: string, quality: number): Promise<CapturedMedia> {
	return new Promise((resolve, reject) => {
		const image = new Image();
		image.onload = () => {
			const canvas = createEl('canvas');
			canvas.width = image.width;
			canvas.height = image.height;
			const ctx = canvas.getContext('2d');
			if (!ctx) {
				reject(new Error(t('context')));
				return;
			}
			ctx.drawImage(image, 0, 0);
			canvas.toBlob(
				(blob) => {
					if (!blob) {
						reject(new Error(t('encode')));
						return;
					}
					void blob.arrayBuffer().then((data) => resolve({ data, extension: 'jpg' }));
				},
				'image/jpeg',
				quality,
			);
		};
		image.onerror = () => reject(new Error(t('decode')));
		image.src = dataUrl;
	});
}
