import { t } from './i18n';
import { App, PluginSettingTab, Setting, type SettingDefinitionRender } from 'obsidian';
import type FieldNotePlugin from './main';

export class FieldNoteSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: FieldNotePlugin) {
		super(app, plugin);
	}

	// Both the 1.13+ search index and the legacy UI use the same controls.
	getSettingDefinitions(): (SettingDefinitionRender & {render: (row: Setting) => void})[] {
		const settings = this.plugin.settings;
		return [
			{
				name: t('folder'), desc: t('folderDesc'),
				render: (row: Setting) => {
					row.addText(text => text.setPlaceholder(t('example'))
						.setValue(settings.folder).onChange(async value => {
							settings.folder = value;
							await this.plugin.saveSettings();
						}));
				},
			},
			{
				name: t('tagging'), desc: t('tagDesc'),
				render: (row: Setting) => {
					row.addToggle(toggle => toggle.setValue(settings.addLocation)
						.onChange(async value => {
							settings.addLocation = value;
							await this.plugin.saveSettings();
						}));
				},
			},
			{
				name: t('map'), desc: t('mapDesc'),
				render: (row: Setting) => {
					row.addDropdown(menu => menu.addOption('cn', t('cn'))
						.addOption('wgs84', t('world')).addOption('auto', t('auto'))
						.setValue(settings.mapRegion).onChange(async value => {
							if (value !== 'cn' && value !== 'wgs84' && value !== 'auto') return;
							settings.mapRegion = value;
							await this.plugin.saveSettings();
						}));
				},
			},
		];
	}

	display(): void {
		this.containerEl.empty();
		for (const item of this.getSettingDefinitions()) {
			const row = new Setting(this.containerEl).setName(item.name);
			if (item.desc) row.setDesc(item.desc);
			item.render(row);
		}
	}
}
