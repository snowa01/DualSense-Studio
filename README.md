# DualSense Studio

给 Windows 11 写的 PS5 DualSense / DualSense Edge 手柄管理与检测工具。

在电脑上用 PS5 手柄一直挺让人头疼的：索尼官方的 PC 配件工具基本只能升个固件，第三方工具配置项又散又旧；平时插上 USB 线系统还会把耳机声音抢走、手柄自带的小喇叭声音小得听不清、底部静音键在 Windows 上按了没反应、蓝牙用完还得傻傻长按 10 秒 PS 键关机……

所以干脆按 Windows 11 的设计规范自己做了一个桌面端管理器，平时缩在右下角托盘里安静干活，需要调参数的时候拿鼠标点或者直接用手柄都能操作。

<p align="center">
  <img src="docs/screenshots/dashboard-dark.png" alt="DualSense Studio 深色模式" width="49%" />
  <img src="docs/screenshots/dashboard-light.png" alt="DualSense Studio 浅色模式" width="49%" />
</p>

---

## 主要功能

### 1. 有线 / 蓝牙免驱识别 & 硬件检测
- 自动识别 USB 有线与蓝牙无线连接（蓝牙自动切到 `0x31` 扩展报告模式），支持热插拔。
- 实时读取固件版本、硬件版本号、蓝牙 MAC、电池电量与 3.5mm 耳机接入状态。
- 完整检测全部 19 颗物理按键、左右摇杆漂移与画圆误差、L2/R2 线性深度、双指触控板轨迹以及六轴陀螺仪姿态。

### 2. 手柄直接控制软件界面
- 软件窗口在前台时，可以直接用 DualSense 操控整个界面，不用切回鼠标：
  - `L1 / R1` 切换左侧页面
  - `十字键 / 左摇杆` 移动焦点、左右调滑块数值
  - `×` 确认点击，`○` 返回总览，`右摇杆` 上下滚动页面
- 切到「按键与传感器」页时不会卡住翻页；点进去（或按 `×`）进入**全按键锁定检测**后，所有按键都可以随便按着测，测完**长按 `○` 键 1.2 秒**退出锁定。
- 软件切到后台玩游戏时自动休眠，不会误触。

### 3. 自适应扳机 & 摇杆 / 震动调校
- 支持 DualSense 固件原生的 9 种自适应扳机效果（阻力、狙击墙、弓弦回弹、斜坡渐进、震动、机枪连射等），L2 / R2 可以分开调也能联动。
- 支持左右摇杆内外死区、4 种响应曲线（线性 / 精准 / 激进 / S 型），以及双马达波形震动测试。

