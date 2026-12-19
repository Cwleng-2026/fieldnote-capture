import type { CaptureGps } from './types';

/**
 * 读取媒体"拍摄时"记录的 GPS（WGS-84），与设备当前定位无关。
 *
 * - 图片（JPEG/HEIC/PNG…）：用 exifr 的 lite bundle 读 EXIF GPS（lite 支持 HEIC，mini 不支持）。
 * - 视频（MOV/MP4）：iOS 在 QuickTime 元数据里写入 `com.apple.quicktime.location.ISO6709`，
 *   值为 `+31.1917+121.4016+010.911/`（纬度+经度+海拔/），直接从字节流正则提取。
 *
 * 全程本地解析，无网络请求；读不到返回 undefined，绝不回退到设备当前定位。
 */

// 只引入 lite bundle（约 45KB，含 HEIC 支持），避免 full bundle 拖慢打包与写入
import { gps as exifrGps } from 'exifr/dist/lite.esm.mjs';

/** ISO6709 坐标串：+/+ 可有可无，纬度 1-2 位整数、经度 1-3 位整数，均带小数，以 / 结尾。 */
const ISO6709_RE = /([+-])(\d{1,2})\.(\d+)([+-])(\d{1,3})\.(\d+)(?:[+-]\d+(?:\.\d+)?)?\//;

/** 图片：读 EXIF GPS。 */
async function imageGps(data: ArrayBuffer): Promise<CaptureGps | undefined> {
	try {
		const result = await exifrGps(data);
		if (
			result &&
			typeof result.latitude === 'number' &&
			typeof result.longitude === 'number' &&
			Number.isFinite(result.latitude) &&
			Number.isFinite(result.longitude)
		) {
			return { lat: result.latitude, lon: result.longitude };
		}
	} catch {
		// 无 EXIF / 不支持格式：静默跳过
	}
	return undefined;
}

/** 视频：从 QuickTime ISO6709 元数据读 GPS。 */
function videoGps(data: ArrayBuffer): CaptureGps | undefined {
	try {
		// 用 latin1 逐字节映射，避免 TextDecoder 对二进制的替换字符干扰
		const bytes = new Uint8Array(data);
		let text = '';
		const CHUNK = 0x8000;
		for (let i = 0; i < bytes.length; i += CHUNK) {
			text += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
		}
		const m = ISO6709_RE.exec(text);
		if (!m) return undefined;
		const latSign = m[1] === '-' ? -1 : 1;
		const lonSign = m[4] === '-' ? -1 : 1;
		return {
			lat: latSign * Number(`${m[2]}.${m[3]}`),
			lon: lonSign * Number(`${m[5]}.${m[6]}`),
		};
	} catch {
		return undefined;
	}
}

/** 按扩展名分派：图片读 EXIF，视频读 QuickTime ISO6709。 */
export async function readCaptureGps(
	data: ArrayBuffer,
	extension: string,
): Promise<CaptureGps | undefined> {
	const ext = extension.toLowerCase();
	if (ext === 'mov' || ext === 'mp4' || ext === 'm4v') {
		return videoGps(data);
	}
	return imageGps(data);
}
