# MagicBeads 升级计划

> 长期记忆文件。记录项目完善与升级的执行清单，按顺序推进。每完成一项勾选状态。后续 agent session 可据此接续。

## 核心思路

项目代码质量已扎实，真正缺的是「可验证性」和「可展示性」。优先级 = 把现有价值的「证明成本」降到最低，而非堆叠新功能。

## 任务 1：工程卫生清理 [P0]

低成本高回报，先把仓库收拾干净。

- [x] 1.1 添加 LICENSE 文件（MIT），同步更新 README.md License 段落
- [x] 1.2 清理仓库 .DS_Store（核查结果：无被 git 跟踪的副本，已 gitignore，无需操作）
- [x] 1.3 删除空目录 src/components/SizeSelector/（首页滑块已内联实现）
- [x] 1.4 renderCodeGrid 确认为保留的备用 API（development_log + SPEC 均有契约记录），不删

## 任务 2：核心算法测试套件 [P0]

最高价值。算法项目不测 = 面试官第一反应「你怎么证明它对」。纯函数零框架依赖 = 最该测也最好测。

- [x] 2.1 引入 vitest，package.json 增加 test 脚本
- [x] 2.2 ciede2000.test.js — Sharma 2005 标准测试数据集 + 属性测试
- [x] 2.3 color-space.test.js — sRGB 与 LAB 往返一致性 + 已知值断言
- [x] 2.4 color-matcher.test.js — 最近邻逻辑 + matchBatch 与 match 一致性
- [x] 2.5 运行全部测试通过（54/54），README 增加「测试」章节

> **重大发现**: 测试暴露了 deltaEFlat 的真实 bug — RT 色调旋转项被错误多乘常数
> -0.8417203539980632，导致蓝色区域(色调角≈-90°)色差偏差约 0.06。deltaEFlat
> 是 matchBatch 实际调用版本，即生产环境颜色匹配精度受影响。已修复。
> 另修复 dhp/hpAvg 未归一化色调角导致 hpAvg 落入错误半圆的问题。

## 任务 3：README 对比截图 [P1]

一张「RGB 直比 vs CIEDE2000」并排对比图的杀伤力大于一万字文案。

- [x] 3.1 生成同一图片在两种算法下的拼豆图纸对比
- [x] 3.2 截图导出为 PNG 放入 docs/
- [x] 3.3 README 技术亮点处嵌入对比图

## 任务 4：健壮性与一致性 [P1]

- [x] 4.1 云函数 pattern-service 增加入参校验 + try-catch + 统一返回格式
> 已加: id/record 入参校验、字段白名单(title/createTime/config/indices/materialList)、
> 异常统一返回、修正 add 写入结构(平铺，与 getPattern 读取端一致)。
- [ ] 4.2 manifest.json AppID 占位符（待定，见下方说明）
- [ ] 4.3 分支清理（待定，见下方说明）

> 4.2 / 4.3 需用户决策:
> - AppID wxf29cc0622f2284ab 是真实可用值，擅自占位化会影响当前部署。若确认开源发布，
>   建议替换为 "YOUR_APPID" 并在 README 强调替换步骤（README 已有云开发配置章节）。
> - 分支清理涉及 git 历史操作(删除远程分支)，属破坏性操作，应由用户确认后执行。
>   当前 8 个功能分支已完成各自使命，建议保留 main + 分享功能-+-云函数，清理其余。

## 任务 5：功能补全（按需，优先级最低）[P2]

- [ ] 5.1 历史记录分页（onScrollBottom 实现 + 云端 limit/offset）
- [ ] 5.2 色卡浏览器（PRD F11 / SPEC 第七章，已有完整设计）
- [ ] 5.3 services 命名一致性

## 变更记录

| 日期 | 任务 | 变更 |
|------|------|------|
| 2026-07-01 | 初始 | 创建计划文件 |
