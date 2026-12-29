# Changelog

## Unreleased

## 0.21.7

同步上游至 waze-on-cluster 0.21.6 与 cluster-render 0.11.6：支持 iDrive 8 高配仪表（CarPlay 23.12.3）在 5 GHz 下提供仪表地图、忽略无效 HUD 尺寸/位置参数并在重连或重试后正确上报与清除错误、加固日志/恢复/preload 稳定性，并配合 cluster-render 0.11.6 优化 iDrive 7 地图拖动色彩稳定性与场景槽位切换；保留本 fork 的 CarLife 裁切/非地图页保帧/车道条、简洁 HUD、捕捉到期自动保存日志及默认关闭的 CarPlay 多布局开关。

## 0.21.4

同步上游至 waze-on-cluster 0.21.3 与 cluster-render 0.11.3：新增托管式转弯卡片、解码地图帧共享接口（并在 CarLife 非地图页期间屏蔽发布以避免非地图画面泄露）、Android Auto 2.4 GHz 720p 支持、Save logs 进程状态统计、ID7 渲染器稳定性与恢复改进，以及 DLT 捕捉简化和多项审计修复；保留本 fork 的 CarLife 裁切/非地图页保帧/车道条、简洁 HUD、捕捉到期自动保存日志及默认关闭的 CarPlay 多布局开关。

## 0.19.3

放大简洁 HUD 各风格（巡航与导航）限速标牌内的数字字号：1–2 位数由 21 增至 27，3 位数由 17 增至 20，同时取消 `Math.min(1, d / 44)` 缩放上限使字号随圆牌直径等比缩放，并微调风格 2 限速标牌位置（`422, 32 -> 418, 34`）。

## 0.19.2

`patchd` 状态新增 `carplay_layouts_effect` 字段：关闭「CarPlay 多布局模式」但运行中的 `carplay` 仍声明多布局时，若进程加载的仍是旧版 `libwocpatch.so` 则上报 `restart`（并允许执行重启命令），否则上报 `next_connection`；开启多布局且当前处于已禁用的 CarPlay 会话中时上报 `next_connection`。

## 0.19.1

同步上游至 waze-on-cluster 0.19.1：支持 iDrive 7 转向卡片大小调节（75%–150%），串行化 CarPlay 视图上报并在频繁断连自动关闭同屏视图时保持状态完整，优化 Android Auto 显示配置校验复用；保留本 fork 的 CarLife、简洁 HUD 及默认关闭的 CarPlay 多布局开关。

## 0.18.8

新增 CarPlay 仪表多布局模式（1920×720）总开关，默认关闭：未开启时保持 CarPlay 原生单区域尺寸（1088×480），避免百度地图等在 CarPlay 第二屏及 ID7 仪表盘上出现缩放或裁剪异常；支持通过 `patchd` 命令（`carplay-layouts`）与持久化配置按需开启，下次连接手机生效。

## 0.18.7

修复简洁 HUD 巡航模式在投屏帧尚未出流或超过 60 秒过期、但车机原生接口（`Guidance.currentLaneGuiding`）已下发巡航车道时只显示车道却不查询当前路名的问题：只要存在投屏帧或车机巡航车道，就同步查询并显示当前道路名；无车道且投屏断流时仍保持整体收起清屏。

## 0.18.6

同步上游至 waze-on-cluster 0.18.5：支持 CarPlay 仪表盘地图颜色切换（自动/浅色/深色）、两块屏幕显示相同 Apple Maps 视图、CarPlay/Android Auto 动态地图布局切换与 CarPlay 原生地图转向卡片安全区切换、断流自动请求恢复画面、转向卡片跟随 iDrive 12/24 小时制、iDrive 8 实验性 HUD 地图及更快的兼容性检测；保留本 fork 的 CarLife 仪表投屏与封面防闪烁、简洁 HUD 模式、普通 HUD 边缘羽化及转向卡片默认关闭。

## 0.16.15

同步上游至 waze-on-cluster 0.16.9 / cluster-render 0.9.11：保存日志新增 `wifi-power.txt`，记录本次开机内 connman 开关 Wi-Fi/P2P 与 P2P 启动失败、Wi-Fi 芯片驱动故障首尾日志及车机网络上行抢占 Wi-Fi 记录，便于排查无线 CarPlay/Android Auto 断连；配套 cluster-render 0.9.11 在 iDrive 7 上支持仪表断联降级记忆（含重启持久化）、逐秒 TCP/心跳链路探针日志，以及仪表响应变慢时自动降速并随恢复提速。

## 0.16.14

简洁 HUD 电子眼与标志牌更新：重绘高分辨率矢量版百度地图监控摄像头图标，并统一全部风格（导航与巡航）限速牌与电子眼图标的圆形标志底座（外径、红圈比例与色值、白底完全一致）；新增百度投屏「被拍」（如「多人被拍」红绿灯/压实线/应急车道抓拍）识别模板，并修复 YUV420p 色度抽样下胶囊卡片 1px 弧边并入文字行导致的漏检；纯文字「被拍」/「抓拍」提醒在存在当前限速时也会覆盖限速牌位置闪烁提示（数字限速电子眼仍优先显示）。

## 0.16.13

修复简洁 HUD 在同一路段途中频繁误判路口切换导致进度条反复归零的问题：从切换判定中移除单调递增的 `maneuverId` 与中途会改写的 `instruction`，改为仅在转向方向或环岛出口变化、非空下一条路名变为另一非空路名、同方向距离突增（`>= 10 m`，临近路口 `<= 10 m` 时 `>= 8 m`）或 1 秒内异常骤减（`< 1000 m` 时 `>= 40 m` 且超过正常车速阈值，`>= 1000 m` 时 `>= 200 m` 以过滤整百步进）时判定为真实切换，并在诊断日志中记录实际触发原因。

## 0.16.12

修复简洁 HUD 切换路口立即重绘时红绿灯、限速、电子眼、车道及当前路名短暂闪空的问题（立即重绘同步保留上一次已确认的提醒与当前路名缓存）；路口切换诊断日志补充具体变动字段（`changed=...`、`id`、`roadLen`、`instLen`，不写入路名原文），便于定位同一路段中途误触发的原因。

## 0.16.11

优化简洁 HUD 路口切换延迟：主循环与原生 SOME/IP 引导查询间隔由 500 ms 降至 250 ms（路名/车道/目的地辅助查询由 1000 ms 降至 500 ms），切换路口时立即同步绘制新转向与距离而不再等待投屏帧识别；HUD 图层帧率上限由 2 fps 提升至 5 fps（配合脏矩形增量传输控制带宽），保持电子眼提醒 500 ms 闪烁节奏不变；并在每次路口切换时记录转向与距离日志以便定位延迟来源。

## 0.16.10

