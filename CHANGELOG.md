# Changelog

## 1.1.3 — Community review fixes

- Move Quick Panel layout and switch states into scoped CSS.
- Handle asynchronous errors and expose searchable settings with a legacy fallback.
- Use Node built-ins and require lint, build and regression checks before release.

## 1.1.2 — 中英文界面 / Localized interface

- 跟随 Obsidian 语言显示中文或英文，保留原命令 ID 和笔记格式。
- Quick Panel now uses TypeScript imports and follows the Obsidian language.


## 1.1.1 — 现场操作面板

打开一篇可编辑的笔记，运行「FieldNote：操作面板 / Quick Panel」。拍照后可直接添加多行文字备注，也可以用手机键盘听写。保存后回到面板，继续记录。

- 拍照、文字备注、插入定位和批量导入照片或视频集中在同一面板。原有命令继续可用。
- 「附加定位」与插件设置同步。关闭后仍可单独插入当前位置。导入媒体时只使用文件自带的拍摄位置。
- 修复测试版中反复切换附加定位可能导致面板卡住的问题。

## English

Open an editable note and run **FieldNote: 操作面板 / Quick Panel**. After taking a photo, type a multiline note or dictate with your phone keyboard. Save to return to the panel and keep capturing.

- Take photos, add notes, insert a location, or import multiple photos and videos from one panel. Existing commands remain available.
- The location switch syncs with plugin settings. You can still insert your current location separately when the switch is off. Imports use only location data embedded in the media.
- Fixed a freeze when toggling location in the preview build.

## 1.0.8 — 命令补图标
- 为 4 个命令注册图标：拍照 `camera`、插入定位链接 `map-pin`、插入照片/视频 `image-plus`、诊断环境 `stethoscope`
- 修复手机工具栏命令按钮显示为 `?` 的问题

## 1.0.7 — 空行数减一
- 媒体块（照片/视频 + 定位 callout）与定位链接后由空两行改为空一行，光标仍落在空行行首
- 批量插入时每张之间自动空一行再放下一条

## 1.0.6 — 插入后自动聚焦编辑器
- 修复移动端插入照片/视频及定位链接后光标不在目标位置、需手动点屏幕的问题
- 根因：选照片时点过 file input 导致编辑器失焦，setCursor 只移动逻辑光标、编辑器不激活则光标不可见且键盘不弹
- 插入后显式调用 editor.focus()，并在选完照片回调的 await 之前提前恢复焦点，让光标直接落到空行行首等待输入
- 独立「插入定位链接」命令同样在插入后恢复焦点

## 1.0.5 — callout 后空两行放置光标
- 每张照片/视频及其定位 callout 之后固定空两行，光标落在空行行首：拍照后可立即输入记录文字而不被吸进引用块
- 批量插入多张时，每张之间自动空两行再插入下一张
- 独立「插入定位链接」命令同样在 callout 后空两行放置光标

## 1.0.4 — 恢复拍照定位的已验证方案
- 拍照命令恢复"设备当前 GPS"：定位请求在用户点命令的同步手势栈内立即发起（iOS geolocation 需要手势上下文），与文件读取并行，不再等照片读完才定位
- 拍照跳过 EXIF 解析（iOS 相机导出常剥离 EXIF，读了既慢又拿不到坐标），恢复写入速度
- 相册选图/视频的"拍摄时定位"逻辑保持不变（图片 EXIF / 视频 ISO6709）

## 1.0.3 — 相册定位改用拍摄时的位置
- **重要纠正**：从相册插入照片/视频，定位来自文件自身记录的拍摄位置（图片 EXIF / 视频 QuickTime ISO6709），不再是设备当前定位
- 批量选图时每个文件各带各的拍摄定位，读不到则提示，绝不回退设备当前 GPS
- 图片用 exifr lite 读 EXIF（支持 HEIC，体积比 full 版减半）；视频用内置 ISO6709 解析器（iOS 实测 31.1917,121.4016 与系统元数据一致）
- 移动端拍照优先用照片 EXIF，无 EXIF 才回退设备定位
- 删除无效的「拍照后插入定位链接命令」设置开关
- 右键菜单补上「插入照片/视频」

## 1.0.2 — 相册媒体带定位
- 从相册/文件选图或视频时，每个文件后都追加一条当前设备定位链接
- 同批选中的多个文件共用一次定位，避免逐个请求 GPS 拖慢写入
- 定位在写入前取好，失败只提示、不影响媒体保存

## 1.0.1 — 社区审查修复版
- 修复 Obsidian 社区自动审查报出的全部 error：
  - manifest description 末尾补标点
  - 移除会丢失精度的浮点字面量
  - 移动端判断改用官方 `Platform.isMobile`
  - 读取内部配置改为类型安全的封装，消除 unsafe access
  - 元素显隐改用官方 `hide()/show()` 与 CSS 类，不再直接写 `style.display/color`
  - 消除 floating promise；元素创建改用官方 `createEl()`
- 坐标转换算法校验向量保持不变（39.907374,116.391349 → 39.908775,116.397590）

## 1.0.0 — 首个发布版本
- 以 Obsidian 官方 sample-plugin 为脚手架，源码独立重写（clean-room reimplementation）
- 命令：拍照 / 插入定位链接 / 插入照片或视频；均带中英双语名称
- 编辑器右键菜单集成拍照与插入定位链接
- 内置 WGS-84 → GCJ-02 坐标转换（eviltransform 算法），三种坐标系模式可选
- 定位行写入折叠 `[!location]` callout，附 WGS-84 归档坐标
- 媒体保存到可配置文件夹（留空用 Obsidian 默认附件位置），文件名秒级去重不覆盖
- 光标自动置于插入内容之后；定位请求期间笔记被改动则放弃写入
- 设置面板：照片文件夹、拍照后添加定位、地图坐标系、独立定位命令开关
- 干净室重写保留上游 MIT 署名与来源声明
