---
title: 推荐的好用开源Android APP中文列表
date: 2026-12-15 19:38:40
categories: [app, Android]
tags: [开源, Android, 开源Android, Android中文APP]
slug: Androidapp
---

# 推荐的好用开源Android APP中文列表

Awesome FOSS Android Apps list (Chinese) 

本列表收录的好用Android APP，大部分都是自由开源软件(Free and Open Source)，包含F-Droid与Github的开源项目。

**收录标准：** 开发者需提供APP完整源代码，并使用符合自由软件基金会认可的自由软件授权条款（如GPL、MPL、BSD、MIT、Apache等）。部分使用开源函数库，但APP本体闭源发布的不能算做开源。

F-Droid是由欧洲非营利组织运营的应用程序商店。跟Google Play以及其他应用程序商店不同，F-Droid只接受上架自由软件APP。而且APK必须由F-Droid服务器从源代码构建与签名，不接受上传事先编译好的APK。

自由软件即程序源代码可见，用户有运行、查阅、修改、分发程序的自由。用户能确认APP背后的运行原理。F-Droid几乎没有Google Play的热门APP，遑论大多数「不自由」的手机游戏。但是，用户将会发现，许多好用的APP，能够在不牺牲自由、隐私、安全的前提下使用。例如浏览器、文件管理器、视频播放器这类常用APP，大多数都是免费无广告，更棒的是他们是自由开源的。 

如果不想依赖Google Play或中国的应用程序商店，并且想寻找「开源、无广告、免费」的APP，那么以下列表值得您参考。点击蓝色字可直接前往下载页面。

请善用右边的目录快速跳转。Github可以点击README右上角的三个点显示目录。