CarPlay 仪表第二屏默认安全区下移（本 fork 相对上游的实验性改动，原版默认值为 `8x368+534+72`，现改为 `8x240+534+200`）：车标垂直中心由 `y=256` 下移 64 px 至 `y=320`，前方地图可视视野增加 25%，让百度地图前方红绿灯更早进入第二屏画面，缩短简洁 HUD 红绿灯显示延迟；更新安装后补丁会自动按新安全区重新生成，下次重连 CarPlay 或重启车机后生效。若实车效果不佳，可通过 `--safe 8x368+534+72` 单车临时恢复或直接回退本次提交还原至上游默认值。

## 0.16.9

同步上游 0.16.7（PR #390）：当 BMW 原厂导航处于路线引导状态时，自动隐藏仪表盘与 HUD 上的投屏地图以显示原厂地图与路线，引导结束后自动恢复；CarPlay / Android Auto 手机导航不会触发隐藏。

简洁 HUD 风格 1（导航与巡航）布局调整为更贴近原厂风格：红绿灯移至左上原限速牌位置（巡航多灯从左向右排布，视野更宽敞），限速牌/电子眼下移至左下原车速度表横线上方并与红绿灯左对齐，导航与巡航保持同坐标零跳动，多车道时自动避让左下限速牌；同时优化红绿灯盘内箭头对比度，绿灯/黄灯高亮底盘改用深色箭头以提升白天 HUD 辨识度。

## 0.16.8

同步上游至 waze-on-cluster 0.16.6 / cluster-render 0.9.7：仪表地图移动时仅发送变化块并在带宽紧张时分阶段恢复清晰度，CarPlay/Android Auto 仪表地图默认限帧 30 fps 并跳过多余转换与过时帧；新增纯内存逐秒采样日志（`samples.log`）与音频卡顿 DLT 诊断（无线会话期间临时拉高 Cinemo 日志级别）；iDrive 7 保留 Android Auto TCP 接收缓冲自动调优、并行化关机服务检查，并修复安全带警告后原厂转向框不再隐藏的问题。

## 0.16.7

简洁 HUD 风格 1 接入 OAP 应用内「HUD 字号」设置（90%–150%，默认 100%）：导航与巡航整体支持实时等比缩放（缩放系数 0.95x–1.25x），无需重新发版即可在车上实时微调大小；同时将分割线上方整体内容适当下移更贴近基准白线，并放大转向箭头、导航路名、车道箭头及底栏当前路名与 ETA 字号，150% 最大字号下仍确保画布底缘不裁切。

## 0.16.6

简洁 HUD 电子眼提醒图标更换为百度地图风格（红圈白底 + 黑色斜向枪机监控摄像头，带指示白点、镜头罩与支架）。

修复 CarLife 巡航模式蓝色车道识别的顶部误报：要求候选车道条顶边不贴着画面上边缘（`minTop >= 6`），避免 1:1 裁切后顶部露出的测速环蓝色弧线被误判为车道。

## 0.16.5

微调风格 1 导航与巡航底部白线及底栏文字纵坐标，由 `barY=204 / rowMid=223` 上移 2 个安全区单位至 `barY=202 / rowMid=221`，精确齐平实车原厂 HUD 车速上方白线。

## 0.16.4

导航风格 1 底部进度条下移 6 个安全区单位（`barY: 198 -> 204`）、线条略收细至 `3` 并微调底栏路名与 ETA 纵坐标（`rowMid: 219 -> 223`），与实车原厂 HUD 车速上方白线平齐。

风格 1 巡航模式改为与导航模式像素级对齐布局：限速/电子眼（左上 `cx=34, cy=44, d=44`）、红绿灯（右上 `cy=44`）、车道（居中 `top=124`）、底部白色基准线（`x=144..441, y=204, h=3`）与当前路名（`rowMid=223`）和导航保持完全一致，左下角留空给原车车速，巡航与导航切换时无跳动。

红绿灯图标升级为高饱和实心彩灯盘（36px，三灯巡航自动缩至 30px）+ 纯白粗箭头，风格 1 导航与巡航倒计时同步放大至 32pt 纯白加粗字体（三灯巡航 25pt），提升白天前挡 HUD 辨识度。

## 0.16.3

简洁 HUD 字库改回原车 `BMWTA-BDCN`（数字/西文）加 `NotoSansCJKsc-Regular`（中文），和 0.15.9 一致。

## 0.16.2

导航风格 1 改用单地平线布局：转向距离进度条下移与原车 HUD 车速上方白线平齐，左下角留空给原车车速显示，当前路名与 ETA 移至车速右侧同一行；同时去掉风格 1/3 主转向距离数字的描边加粗，上方转向、目标路名与车道区间距更舒展。

同步上游至 waze-on-cluster 0.16.1 / cluster-render 0.9.4 / robertn_waze_cluster 0.7.1：仪表转向卡片新增中/日/韩等多语种字库（中文路名不再显示 ????）、支持从 CarPlay/Android Auto 手机原生引导读取转向（含安全防崩检查）并在仪表显示区屏蔽转向卡片时给出提示；cluster-render 0.9.4 修复 ID7 车机重启后仪表地图偶发黑屏并补齐 RAMSES 诊断日志。

简洁 HUD 字库改回开源的 Source Han Sans SC Medium（SIL OFL 1.1，许可随包安装在 `LICENSE-OFL-1.1.txt`），不再使用原车的 `BMWTA-BDCN`；数字和西文的字形会和 0.15.9 不同。

## 0.15.9

CarLife 巡航模式从地图画面识别蓝色车道条，简洁 HUD 优先显示画面识别到的车道并补齐「左转+掉头」组合箭头；巡航状态车道箭头颜色提亮为纯白，提升前挡显示清晰度。

简洁 HUD 字库切换为原车 `BMWTA-BDCN`（数字/西文）与 `NotoSansCJKsc-Regular`（中文），风格与原车 HUD 车速显示一致。

## 0.15.8

导航风格 1 调整：车道区更紧凑，车道之间的虚实线和推荐绿线更细；底部进度条加亮点，颜色更清楚；限速牌和红绿灯上移与路名对齐；出口牌居中并带黄色边框。巡航、风格 2 和风格 3 的外观不变。

简洁 HUD 的车道识别区分掉头和左转：掉头的左侧箭头纵向跨度更大，并且和主杆之间是空的。

## 0.15.7

简洁 HUD 的字体换成 HarmonyOS Sans SC Medium（汉字和数字都用它，原来是思源黑体加 PingFang 数字）。导航的 ETA 和路名字号加大到 20（原来 17），颜色改为白色，不再是灰色；路名和 ETA 的位置对齐到同一行。限速牌的数字按实际字形上下居中。需在车上确认字形和位置。

## 0.15.6

CarLife：

- 分屏右侧地图改为 1:1 像素裁切（1088×480），不再放大，地图更清楚；代价是窗口更大，地图显示得比以前小一些，测速环的下缘可能露出一小段。
- 分屏时车道条带直接从解码画面导出，简洁 HUD 的车道识别用它；每秒最多探测一次地图卡片，即使画面少也会更新。
- 简洁 HUD 的汉字用思源黑体，数字和符号仍用 PingFang；路名字号减小（有车道灯时 22，否则 24），不再加粗。

## 0.15.5

