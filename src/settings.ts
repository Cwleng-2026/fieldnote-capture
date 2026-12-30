import { t } from './i18n';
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
			.setName(t('folder'))
			.setDesc(t('folderDesc'))
			.addText((text) =>
				text
					.setPlaceholder(t('example'))
					.setValue(this.plugin.settings.folder)
					.onChange(async (value) => {
						this.plugin.settings.folder = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName(t('tagging'))
			.setDesc(t('tagDesc'))
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.addLocation)
					.onChange(async (value) => {
						this.plugin.settings.addLocation = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName(t('map'))
			.setDesc(t('mapDesc'))
			.addDropdown((dropdown) =>
				dropdown
					.addOption('cn', t('cn'))
					.addOption('wgs84', t('world'))
					.addOption('auto', t('auto'))
					.setValue(this.plugin.settings.mapRegion)
					.onChange(async (value) => {
						this.plugin.settings.mapRegion = value as typeof this.plugin.settings.mapRegion;
						await this.plugin.saveSettings();
					}),
			);
	}
}
