# Favorite Assistant - Firefox 扩展

[![Firefox Add-ons](https://img.shields.io/badge/Firefox-Add--ons-orange?logo=firefox-browser)](https://addons.mozilla.org/zh-CN/firefox/addon/favorite-assistant/)
[![Version](https://img.shields.io/badge/version-1.0.1-blue.svg)](https://github.com/eallion/favorite)

Favorite 个人导航网站的 Firefox 浏览器扩展，支持快速保存书签到导航站。

## 功能

- **保存当前页面** — 一键保存当前浏览的页面到指定分类
- **自定义链接** — 手动输入标题、URL、说明
- **净化链接** — 去除 URL 中的追踪参数，保留干净链接
- **分类管理** — 支持顶级分类和二级目录
- **智能图标** — 支持 Favicon Extractor、Google API、自定义 API、自定义 URL 四种方式
- **配置持久化** — 记住域名、密码、上次使用的分类
- **分类缓存** — 5 分钟内不重复请求分类数据

## 安装

### 临时安装（调试）

1. 下载 `firefox-extension-favorite-v1.0.1.zip` 并解压
2. 打开 Firefox → `about:debugging#/runtime/this-firefox`
3. 点击「临时载入附加组件」
4. 选择解压目录中的 `manifest.json`

### Firefox 附加商店

> 即将上架

## 配置

首次使用需要配置：

| 配置项 | 说明 | 示例 |
|--------|------|------|
| 导航域名 | Favorite 部署地址（不含协议） | `s.eallion.com` |
| 部署平台 | EdgeOne / Cloudflare | `EdgeOne` |
| 访问密码 | 环境变量 `PASSWORD` | `your-password` |

配置完成后点击「测试连接」验证，成功后自动跳转到保存页面。

## 使用

1. 浏览到要保存的网页
2. 点击扩展图标
3. （可选）点击「净化链接」去除追踪参数
4. 选择目标分类
5. 点击「保存」

## 与 Chrome 版的差异

| | Chrome | Firefox |
|--|--------|---------|
| Manifest 版本 | V3 | V2 |
| 后台脚本 | Service Worker | Background Scripts |
| 浏览器动作 | `action` | `browser_action` |
| 最低版本 | - | Firefox 142 |
| 功能 | 完全相同 | 完全相同 |

## 权限

- `activeTab` — 获取当前标签页标题和 URL
- `storage` — 本地存储配置信息

## 隐私

- 不收集任何个人信息
- 所有配置存储在本地 `browser.storage.sync`
- 仅与用户配置的导航站通信
