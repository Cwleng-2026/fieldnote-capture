import { App, PluginSettingTab, Setting } from 'obsidian';
import type FieldNotePlugin from './main';

export class FieldNoteSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: FieldNotePlugin) {
		super(app, plugin);
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName('Photo folder / 照片文件夹')
			.setDesc('Folder for saved photos and videos. Leave empty to use the vault default attachment location. / 留空则使用 Obsidian 默认附件位置。')
			.addText((text) =>
				text
					.setPlaceholder('e.g. 现场照片')
					.setValue(this.plugin.settings.folder)
					.onChange(async (value) => {
						this.plugin.settings.folder = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName('Add location / 拍照后添加定位')
			.setDesc('Request the device location when taking a photo and insert a location line below the image. / 拍照时请求定位并在图片下方插入定位行。')
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.addLocation)
					.onChange(async (value) => {
						this.plugin.settings.addLocation = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName('Map coordinate system / 地图坐标系')
			.setDesc('Coordinates used in the Apple Maps link. Mainland China uses GCJ-02 for accurate placement. / 影响地图链接落点；中国境内需 GCJ-02 才准确。')
			.addDropdown((dropdown) =>
				dropdown
					.addOption('cn', 'Mainland China (GCJ-02)')
					.addOption('wgs84', 'Worldwide (WGS-84)')
					.addOption('auto', 'Auto by coordinates / 按坐标自动')
					.setValue(this.plugin.settings.mapRegion)
					.onChange(async (value) => {
						this.plugin.settings.mapRegion = value as typeof this.plugin.settings.mapRegion;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName('Insert link after photo / 拍照后插入定位链接命令')
			.setDesc('Register a separate command to insert a location link without taking a photo. / 注册独立的“插入定位链接”命令，不拍照也能插入。')
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.insertLinkAfterPhoto)
					.onChange(async (value) => {
						this.plugin.settings.insertLinkAfterPhoto = value;
						await this.plugin.saveSettings();
					}),
			);
	}
}
