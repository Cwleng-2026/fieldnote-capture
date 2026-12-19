import type { LocationResult } from './types';

/**
 * 获取设备当前位置（WGS-84 原始坐标）。
 * 浏览器 navigator.geolocation 返回的即 WGS-84；坐标系转换在 coordinates.ts 处理。
 *
 * 与基线行为对齐：短缓存 5 秒、15 秒超时、高精度关闭（移动端更省时）。
 */
export function getCurrentLocation(): Promise<LocationResult> {
	return new Promise((resolve) => {
		if (typeof navigator === 'undefined' || !navigator.geolocation) {
			resolve({ lat: 0, lon: 0, error: '当前环境不支持定位' });
			return;
		}

		navigator.geolocation.getCurrentPosition(
			(pos) => {
				resolve({
					lat: pos.coords.latitude,
					lon: pos.coords.longitude,
				});
			},
			(err) => {
				let message = '暂时无法获取位置';
				if (err.code === 1) message = '未获得定位权限';
				else if (err.code === 2) message = '位置信息不可用';
				else if (err.code === 3) message = '系统定位超时';
				resolve({ lat: 0, lon: 0, error: message });
			},
			{
				enableHighAccuracy: false,
				maximumAge: 5000,
				timeout: 15000,
			},
		);
	});
}
