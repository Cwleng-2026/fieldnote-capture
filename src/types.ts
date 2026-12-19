/** 地图坐标系模式 */
export type MapRegion = 'cn' | 'wgs84' | 'auto';

/** 插件设置 */
export interface FieldNoteSettings {
	/** 照片/视频保存文件夹（相对库根，留空用 Obsidian 默认附件位置） */
	folder: string;
	/** 拍照后是否请求定位并插入定位行 */
	addLocation: boolean;
	/** 地图链接使用的坐标系 */
	mapRegion: MapRegion;
}

export const DEFAULT_SETTINGS: FieldNoteSettings = {
	folder: '',
	addLocation: true,
	mapRegion: 'auto',
};

/** 单一定位结果 */
export interface LocationResult {
	lat: number;
	lon: number;
	error?: string;
}

/** 媒体自带的拍摄定位（EXIF / QuickTime ISO6709，WGS-84） */
export interface CaptureGps {
	lat: number;
	lon: number;
}
