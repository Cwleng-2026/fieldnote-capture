import { t } from './i18n';
import type { LocationResult } from './types';

/**
 * 获取设备当前位置(WGS-84 原始坐标)。
 *
 * Obsidian 移动端自 v1.11 起支持标准 navigator.geolocation(Map View 插件同款用法)。
 * 关键参数与 Map View 一致：enableHighAccuracy: true / maximumAge: 5000 / timeout: 10000。
 * 之前用 false + 8s 在 iOS 上会失败。
 *
 * 另加一层 JS 硬超时兜底：某些 WebView 会静默吞掉回调，既不成功也不报错，
 * 保证 Promise 必定返回并带出具体错误码，方便诊断。
 */
const HARD_TIMEOUT_MS = 13000;

export function getCurrentLocation(): Promise<LocationResult> {
	return new Promise((resolve) => {
		if (typeof navigator === 'undefined' || !navigator.geolocation) {
			resolve({ lat: 0, lon: 0, error: t('geoMissing') });
			return;
		}

		let settled = false;
		const finish = (result: LocationResult): void => {
			if (settled) return;
			settled = true;
			window.clearTimeout(hardTimer);
			resolve(result);
		};

		// JS 层硬超时兜底：略大于原生 timeout，确保能拿到原生错误信息
		const hardTimer = window.setTimeout(() => {
			finish({
				lat: 0,
				lon: 0,
				error: t('timeout'),
			});
		}, HARD_TIMEOUT_MS);

		try {
			navigator.geolocation.getCurrentPosition(
				(pos) => {
					finish({
						lat: pos.coords.latitude,
						lon: pos.coords.longitude,
					});
				},
				(err) => {
					const label: Record<number, string> = {
						1: t('denied'),
						2: t('unavailable'),
						3: t('expired'),
					};
					finish({
						lat: 0,
						lon: 0,
						error: `code=${err.code}(${label[err.code] ?? t('unknown')})${err.message ? ' · ' + err.message : ''}`,
					});
				},
				{
					enableHighAccuracy: true,
					maximumAge: 5000,
					timeout: 10000,
				},
			);
		} catch (e) {
			finish({ lat: 0, lon: 0, error: t('geoError', (e as Error).message) });
		}
	});
}
