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
	/** 拍照时是否直接插入定位链接（独立于 addLocation 的手动命令） */
	insertLinkAfterPhoto: boolean;
}

export const DEFAULT_SETTINGS: FieldNoteSettings = {
	folder: '',
	addLocation: true,
	mapRegion: 'auto',
	insertLinkAfterPhoto: true,
};

/** 单一定位结果 */
export interface LocationResult {
	lat: number;
	lon: number;
	error?: string;
}
