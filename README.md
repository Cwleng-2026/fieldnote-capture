# FieldNote · 现场拍记

> 在 Obsidian 笔记里拍照、选图，并把带定位链接的记录插入光标处。
> Capture photos or pick images, then insert location-tagged notes right at the cursor.

## 操作面板 / Quick Panel

打开一篇可编辑的笔记，运行「FieldNote：操作面板 / Quick Panel」。拍照后可直接添加多行文字备注，也可以用手机键盘听写。保存后回到面板，继续记录。

Open an editable note and run **FieldNote: 操作面板 / Quick Panel**. After taking a photo, type a multiline note or dictate with your phone keyboard. Save to return to the panel and keep capturing.

## 功能 / Features
- 📷 拍照记录：编辑器右键菜单或命令面板调用相机，图片保存到库内并嵌入光标处（含行中插入）
- 🖼️ 选图导入：从相册/文件多选图片或视频，每个文件自动带上它**拍摄时**记录的定位（图片读 EXIF、视频读 QuickTime ISO6709），不会误用当前位置
- 📍 独立定位链接：不拍照也能插入定位，写入折叠 callout：
  ```
  > [!location]- 📍 [Location](Apple 地图链接)
  > WGS-84（纬度,经度）
  ```
- 🗺️ 坐标纠偏：地图链接按所选坐标系生成；中国境内用 GCJ-02 保证落点准确，正文括号保留 WGS-84 真值。可选：境内 GCJ-02 / 全球 WGS-84 / 按坐标自动
- ✍️ 光标优化：媒体与定位行后空一行并自动聚焦编辑器，光标直接停在空行行首，可立即输入备注（无需手动点屏幕）；定位请求期间若笔记被改动则放弃写入
- 🔒 隐私优先：定位仅在本机通过浏览器 API 获取，无遥测、无网络上传；地图链接仅在点击时打开

## 安装 / Installation
**社区插件（审核通过后）**：Settings → Community plugins → Browse → 搜索 `FieldNote` → Install & Enable

**BRAT（测试版）**：在 BRAT 中添加仓库地址 `Cwleng-2026/fieldnote-capture`，启用后即可体验最新构建。

**手动安装**：下载 Release 中的 `main.js`、`manifest.json`、`styles.css`，放入
`<vault>/.obsidian/plugins/fieldnote-capture/`，重启 Obsidian 并启用。

## 来源与致谢 / Provenance & Credits
本插件的**功能设计**源自作者对 David Galevski 的 [Camera Capture for Obsidian](https://github.com/becutandavid/obsidian-camera-capture)（MIT 许可）的定制使用经验；本项目以 Obsidian 官方 sample-plugin 为脚手架，**源码由作者独立重写**（clean-room reimplementation），未复制上游代码。为尊重来源，仍保留上游版权与许可声明（见 `LICENSE`、`NOTICE.md`）。本插件不是上游项目的官方版本。

The feature design draws on the author's customization experience with Camera Capture for Obsidian by David Galevski (MIT License). The source code of this project was independently rewritten from scratch on top of Obsidian's official sample-plugin; no upstream code was copied. Upstream copyright and permission notices are preserved in LICENSE and NOTICE.md.

## 开发 / Development
```bash
npm install       # 安装依赖
npm run dev       # 监听模式构建
npm run build     # 生产构建（产出 main.js）
npx tsc -noEmit -skipLibCheck   # 类型检查
```

## 许可 / License
MIT — 见 `LICENSE`。
