import type { MapRegion } from './types';

/**
 * WGS-84 → GCJ-02 坐标转换（eviltransform 标准算法，独立实现）。
 * 中国大陆 Apple/Google 地图底图使用 GCJ-02；maps.apple.com 的 ll 参数
 * 不会自动转换，直接传 WGS-84 会偏移数百米。
 *
 * 校验向量：39.907374,116.391349 → 39.908775,116.397590
 */

const PI = Math.PI;
const A = 6378245.0; // 克拉索夫斯基椭球长半轴
const EE = 0.006693421622965943; // 扁率平方（JS 双精度实际可表示值）

function outOfChina(lat: number, lon: number): boolean {
	return lon < 73.66 || lon > 135.05 || lat < 3.86 || lat > 53.55;
}

function transformLat(x: number, y: number): number {
	let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
	ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
	ret += ((20.0 * Math.sin(y * PI) + 40.0 * Math.sin((y / 3.0) * PI)) * 2.0) / 3.0;
	ret += ((160.0 * Math.sin((y / 12.0) * PI) + 320 * Math.sin((y * PI) / 30.0)) * 2.0) / 3.0;
	return ret;
}

function transformLon(x: number, y: number): number {
	let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
	ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
	ret += ((20.0 * Math.sin(x * PI) + 40.0 * Math.sin((x / 3.0) * PI)) * 2.0) / 3.0;
	ret += ((150.0 * Math.sin((x / 12.0) * PI) + 300.0 * Math.sin((x / 30.0) * PI)) * 2.0) / 3.0;
	return ret;
}

/** 将一对 WGS-84 坐标转换为 GCJ-02；境外坐标原样返回。 */
export function wgs84ToGcj02(lat: number, lon: number): [number, number] {
	if (outOfChina(lat, lon)) return [lat, lon];

	let dLat = transformLat(lon - 105.0, lat - 35.0);
	let dLon = transformLon(lon - 105.0, lat - 35.0);
	const radLat = (lat / 180.0) * PI;
	let magic = Math.sin(radLat);
	magic = 1 - EE * magic * magic;
	const sqrtMagic = Math.sqrt(magic);
	dLat = (dLat * 180.0) / (((A * (1 - EE)) / (magic * sqrtMagic)) * PI);
	dLon = (dLon * 180.0) / ((A / sqrtMagic) * Math.cos(radLat) * PI);

	return [lat + dLat, lon + dLon];
}

/** 依据设置决定地图链接是否使用 GCJ-02。 */
export function shouldUseGcj(lat: number, lon: number, region: MapRegion): boolean {
	switch (region) {
		case 'cn':
			return true;
		case 'wgs84':
			return false;
		case 'auto':
			return !outOfChina(lat, lon);
	}
}

/** 生成本插件写入笔记的定位行（折叠 callout + WGS-84 归档行）。 */
export function buildLocationLine(lat: number, lon: number, region: MapRegion): string {
	const [mapLat, mapLon] = shouldUseGcj(lat, lon, region)
		? wgs84ToGcj02(lat, lon)
		: [lat, lon];
	const link = `https://maps.apple.com/?ll=${mapLat.toFixed(6)},${mapLon.toFixed(6)}&q=${encodeURIComponent('记录位置')}&z=17`;
	return `> [!location]- 📍 [Location](${link})\n> WGS-84（${lat.toFixed(6)},${lon.toFixed(6)}）`;
}
