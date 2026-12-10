# 桌面日历

一款为横放的 Android 手机设计的月历。月历、农历、节日、调休和每日一句都在本机计算；城市搜索和天气通过 Wi‑Fi 请求 Open-Meteo。不需要账号、定位、后台服务或开机自启。

**技术方案：** Kotlin 单 Activity + 本地 HTML/CSS/JavaScript WebView；minSdk 26、targetSdk 34、compileSdk 34。设置与界面分离，无需修改 Kotlin 即可调整城市、语录和样式。

## 从解压到安装

1. 在电脑上解压工程。安装 [Android Studio](https://developer.android.com/studio)（建议 Koala 2024.1.1 或更新版本）和 JDK 17；Android Studio 自带的 JDK 17 也可以。在 Android Studio 的 **Settings / Preferences → Build, Execution, Deployment → Build Tools → Gradle** 中选择 JDK 17。
2. 打开 Android Studio，选择 **Open**，选择解压后包含 `settings.gradle.kts` 的文件夹。首次同步需要网络，以下载 Gradle 和 Android 构建插件。
3. 通过 **Tools → SDK Manager** 安装 **Android SDK Platform 34** 和 **Android SDK Build-Tools 34.0.0**。等待 Gradle 同步完成；若提示缺少 SDK，按界面提示安装。
4. 可按下文修改 `app/src/main/assets/config.json`，保存后重新构建；也可保持上海的默认配置，安装后在页面设置城市。
5. 选择 **Build → Build Bundle(s) / APK(s) → Build APK(s)**（新版 Android Studio 可能叫 **Generate App Bundles or APKs → Generate APKs**）。完成后点击提示中的 **locate**，或找到 `app/build/outputs/apk/debug/app-debug.apk`。
6. 将 APK 传到手机并打开安装。HyperOS 若提示不允许从文件管理器安装应用，请按系统提示临时允许该来源，安装后可关闭该授权。打开「桌面日历」，将手机横放在稳定的支架上，保持充电线不受拉扯。

也可在工程目录使用命令行（先安装 JDK 17、Android SDK 34，并设置 `ANDROID_HOME`）：

```bash
./gradlew assembleDebug
```

Windows 使用 `gradlew.bat assembleDebug`。如已连接并授权 Android 调试设备，可执行 `adb install -r app/build/outputs/apk/debug/app-debug.apk`。上述 APK 是自动签名的 **debug** 包，适合自行安装，不用于应用商店发布。不同电脑的 debug 签名可能不同；如果覆盖安装提示签名不一致，须先卸载旧包再安装，卸载会清除应用数据。

## 设置城市和查看日期

在台历右上角点击**定位图钉图标**设置城市，输入城市名称并点击搜索，然后从列表中选择包含正确省份、国家的结果。搜索需要联网；选中后应用会保存城市及经纬度并立即更新天气，重启应用仍会保留。搜索失败时会提示检查网络，不会改变已选城市。应用不会获取 GPS 或申请定位权限。

顶部数字时钟按手机系统时间每秒更新。点击右上角的**时钟图标**可切换到黑底大数字时钟，时、分、秒变化时有翻页动画，秒数显示在右下角；点击**日历图标**回到月历。点击日历上的日期可在右侧查看该日的公历、农历、节日及休班标记；使用月份标题旁的左右箭头切换月份，点击「今天」回到当前日期。每日一句始终以**实际今天**为准，不会随查看的日期改变。

## 修改默认配置

编辑 `app/src/main/assets/config.json`，注意保留 JSON 格式；修改后需重新构建并安装 APK：

```json
{
  "cityName": "上海",
  "latitude": 31.23,
  "longitude": 121.47,
  "weekStartsOnMonday": true,
  "showAdjacentDays": true,
  "showDailyQuote": true,
  "weatherRefreshMinutes": 45
}
```

`cityName` 为首次使用的默认城市，`latitude`、`longitude` 为十进制度经纬度；请一并更改为同一个城市。页面中已保存的城市优先于此默认配置；可通过页面重新选择，或清除应用数据恢复默认城市。`weekStartsOnMonday` 为 `false` 时周日开头；`showAdjacentDays` 控制是否显示上月、下月日期；`showDailyQuote` 控制语录显示；`weatherRefreshMinutes` 必须为 30–60 分钟。配置无效会在界面显示错误，不会静默使用其他城市。

天气仅在前台请求；回到前台时若上次请求已超过间隔则立即更新，失败显示「天气暂不可用」。城市搜索词及选择的经纬度分别发送给 [Open-Meteo](https://open-meteo.com/) 的地理编码和天气接口，请遵守其服务条款。未联网不影响本地月历。

## 节假日数据如何更新

`app/src/main/assets/holidays/` 已内置 **2025、2026、2027** 年大陆全国性节假日安排，包括假期内每一天以及补班日；一般周末不额外标记「休」。它们表达国务院公布的**放假安排**，假期中的每一天不一定都是法定计薪假日；各地、行业或单位另行安排不在此范围内。

每年国务院公布下一年安排后：

1. 参考[中国政府网](https://www.gov.cn/)当年的正式通知，新增 `app/src/main/assets/holidays/holidays-年份.json`。可用已有文件复制改写，或使用下述来源的对应年份数据，并核对官方通知中所有放假日期和补班日期。
2. 保留以下结构。`year` 是数字，`region` 固定为 `CN`；`dates` 中每个日期仅出现一次，日期必须属于该年。`name` 为节假日或补班名称；`type` 为 `public_holiday`（「休」）或 `transfer_workday`（「班」）。其他来源字段可保留，应用只读取这三个日期字段。

   ```json
   {
     "year": 2028,
     "region": "CN",
     "dates": [
       { "date": "2028-01-01", "name": "元旦", "type": "public_holiday" },
       { "date": "2028-01-02", "name": "元旦补班", "type": "transfer_workday" }
     ]
   }
   ```

   **上例仅用于解释格式，不代表 2028 年实际放假安排。** 请逐日填写官方公布的完整放假区间和补班日，不要把该示例直接作为真实数据使用。
3. 文件名和年份一致即可自动加载，不必修改代码或清单。重新构建、安装 APK。缺少文件或文件格式无效时，月历仍显示，但会明确提示该年份的调休数据缺失或无效；跨年显示相邻日期时也会检查相邻年份。

数据源：[holiday-calendar 中国数据](https://github.com/cg-zhou/holiday-calendar/tree/f1df4fd27767202eb2cf24ca32c8dec534a64159/data/CN)，参考国务院办公厅 [2025 年通知](https://www.gov.cn/zhengce/content/202411/content_6986382.htm)、[2026 年通知](https://www.gov.cn/zhengce/content/202511/content_7047090.htm)、[2027 年通知](https://www.gov.cn/zhengce/zhengceku/202611/content_7085102.htm)。节假日政策可能调整，更新时以最新官方通知为准。

## 运行、常亮与安全

- 仅在 Activity 的 `onResume` 设置 `FLAG_KEEP_SCREEN_ON`，在 `onPause` 清除。按 Home、切换应用或退出后，熄屏由系统原有设置决定；应用不修改系统充电常亮设置，也不申请或持有 `WAKE_LOCK`。如果系统本身开启了充电常亮，后台能否熄屏仍由系统设置决定。
- 隐藏状态栏与导航栏；从屏幕边缘滑动可临时显示系统栏。按返回键退出。屏幕只支持横屏；前台每秒检查系统时间，跨日时更新今日高亮、农历和语录；如正在查看今天则自动切换到新的一天，正在查看其他日期时保留该选择。从后台返回立即检查日期和天气缓存。
- 验收时在手机系统中先设置正常的屏幕超时，打开台历并等待数分钟确认前台不熄屏；按 Home 后在系统超时时间内确认可以熄屏。需在目标红米 Note 12 / HyperOS 真机验证，不能仅凭模拟器判断。
- HyperOS 的「应用省电 → 无限制」仅是可选的后台进程管理设置，菜单名称可能随系统版本变化；它**不是常亮所需权限**，也不会让此应用在后台保持亮屏。V1 不要求后台运行。
- 月历和精简时钟均采用黑底；长时间在 OLED 上固定显示仍可能产生残影：请使用中低亮度并适时休息或更换画面。长期插电请注意设备散热及电池健康。

## 代码结构与维护

| 路径 | 用途 |
| --- | --- |
| `app/src/main/java/cn/desklunar/calendar/MainActivity.kt` | 横屏、沉浸式系统栏、前后台常亮和本地资源加载 |
| `app/src/main/assets/index.html`、`style.css` | 页面结构与样式 |
| `app/src/main/assets/app.js`、`calendar.js` | 数字时钟、日期选择、城市设置、天气、农历和月历逻辑 |
| `app/src/main/assets/config.json`、`quotes.json` | 默认配置和 62 条本地原创英文美句；页面选择的城市保存在应用本地存储 |
| `app/src/main/assets/holidays/` | 每年假期和调休数据 |
| `tests/calendar.test.js` | Node.js 内置测试，运行 `node --test tests/calendar.test.js` |

## 许可证与第三方

- 本工程采用 [MIT License](LICENSE)。
- [6tail/lunar-javascript 1.7.9](https://github.com/6tail/lunar-javascript)，MIT，已内置源文件和[许可证](app/src/main/assets/licenses/lunar-javascript-LICENSE.txt)，用于农历、闰月与传统节日计算；没有手写闰月表。
- [cg-zhou/holiday-calendar](https://github.com/cg-zhou/holiday-calendar)，MIT，[许可证](app/src/main/assets/licenses/holiday-calendar-LICENSE.txt)，提供上述逐日节假日和调休数据。
- [Open-Meteo](https://open-meteo.com/) 提供天气数据，使用无需密钥的接口；请参阅其服务条款。每日一句为原创英文美句。
