---
title: 超级书签：把浏览器书签栏变成工具箱
date: 2026-11-19 10:00:00
categories: [折腾记录]
tags: [书签, 浏览器, Bookmarklet]
excerpt: "13 个 javascript: 书签小工具，拖到书签栏就能解除网页复制限制、夜间模式、查商品历史价格、网页分屏等，不用装插件。"
---
> 来源：`supro.html`（快点搜・超级书签页 <https://quickso.cn>），转换时间：2026-11-19。原页面是书签栏工具集合，每个工具是一个 `javascript:` 书签（bookmarklet）；转换时省略了 CSS、Font Awesome 图标、卡片配色与动画，其余文字与代码保持原样。

无需安装任何插件，只要把书签拖到浏览器书签栏，书签栏就变成一个工具箱。

**用法**：按住按钮拖到书签栏即可。在 Markdown 里没有「拖按钮」这回事，做法是复制每节下面那段 `javascript:` 代码，新建一个书签，把代码粘贴到「网址 / URL」栏。

## 工具一览



| #  | 名称          | 用途                                           |
| -- | ----------- | -------------------------------------------- |
| 1  | 解除网页限制      | 解锁网站的复制限制、右键限制、选择限制等，适用于绝大部分网站。              |
| 2  | 网页自由编辑      | 进入可编辑模式，随意修改网页中的任意内容，再次点击退出编辑模式。             |
| 3  | 商品历史价格查询    | 在京东、淘宝、天猫等购物网站商品页面，一键查看历史价格走势，摸清降价规律！        |
| 4  | 夜间模式        | 一键降低浏览器亮度，夜晚浏览网页保护眼睛，再次点击恢复正常。               |
| 5  | 网页分屏        | 输入要分屏的网址，即可将当前页面与目标页面并排显示，工作效率翻倍。            |
| 6  | 字体查询        | 选中网页上的文字，点击按钮即可快速识别该文字使用的字体。                 |
| 7  | VIP 视频解析    | 在腾讯视频、优酷、爱奇艺、芒果 TV 等平台打开 VIP 视频，点击书签栏即可免费观看。 |
| 8  | 万能命令书签      | 展示适用于当前网页的各类在线工具，一个入口搞定所有快捷操作。               |
| 9  | 谷歌选词翻译      | 选中网页上的词汇或句子，点击书签栏即可跳转谷歌翻译查看结果。               |
| 10 | 二维码生成       | 打开任意页面点击书签栏，即可生成当前页面 URL 的二维码，支持保存或复制。       |
| 11 | 给网页换个背景     | 打开页面点击书签栏，会出现一个小插件，可以选择切换不同的纹理背景。            |
| 12 | 弹出软键盘       | 在任意页面点击书签栏，右下角弹出虚拟键盘，方便触屏设备输入。               |
| 13 | 网页标注 / 测量间距 | 点击书签栏后，按住 Alt（或 Option），鼠标悬停即可测量网页元素间距。      |

## 书签明细

### 1. 解除网页限制

解锁网站的复制限制、右键限制、选择限制等，适用于绝大部分网站。



```
javascript:"use strict";!function(){var t=function(t){t.stopPropagation(),t.stopImmediatePropagation&&t.stopImmediatePropagation()};["copy","cut","contextmenu","selectstart","mousedown","mouseup","keydown","keypress","keyup"].forEach(function(e){document.documentElement.addEventListener(e,t,{capture:!0})}),alert("解除限制成功啦！")}();
```

### 2. 网页自由编辑

进入可编辑模式，随意修改网页中的任意内容，再次点击退出编辑模式。



```
javascript:"use strict";!function(){"true"===document.body.getAttribute("contenteditable")?(document.body.setAttribute("contenteditable",!1),alert("网页不能编辑啦！")):(document.body.setAttribute("contenteditable",!0),alert("网页可以编辑啦！"))}();
```

### 3. 商品历史价格查询

在京东、淘宝、天猫等购物网站商品页面，一键查看历史价格走势，摸清降价规律！

按钮文字：历史价格查询



```
javascript:(function(){window.open("http://www.hisprice.cn/his.php?hisurl="+document.location.href)})()
```

### 4. 夜间模式

一键降低浏览器亮度，夜晚浏览网页保护眼睛，再次点击恢复正常。