文中提及的APP以F-Droid的链接为主，若无则放源代码仓库链接。这些APP可以在[F-Droid](https://ivonblog.com/posts/what-is-f-droid/)这个开源应用程序商店取得，有些要额外加入软件源才能下载。

如果APP没上架F-Droid，又不想手动下载APK，您也可以通过[Obtainium](https://ivonblog.com/posts/use-obtainium-to-download-foss-apps/)来追踪各大网站发表的APK更新。真的不行再使用Google Play吧。

您可以到[Weblate](https://hosted.weblate.org/projects/f-droid/)参与翻译有在F-Droid上架APP的中文说明。


## 第三方应用程序商店

第三方应用程序商店包含F-Droid的第三方前端，UI相较于官方版F-Droid的比较流畅，有的还支持用户评分。

| 名称                                                         | 简介                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| [Neo Store](https://f-droid.org/zh_Hant/packages/com.machiav3lli.fdroid/) | 内置许多第三方软件源的F-Droid客户端。                        |
| [Droid-ify](https://f-droid.org/zh_Hant/packages/com.looker.droidify/) | 列表式的第三方F-Droid客户端，支持Shizuku安装。               |
| [G-Droid](https://f-droid.org/en/packages/org.gdroid.gdroid/) | 含有用户评分功能的第三方F-Droid客户端。                      |
| [Aurora Store](https://f-droid.org/zh_Hant/packages/com.aurora.store/) | 免登录即可下载Google Play的免费APP，不需要依赖GMS服务。也可以用个人Google账号登录Aurora Store，下载已经购买的APP。 |
| [Obtainium](https://github.com/ImranR98/Obtainium)           | 从各大软件的网站下载APP。例如用户填入Github仓库，Obtainium就会自动检查新版本。支持Github、Gitlab、F-Droid、IzzyOnDroid等网站。 |
| [Accrescent](https://github.com/accrescent/accrescent)       | GrapheneOS推出的应用程序商店，强调隐私保护。                 |


## 浏览器

Android手机的浏览器阵营，大致可以分为Chromium系(Blink)与Firefox系(Gecko)。

| 名称                                                         | 简介                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| [Mozilla Firefox](https://hg-edge.mozilla.org/mozilla-central) | Firefox官方手机版，使用Gecko排版引擎，支持安装扩展功能与同步电脑版账号数据。也可以充当密码管理器，自动填入其他APP的密码。因为Mozilla不愿意在F-Droid上架，也停止在Github发布APK了，所以F-Droid只有Firefox的fork。如果你想使用官方版Firefox，得通过Obtainium来追踪APK更新。 |
| [Fennec F-Droid](https://f-droid.org/en/packages/org.mozilla.fennec_fdroid/) | 基于Firefox (Fenix) 开发，强调隐私保护，去掉了Firefox的追踪器和专有函数库。支持登录Mozilla账号同步。 |
| [IronFox](https://gitlab.com/ironfox-oss/IronFox)            | 基于Firefox开发，Mull的后继者，默认启用了很多隐私保护设置，强大到许多网站会因此坏掉。支持登录Mozilla账号同步。 |
| [Iceraven](https://github.com/fork-maintainers/iceraven-browser) | Firefox的fork，保留旧版Firefox的功能，支持安装更多电脑版的Firefox扩展功能，而非Firefox原版限定的扩展功能，还可以访问about:config调整细部设置。 |
| [Tor Browser for Android](https://support.torproject.org/tor-browser/getting-started/installing/#android) | 支持Tor连接的浏览器，基于Firefox开发，仅有浏览器内部走Tor连接。需要启用Guardian Project软件源。 |
| [Vanadium](https://github.com/GrapheneOS/Vanadium)           | 基于Chromium开发的浏览器，GrapheneOS推出的浏览器，强化安全性与隐私保护。虽然有源代码但无通用APK，仅限GrapheneOS使用。 |
| [Cromite](https://github.com/uazo/cromite)                   | 基于Chromium开发，Bromite继承者，支持Adblocker清单、加载ViolentMonkey脚本、自定义User Agent、查看网页源代码、安装扩展功能。JavaScript JIT、WebGL、WebRTC默认是停用的，强化安全性与隐私保护，需要到设置里面手动打开。开发者另提供vanilla版本的Chromium。 |
| [Titanium Browser](https://github.com/jqssun/android-titanium-browser) | 基于Chromium开发的浏览器，融合了GrapheneOS的Vanadium浏览器强化隐私的patch，与电脑版Helium浏览器patch的修改版。支持在Android手机安装电脑版Chrome的扩展。 |
| [Brave Browser](https://github.com/brave/brave-browser)      | 基于Chromium开发的跨平台浏览器，有自家的同步账号机制、搜索引擎、加密货币、VPN功能。支持挡广告和追踪器。官方提供F-Droid软件源。 |
| [Duckduckgo Browser](https://github.com/duckduckgo/Android)  | 基于系统WebView开发的浏览器，默认使用Duckduckgo作为搜索引擎。阻挡网页追踪器保护隐私。支持背景播放Youtube。 |
| [Midori Browser](https://github.com/goastian/midori-android) | 独立开发的跨平台轻量浏览器，基于Gecko引擎。支持挡广告。      |
| [EinkBro](https://f-droid.org/zh_Hant/packages/info.plateaukao.einkbro/) | 专为电子纸阅读器设计的浏览器。                               |
| [TVBro](https://github.com/truefedex/tv-bro)                 | 专为Android TV设计的挡广告浏览器。                           |
| [Peel](https://github.com/mazzz1y/peel)                      | 将网站变成独立的APP放到桌面。基于Gecko开发。可以安装Firefox的扩展。能够隔离网站cookie，并设置每次关闭网站后清除cookie。 |
| [WebSpace](https://f-droid.org/zh_Hant/packages/org.codeberg.theoden8.webspace) | 将网站变成独立的APP放到桌面。基于Chromium开发。集成Brave的adblock-rust挡广告，DNS封锁网域，还有本机CDN保护隐私。能够隔离网站cookie。 |
| [Webview Kiosk](https://f-droid.org/zh_Hant/packages/uk.nktnet.webviewkiosk) | 适合展示单一网站的浏览器。使用Android内置的屏幕固定机制锁定APP，离开浏览器需要输入密码。可以设置要过滤的网址清单。 |


## 网络连接

(防火墙、VPN、DNS)

| 名称                                                         | 简介                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| [Adaway](https://f-droid.org/zh_Hant/packages/org.adaway/)   | 挡广告APP，需要Root权限，通过改/etc/hosts来全局挡广告。无Root也可以使用，改为通过本机DNS来拦截。 |
| [Blockada](https://f-droid.org/packages/org.blokada.fem.fdroid/) | 用DNS(本机VPN)挡广告的软件。                                 |
| [NetGuard](https://f-droid.org/zh_Hant/packages/eu.faircode.netguard/) | 限制APP连网权限。                                            |
| [OpenVPN](https://github.com/schwabe/ics-openvpn)            | OpenVPN协议官方Android版客户端。                             |
| [WireGuard](https://git.zx2c4.com/wireguard-android/about/)  | WireGuard协议官方Android版客户端。                           |
| [Clash.Meta for Android](https://github.com/MetaCubeX/ClashMetaForAndroid) | 翻墙APP。                                                    |
| [v2rayNG](https://github.com/2dust/v2rayNG)                  | 翻墙APP。                                                    |
| [迷雾通 Geph](https://github.com/geph-official/geph-android) | 爱沙尼亚Gephyra OÜ公司销售的VPN服务，使用自有的协议绕过网络审查，主要针对中国翻墙用户设计，提供低速免费方案。 |
| [Proton VPN](https://f-droid.org/zh_Hant/packages/ch.protonvpn.android/) | Proton公司销售的隐私VPN服务，支持KillSwitch和Port Forwarding，可用自研协议反审查。 |
| [Mullvad VPN](https://f-droid.org/zh_Hant/packages/net.mullvad.mullvadvpn/) | Mullvad公司销售的隐私VPN服务，不论订阅多久时间，一个周期都是公道价5美元，支持加密货币付款。注册账号不需要电子邮件，而是一串代码组成。 |
| [IVPN](https://github.com/ivpn/android-app)                  | 直布罗陀的公司经营的VPN，需付费。                            |
| [Orbot: Tor for Android](https://orbot.app/en/)              | 让手机使用全局Tor连接。                                      |
| [Tailscale](https://f-droid.org/zh_Hant/packages/com.tailscale.ipn/) | 内网穿透软件。可以自架中继服务器。                           |
| [ZeroTier-Fix](https://github.com/kaaass/ZerotierFix)        | 内网穿透软件。ZeroTier官方的APP是专有软件，此为逆向工程构建的版本，允许连接到自架的Moon中继服务器。 |
| [NetBird](https://github.com/netbirdio/android-client)       | 内网穿透软件。                                               |


## 通信软件

(拨号、通讯录、通信软件客户端)

| 名称                                                         | 简介                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| [Koler](https://f-droid.org/zh_Hant/packages/com.chooloo.www.koler/) | 拨号APP，可设置延迟回复。                                    |
| [Fossify Phone](https://f-droid.org/zh_Hant/packages/org.fossify.phone/) | 简易拨号APP。                                                |
| [Call Recorder](https://f-droid.org/packages/com.github.axet.callrecorder/) | 通话录音APP。                                                |
| [OpenContacts](https://f-droid.org/zh_Hant/packages/opencontacts.open.com.opencontacts/) | 开源联系人APP。数据库跟系统内置的分开，因此不会被其他APP读取到联系人信息。 |
| [Fossify Contacts](https://f-droid.org/zh_Hant/packages/org.fossify.contacts/) | 简易联系人管理APP。                                          |
| [Fossify Messages](https://f-droid.org/zh_Hant/packages/org.fossify.messages/) | 简易短信APP。                                                |
| [QUIK SMS](https://f-droid.org/zh_Hant/packages/dev.octoshrimpy.quik.fdroid/) | 短信APP，支持文本转语音，使用第三方提供的电话号码屏蔽名单。  |
| [Thunderbird](https://f-droid.org/zh_Hant/packages/net.thunderbird.android/) | 跨平台电子邮件客户端。                                       |
| [K-9 Mail](https://f-droid.org/zh_Hant/packages/com.fsck.k9/) | 支持多个账号的电子邮件APP。                                  |
| [Protonmail](https://github.com/ProtonMail/android-mail)     | 瑞士加密电子邮件Protonmail的官方客户端。                     |
| [Tutanota](https://f-droid.org/zh_Hant/packages/de.tutao.tutanota/) | 德国公司经营的加密电子邮件服务。                             |
| [Forkgram](https://f-droid.org/packages/org.forkgram.messenger/) | Telegram官方客户端修改版，做了一些便利小修改，例如默认启用「为所有人删除」，不会搜集用户数据。 |
| [Elements X](https://f-droid.org/packages/io.element.android.x/) | 访问群组聊天Elements.io的官方客户端，支持Matrix通信协议。    |
| [FluffyChat](https://f-droid.org/zh_Hant/packages/chat.fluffy.fluffychat/) | 非营利组织开发的，支持Matrix协议的点对点加密聊天APP。        |
| [SimpleX](https://f-droid.org/zh_Hant/packages/chat.simplex.app/) | 点对点加密通信软件，使用双棘轮加密反窃听，注册不需要电子邮件或电话号码。 |
| [Signal](https://github.com/signalapp/signal-android)        | 非营利组织经营的点对点加密通信软件，使用双棘轮加密反窃听。注册需要电话号码。 |


## 主题装饰

(壁纸、启动器)

| 名称                                                         | 简介                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| [Muzei](https://f-droid.org/packages/net.nurik.roman.muzei/) | 自动抓取艺术画当壁纸的APP，还有各种扩展插件可选取不同图片来源，例如NASA、国家地理、Pixiv、Danbooru。 |
| [Materials Live Wallpaper](https://f-droid.org/zh_Hant/packages/com.reminimalism.materialslivewallpaper/) | 渲染各种材质的对象当壁纸，会跟着手机角度变化。               |
| [Neo Launcher](https://github.com/NeoApplications/Neo-Launcher) | 支持自定义APP分类、自定义APP名称、自定义图标包、隐藏APP、手势、快捷抽屉、桌面搜索引擎等多样功能的桌面启动器。 |
| [Lawnchair](https://github.com/LawnchairLauncher/lawnchair)  | 类似Nova Launcher的桌面启动器，基于Android原生桌面打造，提供多种定制方案还有自定义图标包。 |
| [Fossify Launcher](https://f-droid.org/zh_Hant/packages/org.fossify.home/) | 简洁，近似原生Android的启动器。                              |
| [Kvaesitso](https://github.com/MM2-0/Kvaesitso)              | 以搜索为导向的启动器。                                       |
| [KISS Launcher](https://f-droid.org/packages/fr.neamar.kiss/) | 极简风格桌面。                                               |
| [FLauncher](https://gitlab.com/flauncher/flauncher)          | Android TV专用的第三方桌面。                                 |
| [GIF Live Wallpaper](https://f-droid.org/en/packages/net.redwarp.gifwallpaper/) | 用GIF图片当桌面背景。                                        |


## 文件管理器

| 名称                                                         | 简介                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| [质感文件 Material Files](https://f-droid.org/zh_Hant/packages/me.zhanghai.android.files/) | 质感设计风格的简易文件管理员，支持解压缩、文本编辑、查看图片、连接FTP与SMB服务器，有免Root访问Android/data目录的能力。采用Material Desgin设计的简单文件管理器。虽然不支持双重面板，不过可以长按上方路径打开第二窗口，方便在多个文件夹之间移动文件。 |
| [Fossify File Manager](https://f-droid.org/zh_Hant/packages/org.fossify.filemanager/) | 简易文件管理员，提供文件夹上锁功能。                         |
| [Ghost Commander](https://f-droid.org/zh_Hant/packages/com.ghostsq.commander/) | 有二个面板的文件管理器，方便对照文件。类似Total Commander。  |
| [Amaze File Manager](https://github.com/TeamAmaze/AmazeFileManager) | 有二个面板的文件管理器，支持解压缩、查看PDF、文本编辑。附加空间清理、寻找重复图片、连接云端硬盘的功能。 |
| [PlainApp](https://github.com/ismartcoding/plain-app)        | 界面极简的文件管理器，快速找出图片与视频，还能写Markdown笔记和阅读RSS动态。该APP特色是能跑一个网页服务器，再从电脑网页访问文件。 |


## 生产力

(文档编辑器、笔记软件)

| 名称                                                         | 简介                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| [Simplenote](https://github.com/automattic/simplenote-android) | 跨平台Markdown笔记软件，有网页版。可以把笔记公开成网页。     |
| [Standard Notes](https://f-droid.org/packages/com.standardnotes/) | 跨平台Markdown笔记软件，有网页版。服务器能够自架。可以把笔记公开到Listed的网址，还能寄送电子报。 |
| [Joplin](https://github.com/laurent22/joplin)                | 跨平台笔记软件，使用Markdown与手写笔保存笔记，提供多种云端同步方案，支持点对点加密笔记。 |
| [Saber Notes](https://github.com/saber-notes/saber)          | 跨平台笔记软件，以手写笔记为主，支持嵌入PDF。                |
| [AFFiNE](https://github.com/toeverything/AFFiNE)             | 跨平台的知识管理软件，提供笔记、手写白板、心智图、月历、看板功能，支持多人协作。 |
| [思源笔记 SiYuan](https://f-droid.org/zh_Hant/packages/org.b3log.siyuan/) | 跨平台个人知识管理系统，提供Markdown和区块式编辑，还有许多心智图模板，服务器能够自架。 |
| [Logseq](https://f-droid.org/zh_Hant/packages/com.logseq.app/) | 条列式笔记管理软件，可以绘制笔记关联图，支持Markdown。       |
| [Notesnook](https://github.com/streetwriters/notesnook)      | 跨平台零知识加密的笔记软件，支持双向笔记。                   |
| [TriliumDroid](https://github.com/FliegendeWurst/TriliumDroid) | Trilium客户端，需要连接到远程服务器。跨平台个人知识管理系统。 |
| [AnyType](https://github.com/anyproto/anytype-kotlin)        | 跨平台知识管理工具，可以创建笔记关联图。                     |
| [AppFlowy](https://github.com/AppFlowy-IO/AppFlowy)          | 跨平台知识管理工具，多人协作笔记软件，支持看板管理。         |
| [LibreOffice Viewer](https://f-droid.org/zh_Hant/packages/org.documentfoundation.libreoffice/) | 文档基金会官方推出的ODF查看器，可查看和编辑.odt、.ods、.odp文档。 |
| [Collabora Office](https://www.collaboraonline.com/collabora-office-android-ios/) | Collabora公司基于LibreOffice开发的手机文档编辑器，支持常见Office文件格式和PDF档，可查看和编辑.odt、.ods、.odp文档。 |
| [OpenDocument Reader](https://f-droid.org/zh_Hant/packages/at.tomtasche.reader/) | Stefl und Taschauer OG.公司维护的APP，可查看和编辑.odt、.ods、.odp文档。 |
| [Librera Reader](https://f-droid.org/packages/com.foobnix.pro.pdf.reader/) | 功能丰富的阅读器，可打开大多数格式的电子书，访问云端硬盘的书籍。 |
| [KOReader](https://f-droid.org/en/packages/org.koreader.launcher.fdroid/) | 适合电子纸使用的电子书阅读器。支持PDF、DjVu、EPUB、FB2、CBZ格式。 |
| [MJ PDF](https://github.com/mudlej/mj_pdf)                   | 简单又省资源的PDF阅读器。                                    |
| [Readest](https://github.com/readest/readest)                | 电子书阅读器，支持EPUB、1MOBI、KF8 (AZW3)、FB2, CBZ、TXT、PDF格式，能在书本上划记重点。可访问OPDS/Calibre服务器。支持跨平台同步阅读进度，包括KOReader。 |
| [OCR](https://f-droid.org/zh_Hant/packages/io.github.subhamtyagi.ocr/) | 从图片中识别文本，使用Google Tesseract引擎。                 |
| [Markor](https://f-droid.org/zh_Hant/packages/net.gsantner.markor/) | 编辑后可即时预览成果的Markdown编辑器。                       |
| [Fossify Notes](https://f-droid.org/zh_Hant/packages/org.fossify.notes/) | 简易笔记软件，支持撰写代办事项，并在桌面钉选小工具。         |
| [DigiPaws](https://f-droid.org/packages/nethical.digipaws/)  | 不依赖Google服务的数字健康APP，也可以当家长监护APP用。提供记录屏幕打开时间，灰色屏幕，专注模式，禁止打开特定APP，禁止看短影音，封锁搜索成人关键字，查看看了多少短影音。可以利用设备管理员权限防止卸载。 |
| [ActivityWatch](https://f-droid.org/zh_Hant/packages/net.activitywatch.android/) | 跨平台的屏幕时间监控软件。                                   |
| [Mattermost](https://github.com/mattermost/mattermost)       | 开源群组通信系统，类似Slack。                                |
| [Jami](https://f-droid.org/zh_Hant/packages/cx.ring/)        | 开源远程会议应用，点对点加密，使用不需要注册，服务器可自架。 |
| [Jitsi Meet](https://f-droid.org/zh_Hant/packages/org.jitsi.meet/) | 开源远程会议应用，使用不需要注册，服务器可自架。             |
| [Mumla](https://f-droid.org/zh_Hant/packages/se.lublin.mumla/) | Mumble游戏语音群聊软件。                                     |


## 多媒体

(相机、图库、视频播放器、影像处理)

| 名称                                                         | 简介                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| [VLC](https://f-droid.org/zh_Hant/packages/org.videolan.vlc/) | 视频兼音乐播放器，支持字幕，可在背景播放视频，或当成音乐播放器使用。 |
| [mpv-android](https://f-droid.org/en/packages/is.xyz.mpv/)   | MPV视频/音乐播放器Android版，支持使用电脑版的配置文件。      |
| [Metro](https://f-droid.org/en/packages/io.github.muntashirakon.Music/) | 基于RetroPlayer开发的音乐播放器，支持读取文件夹。            |
| [Fossify Music Player](https://f-droid.org/zh_Hant/packages/org.fossify.musicplayer/) | 简易音乐播放器，支持依照文件夹模式播放音乐。                 |
| [CaPods](https://f-droid.org/zh_Hant/packages/eu.darken.capod/) | 查看AirPods的电量。                                          |
| [LibrePods](https://ivonblog.com/posts/librepods-linux/)     | 将iOS的AirPods自定义功能移植到Android。可以查看AirPods电量，切换降噪模式，在Android与Linux之间使用「接续互通」功能。 |
| [光子相机](https://github.com/bjzhou/PhotonCamera)           | 相机APP，界面设计类似数字相机。提供多种LUT滤镜呈现不同相机的色调。除了调整白平衡K数外，尚有调色板能控制发色风格，以及拉色彩曲线。可以给照片加上拍立得外框。提供手动模式，可设置拍照录像的成像品质、GPS、HDR等细部设置。支持使用Camera2 API拍摄RAW照片。拍照后能使用AI分析构图。 |
| [Open Camera](https://f-droid.org/zh_Hant/packages/net.sourceforge.opencamera/) | 相机APP，提供手动模式，可设置拍照录像的成像品质、GPS、HDR等细部设置。支持使用Camera2 API拍摄RAW照片。 |
| [FreeDcam](https://f-droid.org/zh_Hant/packages/troop.com.freedcam/) | 相机APP，提供类似数字相机的横向手动调整参数界面，需要Camera2API才能调整ISO。可以拍摄DNG档、间隔拍摄。 |
| [Secure Camera](https://github.com/GrapheneOS/Camera)        | GrapheneOS内置的相机APP，可以设置拍摄后不要保存EXIF数据。部分支持Camera X的机型可以使用超级夜拍模式。提供扫描QR Code的功能 |
| [Fossify Camera](https://f-droid.org/zh_Hant/packages/org.fossify.camera/) | 简易相机APP，能够选择要不要保存EXIF。                        |
| [FadCam](https://f-droid.org/zh_Hant/packages/com.fadcam/)   | 屏幕录像，可以即时在屏幕上画记。还有背景录像，行车记录器，IP监视器等功能。 |
| [RemoteVideoCam](https://f-droid.org/packages/org.avmedia.remotevideocam/) | 让二支手机连接，让彼此看到对方的镜头画面。                   |
| [Fossify Gallery](https://f-droid.org/zh_Hant/packages/org.fossify.gallery/) | 图库APP，可简单编辑相片、批量删除EXIF、文件夹模式查看照片、瀑布流模式查看照片、设置图库封面、设置图库密码、排除特定文件夹、回收桶。分叉自封闭源代码的「简易图库」 |
| [Les Pas](https://f-droid.org/zh_Hant/packages/site.leos.apps.lespas/) | 图库APP，可同步相片至NextCloud。                             |
| [Aves Libre](https://f-droid.org/packages/deckers.thibault.aves.libre/) | Flutter写成的图库APP，支持查看图片、视频、地图信息。         |
| [Open Video Editor](https://github.com/devhyper/open-video-editor) | 轻量视频剪辑、转档工具，可以在视频上加文本。                 |
| [Litrato](https://github.com/DrMint/Litrato)                 | 照片调整软件，提供多款滤镜。                                 |
| [Image Toolbox](https://github.com/T8RIN/ImageToolbox)       | 功能丰富的图片编辑APP，功能包括调整色调曲线、加上滤镜、自动去背、裁切图片、批量转换图片格式、缩小图片、消除EXIF、合并为PDF、多张图片拼成一张。 |
| [Pocket Paint](https://f-droid.org/zh_Hant/packages/org.catrobat.paintroid/) | 图片编辑APP，支持简易图层、绘图。                            |
| [Com-Phone Story Maker](https://f-droid.org/en/packages/ac.robinson.mediaphone/) | 制作有声书视频。                                             |
| [Krita](https://f-droid.org/zh_Hant/packages/org.krita/)     | 专业的跨平台绘图程序，仅适合平板使用。                       |
| [PixaPencil](https://f-droid.org/en/packages/com.therealbluepandabear.pixapencil/) | 像素画绘图程序。                                             |
| [Tux Paint](https://f-droid.org/en/packages/org.tuxpaint/)   | 儿童绘图程序。                                               |
| [Fossify Paint](https://f-droid.org/zh_Hant/packages/org.fossify.paint/) | 简易涂鸦程序。                                               |
| [Fossify Recorder](https://f-droid.org/zh_Hant/packages/org.fossify.voicerecorder/) | 简易录音机。                                                 |
| [ScreenStream](https://f-droid.org/zh_Hant/packages/info.dvkr.screenstream/) | 通过Wifi串流手机画面，并用浏览器查看。                       |
| [VDO Ninja](https://github.com/steveseguin/vdo.ninja)        | 让手机镜头与麦克风变成电脑的Webcam，并投影到网页串流。       |
| [Bluetooth Remote](https://f-droid.org/packages/com.atharok.btremote/) | 让手机变成Android TV的蓝牙遥控器。                           |


## 社区媒体

(包含各种网站的客户端)

社区媒体有些是使用开源前端，但后端闭源的服务。例如「Tusky」是前后端都开源，而「NewPipe」后端的Youtube是闭源的网络服务。

| 名称                                                         | 简介                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| [AntennaPod](https://f-droid.org/zh_Hant/packages/de.danoeh.antennapod/) | Podcast聆听客户端，自由导入导出收藏记录。                    |
| [LBRY F-Droid](https://f-droid.org/zh_Hant/packages/io.lbry.browser/) | 区块链影音平台LBRY的官方客户端。                             |
| [Youtube ReVanced/ReVanced Manager](https://github.com/ReVanced/revanced-manager) | 破解版的官方Youtube，去广告、隐藏任意版面。                  |
| [NewPipe](https://f-droid.org/zh_Hant/packages/org.schabi.newpipe/) | 免登录观看Youtube/PeerTube视频，无广告、可下载视频、支持背景播放。 |
| [PipePipe](https://f-droid.org/zh_Hant/packages/InfinityLoop1309.NewPipeEnhanced/) | NewPipe的分支版，免登录观看Bilibili/Niconico/Youtube视频。   |
| [Seal](https://github.com/JunkFood02/Seal)                   | 采用yt-dlp技术的YouTube视频下载器。                          |
| [OuterTune](https://f-droid.org/en/packages/com.dd3boh.outertune/) | 无广告聆听Youtube Music，支持播放歌词、Android Auto。InnerTune精神的继承者。 |
| [Vitune](https://github.com/25huizengek1/ViTune)             | 无广告聆听Youtube Music，界面十分精简，支持Android Auto。取代已经停止开发的ViMusic。 |
| [Thorium a PeerTube client](https://f-droid.org/zh_Hant/packages/net.schueller.peertube/) | 观看PeerTube的客户端，需要手动加入站点。                     |
| [LibreTube](https://f-droid.org/zh_Hant/packages/com.github.libretube/) | 观看Youtube视频，无广告、可下载视频、支持背景播放。通过实例保存播放清单和订阅列表。 |
| [Mastodon](https://f-droid.org/zh_Hant/packages/org.joinmastodon.android/) | 去中心化社区媒体Mastodon官方客户端。                         |
| [Bluesky](https://github.com/bluesky-social/social-app)      | 去中心化社区媒体Bluesky官方客户端。                          |
| [Tusky](https://f-droid.org/zh_Hant/packages/com.keylesspalace.tusky/) | 支持多个实例账号的Mastodon客户端。                           |
| [Flare](https://f-droid.org/zh_Hant/packages/dev.dimension.flare/) | 同时查看Twitter、Mastodon、Misskey、Bluesky、Nostr、RSS的动态消息，集成在同一个时间轴。 |
| [OctoDroid](https://f-droid.org/zh_Hant/packages/com.gh4a/)  | 第三方Github客户端，支持在线管理issues等操作。               |
| [LabCoat](https://f-droid.org/zh_Hant/packages/com.commit451.gitlab/) | Gitlab官方客户端，查看commits和issues。                      |
| [GitNex for Gitea](https://f-droid.org/zh_Hant/packages/org.mian.gitnex/) | Gitea客户端，支持多样操作。                                  |
| [PixEz Flutter](https://github.com/Notsfsssf/pixez-flutter)  | 跨平台Pixiv客户端，支持查看动图和以图搜图。                  |
| [Pixiv-Shaft](https://github.com/CeuiLiSA/Pixiv-Shaft)       | 第三方Pixiv客户端。                                          |
| [Legado](https://github.com/gedoor/legado)                   | 在线电子书阅读器。                                           |
| [木之子漫画阅读器 Kinoko Manga Reader](https://f-droid.org/zh_Hant/packages/com.ero.kinoko/) | 支持多个在线漫画平台，可阅览或下载漫画。                     |
| [Mihon](https://github.com/mihonapp/mihon)                   | Tachiyomi继承者，免费漫画阅读器，可以在线浏览与下载漫画，支持多个在线平台。有非常多的分支版本， |
| [EhViewer overhauled](https://github.com/FooIbar/EhViewer)   | 采用Material You设计的E-hentai阅读器。                       |
| [JHentai](https://github.com/jiangtian616/JHenTai)           | 使用Flutter写成的跨平台E-hentai阅读器，提供双页阅读界面。    |
| [AnimeTV](https://github.com/amarullz/AnimeTV)               | Android TV专用的看动漫APP。                                  |
| [Streamflix](https://github.com/streamflix-reborn/streamflix) | Android TV专用APP，观看戏剧专用。                            |
| [CloudStream](https://github.com/recloudstream/cloudstream)  | 免费观看直播的Android TV APP。                               |
| [LoliSnatcher](https://github.com/NO-ob/LoliSnatcher_Droid)  | 支持多个动漫booru贴图站的阅读器，可搭配Hydrus Network使用。  |
| [Hacki for Hacker News](https://f-droid.org/zh_Hant/packages/com.jiaqifeng.hacki/) | Hacker News阅读器。                                          |
| [Fluent Reader Lite](https://github.com/yang991178/fluent-reader-lite) | 跨平台RSS阅读器。                                            |
| [FeedFlow](https://f-droid.org/zh_Hant/packages/com.prof18.feedflow/) | RSS阅读器。                                                  |
| [维基百科](https://f-droid.org/zh_Hant/packages/org.wikipedia/) | 维基百科官方客户端，可以缓存页面离线阅读。                   |
| [Kiwix](https://wiki.kiwix.org/wiki/Main_Page/zh-tw)         | 电子书阅读器，可以一次下载整个维基百科的页面离线阅读(约11GB)，还有很多Wiki类网站的电子书资源，如Minecraft Wiki。使用ZIM格式压缩页面。 |
| [Infinity for Reddit](https://github.com/Docile-Alligator/Infinity-For-Reddit) | 无广告第三方Reddit客户端。                                   |
| [Wordpress](https://apps.apple.com/tw/app/id335703880)       | 官方客户端，在线访问Wordpress网站。                          |


## 导航

| 名称                                                         | 简介                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| [Breezy Weather](https://f-droid.org/packages/org.breezyweather/) | 采用Material Design的天气APP，能够从世界各国取得天气数据，包括OpenWeatherMap、Open-Meteo、台湾中央气象署等等。提供动态壁纸，会依照天气变化壁纸颜色。 |
| [OSMAnd~](https://f-droid.org/zh_Hant/packages/net.osmand.plus/) | 以OpenStreetMap当作地图数据的导航APP，支持离线地图，可以读取轨迹.gpx档并绘制在地图上。 |
| [Organic Maps](https://f-droid.org/en/packages/app.organicmaps/) | 以OpenStreetMap当作地图数据的导航APP，规划登山、自行车路线，支持离线地图。 |
| [CoMaps](https://f-droid.org/packages/app.comaps.fdroid/)    | 以OpenStreetMap当作地图数据的导航APP，规划登山、自行车路线，支持离线地图。强调社区参与。 |
| [Street­Complete](https://f-droid.org/packages/de.westnordost.streetcomplete/) | 回答简单问题，改善OpenStreeMap地图数据。                     |
| [Vespucci](https://f-droid.org/packages/de.blau.android/)    | 随时随地编辑OpenStreetMap地图数据。                          |
| [OpenTracks](https://f-droid.org/en/packages/de.dennisguse.opentracks/) | 离线运行的运动轨迹记录器，使用OpenStreetMap当作地图数据，可搭配智能手表记录心率。使用.gpx格式分享数据，配合OSM Dashboard地图数据将轨迹显示在地图上。 |
| [OSMTracker](https://f-droid.org/packages/net.osmtracker/)   | 运动轨迹记录器，使用OpenStreetMap当作地图数据。使用.gpx格式分享数据，并能在路线图嵌入照片与笔记。 |
| [GPSLogger](https://f-droid.org/zh_Hant/packages/com.mendhak.gpslogger/) | 自动在背景记录GPS轨迹。                                      |
| [Trackbook - Movement Recorder](https://f-droid.org/en/packages/org.y20k.trackbook/) | 记录徒步、出游的移动轨迹，使用OpenStreetMap当地图数据。      |
| [GMaps WV](https://f-droid.org/zh_Hant/packages/us.spotco.maps/) | 简易网页版Google地图，OpenStreetMap不够用时的补充用途。      |
| [osm2gmaps](https://f-droid.org/zh_Hant/packages/net.retiolus.osm2gmaps/) | 依照网址，转换为不同导航软件的坐标。                         |
| [Find My Device（FMD）](https://f-droid.org/zh_Hant/packages/de.nulide.findmydevice/) | 不依赖Google服务的「寻找我的设备」APP，可以远程锁定设备。    |

## 健康

| 名称                                                         | 简介                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| [Noice: Natural Calming Noise](https://f-droid.org/packages/com.github.ashutoshgngwr.noice/) | 白噪音生成器兼闹钟，支持Chromecast。                         |
| [Gadgetbridge](https://f-droid.org/zh_Hant/packages/nodomain.freeyourgadget.gadgetbridge/) | 连接到智能手表、智能手环、蓝牙耳机，更有隐私的记录健康信息与GPS轨迹，数据可以任意导出，不被原厂的专有软件APP绑住。 |
| [Fridgey](https://f-droid.org/zh_Hant/packages/lying.fengfeng.foodrecords/) | 记录食材照片。                                               |
| [Flexify](https://github.com/brandonp2412/Flexify)           | 追踪健身进度。                                               |
| [Minimalist Pomodoro Timer](https://github.com/adrcotfas/Goodtime?tab=readme-ov-file) | 番茄钟小工具。                                               |
| [Fossify Clock](https://f-droid.org/zh_Hant/packages/org.fossify.clock/) | 简易闹钟与计时器。                                           |


## 理财

| 名称                                                         | 简介                                  |
| ------------------------------------------------------------ | ------------------------------------- |
| [Currencies: Exchange Rate Calculator](https://f-droid.org/en/packages/de.salomax.currencies/) | 货币汇率转换器，使用Frankfurter API。 |
| [卡提码 Catima](https://f-droid.org/zh_Hant/packages/me.hackerchick.catima/) | 载具条码、票券、卡片管理器。          |
| [开支助手 My Expenses](https://f-droid.org/en/packages/org.totschnig.myexpenses/) | 记账APP，可导出为QIF、CSV。           |
| [Flow](https://github.com/flow-mn/flow/)                     | 跨平台记账APP，可离线使用。           |


## 输入法

| 名称                                                         | 简介                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| [Hacker's Keyboard](https://f-droid.org/packages/org.pocketworkstation.pckeyboard/) | 内置许多电脑快捷键的英文输入法，适合用于远程桌面。           |
| [AnySoftkeyboard](https://f-droid.org/packages/com.menny.android.anysoftkeyboard/) | 支持多语言的英文键盘。                                       |
| [Fossify Keyboard](https://f-droid.org/zh_Hant/packages/org.fossify.keyboard/) | 提供Emoji输入与剪贴板记录的英文键盘。                        |
| [HeliBoard](https://f-droid.org/zh_Hant/packages/helium314.keyboard/) | 可以自定义主题的Material You风格英文键盘。                   |
| [中州韵 TRIME](https://f-droid.org/zh_Hant/packages/com.osfans.trime/) | 支持强大自定义配置的中文输入法框架，使用RIME引擎。内置的是朙月拼音，注音用户请使用「洋葱注音输入方案」。提供简转繁、切换全角半角、剪贴板、Emoji、日文、韩文、俄文等多样化的符号输入。 |
| [朴实注音键盘](https://f-droid.org/zh_Hans/packages/org.ghostsinthelab.apps.guilelessbopomofo/) | 基于新酷音输入法开发的极简注音输入法，用起来像微软的ㄅ半，提供简繁转换。 |
| [小企鹅 Fcitx5 for Android](https://github.com/fcitx5-android/fcitx5-android) | 移植自Linux系统的输入法，支持拼音、注音、粤拼、RIME、日文Anthy、韩文Hangul、越南文UniKey、泰文、僧伽罗文等语言。提供简繁转换（包括OpenCC），记录剪贴板历史，打字会积极的提示Emoji，可以自定义主题。 |
| [GCIN](https://play.google.com/store/apps/details?id=com.hyperrate.gcin&hl=zh_TW) | 提供仓颉、行列、注音、呒虾米、速成、大易输入法。输入框很像电脑版微软新注音，适合接上实体键盘使用。虽然是开源软件不过他们只有在Play商店上架，且需要付费解锁完整版。 |
| [莱姆输入法LIME](https://github.com/lime-ime/limeime)        | 繁体中文为主的输入法，支持注音、仓颉、大易、行列、轻松、速成、拼音，并有许氏与倚天键盘排列方式。词库以台湾用语为主。提供繁简转换、分离式键盘、语音输入。界面有许多自定义按钮。支持实体键盘。 |


## 游戏

有开源手游这种东西？当然有，有的完成度很高，并非小品游戏等级。这些游戏不只开源，还具备好玩、免费、无广告、无课金机制的要素。这里收录的是具备独特玩法的游戏，不收：西洋棋、数独、麻将、踩地雷、俄罗斯方块、2048之类烂大街的小游戏。

| 名称                                                         | 简介                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| [Habitica](https://github.com/HabitRPG/habitica-android)     | 将日常待办事项变成破关RPG，增添生活乐趣。                    |
| [Luanti](https://f-droid.org/zh_Hant/packages/net.minetest.minetest/) | 旧名Minetest，自由开源的沙盒游戏，有大量模块可安装，能把游戏搞得像Minecraft一样。如果F-Droid的APK无法启动，请改到官网下载APK。 |
| [Angel Aura Amethyst](https://github.com/AngelAuraMC/Amethyst-Android) | Java版Minecraft启动器。                                      |
| [SuperTux](https://github.com/SuperTux/supertux/wiki/Download-Portable) | 玩法类似超级玛莉的企鹅游戏，非官方移植版。难度高。           |
| [SuperTuxKart](https://f-droid.org/zh_Hant/packages/org.supertuxkart.stk/) | 自由软件吉祥物驾驶卡丁车的赛车游戏，3D画面品质优秀。         |
| [Tux Rider](https://f-droid.org/zh_Hant/packages/com.drodin.tuxrider/) | 企鹅滑雪游戏。                                               |
| [Exterme Tux Racer](https://drodin.com/extremetuxracer/)     | Tux Rider升级版，细节更多。Android版由droidin移植。          |
| [Endless Sky](https://f-droid.org/zh_Hant/packages/com.github.thewierdnut.endless_mobile/) | 以太空为主题的冒险与贸易游戏。                               |
| [韦诺之战 The Battle for Wesnoth](https://f-droid.org/zh_Hant/packages/it.alessandropira.wesnoth114/) | 具有丰富背景故事的回合制战略游戏。                           |
| [寒霜之旅 Xeonjia: Ice Adventures](https://f-droid.org/en/packages/xyz.deepdaikon.xeonjia/) | 2D冒险游戏。                                                 |
| [大灾变：黑暗之日 Cataclysm: Dark Days Ahead](https://github.com/CleverRaven/Cataclysm-DDA) | 2D末日题材战斗游戏。                                         |
| [像素地牢 Pixel Dungeon](https://f-droid.org/zh_Hant/packages/com.watabou.pixeldungeon/) | 像素风的Roguelike游戏，在地下城打怪。                        |
| [破碎像素地牢 Shattered Pixel Dungeon](https://f-droid.org/zh_Hant/packages/com.shatteredpixel.shatteredpixeldungeon/) | Pixel Dungeon的衍生版本。                                    |
| [像素工厂 Mindustry](https://f-droid.org/packages/io.anuke.mindustry/) | 跨平台的塔防+资源搜集游戏。                                  |
| [沙漠风暴 StormPlane](https://github.com/HurTeng/StormPlane) | 模仿「雷电」的直向射击游戏。                                 |
| [The Powder Toy](https://play.google.com/store/apps/details?id=uk.co.powdertoy.tpt&hl=zh_TW&gl=US) | 真实物理模拟游戏。                                           |
| [OpenTTD](https://f-droid.org/zh_Hant/packages/org.openttd.fdroid/) | 基于运输大亨开发的模拟经营游戏。                             |
| [UnCiv](https://f-droid.org/en/packages/com.unciv.app/)      | 类似文明帝国V的游戏，支持安装模块。                          |
| [Freeciv](https://play.google.com/store/apps/details?id=pl.org.zielinscy.freeciv&hl=en_US) | 仿造文明帝国II的游戏。                                       |
| [OpenMW](https://f-droid.org/packages/com.libopenmw.openmw/) | 开源版上古滚动条3。                                          |
| [OpenArena](https://play.google.com/store/apps/details?id=ws.openarena.sdl&hl=zh_TW&gl=US) | 开源版雷神之锤III。                                          |
| [FreeDoom](https://f-droid.org/packages/net.nullsum.freedoom/) | 开源版毁灭战士。                                             |
| [Sonic Robo Blast 2](https://www.srb2.org/download/)         | 音速小子同人游戏，玩法类似早年的3D游戏。                     |
| [H-Craft Championship](https://play.google.com/store/apps/details?id=com.irrgheist.hcraft_championship&hl=en_US) | 科幻赛车竞速游戏。                                           |
| [AAAAXY](https://f-droid.org/zh_Hant/packages/io.github.divverent.aaaaxy/) | 烧脑的2D解谜游戏。                                           |
| [Lato](https://f-droid.org/zh_Hant/packages/ardash.lato/)    | 美丽的2D滑雪游戏。                                           |
| [Pixel Wheels](https://f-droid.org/en/packages/com.agateau.tinywheels.android/) | 2D赛车游戏。                                                 |
| [Vector Pinball](https://f-droid.org/packages/com.dozingcatsoftware.bouncy/) | 重新设计的Windows弹珠台游戏。                                |
| [GCompris](https://f-droid.org/zh_Hant/packages/net.gcompris.full/) | 开源的儿童教育软件，内置多个学科的小游戏。                   |
| [Apple Flinger](https://f-droid.org/zh_Hant/packages/com.gitlab.ardash.appleflinger.android/) | 双人版愤怒鸟。                                               |
| [Frozen Bubble](https://f-droid.org/packages/org.jfedor.frozenbubble/) | 类似泡泡龙的射击游戏。                                       |
| [MOROway](https://f-droid.org/zh_Hant/packages/de.moroway.oc/) | 铁路管理游戏。                                               |
| [Freebloks 3D](https://f-droid.org/packages/de.saschahlusiak.freebloks/) | 电子版Blokus桌游。                                           |
| [Chaldea](https://f-droid.org/zh_Hant/packages/cc.narumi.chaldea.fdroid/) | 手机游戏Fate/Grand Order的战斗模拟器、素材计算器。           |
| [J2ME Loader](https://f-droid.org/zh_Hant/packages/ru.playsoftware.j2meloader/) | 让您在Android玩古早功能型手机上的Java小游戏。                |
| [ScummVM](https://docs.scummvm.org/en/latest/other_platforms/android.html) | 老游戏开源引擎的模拟器。                                     |
| [RetroArch](https://f-droid.org/zh_Hant/packages/com.retroarch/) | 经典家机游戏模拟器，支持模拟三十款以上复古游戏主机和电脑系统，例如：MS-DOS、PC-98、Apple Macintosh、Commodore 64、SEGA Staturn、BANDAI WonderSwan、Coleco Vision、Nintendo 64、Sony Playstation等等。 |
| [PPSSPP](https://f-droid.org/packages/org.ppsspp.ppsspp/)    | 著名的PSP掌机模拟器，需要自备ROM。                           |
| [Dolphin Emulator](https://f-droid.org/packages/org.dolphinemu.dolphinemu/) | Nitendo Wii模拟器。                                          |
| [Lemuroid](https://f-droid.org/zh_Hant/packages/com.swordfish.lemuroid/) | 基于Libretro开发，Atari、Game Boy、SEGA、PSP、Nitendo 3DS等游戏主机的模拟器。 |
| [Winlator](https://github.com/brunodev85/winlator)           | 利用Proot Linux + Box64 + Wine技术，转译游玩Windows exe游戏。 |
| [Moonlight Game Streaming](https://f-droid.org/en/packages/com.limelight/) | 远程串流游玩电脑上的游戏，需要搭配Sunshine服务器使用。       |
| [osu!](https://github.com/ppy/osu)                           | 跨平台音乐节奏游戏。官方没有上架App Store，需要侧载IPA。     |


### 程序开发

| 名称                                                         | 简介                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| [Termux](https://f-droid.org/zh_Hant/packages/com.termux/)   | 有自己一套包管理器的终端模拟器，可运行桌面Linux程序。        |
| [Terminal Emulator](https://f-droid.org/zh_Hant/packages/com.termoneplus/) | 终端模拟器，配合Android Shell使用。                          |
| [Acode](https://f-droid.org/zh_Hant/packages/com.foxdebug.acode/) | 代码编辑器，集成Git操作，支持语法自动调试。                  |
| [Squircle](https://f-droid.org/zh_Hant/packages/com.blacksquircle.ui/) | 代码编辑器，支持语法自动调试。                               |
| [Limbo x86 PC Emulator](https://f-droid.org/zh_Hant/packages/com.limbo.emu.main/) | 使用QEMU模拟x86电脑虚拟机，特定手机支持pKVM可以全速运行虚拟机。 |
| [Vectras VM](https://github.com/xoureldeen/Vectras-VM-Android) | 使用QEMU模拟电脑虚拟机，集成QEMU-3dfx的GPU加速技术。         |



## 工具程序

 (以及不知道该如何分类的APP)

| 名称                                                         | 简介                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| [microG](https://microg.org/fdroid.html)                     | 取代部分GMS服务的开源程序，德国制造。                        |
| [Plexus](https://github.com/techlore/plexus)                 | 查找有哪些APP不需要GMS服务也能跑，可到Github贡献数据库。     |
| [Exodus](https://github.com/Exodus-Privacy/exodus)           | 显示APP含有哪些追踪器，保护用户隐私。                        |
| [Package Mnager](https://github.com/SmartPack/PackageManager) | 查看APP详细信息，可以安装APP Bundle，包括.apk、.apks、 .apkm、.xapk等格式。 |
| [Neo Backup](https://f-droid.org/en/packages/com.machiav3lli.backup/) | 备份单独或全部的APP数据，需要Root权限。                      |
| [Screen Orientation Control](https://github.com/ohmae/orientation-faker) | 屏幕强制旋转软件。                                           |
| [UnitsTool](https://f-droid.org/zh_Hant/packages/com.unitstool/) | 转换温度、物理量、货币等单位。                               |
| [EverTranslator](https://github.com/firemaples/EverTranslator) | 屏幕悬浮翻译，即时识别屏幕上的文本                           |
| [Rtranslator](https://github.com/niedev/RTranslator)         | 采用Whisper技术的即时语音翻译软件。                          |
| [LibreTranslator](https://www.f-droid.org/zh_Hant/packages/de.beowulf.libretranslater/) | 使用Libre Translate API的翻译软件。                          |
| [Translate You](https://f-droid.org/zh_Hant/packages/com.bnyro.translate/) | 支持多种在线翻译的翻译软件。                                 |
| [OSS-Dict](https://f-droid.org/zh_Hant/packages/com.akylas.aard2/) | 离线字典APP，可以搭配维基词典的数据使用。                    |
| [Snapdrop & PairDrop for Android](https://f-droid.org/zh_Hant/packages/com.fmsys.snapdrop/) | 在多个设备间通过Wifi发送文件，双方使用浏览器就能接收。       |
| [KDE Connect](https://f-droid.org/packages/org.kde.kdeconnect_tp/) | 让手机跟电脑传输文件、同步通知、控制演示文稿、当作远程鼠标。 |
| [LocalSend](https://github.com/localsend/localsend)          | 跨平台无线传输文件软件。                                     |
| [AirDash](https://github.com/simonbengtsson/airdash)         | 跨平台传输文件工具。                                         |
| [Aria2App](https://github.com/devgianlu/Aria2App)            | 基于Aria2开发的下载管理器，支持BT种子和断点续传。            |
| [OnionShare](https://f-droid.org/zh_Hant/packages/org.onionshare.android.fdroid/) | 通过Tor网络匿名分享文件。                                    |
| [LibreTorrent](https://f-droid.org/zh_Hant/packages/org.proninyaroslav.libretorrent/) | BT种子与磁力链接下载器。                                     |
| [Fossify Calendar](https://f-droid.org/zh_Hant/packages/org.fossify.calendar/) | 简易离线月历APP，可用日月年查看日程，需要搭配额外的CalDAV同步日历。 |
| [KashCal](https://f-droid.org/zh_Hant/packages/org.onekash.kashcal/) | 日历，支持同步CalDAV与ICS格式的日历。                        |
| [DAVx⁵](https://f-droid.org/zh_Hant/packages/at.bitfire.davdroid/) | 在背景自动同步CardDAV联系人、CalDAV日历、WebDAV云端的APP。   |
| [Fossify Caculator](https://f-droid.org/zh_Hant/packages/org.fossify.math/) | 简易计算器，可以在桌面放小工具。                             |
| [Tasks.org](https://f-droid.org/zh_Hant/packages/org.tasks/) | 开源的在线待办事项APP。                                      |
| [Bitwarden](https://mobileapp.bitwarden.com/fdroid/repo/)    | 跨平台密码管理器，跨设备同步密码与自动填入密码。             |
| [AnkiDroid](https://f-droid.org/packages/com.ichi2.anki/)    | 用单字卡学语言单字，可配合Anki电脑版使用。                   |
| [RustDesk](https://f-droid.org/zh_Hant/packages/com.carriez.flutter_hbb/) | 简单易用的跨平台远程桌面软件，服务器可以自架。               |
| [AVNC](https://f-droid.org/zh_Hant/packages/com.gaurav.avnc/) | VNC远程桌面查看器，支持虚拟鼠标键盘。                        |
| [bVNC](https://github.com/iiordanov/remote-desktop-clients)  | VNC、RDP、SPICE、Proxmox远程桌面查看器，支持虚拟鼠标键盘。   |
| [aFreeRDP](https://f-droid.org/zh_Hant/packages/com.freerdp.afreerdp/) | RDP远程桌面查看器。                                          |
| [IRRemote](https://gitlab.com/divested-mobile/irremote)      | 使用手机的红外线远程控制Android TV。                         |
| [Shelter](https://f-droid.org/en/packages/net.typeblog.shelter/) | 利用Android的工作配置文件功能，以沙盒形式隔离APP，双开APP，可另外设置文件互通。 |
| [Insular](https://f-droid.org/packages/com.oasisfeng.island.fdroid/) | 类似Google Play上的"Island APP"，移除不必要的Google组件。利用Android的工作配置文件功能，以沙盒形式隔离APP，选择性给某些APP启用VPN连接。 |
| [Ripple](https://f-droid.org/packages/info.guardianproject.ripple/) | 在紧急的时候使用，点击之后会自动清除指定APP的数据。          |
| [Duress](https://github.com/x13a/Duress)                     | 设置一组特殊的解锁密码，在紧急的时候使用，触发了就会清除手机数据。 |
| [Wasted](https://github.com/x13a/Wasted)                     | 利用设备管理员的权限，远程锁定与清除手机数据。               |
| [CPU Info](https://f-droid.org/zh_Hant/packages/com.kgurgul.cpuinfo/) | 查看手机CPU频率与温度。                                      |
| [CPU Stats](https://github.com/takke/cpustats)               | 查看CPU各个核心使用率与频率的APP。                           |
| [Cross Platform Disk Test](https://github.com/maxim-saplin/CrossPlatformDiskTest) | 测试硬盘读写速度的跑分软件。                                 |
| [xOPS: Cross-Platform CPU Benchmark](https://github.com/maxim-saplin/xOPS-App) | 测试CPU运算速度的跑分软件，支持压力测试。                    |
| [SD Maid 2/SE](https://github.com/d4rken-org/sdmaid-se)      | 系统垃圾清理软件，寻找重复文件。                             |
| [Shizuku](https://github.com/RikkaApps/Shizuku)              | 免电脑免Root，让APP使用ADB Shell指令。                       |