简洁 HUD 的字体换成思源黑体 SC Medium（原来是 PingFang SC Medium），汉字和数字的字形不同，显示效果需在车上确认。

## 0.15.4

简洁 HUD 刷新时只上传画面中变化的区域（例如红绿灯倒计时跳秒约 25 KB，原来每次整帧约 1.5 MB）；连上、重连、重新显示时仍先发整帧，变化面积超过四分之三时也发整帧，显示效果不变。HUD 取帧标记为 CarLife 的条件加上「CarPlay 第二屏未连接」。

## 0.15.3

CarLife：

- 全屏导航时左上角车速圈位置更靠上，原来会被误判成非地图页，仪表地图停在旧画面几分钟；现在能正确识别为全屏地图。
- 非地图页保留最后一帧地图画面最多 15 秒，之后改显示原车地图，误判时也不会长时间停在过期画面上。
- 分屏右侧是导航画面（没有搜索框、车在卡片中间）时，裁切改为居中，车在仪表中间；巡航画面仍靠右裁切。
- 简洁 HUD 从百度导航卡片识别车道箭头（含单车道的组合箭头），只在车机没有车道数据时补上，连续两帧一致才显示；只对 CarLife 画面识别。

转向卡片默认关闭（原来默认在地图上方，中文路名会显示成 ????）；在应用里选过位置的，按应用里的选择。

## 0.15.2

同步上游到 waze-on-cluster 0.15.1 / cluster-render 0.9.2：

- 仪表地图上新增转向卡片，显示下一个转向、到达时间和剩余时间（BMW 导航和 CarPlay 导航时）；默认在地图上方，可在应用里改到箭头下方或关闭。Android Auto 下默认不显示，选了位置才显示。
- CarPlay 的 Apple 地图、Google 地图、Waze 和 Yandex 地图把车的箭头放在仪表地图中间。
- 仪表和 HUD 同时显示地图时，HUD 地图在仪表等待上传时改为压缩块传输，仪表地图帧率更高。需要 cluster-render 0.9.2。
- 保存日志多收集一个 `kombi-net.txt`（车机到仪表的网络状态）；写到车机闪存的日志限速为每秒 512 字节。
- 启动检查、日志保留改为上游的原生程序（`woc-recovery`、`woc-journal`）。

本 fork 保留：崩溃监控（`waze-on-cluster-recovery.service`）仍用 `recovery.js` 的监控，不用上游只监控 carplay 和 aapd 的原生 `woc-recovery`，这样 CarLife 首次崩溃时仍会立即撤下内存补丁。CarLife 的裁切、非地图页保留最后一帧和简洁 HUD 的改动不变。

## 0.14.45

导航风格 1 改为中心焦点布局：转向大箭头和距离放在中间，限速和测速在左，红绿灯在右，路名和出口牌居中；车道单独占一行，底部是细进度条，左边显示当前道路，右边显示 ETA。

巡航模式改为两层布局：车道更大，独立放在底栏路名上方居中；红绿灯去掉底框，只保留图标和数字。

## 0.14.44

CarLife 分屏右侧地图卡片改为右对齐的 80% 宽裁切窗口，车更靠近仪表中间，并去掉顶部的车速圈和搜索栏、底部的路名条。分屏左侧和全屏的裁切不变。

## 0.14.43

CarLife 全屏导航和巡航时，仪表地图固定按 80% 显示（裁地图中的 1360×600），并以车为中心裁切，车在仪表画面中间偏下，不再偏到右侧；分屏保持卡片原来的大小。去掉 0.14.42 的全屏地图大小设置（`carlife_scale_pct`），`map.state.conf` 里留下的这一行会被忽略。

## 0.14.42

CarLife 只在百度地图的导航或巡航画面（全屏、地图在左、地图在右）投到仪表和 HUD 地图：以地图左上角的车速圈确认是地图画面。切到设置、桌面、音乐等非地图页面时，仪表和 HUD 地图保留最后一帧地图画面，不再投出这些页面；切回地图后连续两次确认再恢复跟随。还没有可保留的地图画面时（例如 CarLife 一连上就在设置页），显示原车画面。

新增 CarLife 全屏地图在仪表上的大小设置：91%（默认）、85%、80%，比例越小显示的范围越大。只在全屏地图时生效，分屏卡片保持原样；由 OAP 应用保存在 `map.state.conf`（`carlife_scale_pct`），切换后约 3 秒内生效。

## 0.14.41

CarLife 全屏导航时，仪表不再缩小显示整屏画面，改为以地图中心裁出与仪表比例一致的一块（1196×528），地图在仪表上的大小与分屏时一致，也不再带进百度的转向卡片、速度圈和按钮栏。

## 0.14.40

简洁 HUD 红绿灯图标统一为彩色圆环：带方向的灯在环内画同色箭头，不带方向的灯在环内画实心亮点；巡航和风格 2 的倒计时数字改为与灯同色，巡航胶囊略加宽，路名自动左让。

## 0.14.39

CarLife 切到音乐等非地图页面、只在顶部显示导航浮窗时，仪表地图自动暂停并退回原厂画面（连续两次检测一致才切换），切回地图后自动恢复；期间简洁 HUD 继续取帧。简洁 HUD 在没有地图红绿灯卡片时，读取顶部导航浮窗里的红绿灯倒计时。

## 0.14.38

简洁 HUD 识别并排的多盏方向红绿灯（左转、直行、右转），逐盏两帧确认；巡航时在右侧并排显示，导航时优先显示与当前转向对应的那一盏；绿灯无倒计时的「注意」也会显示。CarLife 裁切默认改为 `1920x720:auto`：约每 1.5 秒检测一次地图卡片（右侧分屏、左侧分屏、全屏），连续两次一致才切换，检测失败时退回 `706,84,1200,528`；CarPlay 和 Android Auto 的裁切不受影响。

## 0.14.37

修复 CarLife 仪表地图花屏：在 OAP 中途打开开关时，CarLife 早已发过的 SPS/PPS 现在也会被缓存并补在第一个关键帧前面，缺参数集时不再推送关键帧；FIFO 管道从 64 KB 加大到 1 MB，1920×720 关键帧不再被截断。按实测截图更新 CarLife 裁切：右侧分屏默认 `1920x720:706,84,1200,528`，左侧分屏与全屏预设同步更新。CarLife 关键帧采样改为默认关闭（`carlife_sample_path` 留空），需要时手动设置路径即可开启。

## 0.14.36

同步上游 0.14.27–0.14.29：开机恢复在正常开车和 Store 重启后保留补丁（CarPlay/Android Auto 开机失败阈值改为已验证 5 次、试用 3 次）；Android Auto 崩溃重启后保留触控和旋钮输入；按车机自身软件发布的位置读取仪表编码；不支持没有 vsomeip 3 的车机软件。CarLife 保持更严格的开机失败阈值（试用 1 次、已验证 2 次），并按上游方式用 recmgr 崩溃表识别没有关机记录的复位。

## 0.14.35

