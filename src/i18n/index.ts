import { getLanguage, moment } from 'obsidian';
import en from './en';
import zh from './zh-CN';

type Messages = typeof en;
const chinese: Messages = zh;

function messages(): Messages {
    // getLanguage was added in Obsidian 1.8.7.
    const locale = (typeof getLanguage === 'function' && getLanguage())
        || (typeof activeDocument !== 'undefined' && activeDocument.documentElement.lang)
        || moment?.locale?.() || 'en';
    return /^zh([-_]|$)/i.test(locale) ? chinese : en;
}

export function t(key: keyof Messages, ...args: (string | number)[]): string {
    return messages()[key].replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)]));
}