```
javascript:(function(){var night=function(w){(function(d){var css='html{opacity:0.7!important;background:black!important;}body{background:white!important;}';var s=d.getElementsByTagName('style');for(var i=0,si;si=s[i];i++){if(si.innerHTML==css){si.parentNode.removeChild(si);return}};var heads=d.getElementsByTagName('head');if(heads.length){var node=d.createElement('style');node.type='text/css';node.appendChild(d.createTextNode(css));heads[0].appendChild(node)}})(w.document); for(var i=0,f;f=w.frames[i];i++){try{arguments.callee(f)}catch(e){}}};night(window)})();
```

### 5. 网页分屏

输入要分屏的网址，即可将当前页面与目标页面并排显示，工作效率翻倍。



```
javascript:(function(w,d){var href=location.href;var website=w.prompt('请输入网址','http://')||href;d.write('<HTML><HEAD></HEAD><FRAMESET COLS=\'50%,*\'><FRAME SRC='+location.href+'><FRAME SRC='+website+'></FRAMESET></HTML>');})(window,document)
```

### 6. 字体查询

选中网页上的文字，点击按钮即可快速识别该文字使用的字体。



```
javascript:(function(){if(!document.getElementById('fountscript')){var founts=document.createElement('script');founts.src='https://fount.artequalswork.com/fount.js';founts.id='fountscript';document.body.appendChild(founts);}})();
```

### 7. VIP 视频解析

在腾讯视频、优酷、爱奇艺、芒果 TV 等平台打开 VIP 视频，点击书签栏即可免费观看。

按钮文字：VIP 影视解析



```
javascript:(function(){window.open("http://v.quickso.cn/?url="+document.location.href)})()
```

### 8. 万能命令书签

展示适用于当前网页的各类在线工具，一个入口搞定所有快捷操作。



```
javascript:(function(){window.open(%22https://wn.run/f/#%22+document.location.href)})()
```

### 9. 谷歌选词翻译

选中网页上的词汇或句子，点击书签栏即可跳转谷歌翻译查看结果。



```
javascript:var%20t=((window.getSelection&&window.getSelection())||(document.getSelection&&document.getSelection())||(document.selection&&document.selection.createRange&&document.selection.createRange().text));var%20e=(document.charset||document.characterSet);if(t!=''){window.open('http://translate.google.cn/?text='+t+'&hl=zh-CN&langpair=auto|zh-CN&tbb=1&ie='+e);}else%20alert('请选择文本后再翻译');
```

### 10. 二维码生成

打开任意页面点击书签栏，即可生成当前页面 URL 的二维码，支持保存或复制。



```
javascript:window.open('https://api.qrserver.com/v1/create-qr-code/?size=300x300&data='%20+%20decodeURIComponent(location.href));void(0);
```

### 11. 给网页换个背景

打开页面点击书签栏，会出现一个小插件，可以选择切换不同的纹理背景。



```
javascript:(function()%7Bvar%20newscript%3Ddocument.createElement(%27script%27)%3Bnewscript.type%3D%27text/javascript%27%3Bnewscript.async%3Dtrue%3Bnewscript.src%3D%27https://bradjasper.com/subtle-patterns-bookmarklet/static/js/all.js%3Fcb%3D%27%20%2B%20Math.random()%3B(document.getElementsByTagName(%27head%27)%5B0%5D%7C%7Cdocument.getElementsByTagName(%27body%27)%5B0%5D).appendChild(newscript)%3B%7D)()%3B
```

### 12. 弹出软键盘

在任意页面点击书签栏，右下角弹出虚拟键盘，方便触屏设备输入。



```
javascript:(function(){var st;st=document.createElement('script');st.charset='utf-8';st.src='https://mimace.sinaapp.com/tool/soft_keyboard/plugins/soft_keyboard.js';document.body.appendChild(st);})();
```

### 13. 网页标注 / 测量间距

点击书签栏后，按住 Alt（或 Option），鼠标悬停即可测量网页元素间距。

按钮文字：网页标注



```
javascript:"use strict";!(function(){fetch("https://unpkg.com/spacingjs").then(async (res) => eval(await res.text()))})();
```

## 待上线



* **更多工具即将上线**：敬请期待…

## 页脚



* 版权：欢哥科技 © 2026。All Rights Reserved.（原页面此处年份由 JavaScript 自动填入当年）

* 返回快点搜首页：[https://quickso.cn](https://quickso.cn)