新增 CarLife 关键帧自动采样：CarLife 出流后每 5 秒抓 1 帧完整 1920×720 关键帧，上限 5 分钟 / 60 帧 / 10 MB，存放在内存盘 `/run/waze-on-cluster/carlife-samples.h264`；保存日志时原样打进 `woc-logs-*.tar.gz`，便于离线分析裁切区域。这些帧是未脱敏的主屏画面（含地图与位置），分享日志包前请留意；`carlife_sample_path` 留空即关闭采样。

## 0.14.34

CarLife 仪表投屏改为免重启实时开关：通过 `patchd` 读写状态标志文件，由 OAP 应用内的 CarLife 分区一键开启/关闭（封面防闪烁保持常开）；同步将默认 `carlife_src_crop` 修正为等比 `1076×476`，并修复多规则裁剪日志打印。

## 0.14.33

修复 0.14.31/0.14.32 实车上 CarLife 收到封面更新后主线程被自带 Seccomp 白名单以 `SIGSYS` 杀掉、30 秒看门狗超时重启车机的问题：移除不在 CarLife 白名单内的 `msync` 与 `fchmod`，改用白名单内的 `access` + `strnlen` 与 `chmod`；同步修正 `VideoPlayerStub` 四个视频钩子的 `int` 返回值透传，并在构建阶段加入导入符号白名单自检防止复发。

## 0.14.32

修复 0.14.31 实车上 CarLife 挂起、连崩导致车机重启的问题。CarLife 内存旁路库里所有钩子的自旋锁改为非阻塞「拿不到就跳过」：CarLife 的通道运行在实时优先级（PREEMPT 内核），原来的忙等自旋会让被抢占的持锁线程饿死高优先级线程（优先级反转），30 秒喂不了看门狗被强制中止。新增 recmgr 门禁：recmgr 本次开机还没加载 CarLife 的重启白名单时（装机那次开机）不启用旁路，CarLife 跑原厂并推迟到下次开机，避免崩溃无保护触发车机重启。H.264 视频旁路改为默认关闭，仪表封面防闪烁保持开启。

## 0.14.31

CarLife 仪表地图投屏与封面防闪烁：通过同一 `LD_PRELOAD` 内存库非阻塞旁路 CarLife 主屏 H.264 视频流至仪表解码管线，新增独立 `carlife_src_crop`（默认裁分屏右侧地图区，支持分屏左/右与全屏预设且不干扰 Android Auto 裁剪）；同时去重 CarLife 音乐封面路径，解决歌词更新导致的仪表封面闪烁。沿用 CarPlay/Android Auto 同级 `recmgr` 白名单与启动试用期/崩溃回滚保护。

CarLife 的 DLT 导航诊断只留带载荷的转向和电子眼行，略去 1Hz 转发包装，保留时长从约 1 分钟拉长到约 6 分钟，更容易抓到电子眼与限速。

## 0.14.30

同步上游 0.14.25–0.14.26 与 cluster-render 0.8.19–0.8.21：时钟回拨时补丁与启动恢复仍按白名单放行(需 mgu-deploy 0.8.35)；F 系 HUD(480×240)自动适配;cluster-render 新增 cutout、服务消失前 30 秒日志与 iDrive7 计时防护。

CarLife 的转向和电子眼引导行在 DLT 诊断里单独留存，不被其视频解码日志挤掉。

## 0.14.29

CarLife 诊断仅保留 DLT 日志，保存日志时不再打包程序文件或收集进程、USB 与网络信息。

## 0.14.28

保存日志时只读收集百度 CarLife 的进程、程序文件、服务、日志、USB 和网络情况，以及 DLT 里 CarLife 的行，为以后支持 CarLife 仪表地图做准备。CarLife 的程序文件压缩后放进日志包，总量不超过 6 MB。

简洁 HUD 绘制箭头时仅扫描裁剪区，复用扫描行和投屏识别缓冲，并减少整帧像素拷贝，并清理未触发的路口图与通道探测代码。

## 0.14.27

普通 HUD 地图的顶部羽化宽度减半，顶部的转向箭头和距离更清楚。

## 0.14.26

简洁 HUD 记录定位通道的字段和有效性，不写入经纬度或路名。新增路段查询被拒绝或超时时退回基础查询。

简洁 HUD 在车机提供的路段转角与转向指令一致时绘制驶入和驶出路径，其他情况沿用原来的箭头。终点距离未知时，结束导航不再因下一转向距离很近而显示方格旗。

## 0.14.25

同步上游 0.14.22–0.14.24，降低视频解码、缩放和日志采集的资源开销，修复 ID7 视频队列计时和冷启动校时前的恢复判断。

简洁 HUD 直接用实车认可的方式查询导航，少一次失败的请求。原生导航接管后停止 Maps on cluster 的导航查询。当前车道和转向位置差 25 米以内时视为同一路口，减少车道时有时无。

## 0.14.20

调整环岛箭头，出口编号 1–9 显示在圆孔内。即将抵达终点时显示方格旗，确认到达后保留旗帜和到达提示。

诊断捕捉满五分钟自动停止后，车机后台会保存日志压缩包，可以稍后在「日志」页面下载。

## 0.14.19

简洁 HUD 改用和 Maps on cluster 相同的方式向车机查询导航转向，开始导航后不用再等 Maps on cluster 连上才进入导航显示。

修复一条车道同时能走三个方向、或方向组合不常见时，车道箭头缩成几个很小的箭头挤在左上角。现在只画一个满格箭头，优先显示要走的方向。

## 0.14.18

合入上游视频优化，地图不可见时每秒只生成一张画面，返回时显示最新帧。简洁 HUD 仍可从完整的 CarPlay 帧识别巡航和导航提醒。

羽化和简洁 HUD 设置沿用驾驶员档案，写入时核对当前档案。

修复地图降到每秒一帧时简洁 HUD 跳过略早到达的画面，减少红绿灯、限速和抓拍提醒闪灭。简洁 HUD 服务与地图输出使用车机同一调度组。

## R·仪表导航版本历史

## 0.14.17

简洁 HUD 日志新增导航查询诊断：应用端每次导航查询的事件数、事件类型和不可靠事件数在变化时记录，查询中断 3 秒以上、因原生已有数据而暂停时也记录；定位街道名兜底的查询结果单独记录。

简洁 HUD 收到导航引导后先提交首帧，随后补上当前路名和投屏提醒。日志记录首帧生成时刻。

收紧简洁 HUD 风格 2、3 导航时主箭头与转向提示、目标路名和车道之间的留白。

简洁 HUD 连续两帧从百度投屏读到“抓拍”且没有限速牌时，在限速的位置闪烁相机图标。读到限速时沿用原有显示。巡航时给数字电子眼的小牌预留空间，避免贴住路名。导航数据暂时停更时仍会确认新提示，已确认的图标按定时器闪烁。

日志压缩包文件名和 `incidents.txt` 采用北京时间（UTC+08:00）。`time.txt` 同时列出两种时区，旧版 UTC 压缩包仍可下载。

## 0.14.16

放大简洁 HUD 巡航时的车道箭头并拉长分隔线，多车道仍按可用宽度自动调整。

