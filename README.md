# YuOS — 自在连接

面向 OpenWrt / ImmortalWrt LuCI 的精简、响应式主题。以“互联网 → 本机 → 终端”为概览核心，保留 LuCI 原生表单、权限和保存流程，重新组织导航与信息层级。

**最终包：`luci-theme-yuos_1.0.0-43_all.ipk`（架构 `all`）。**

## 预览

直接用浏览器打开 [`image/index.html`](image/index.html)。预览无需服务器、不访问路由器、不请求外部字体或图片，所有设备名称、型号和速率均为虚构演示数据。

![YuOS 桌面概览](image/preview-desktop.png)

| 移动端 | 深色模式 |
| --- | --- |
| ![移动端概览](image/preview-mobile.png) | ![深色概览](image/preview-dark.png) |

- [设置页预览](image/preview-settings.png)
- [登录页预览](image/preview-login.png)
- [登录页交互演示](image/login.html)
- [网络接口离线预览](image/index.html#network)（[截图](image/detail-network.png)）
- [通信规则手机预览](image/index.html#rules)（[截图](image/detail-rules-mobile.png)）
- [备份与升级离线交互预览](image/index.html#flash)（[截图](image/detail-backup.png)）
- [网络诊断离线预览](image/index.html#diagnostics)（[截图](image/detail-diagnostics.png)）
- [TurboACC 离线预览](image/index.html#turboacc)（[截图](image/detail-turboacc.png)）
- [PassWall 离线预览](image/index.html#passwall)（[截图](image/detail-passwall.png)）
- [软件包离线预览](image/index.html#opkg)（[桌面截图](image/detail-opkg.png) · [手机截图](image/detail-opkg-mobile.png) · [深色截图](image/detail-opkg-dark.png)）

详情预览使用虚构数据；诊断输出是静态示例，按钮仅提示离线演示，不执行网络诊断、软件安装或配置操作。

## 设计思想

- **先看连接，再看参数。** 顶部拓扑用两段连接线和双向数据包表达链路，WAN 上下行速率放在同一视觉区域；连接状态同时提供文字与图标，不只依赖颜色。
- **一个签名元素。** 蓝色路由器节点是唯一强调区域，指标、列表与表单使用安静的白色或深色内容卡片。模糊材质仅用于悬浮的导航工具层，不用于正文内容。
- **按空间适配。** 900px 及以上使用两级侧栏；窄屏使用“概览、无线、加速、应用、更多”五项底部导航和抽屉。主要移动按钮与底部导航至少 44px 高，并考虑底部安全区。
- **语义化设计令牌。** 系统字体、`rem` 字号、语义背景/文字/分隔线、跟随系统的明暗模式。小字不使用细字重。
- **有目的的动效。** 菜单和数值过渡简短；连接数据包表达链路活动，而不是装饰页面。支持 `prefers-reduced-motion`、减少透明度和增强对比度。
- **安静的登录背景。** 原生 Canvas 绘制左上至右下的柔光束与光晕，光束持续缓慢漂移、呼吸和明暗变化，限制帧率并在后台标签页暂停；减少动态效果时只绘制静态画面，无 Canvas 时保留基础背景。登录卡片使用 `clamp(320px, 34vw, 440px)` 随视口自适应，账号与密码上下排列。
- **按页面组织功能。** 侧栏每个子项直达自己的原生路由，页头显示当前子项；原生“操作 / 配置”和实时流量接口标签只显示当前选择的内容。
- **统一的详情层级。** 原生 CBI 表单、功能卡片、表格、区域徽章与图表使用同一套表面、间距和控件令牌；网络接口保留柔和区域色徽章，设备与协议详情按需悬停或键盘聚焦显示。原生多列表格在窄屏按 `data-title` 转为字段列表，不压缩文字、不改变原生 DOM、保存、上传或配置逻辑。
- **软件包工具分层。** 空闲空间左对齐，直接显示原生剩余容量百分比和容量；筛选、安装和次要操作归入一张工具卡，仅确认安装保留主强调色。标签与紧凑分页构成工具行，桌面保留可扫描的多列表格，手机将每个软件包转为带字段名称的卡片，保留名称、版本、大小、描述和原生操作。
- **兼容原生工具与插件。** 防火墙区域转发保持单行；接口卡片按名称与设备、协议与地址、操作分区。诊断页统一系统字体、工具卡片和等宽输出，桌面三列、手机单列。TurboACC 与 PassWall 的 `legend` 使用明确内边距定位，避免浏览器把标题压在卡片边框上；插件状态栅格和软件包工具区随宽度重排。这些规则按页面作用域隔离，只改变展示层。

设计过程中应用了 Apple Human Interface Guidelines 的信息层级、响应式导航、排版、颜色、动效与可访问性原则。颜色和间距令牌是 YuOS 的项目选择，不声称是 Apple 官方发布的系统颜色。

### 可访问性检查

以实际 CSS 值计算 WCAG 相对对比度，主要文本组合均不低于 4.5:1：

| 组合 | 浅色 | 深色 |
| --- | ---: | ---: |
| 主文字 / 分组背景 | 16.69:1 | 19.74:1 |
| 次要文字 / 内容卡片 | 6.75:1 | 6.78:1 |
| 链接文字 / 内容卡片 | 5.77:1 | 7.60:1 |
| 白字 / 主按钮 | 4.59:1 | 4.59:1 |
| 成功状态文字 / 浅绿色底 | 5.16:1 | 8.32:1 |
| 错误状态文字 / 浅红色底 | 4.66:1 | 5.77:1 |

`#68686e` 页脚文字在 `#f2f2f7` 上为 4.96:1。键盘焦点可见；移动抽屉可用 Escape 关闭。原生插件未提供语义标签的旧控件仍受固件本身限制。

## 架构

```text
LuCI 原生控制器 / ACL / UCI / CBI
                 │
       原生 ubus 与 LuCI RPC
                 │
┌────────────────┴─────────────────┐
│ header.htm / footer.htm          │  响应式应用框架、内联 SVG、原生退出
│ sysauth.htm + login.css          │  原生 luci_username/password 认证
│ login-light.js                  │  登录页 Canvas 光束、明暗与减少动态适配
│ cascade.css                      │  设计令牌、LuCI 组件、响应式与无障碍
│ menu-yuos.js                     │  菜单读取/映射、抽屉、概览挂载
│ view/yuos/overview.js            │  实时拓扑、终端、指标、信息
└──────────────────────────────────┘
```

- 概览只渲染 YuOS 的连接状态、实时拓扑、四个指标卡、无线终端和本机信息。主题页头根据当前路由，在页面自己的 LuCI 实例创建时包装 `ui.instantiateView`，仅跳过原生 `status/index`，其他模块和页面保持原生行为；YuOS 使用独立节点挂载。原生状态模块不加载，也不通过延迟删除或文字隐藏掩盖重复内容。保留不可见的 LuCI 生命周期兼容节点，不承载或显示原生状态。
- 菜单来自 LuCI `ui.menu.load()`，按路径精确匹配目标页面；不伪造不存在的菜单，也不修改 ACL 或后端控制器。
- WAN 使用接口累计字节数的相邻采样差值计算速率，最多使用最近 5 个有效采样，丢弃间隔超过 20 秒或计数器回退的样本。
- 每 5 秒重新请求 WAN、无线、在线终端和设备状态，不缓存首次采样 Promise。设备静态信息只在首次加载读取。
- 在线终端来自无线 AP 当前关联列表；DHCP 历史租约不作为在线数量。终端图标按明确的主机名线索区分手机、电脑、平板、摄像头、电视、音箱等，未知名称保留通用终端图标，不把推测当作真实设备类型。
- 兼容新版无线数组格式与本固件的“无线设备名 → 设备信息”对象格式。
- 无远程字体、CDN、图标库或图片依赖；品牌与界面图标均为本地 SVG。
- 仅展示层：不会自动修改无线密码、防火墙规则、网络接口、SSH 监听或第三方插件设置。

## 菜单映射

菜单只在目标 LuCI 实际存在且当前用户有权访问时显示。

| 一级菜单 | 二级页面 |
| --- | --- |
| 概览 | 网络概览、实时流量、无线状态、网络路由、系统日志 |
| 防火墙 | 基本设置、端口转发、通信规则、NAT 规则 |
| 无线配置 | Wi-Fi 设置、网络接口、DHCP 与 DNS、网络诊断、信道分析（存在时） |
| 网络加速 | TurboACC、PassWall、Tailscale 组网（存在时） |
| 应用中心 | 软件包、启动项、挂载点、文件传输、定时重启（存在时） |
| 系统管理 | 系统设置、管理密码、SSH 访问、备份与升级、重启设备、计划任务 |
| 退出登录 | LuCI 原生退出会话，不是配置页面 |

高级调试和低频底层页面没有强行加入主导航。

## 本机构建

要求 Python 3.8+，只使用标准库，不需要 OpenWrt SDK：

```sh
python -I scripts/build_ipk.py
# 兼容入口：
python -I scripts/build.py
```

在项目根目录生成 `luci-theme-yuos_1.0.0-43_all.ipk` 和 `build-manifest.json`。包采用目标 OpenWrt 21.02 `opkg` 接受的 gzip 压缩 tar 外层，包含 `debian-binary`、`control.tar.gz`、`data.tar.gz`；不是 Debian `ar` 外层。归档时间、所有者和权限固定，源码不变时输出可复现。

发布新版本时，同时修改 `scripts/build_ipk.py` 的 `VERSION`、`Makefile` 的 `PKG_RELEASE` 和模板中的资源查询版本。增加发布号可让 `opkg` 正常升级，避免同版本包被判定为无需安装；不要依赖强制重装来发布修改。

SDK 构建使用根目录 [`Makefile`](Makefile)，源文件在 `luci-theme-yuos/htdocs` 与 `luci-theme-yuos/luasrc`，安装映射已显式写入 `Package/luci-theme-yuos/install`。

## 安装与启用

把 IPK 复制到路由器后执行：

```sh
opkg install /tmp/luci-theme-yuos_1.0.0-43_all.ipk
uci set luci.main.mediaurlbase='/luci-static/yuos'
uci commit luci
rm -f /tmp/luci-indexcache /tmp/luci-modulecache/*
```

刷新 LuCI 页面即可。安装脚本会注册 `luci.themes.YuOS`，但不会自动替换当前主题。升级不会把已启用的 YuOS 切回其他主题。

### 无 SSH 环境部署

`scripts/deploy.py` 使用 LuCI 自带的认证上传和授权 ubus `file.exec` 调用 `opkg-call`，不开放新的 SSH 端口：

```sh
export LUCI_HOST='http://你的路由器地址'
export LUCI_USER='你的管理用户名'
export LUCI_PASSWORD='你的管理密码'
python -I scripts/deploy.py luci-theme-yuos_1.0.0-43_all.ipk --activate
```

需要 Python 包 `requests`。密码仅从环境变量读取，不写入主题、预览或部署报告。`--activate` 使用 UCI `set → apply → confirm` 流程。请只对自己有权管理的设备使用。

### 回退

YuOS 不卸载 Edge2 或 Bootstrap。可登录后在系统语言与外观设置中选择原主题，也可执行：

```sh
uci set luci.main.mediaurlbase='/luci-static/edge2'
# 如果设备没有 Edge2：
# uci set luci.main.mediaurlbase='/luci-static/bootstrap'
uci commit luci
```

部署脚本回退到 Edge2：

```sh
python -I scripts/deploy.py --rollback
```

卸载 YuOS 时，若当前主题仍为 YuOS，包的 `prerm` 会先切回 Bootstrap；升级时不会触发回退。

## 预览与回归工具

```sh
# 从源码同步 CSS 后，离线渲染预览并测试交互：
cp luci-theme-yuos/htdocs/luci-static/yuos/cascade.css image/cascade.css
cp luci-theme-yuos/htdocs/luci-static/yuos/login.css image/login.css
cp luci-theme-yuos/htdocs/luci-static/yuos/login-light.js image/login-light.js
cp luci-theme-yuos/htdocs/luci-static/yuos/favicon.svg image/favicon.svg
python -I scripts/capture_preview.py

# 对已授权的测试路由器进行只读回归（登录/退出除外，不提交配置）：
python -I scripts/verify_browser.py --base http://你的路由器地址 --output .artifacts/verification
python -I scripts/verify_details.py
python -I scripts/verify_glass_login.py
```

浏览器工具需要 `playwright` 和 Chromium；可通过 `BROWSER_PATH` 指定本机 Chrome。Linux 可复制 `cp` 命令在 Windows 上也可用图形文件管理器完成。

## 验证范围

在 H3C NX30PRO、ImmortalWrt 21.02-SNAPSHOT、LuCI `openwrt-21.02` 上验证：

- 真实 WAN 地址、上下行采样、CPU、内存、温度和双频状态。
- 无线 AP 当前关联终端及信号。
- 1440px 桌面、390px 手机、深色、减少动画、抽屉键盘关闭、登录/退出。
- 实际导航中的概览及 25 个子页面（共 26 个页面）均返回 HTTP 200，无主题模板错误和页面横向溢出；概览只包含 YuOS 的连接状态、实时拓扑、指标卡与信息列表，原生 `status/index.js` 零请求。登录后的根路径跳转、直接访问及刷新均持续观察至少两个 5 秒轮询周期，确认原生状态面板不重新出现。
- 桌面、手机与深色模式均验证“操作 / 配置”和实时流量接口切换，只显示当前标签；登录 Canvas 在普通模式下持续变化，在减少动态效果模式下保持静态。
- 通信规则与网络接口全部协议提示默认隐藏，悬停或键盘聚焦显示；手机提示层不越界。桌面操作按钮同行，手机规则转为带字段名的列表；旧模板中的重复标题与原生隐藏按钮不显示。
- 概览、备份、防火墙、通信规则、网络接口、网络诊断、TurboACC、PassWall、软件包、实时流量、重启和定时重启共 12 个专项页面，在桌面、390px 手机和深色模式下逐页检查；覆盖区域单行、接口标题透明、诊断桌面三列/手机单列、插件标题内边距、手机标签换行与可见内容边界。
- 软件包容量与原生 `title` 一致并靠左显示，工具区保留四组原生控件，容量节点不重复；桌面表格和手机字段卡片均保留完整数据。只读回归覆盖“已安装 / 可用”切换、无匹配筛选与清除，未点击更新列表、安装、确认安装、上传、删除或保存 opkg 配置。
- 防火墙、网络接口、诊断、TurboACC、PassWall 和软件包仅调整展示层；回归没有执行诊断命令、更新软件列表、保存配置或改变插件运行状态。
- 从 1.0.0-41 升级到 1.0.0-43 时 YuOS 保持启用。

1.0.0-41 的串行回归记录了一次未登录根路径 HTTP 403，随后原生登录正常完成；26 个导航页面均返回 HTTP 200，页面级断言和专项浏览器断言通过，不将固件网络日志记为完全无错误。历史回归曾出现一次系统设置 HTTP 500 和固件自身接口 403/404，后续同页请求正常完成。

**TurboACC 兼容性：** 早期回归中，固件未注册 `luci.turboacc` ubus 对象时，原生 `turboacc.js` 会因缺失 `hasTCPCCA` 抛出 `split` 异常。YuOS 在页面顶部提供说明，但不拦截或修补第三方插件，也不伪造加速状态。1.0.0-40 的最终回归中该页面已能显示“网络加速设置”，未再出现此脚本错误；如果固件接口再次不可用，需安装匹配固件的 RPC 组件。

其他固件、插件和 LuCI 分支可能具有不同的 RPC 返回格式或页面结构，需要单独验证。

## 文件说明

```text
luci-theme-yuos/
├── htdocs/luci-static/yuos/        # 主题 CSS、导航脚本、favicon
├── htdocs/luci-static/resources/view/yuos/overview.js
└── luasrc/view/themes/yuos/        # LuCI 页头、页脚、登录模板
scripts/
├── build_ipk.py                    # 唯一构建实现
├── build.py                        # 构建兼容入口
├── deploy.py                       # LuCI 原生部署、激活、回退
├── verify_browser.py               # 授权设备只读回归
├── verify_details.py               # 表格、标签、提示层与响应式专项
├── verify_glass_login.py           # 登录宽度、动效、键盘与退出验收
└── capture_preview.py              # 离线预览渲染与交互检查
image/                              # 离线预览、截图、预览清单
build-manifest.json                 # 最终包 SHA256 与文件数
deploy-report.json                  # 最终目标安装与启用状态
```

主题代码与模板使用 Apache-2.0；LuCI、OpenWrt 和第三方插件分别遵循其原有许可。YuOS 为独立界面项目，与 Apple、小米、H3C 或 OpenWrt 官方无隶属关系。
