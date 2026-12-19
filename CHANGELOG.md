# Changelog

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