修复巡航时 HUD 一阵一阵消失。仪表投屏帧过期时只清掉从画面识别的红绿灯、限速和电子眼，车机给的路名和车道照常显示；车机确认 CarPlay 第二屏断开后立即清除投屏状态，未收到断开信号时，连续 60 秒无新帧也会清除。日志记录每段过期的帧龄和恢复时刻。

## 0.14.15

风格 1 的限速牌改成和风格 2、3 一样的红圈白底黑字。

限速牌两种都读：整个仪表投屏里红圈白底黑字的牌，以及画面中下部红圈深色底的牌，白底优先，导航和巡航一样。白底牌旁边带“即将抓拍”或距离的按电子眼处理，不算当前限速。

简洁 HUD 从百度地图仪表投屏识别电子眼卡片（“即将抓拍”），读出电子眼限速和距离。限速位置照常显示当前路段限速，电子眼限速画成叠在右上角的小限速牌并闪烁，距离写在旁边；当前限速未知或和电子眼相同时，限速牌本身闪烁。“即将抓拍”或距离行被遮住一行时仍按电子眼处理，不会当成当前路段限速。电子眼限速牌按 HUD 定时器亮灭，不受导航数据更新频率影响。连续两帧读到同一个限速才显示。导航数据暂时停更时，HUD 仍会读取投屏帧，在卡片消失或图像过期后清除电子眼。日志记录电子眼出现和消失。

简洁 HUD 巡航时显示车机给出的当前车道，小号画在路名和红绿灯之间；车机没有车道时不显示。日志记录巡航车道的查询结果。

简洁 HUD 从百度地图仪表投屏识别竖排红绿灯卡片（灯在上、倒计时在下），之前只识别横排。画面里同时有几张红绿灯卡片时，取离画面中心最近的那张，之前这种情况不显示。

## 0.14.14

车机标为公交车道的车道显示灰色公交图标。车机推荐从公交车道走当前转向时，点亮箭头并加公交角标。停车验证新增两个公交车道场景。

## 0.14.13

简洁 HUD 只接受风格 1、2、3。已保存的有效编号直接使用新版同编号的版式，无效值回到风格 1，其他驾驶员设置继续保留。三个风格的主转向箭头统一使用白色箭尖到银蓝灰箭尾的渐变。

## 0.14.12

简洁 HUD 改用硬朗实心转向箭头，按设计稿几何数据绘制。组合车道箭头只点亮要走的那一支，其余方向变暗；非推荐车道，以及箭头里没有当前转向的车道，整个显示为灰色。风格 4 按方案 D 重新排版。

简洁 HUD 默认使用风格 2。加粗风格 2 顶部的当前道路名，加粗并提亮其下方的分隔线。

## 0.14.11

巡航时限速牌、当前路名和红绿灯倒计时按同一条水平中线垂直居中。风格 3 和风格 5 的推荐车道色块两侧各留出几个像素，不再贴住车道虚实线。

## 0.14.10

CarPlay 导航时，如果车机导航接口未提供当前路名，简洁 HUD 使用原厂定位提供的街道名。

修复开始导航时 HUD 闪一下。车机导航接口偶尔返回一次空事件表，现在空表持续 1.5 秒才结束导航。

## 0.14.9

合并原生和应用车道数据时允许同方向转向的位置相差最多 5 米。原生车道缺少所有箭头时继续查询应用端，并记录车机当前车道接口的查询结果。

修复车机当前车道接口的解码，按转向位置筛选车道，并单独记录车机标记为不可信的车道。现在只有车道区段和当前转向位置对得上时才使用，避免显示别的路口的车道；标为不可信的车道单独记录日志。

修复拥堵红线导致的限速漏检。巡航模式在 HUD 安全区底部将限速和放大的当前路名居中排列，红绿灯倒计时放在右侧。

## 0.14.8

新增简洁 HUD 风格 5 和风格 6，采用新的转向箭头，车道宽度随数量调整。

简洁 HUD 在百度地图巡航时从仪表投屏识别红绿灯和限速，沿用所选风格的位置。宝马接口提供当前路名时也会显示。

## 0.14.7

简洁 HUD 的辅助导航查询超时后立即重试。原生桥接清理过期会话时保留仍在等待回复的导航查询。

## 0.14.6

简洁 HUD 分别显示转向距离和全程剩余里程。环岛箭头加出口圈号，补齐分岔和变道箭头，并读取车机提供的到达时刻和当前车道。放大风格 3、4 的动作提示和当前路名，并将这两种风格的整体字号限制在 100% 以内。风格 4 通过车道卡片高亮指示推荐车道。

简洁 HUD 通过宝马导航的独立路名接口显示当前道路。车机未提供路名时继续显示转向和距离。

## 上游版本历史
## 0.21.6

For steadier map colours on iDrive 7, install the Cluster renderer update too.

## 0.21.5

- Ignore invalid numbers for the size and position of the head-up display map. Report the current connection or settings error after reconnecting and clear it after a successful retry.

## 0.21.4

On iDrive 8 with CarPlay 23.12.3 and the high instrument cluster, Maps
on cluster can offer the map display over 5 GHz even when only the main
screen appears.

## 0.21.3

Clear stale directions when Android Auto restarts. Keep map layout registration consistent when saving a layout fails.

## 0.21.2

Maintenance update for video playback and map positioning. Your map size and position stay the same.

## 0.21.1

Android Auto's map shows on the cluster and the HUD again when the phone is
connected over 2.4 GHz Wi-Fi. The phone takes a 1920x1080 cluster map over
5 GHz only, and the car offered it nothing else since 0.18.0; it now offers
1280x720 as well. On 2.4 GHz, map layouts larger than 1280x720 are not
available. Restart the head unit once after the update.

## 0.21.0

Other tools and apps can read the map's pictures as Maps on cluster decodes
them, so none has to decode the stream again. Nothing changes for those
that don't.

## 0.20.4

On iDrive 8, the HUD map fills its area. On M cars a dark strip was left
around it, and the map was smaller than its size setting.

## 0.20.3

On iDrive 8, the HUD map can fill the whole width of the HUD's map area.
Its standard size stays 85%.

## 0.20.2

**Save logs** shows what uses the head unit's processor and memory:

- `processes.txt` lists every app and process with its CPU and memory at
  that moment.
- The journal's 30-second lines name the app or service of the 12 busiest
  processes, with their memory.

## 0.20.1

Uses less of the head unit's processor during wireless CarPlay and Android
Auto: Maps on cluster reads the head unit's diagnostic log only while you
run **Start capture**.

## 0.20.0

The turn card also shows on a map inside another app's cluster design,
where that app gives it a place.

## 0.19.1

Maps on cluster reuses the checked Android Auto display settings when
verifying a change. The supported densities and turn card options stay
the same. CarPlay keeps the map view status intact when it stops sharing
the same view after repeated disconnections.

## 0.19.0

Resize the turn card over the iDrive 7 map from 75% to 150%. Without
directions, moving the size shows an example.

## 0.18.7

Maps on cluster checks Android Auto’s display configuration faster when
preparing or removing the map.

## 0.18.6