### 4. USB 回报率一键调节 & 蓝牙模拟有线 USB 模式（500 Hz）
- **有线超频（125 / 250 / 500 / 1000 Hz）**：安装包内置微软认证签名版 `hidusbf (NoPatch)` 过滤驱动，Win11 开了内存完整性也能直接用，不用重启电脑；实测 1000 Hz 抖动约 0.02~0.05ms，支持一键恢复或彻底卸载。
- **蓝牙模拟有线模式（USB/IP + HidHide）**：拔掉线纯蓝牙连接时，配合开源的 [usbip-win2](https://github.com/vadimgrn/usbip-win2) 和 [HidHide](https://github.com/nefarius/HidHide)，软件会直接在本地虚拟出一个原生有线 USB DualSense（`VID 0x054C / PID 0x0CE6`，支持 **250 / 500 / 1000 Hz**，默认推荐 **500 Hz**），自动隐藏原蓝牙设备防止双输入，并实时双向转发 `BT 0x31 ↔ USB 0x01/0x02`（让只认有线手柄的 PC 游戏在蓝牙下也能原生识别 PS5 键位和自适应扳机）。

### 5. 手柄扬声器增强 & 4 声道触觉低音炮
- 支持直接调手柄硬件内置扬声器音量和功放增益（0 ~ +21 dB），解决小喇叭声音发闷、音量太小的问题。
- 搭配免费开源的 [Equalizer APO](https://sourceforge.net/projects/equalizerapo/) 可以做暖声 / 影院风格的参数均衡器（PEQ）调音，顺便把切掉的低频分流到手柄 Ch3/Ch4 双音圈马达，外放时握把会跟着鼓点一起震，听感会扎实很多。
  > 说明一下：这里的「Bose / 杜比风格」是用参数 EQ 模拟的听感取向 + 4 声道低通分频，并不是官方授权的商业杜比/Bose 驱动。

### 6. 解决 PC 日常痛点的智能助手
- **音频防抢占 & 一键切声卡**：插 USB 线后自动切回你日常用的耳机/音箱，也可以一键秒切 DualSense 4 声道外放。
- **实体静音键接管**：按下手柄底部静音键直接同步静音/恢复 Windows 麦克风，同时单次点亮/熄灭手柄橙色静音灯（不会引起灯条闪烁）。
- **按游戏自动切配置**：绑定游戏的 `.exe` 后，切进游戏自动套用对应扳机和音效，退回桌面自动切回默认。
- **触控板变桌面鼠标**：支持「按住 Create 生效 / 按住 L1 生效 / 直接滑动」三种模式，全屏游戏时自动暂停防误触。
- **蓝牙省电管家**：一键断开蓝牙关机（不用长按 10 秒 PS 键）、闲置自动休眠、低电量桌面弹窗提醒。
- **自动跟随系统白天 / 夜晚模式**：启动自动读取 Windows 11 当前深浅色主题并随系统实时切换，也支持在设置里手动锁定深色/浅色，配置文件支持 JSON 导入导出。

<p align="center">
  <img src="docs/screenshots/tester.png" alt="按键与传感器检测" width="49%" />
  <img src="docs/screenshots/audio-dsp.png" alt="4声道调音界面" width="49%" />
</p>

---

## 下载与安装

直接去右侧 **[Releases](../../releases)** 下载最新的 `DualSense-Studio-Setup-x.x.x.exe` 安装即可。

- **关于依赖说明：**
  - 绝大多数功能（识别、1000Hz 有线超频驱动、自适应扳机、按键检测、摇杆曲线、静音键、音频防抢占、触控板鼠标、蓝牙关机等）都**已经打进安装包里，装完直接用**，不需要额外装 Steam、DS4Windows 或 Node 环境。
  - 如果要使用「Bose / 杜比调音 & 4 声道触觉低音炮」这一页，需要额外装一个免费开源的 **Equalizer APO** 并在其设备选择器里勾选 DualSense 扬声器（只勾播放设备，不要勾麦克风）。
  - 如果要使用「蓝牙模拟有线 USB 模式」，需要额外装一下免费开源、带微软签名的 **usbip-win2**（以及推荐搭配 **HidHide** 防止游戏双输入）。不装的话原生蓝牙模式依然可以正常识别和使用。

---

## 常见问题

**Q：界面显示的电池电量准吗？**  
A：电量是直接从手柄主板电量芯片的 HID 报告实时读出来的，但索尼 DualSense 硬件本身只上报 `0 ~ 10` 共 11 个档位（每档约 10%），所以会看到 `85% / 95% / 100%` 这样跳动，这和 PS5 主机及 Linux 官方驱动是一致的。插着 USB 线满电时因为防过充保护电路，有时会在 85%（补电）和 100%（已充满）之间浮动，属于正常现象。

**Q：为什么没有做 RGB 灯条调色？**  
A：之前版本试过做常驻灯效，但 Windows 下频繁刷灯条包很容易和部分游戏或固件产生抢占闪烁，权衡下来还是稳定压倒一切，索性砍掉了灯条接管，只保留了单次触发、零闪烁的麦克风静音橙灯。

**Q：会被网游反作弊误报吗？**  
A：软件只走标准 Windows HID 和 CoreAudio 接口，不注入任何游戏进程，也没有宏、连发或自动瞄准功能。

---

## 本地开发与构建

环境要求：Windows 10/11 x64 + Node.js 20+

```bash
# 安装依赖
npm install

# 开发模式（Vite + Electron 热启动）
npm run dev

# 编译生产文件
npm run build

# 打包 Windows NSIS 安装包（输出在 release/ 目录）
npm run dist
```

---

## 致谢与声明

- 底层 HID 通信使用 [node-hid](https://github.com/node-hid/node-hid)
- 自适应扳机固件参数编码参考了 Nielk1 的 [TriggerEffectGenerator](https://gist.github.com/Nielk1/6d54cc2c00d2201ccb8c2720ad7538db) 与 Linux 内核 `hid-playstation` 驱动
- USB 回报率过滤驱动内置了 LordOfMice 的微软签名版 [hidusbf (NoPatch)](https://github.com/LordOfMice/hidusbf)
- 4 声道音频分频与 EQ 依托 [Equalizer APO](https://sourceforge.net/projects/equalizerapo/) 实现

本项目为独立第三方开源工具，与 Sony Interactive Entertainment Inc. 无关。「PlayStation」「DualSense」等商标归索尼互动娱乐所有。

本项目基于 [MIT License](LICENSE) 开源。