Maps on cluster reads the diagnostic app IDs without starting up the
capture service’s code. CarPlay and Android Auto share the same checks
for firmware build IDs.

## 0.18.5

Maps on cluster checks CarPlay and Android Auto compatibility faster.

## 0.18.4

The turn card shows arrival times in iDrive's 12-hour or 24-hour format,
even when you change the setting during navigation.

## 0.18.3

The boot check waits for an ongoing restore to finish if a stop arrives
as soon as the restore starts.

## 0.18.2

On iDrive 8, the experimental HUD map follows the CarPlay cluster stream.
Cars coded 9 or 10 keep BMW's built-in display. For coding 7, the tool
checks the installed CarPlay build for a compatible display and variant
table before offering the high display to the phone. The cluster still
decides when to request it. Save logs includes the stream requests.

## 0.18.1

Maps on cluster can switch between the centred CarPlay map and the wider
safe area for the map app's own turn card during a drive. Android Auto
keeps its turn card settings.

## 0.18.0

Apps that host the map can declare map layouts of their own; the map is
drawn for that shape from the next phone connection on, and the HUD keeps
its look.

The map on the cluster can follow the phone from one map layout to another
within its stream, without restarting the picture.

CarPlay can give the phone several cluster map layouts and switch between
them without reconnecting.

On Android Auto, the cluster map's layouts switch live too: the phone's
cluster stream is 1920x1080 from the next head-unit start, with the map
drawn exactly as before, and each layout a set of margins and insets in it
that the phone takes without reconnecting. Builds where Cinemo's Android
Auto library or aapd's listener is not found keep the 1280x720 stream. Save
logs holds aapd's layout session and its last switch.

## 0.17.2

The Store shows on Maps on cluster's row when the CarPlay or Android Auto
patch you have on is not working because of the tool itself, with the
reason, and the line goes once the patch works again.

## 0.17.1

The CarPlay patch applies, and Maps on cluster can be removed: 0.17.0 left
out a file the CarPlay patch needs.

## 0.17.0

The app's **Cluster map colours** (Auto, Light or Dark; Dark, the cluster as
BMW ships it, by default) reach CarPlay's cluster map and apply at once.

The app's **Same Apple Maps view on both screens** reaches CarPlay at the iPhone's
next connection, and is turned off again when CarPlay keeps disconnecting
with it.

## 0.16.10

When the CarPlay map on the cluster loses its picture (`Stream lost`), the
head unit asks the phone for a new one, so the map comes back by itself,
usually within seconds, without reconnecting the phone.

## 0.16.9

Save logs' wifi-power.txt also holds connman's errors when the car's P2P
(wireless CarPlay and Android Auto) fails to start, and the Wi-Fi chip's
failures: a hung or crashed chip, firmware that did not load, commands that
timed out.

## 0.16.8

Save logs adds wifi-power.txt: connman's lines about powering the car's
Wi-Fi and P2P on and off, and the Internet uplink's about taking and giving
back the car's Wi-Fi, over the current boot. They show when the car switched
its own Wi-Fi off just after starting it, which stops wireless CarPlay.

## 0.16.7

While BMW's navigation guides a route of its own, the map is off on the
cluster and the HUD, so they show BMW's map and route; it comes back once
the route ends. A CarPlay or Android Auto route never hides it.

## 0.16.6

CarPlay and Android Auto maps skip extra picture conversions above 30 fps
by default and ask the renderer to reduce map traffic on the cluster link.

## 0.16.5

Save logs shows whether CarPlay's or Android Auto's audio glitches come with
the cluster map's stream, the car's Wi-Fi or the head unit's CPU:

- `samples.log`: once a second, for the last hour or so, the cluster
  stream's bytes, packets, frames, largest frame, queue wait and losses,
  the map's pictures and cluster-render's upload, each P2P interface's and
  wlan1's traffic and errors, and the CPU time and run-queue wait of
  carplay's, aapd's, the AVB stream handler's, the ALSA routing adapter's
  and the tool's own threads, with which interface CarPlay and Android Auto
  use, the Wi-Fi band, the map's state and every process restart. It is
  kept in RAM only, never on the eMMC.
- `patchd-logs.json` (`audio`): CarPlay's and Android Auto's own lines
  about audio glitches, underruns, lost and late packets and
  retransmissions, with their times.

The head unit's log daemon (DLT) takes a reader only while its tracing is
on, so while a wireless CarPlay or Android Auto session runs the patch
service keeps tracing on and raises only that app's Cinemo log contexts to
INFO; every other app logs as it does. Both go back 25 s after the session
ends. **Start capture** works as it does, also during a session.

## 0.16.4

On iDrive 7, Android Auto's connection to the phone lets its receive
buffer grow with the traffic, so the main and cluster map video and the
audio keep up while the map pans. It takes effect the next time Android
Auto starts.

## 0.16.3

The shutdown checks for CarPlay and Android Auto run together and wait up to half a second for service status. A slow check leaves the other service’s recovery record intact.

## 0.16.2

CarPlay and Android Auto ask the phone to send the cluster map at most 30
frames a second, the most the cluster shows, instead of up to 60, to save
Wi-Fi the phone's audio goes over. Like any change of the patch, it takes
effect when CarPlay or Android Auto next starts. A build where it does not
apply gets the rest of the patch without it.

For the Store's anonymous usage statistics, the tool keeps the patch state
of the CarPlay and Android Auto builds it reads in memory (not on the
eMMC): each build's version, a short fingerprint, whether it can be
patched, and which edits it takes, with why for each one it does not;
for Android Auto also what the patch does to its aapd.conf. It is read
shortly after each head-unit start, so every start reports, whether or
not the app is opened.

## 0.16.1

Reading CarPlay's guidance for the turn card cannot crash CarPlay. On a
CarPlay build where it does not find what it expects, CarPlay runs as it
ships and the turn card shows the navigation's route box.

## 0.16.0

The turn card shows the phone's own next manoeuvre, from CarPlay's and
Android Auto's guidance as carplay and aapd receive it, whatever the
cluster's central display area is set to (Off and Assisted Driving View
included). The patch in memory passes it on to the tool. While the
navigation names no phone as guiding, or that phone's guidance doesn't
come, the card falls back to the navigation's route box, and only then does
the status line name the setting that keeps the card empty.

## 0.15.3

While the turn card is on, its map shows on the cluster and the navigation
guides, the status line names the cluster setting that keeps the card
without manoeuvres: the central display area set to Off or Assisted Driving
View (`"turn_card_blocked":"off"` or `"assisted_driving_view"`).

## 0.15.2

The turn card writes road names in Korean, Japanese, Chinese (Simplified and Traditional), Hebrew, Arabic, Persian, Thai, Georgian and Armenian where it showed question marks: Arabic joined, Hebrew and Arabic right to left. Each script's letters are read from its own file the first time a road name needs them. Their fonts' licence (SIL Open Font License 1.1) is installed with the tool.

## 0.15.1

With the map on both the cluster and the HUD, the moving HUD map goes as packed blocks while the upload to the cluster is short, so the cluster map keeps more of its frame rate: at 2500 KB/s about 7 frames a second instead of about 5, with the HUD at its 10. The HUD alone still goes exact.

## 0.15.0

A turn card shows the next manoeuvre, the arrival time and the time left
over the cluster map while the BMW navigation guides, CarPlay's guidance
included: a turn, a fork, a roundabout's exit or the destination, with the
distance and the road. It is at the top of the map unless the app's Turn
card says Below the arrow or Off; until a place is chosen there, Android
Auto's map, which draws its own turn card, gets none. The card never keeps
the cluster's map slot by itself: it shows only while the map's video does.
The arrival time shows only where it agrees with the car's clock plus the
time left, or as that sum where the phone's is a time zone off; otherwise
the card has none. Its font's licence (Apache-2.0) is installed with the
tool.

Apple Maps, Google Maps, Waze and Yandex Maps put the car's arrow in the
middle of the cluster map: CarPlay's patch gives the phone a narrow safe
area down the middle of the map (8x368 at 534,72) and asks it for the map
alone, without its own turn card or arrival time. On a carplay build where
the patch cannot ask for the map alone, the safe area is 504x368 at 286,72.
An update plans the patch with the safe area for its build; one set with
`--safe` is kept.

## 0.14.33

`kombi-net.txt` is collected when you press Save logs; like the rest of the archive it is gathered in RAM and reaches the head unit's flash only inside the saved archive.
The log file on the head unit's flash takes at most 512 bytes a second (64 KB in reserve), so no run of repeated lines can wear it; the journal still gets every line.

## 0.14.32

Save logs adds `kombi-net.txt`: the head unit's link to the cluster as it was when the Logs page opened (a ping of the cluster, the IPsec associations and counters, the sockets to it and vsomeipd's lines about its services), so a report of the map going with "display service not available" shows whether the cluster still answers.

## 0.14.31

On the F Series HUD (480x240, seen on a Z4 G29 and a 1 Series F40), the HUD map's Standard size is 57 % of the HUD's width, centred with room around it: not cut off at the edges, Position moves it in every direction and Size makes it larger and smaller.

## 0.14.30

Boot recovery's watcher and the journal keeper, which run all the time, are native (Rust): each needs a few MB of memory where it needed about 50, less CPU, and keeps the same files. So are the boot checks that run before CarPlay and Android Auto start, which take milliseconds instead of starting Node.

## 0.14.29

The cluster coding is read as the head unit's own software publishes it, not from a fixed place in the coding data, so cars whose coding data is laid out differently (older software, other coding versions) are recognised as the cluster they are coded with. Save logs names the cluster the same way.

On head-unit software without vsomeip 3 (2019 software), Maps on cluster says Not supported on this head unit and patches nothing.

## 0.14.28

Android Auto started again after a crash keeps touch and iDrive controller input.

## 0.14.27

A patch stays on through normal drives and the Store's restarts: a start in which CarPlay or Android Auto ran its patch healthy for a minute counts as a good start, with or without a shutdown record and whatever the head unit's clock read, unless a crash restarted the head unit, and a restart the Store asks for never counts. Boot recovery turns a patch off after five failed starts (three for a patch not yet proven on the car), and at CarPlay's second crash it sees in one start (the first for a patch not yet proven). Restart loops are caught: crashes, restart records, and starts that reset before the patch ran a healthy minute.

## 0.14.26

The HUD map fits the F Series HUD (480x240) once the cluster renderer finds it: the map is placed again for the HUD size the renderer reports when it reconnects.

## 0.14.25

When the car's clock is behind the time the deploy tool last wrote the head unit's restart list (the clock was set back, or reset by a battery disconnect), CarPlay starts again after something other than the tool killed it (such as running out of memory), and Android Auto after it ends, instead of staying off until the next start.

## 0.14.24

On cold starts where the head unit's wall clock is set a few seconds into boot, boot recovery waits briefly for the clock before counting the previous start and arming the patch, so normal parked stops with no shutdown record stay recognised and do not remove a working CarPlay or Android Auto patch.

## 0.14.23

The cluster and HUD map flush late paced frames and idle frames on time on iDrive 7 instead of waiting for the next packet to arrive.

## 0.14.22

Maps on the cluster and HUD use less CPU, memory, and flash wear while streaming and idling, with faster HUD and hosted-map scaling, smaller installed binaries, and fixes for mismatched-size frames, hosted-map scaling warnings, and Save logs memory spikes.

## 0.14.21

The cluster and HUD map update with lower latency and less CPU and flash wear, and installing or updating patches runs faster and handles clock jumps more reliably.

## 0.14.20

Android Auto reads the copy of aapd.conf with the cluster geometry in
place of `/etc/aapd.conf` without a change to aapd's code, so an aapd
build whose path to that file looks different is no longer refused.
Android Auto is refused only where a part the map needs is not found;
an aapd build whose place to ask for the map again on reconnect is in a
form the patch does not know is patched without it. A downgrade to an
earlier release leaves Android Auto as it ships until that release plans
its own patch.

## 0.14.19

A car whose cluster coding cannot be read is patched as a car coded 7,
on trial. A car coded otherwise is not patched and its Status says why:
on a cluster coded 9 or 10 CarPlay and Android Auto show the map
themselves (`Built in`; an earlier patch of ours goes back so theirs
takes over), a car coded 0 has no cluster display, and on any other
cluster the map's slot, made for the one coded 7, does not fit. A patch
made for another coding than the car now reads is planned again at the
next head-unit start, and on such a car it goes. After a car software
update replaces CarPlay or aapd, they run as they ship until the next
install or Patch, which drops an earlier release's backup of the
replaced build and patches the new one.

Android Auto is patched on aapd builds without the place where the map
is asked for as the phone sets the cluster display up. There, the map
does not come back after the phone reconnects until a route starts it.

## 0.14.18

On a car not coded for the CarPlay cluster map, a map patch that CarPlay's
Patch button applied with a release before 0.11.0 stays on after updating;
it showed `Not supported on this car` until Patch was pressed again.

A patch stays on when the head unit goes off with no shutdown record (a
power cut, or a switch-off whose record was lost) and stays off 3 minutes
or more, also after a short drive; a patch that keeps the head unit
restarting is still removed. Save logs includes a log of how
each head-unit start was counted, kept across restarts.

## 0.14.17

While the map is not seen (the cluster showing other content in its
slot or the slot locked, the HUD giving way to BMW's lists, or the app
hosting it hiding it, also a cluster theme on a page without the map),
the head unit makes one map picture a second instead of one for every
frame and sends none, and the HUD map is not scaled. The phone's stream is
still decoded, so the map is back with its newest picture the moment it
is seen again; with the cluster-render released with it, that picture is
the first one the cluster draws.

## 0.14.16

A map setting the app saves for one driver profile goes into that
profile's settings only; one made for another driver than the one in use
is not saved. While any driver has own settings, a map setting from an
earlier Maps on cluster is not saved either: update the app. Settings
saved by earlier versions stay as they are.

## 0.14.15

The map service runs in the head unit's slice for standard services, level
with the HMI.

## 0.14.14

Android Auto: Patch, Remove patch, Zoom and the turn card take effect at
the next head-unit start (**Restart head unit**), so Android Auto's
touchscreen and iDrive controller keep working after them. Several can be
changed before that restart; changing one back to what already runs leaves
nothing waiting.

## 0.14.13

The patch and recovery services run in the head unit's slice for standard
services, and the journal keeper in its slice for background work, so none
of them takes CPU time ahead of the HMI.

## 0.14.12

The tests build with the cluster renderer's iDrive 7 log-level handling
left out, as the map feed test does not use it. Nothing changes on the car.

## 0.14.11

The map's frames go to the cluster renderer through shared memory where
the renderer takes them, which takes less CPU for each frame. The receive
and decode threads wait without waking while no stream comes.

## 0.14.10

The tests run at once: `make test` takes about a minute and a half instead
of about 18, with the same checks. Nothing changes on the car.

## 0.14.9

Building from source retries a failed package download and shows its
error.

## 0.14.8

The tests remove their temporary files and stop the processes they start
however a run ends, also when it fails or is interrupted.

## 0.14.7

CarPlay's cluster map works on cars where removing or updating
another CarPlay safe-area tool left `Changed by another tool`; restart the
head unit after updating.

## 0.14.6

Uses about 10 MB less of the head unit's memory: the diagnostic DLT
capture now runs inside the patch service instead of a service of its own.
Boot recovery and the journal keeper stay separate.

## 0.14.5

A cluster theme app that draws with layers only can show the map inside its
theme, under its frame and readouts, with a cluster-render release after 0.8.1. The
map goes back to its own place when the theme hides, ends it or exits.
The map's layer says it is the hosted map, so the theme's frame stays over
it. A host whose place the map cannot be drawn in leaves the map in its
own place. Nothing else changes.

## 0.14.4

The rollback and Android Auto tests pass when run side by side or on a busy
machine, and the rollback test also checks this version as the release it
becomes.

## 0.14.3

The patch checks the places it edits, not the whole file: a carplay or
aapd of a known version whose file differs only elsewhere, as on another
firmware image, gets the cluster map like any other. Save logs shows which
part of such a file differs.
A patch you removed with Remove patch stays removed after a car software
update too, until you press Patch. A version whose patch fails its own
check is not tried again at each head-unit start.

## 0.14.2

Installing or updating turns the CarPlay and Android Auto map patches on
by itself for every car software version it can check, with no Patch press
and no more `Untested version`; a version new to your car is removed again
by itself if the head unit then fails to start. A patch you removed stays
removed.

## 0.14.1

The Wi-Fi band test waits for each sample to finish, so it passes on a
busy machine too.

## 0.14.0

Android Auto: the cluster map starts at every connection, also after you
leave the car and get back in, without a route planned.
记录简洁 HUD 车道接收、解码和路口匹配结果，便于通过车机日志定位车道缺失。

## 0.13.9

避免旧画面在结束导航后回显。缺少原生车道时允许应用补充同一路口的车道，修复最大字号下的 ETA 裁切以及环岛和目的地箭头。停车验证在车辆移动、驻车制动松开、状态超时或应用断开时退出。

## 0.13.8

新增简洁 HUD 风格 3、4。原生后台解析宝马导航的车道引导，确认与当前转向的位置匹配后显示推荐车道和虚实分隔线。

## 0.13.7

新增第二套驾驶舱 HUD 布局，支持风格切换、独立配置持久化和实时重绘。

## 0.13.6

补充结构化导航剩余时间，支持黄灯注意提示，优化红绿灯识别、车道箭头渐变和 HUD 字号范围。

## 0.13.5

简洁 HUD 改用苹方字库，按 453×200 安全区重新布局导航元素，并支持实时字号配置。

## 0.13.4

新增原生 `vsomeip3` 导航桥接工具 `woc-guidance` 与 `hud_someip_guidance.js`，简洁 HUD 后台服务可直接以 `hmi_5000` 查询 `GuidanceEventList`（`0xfb1b:0x0080`），熄火再点火后无需打开 OAP 应用即可自动恢复显示；补齐 `KM_P_H` 限速单位映射与实车路口距离进度条跟踪；支持在简洁模式下实时调节 HUD 大小与位置。

修复 0.13.3 实际打包仍使用 `453×320` 导致的 18% 纵向拉伸，改为严格 5:3 等比 `454×272`（`x=173, y=60`，保留 `bilinear` 采样），同时使左下角剩余里程/时间避开原厂 `0 km/h` 车速条。

## 0.13.3

简洁 HUD 图层覆盖 iDrive 7 的 453×320 可用区域（居中 `173,80`），逻辑画布按物理区域缩放；启用 `waze-on-cluster-hud.service` 开机自启；为红绿灯取帧与识别补充不刷屏的诊断日志。

## 0.13.2

新增原生后台服务 `waze-on-cluster-hud`（`/dev/shm/waze-on-cluster/hud.sock`），将简洁 HUD 的字库、渲染、停车验证、红绿灯识别和 `cluster-render` 直连迁入原生后端，并补齐 `hud-simple.log` 与 `journalctl` 日志采集。

商店使用「R·地图仪表盘后端」，便于区分配套应用和上游包。

## 0.13.1

同步上游 0.13.0。CarPlay 和 Android Auto 改用内存补丁，旧版本升级时恢复原厂文件。保留简洁 HUD 的红绿灯取帧和普通 HUD 的边缘羽化。

## 0.13.0

Android Auto's cluster map patch is applied in aapd's memory each time it
starts, as CarPlay's is: `/usr/bin/aapd` and `/etc/aapd.conf` stay as they
ship. Updating from an earlier version puts the original files back and
keeps the map, your zoom and turn-card settings included.

## 0.12.1

The rollback tests treat 0.11.0 and later as releases that patch CarPlay in
memory.
A map shown inside another app's scene on the cluster appears as soon as
its picture is ready, including when that app shows it again while the map
is still.

## 0.12.0

While another app's content on the cluster asks for upload bandwidth
(cluster-render's `others_fps`), the map runs at the lower frame rate it
asks for and makes no more pictures than that, and goes back to its own
rate when that app hides its content or exits.

## 0.11.0

CarPlay's cluster map patch is applied in CarPlay's memory each time it
starts, and `/usr/bin/carplay` stays as it ships: no write of the system
partition to patch, remove or recover it. Updating from an earlier version
puts the original file back and keeps the map, with at most one head-unit
restart; where CarPlay already runs the earlier patch, none.

## 0.10.14

普通 HUD 地图支持边缘羽化，默认关闭，可选轻度、中度和强度，并随驾驶员设置保存。

HUD 简洁模式最多每秒提供一帧已解码的 CarPlay 仪表地图给红绿灯识别，沿用已有解码负载。

## 0.10.13

将上游的内存日志和导出改进合入 HUD 简洁版后端。

## 0.10.12

The diagnostic journal is kept in memory and written to storage only around
failures and at shutdown, which greatly reduces writes to the head unit's
storage.
