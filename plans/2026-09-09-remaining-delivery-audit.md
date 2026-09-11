# Remaining delivery audit and final checklist

日期：2026-09-09。性质：独立交付审计，不是缩减任务书的决议，也不是一次新的运行验收。

> 当前 Oracle 勘误：唯一优先验收目标是 11g 11.2.0.4.0。下文 10g
> 表述是本审计时的历史范围记录，不是第二个当前目标；以
> [ADR-017](../adr/017-builtin-typed-data-integration.md#2026-09-09-owner-correction-oracle-acceptance-target)
> 为准。

> 当前 openGauss 更新（2026-09-12）：openGauss 6.0.5 Linux x86_64 Sink
> 子集已通过真实 Connection/Catalog/API/DAG 的 Insert、Update、代表类型、
> 批次回滚和锁等待取消验收。下文把它列为 BLOCKED 的文字是本审计当日
> ARM64 LinuxKit 事实，不再是当前状态；当前证据以验收矩阵为准。

**结论：已交付有真实数据、故障和外部扩展证据的本地 alpha；原始批准任务书尚未全部完成。剩余工作同时包含人工操作闭环、部分来源/目标的产品路径验收、Oracle 类型处置和环境依赖，以及最新代码的交付收尾。不能把它概括为“只差三个环境”或“原任务全部完成”。** 不提供没有工作量依据的百分比、工时或完成日期。

本审计只新增本文。未执行 Git、push、测试、构建、数据库查询、HTTP 请求、服务启动/停止或生产操作，未修改其他 canonical 文件及镜像。主实施方负责 processed preview、正式 UI、真实环境门和最终组装；本文不接手这些实现。下述 VERIFIED 均引用已保留的执行证据，不表示审计方重新运行过。

状态以审计读取时的证据为准。并行工作尚未交付新证据的部分保留 IMPLEMENTED/UNVERIFIED 或进行中说明；主实施方完成后的新报告可以关闭对应条目，不能由本文预先宣布通过。

## 1. 权威与证据解释

| 引用 | 文档或源码 | 本文使用范围 |
| --- | --- | --- |
| B | [原始批准任务书](Planx_4.0_Builtin_Data_Integration_Implementation_Brief.md) | 完整功能范围，特别是 §§1、5–21；不得以 alpha 报告替代 |
| A | [ADR-017](../adr/017-builtin-typed-data-integration.md) | Builtin-only、公共 Typed Records、统一 Runtime、Arrow 决定和时间精度补充 |
| M | [验收矩阵](2026-09-08-builtin-acceptance-matrix.md) | 优先采用其 `2026-09-09 final local integration checkpoint` 及同日已完成更新 |
| H | [Alpha 交付索引](2026-09-09-builtin-alpha-handoff.md) | 现有可运行子集、实际执行身份和交付边界 |
| U | [Guided structured configuration 证据](../../planx-designer/docs/evidence/2026-09-09-guided-structured-config-verification.md) | 新 Mapping/Lookup 表单、31 文件/249 测试、构建及浏览器操作的准确边界 |
| W | [操作流程设计](2026-09-09-operation-workflow-redesign.md) | 已确认工作台方向、最小操作契约、原型与正式接线区别，特别是 §§4–10、13 |
| D | [Workbench 数据库验证](../../planx-engine/docs/builtin-workbench-database-verification-20260909.md) | 新的原生参考链路、故障和后续只读完整对账；末尾 follow-up 已关闭早期 verifier RED |
| G | [All-Engine 最终集成日志](../../planx-engine/docs/builtin-final-integration-20260909.txt) | 当时的真实 SQL/MQ 环境和全 Engine race，exit 0；不是后来 UI/preview 改动的结果 |
| P | [镜像构建、许可及 smoke 证据](../../planx-engine/docs/docker-image-verification-20260909.md) | 采用最后的 `final-lfk13o-v2`，不是更早的 smoke；保留输入快照范围 |
| O | [openGauss 环境诊断](../../planx-engine/docs/opengauss-environment.md) | 6.0.5 ARM64/LinuxKit NUMA/MOT 阻塞的准确原因和停止条件 |
| S | [公共 HTTP/SOAP 证据](../../planx-engine/docs/builtin-public-http-soap-evidence.md) | 公共 JSON 成功、原 SOAP DAG 失败、随后一次 403 诊断；禁止把两次 SOAP 结果混写 |
| X | [HTTP/SOAP 契约](../../planx-engine/internal/builtin/httpio/README.md)及[域测试证据](../../planx-engine/internal/builtin/httpio/EVIDENCE.md) | 类型、协议、请求绑定、分页、限制和本地真实 TCP fixture 覆盖；早期 assembled-path pending 由 M 的后续证据更新 |
| C | [SQL 配置及模式](../../planx-engine/internal/builtin/sql/config.go)、[原生域描述](../../planx-engine/internal/builtin/sql/native_driver.go) | 实际 Catalog 枚举和配置拒绝行为，不能从数据库名称推断能力 |
| N | [Oracle 实现](../../planx-engine/internal/builtin/sql/oracle.go)、[NUMBER 边界测试](../../planx-engine/internal/builtin/sql/oracle_number_boundary_test.go)、[openGauss 实现](../../planx-engine/internal/builtin/sql/opengauss.go) | 明确存在和明确未支持的原生类型/版本/模式 |
| L | [Canonical 仓库布局](../planx-repo-layout.lock) | 五个旧本地仓库退役、九个保留仓库；历史审查证据由 M/H 指向 legacy review |

也读取了 canonical architecture、guardrails、spec 和 AI contract。上述规则已经由 B/A 授权本轮必要改变，不能重新用历史 frozen/process-only 条款阻止普通实施。未重新读取凭据或私有数据库日志。本文对 SDK 混合 DAG、Arrow 原始结果、进程崩溃和迁移历史的引用来自 M/H 的最终证据索引，不冒充独立重跑或重新验证备份。

证据解释规则：

- 同一切片的较晚明确结果更新较早的 pending/RED；历史失败仍保留。M 顶部的 Designer pending、镜像未运行、外部混合 DAG 进行中、旧仓库待清理，以及七故障索引中的若干早期状态，不是当前剩余实现清单。
- G 确认全部被测 Engine package 通过；未启用的公共服务/长慢目标另有证据，Oracle/openGauss 不因此通过。一个 package 通过也不能凭空增加该 package 没有覆盖的目标模式。
- U 的 249 项测试比 H/M 中旧的 217 项 UI 检查新；它只关闭结构化配置阶段。不能把旧 UI 镜像的 smoke 与新表单的浏览器操作拼成“同一最终 artifact 已通过”。
- IMPLEMENTED 是源码存在；VERIFIED 必须有具体执行对象、模式、输入、结果和边界。BLOCKED 是外部前提，不能代替真实实现缺口。缺乏证据的条目为 UNVERIFIED，不自动判定代码不存在。

## 2. 原始完整任务书范围矩阵

| 原任务范围 | 已有交付与证据 | 尚需完成或保留的边界 |
| --- | --- | --- |
| B §1：配置完成真实异构集成 | SQL Server→Mapping/CEL→Lookup→Validate/Filter→PG 有实际 UI 创建、8 读/1 过滤/7 提交/3 ACK/0 InFlight；HTTP、MQ、CSV 等有各自链路，M/H/D | Oracle 实际 10g 视图、实际目标 SOAP 兼容性、MySQL 产品路径及其余目标覆盖不能由参考链路代替 |
| B §§2、4：批准架构与 canonical-first | A 和现行规则已同步方向；一个 Catalog/Resolver/DAG，可信 builtin 直接调用 | 不再选型或建第二执行器；主实施方最后按既有脚本收尾规则同步，本文不改镜像 |
| B §3：事实基线、用户变更和权限 | M/H 指向已有 M0 基线和保留变更；本审计遵守禁止 Git 的任务边界 | 不提供新的 HEAD/dirty 断言，不把本地整理等同于 clean Git；最终实现方记录自己实际改动和命令 |
| B §5：迁移实现、测试、示例和必要许可 | 五个旧本地仓库已审查退役，必要行为移植并回归，九个有效仓库保留，M/H/L | 本地迁移不是待重做项；必要许可溯源与最新 artifact 要对应，远端归档另行授权 |
| B §6：Catalog、连接、规范化、Schema/预览/兼容性 | 10 组/22 组件，lazy 注册、冲突拒绝、显式连接测试、source preview、静态兼容检查已分别有门，M | 完成处理后 Schema→各目标兼容检查的真实 UI 闭环；SQL Server/MySQL 产品运行矩阵见 §4；配置有效、连接健康和写入成功继续分开 |
| B §7：公共类型、编码与完成身份 | 精确 Decimal/int64/uint64、presence/NULL、时间、Binary/UUID/有界嵌套、独立复制和外部 codec 有域/SDK/真实链路证据，A/M/G | 各驱动实际类型支持仍逐项约束，尤其 Oracle；不得从公共类型集合推导所有数据库支持所有类型 |
| B §8：Arrow 对照与物理基线 | A 记录真实 PG/SQL Server、8/4096 行、24 独立测量进程，选择 typed rows | 已关闭本轮测量决策；无需为了“完成”再建 Arrow Runtime。历史测量不扩充为新 UI 或全类型性能结果 |
| B §9：CEL 精确性及资源边界 | 统一 CEL、精确宿主适配、初始化编译和有界求值；实际 Decimal(38,18) 链路，M/D | 新处理后预览必须复用这些语义；修改相关路径后补对应回归，不在浏览器重写运算 |
| B §10：Record Processor 全能力 | Mapping、Validate、Filter、Mask、Template、字典、规范化、Passthrough 及后补 regex capture/nested extraction 有证据，M | 不再把已迁移 regex 当未实现；JSON/CSV/XML 边界转换不要求额外独立组件；前端可配置和查看结果仍须完成 |
| B §11：Lookup 两模式、缓存和一致性 | 实际 PG snapshot/batch、复合键、缺失/多匹配、资源隔离/版本、刷新及 CURRENT-dimension replay，M/D | UI 的键/返回字段可编辑不等于该草稿已经执行；补预览/真实运行关联。未承诺历史快照重放或 temporal join |
| B §12.1：数据库 Source | SQL Server 2025、PG 18.6、MySQL 8.4.8 原生组件有真实数据库证据 | Oracle 10g 版本/实际视图/类型处置见 §5；MySQL 的原生读写对账不替代 Catalog/API Source→PG 交付 |
| B §12.2：数据库 Sink | PG Insert/Update/Upsert；SQL Server/MySQL 原生 Insert/Update、presence/default/generated 与事务有证据，M/C | 产品路径中的 SQL Server/MySQL 两模式仍需具名证据；openGauss 实际认证、类型和两模式阻塞。不是给所有数据库强加 Upsert |
| B §12.3：CSV/文件 | 实际文件、读取/导出再入库、create/append/overwrite、每批 fsync、部分文件和取消有证据，M | 当前是明确的增量非整文件原子发布；B 要求行为明确，不无条件要求新增 atomic-rename 模式 |
| B §§12.4–12.5：HTTP/SOAP 与 HTTP Sink | 本地真实 TCP 协议、SOAP→Typed→处理→PG、PG→HTTP Sink；公共 JSON 精确两行交付，M/S/X | 实际 SOAP 环境及业务返回契约见 §6。Webhook 为后续输入能力，不新增 durable inbox 或通用重试作为本轮门槛 |
| B §12.6：RabbitMQ | 真实 4.2.9、JSON/Typed Source、PG+MQ 必需目标、publisher confirms、路由、重投及两种 ACK 不确定，M | 新 UI 不得自动消费消息。broker confirm、下游业务处理、Source.Ack nil 和 durable position 分开 |
| B §13：DAG、fan-in 与完成关系 | 分支、多 Sink、ordered append、空批次、取消、typed/opaque 拒绝和外部混合链路有证据，M/G | 不要求任意流式 Join、watermark 或跨批次聚合；新预览不得维护不同的拓扑/记录语义 |
| B §14：提交、ACK、同机恢复与重复 | 真实 COMMIT 响应丢失、checkpoint 失败、OS kill/重启、显式重放、Upsert 对账与 Insert 重复拒绝，M/D | 保持每类 Source/Sink 的能力说明；不可承诺跨目标事务、自动恢复所有源、无条件至少一次或 exactly-once |
| B §15：资源、取消和清理 | Engine/执行/typed/opaque 预算、独立清理；慢 PG 34.628 秒、4096 行/128 提交及取消保留 224 行，M | 该证据不是 RSS 硬限、24 小时或生产容量。最终报告需索引已有压力/上限/等待证据，缺条目保持 UNVERIFIED，不能无据称未实现全部资源控制 |
| B §16：租户、秘密和连接资源 | scope/revision、跨租户拒绝、namespace fencing、API/SQLite/WAL/默认日志/26 spans 安全诊断有实际门，M | 纯密码身份比较不证明实际凭据轮换；按所宣称的池/资源失效政策补证据或保留 UNVERIFIED。生产可信身份是部署前提，登录/IdP 不在本轮 |
| B §17：监控与对账 | 真实 per-node/per-sink 观察、主进程 metrics、attempted/committed/ACK/预算分离和完整数据对账，M/H/D | 将新操作流绑定真实执行版本/状态，保留 UNKNOWN、最后观测时间和分目标事实；不以新布局或样本统计冒充运行证据 |
| B §18：Designer/Admin 人工使用 | 原参考 UI 运行已经 VERIFIED；新工作台和 Mapping/Lookup 结构化配置有 U 的新证据 | 处理后样本、来源 Schema authoring、目标字段/类型对照、完整工作流仍未由 U 关闭；详细清单见 §7 |
| B §§19–20：M0–M7 与全部验收 | 多个真实阶段门和最终旧快照全 Engine race 已通过，M/G | 新代码完成后做有针对性的最终组合门；无需重复实现旧成功项，不把环境 SKIP 计 PASS |
| B §21：十项最终报告 | H 已提供 alpha 版本的组件、兼容性、类型、Lookup、交付、操作、测试、迁移、external 与限制索引 | 报告须更新到最新 UI/processed preview/target API/artifact 证据，且原任务残项仍可见；许可及包装见 §8 |
| B §22：持续完成，不反复索要“继续” | 普通安全实现、修复、已有隔离环境内验收已在原批准范围 | 不需再次要求用户批准这些普通工作；只暂停确实缺环境、实质契约冲突或未授权的破坏性/外部操作 |

这张表覆盖任务书各节，不把表格行数当工作量。其余详细场景仍以 M 的 `Remaining detailed acceptance index` 为索引，不能删除该索引来得到全绿结论。

## 3. 已有强证据，不能重新算作待做实现

| 已关闭切片 | 可引用事实 | 不能外推的结论 |
| --- | --- | --- |
| 全 Engine race | G：实际 PG、SQL Server、MySQL、RabbitMQ、cursor namespace 环境，exit 0 | 不是随后新增 UI/preview 的全量验证；不是 Oracle/openGauss 或公共 SOAP 成功 |
| 原 UI 参考交付 | H/M：`dfadaa6e-f42a-40ba-aaad-166a75ff62ea`，8 source、1 filtered、7 committed、3 Source.Ack nil、InFlight 0 | 不能将 3 次确认写成 3 行；full-scan 不是 durable SQL cursor |
| 新原生参考链路及补充对账 | D：`d17662cc-7802-43f5-b58f-bf9f4557d9e8`，target `reference.target_9e7594b653a3`；后续 source/dimension/target 完整精确 hash 及双向差集通过 | D 内早期 wrapper RED 已由 follow-up 关闭，不是当前剩余；该门不是浏览器创建 |
| 主进程监控 UI | H/M：`4aba08be-9e09-4b60-99f0-f88a6dbee937`，实际 API 创建后 UI 查看，7/7 对账 | 不得改称 UI-created；旧资源未被重新保存来制造通过 |
| 真正外部 SDK 混合 DAG | M：独立 SDK 进程、四种 builtin/external 方向、三行精确值/两 ACK/零 InFlight、负例及 Pool 后续复用 | template Source 仍是 EOF scaffold；协议 window ACK 不等于 durable broker ACK |
| Lookup 恢复 | M/D：snapshot 与 batch 新执行加载改变后的当前维表，重放 Upsert 改变关联 | 没有恢复历史维表内容；snapshot ID/TTL 不构成历史内容持久化 |
| 必需故障边界 | M/D：source read 后零 Sink.Write、明确 fanout 一成一败、COMMIT 响应丢失、OS kill、连接恢复/位置恢复；M：MQ ACK 未送达与已送达但 fence 回复丢失 | 不能把早期 441/442/445 pending 继续列为缺代码；第 446 项 Lookup/SOAP/HTTP/MQ 子场景各依自己的域证据，真实 vendor SOAP 仍阻塞 |
| 本地仓库收敛 | M/H/L：五个退役、九个保留，完整历史已在私有 baseline backup 验证保留 | 不需恢复旧仓库或重新删除；不是远端已归档，也不是所有仓库无未提交修改 |

## 4. 来源、目标模式和实际 Catalog/API 覆盖

### 4.1 Source→PG 覆盖

| 来源 | 已证明的路径 | 当前还需的最小交付证据 |
| --- | --- | --- |
| SQL Server | 原 UI 路径和 D 的真实 API handler→Resolver→Runtime 参考链路 | 新操作流的真实配置/处理后预览/目标检查/运行对账；旧链路成功不需否定 |
| PostgreSQL | 多条实际来源→目标路径、cursor/recovery 与慢目标门 | 新增路径受影响时回归；不扩大到任意 SQL 持久快照 |
| MySQL | 原生 Source/Sink、PG 双向组件对账、uint64/Decimal、cursor 等 | **UNVERIFIED：具名 Catalog/API→同一 Runtime→PG 执行**，保留 typed 输入/目标 readback/commit/ACK/终态资源；现有真实 8.4.8 环境可由主实施方使用 |
| Oracle | 已有受限 native Source、元数据/参数/失败保护 | **BLOCKED + 类型处置未完成**；见 §5，不能把补环境当成足够条件 |
| SOAP/XML | 本地真实 TCP SOAP 1.1/1.2 域测试及 SOAP→处理→真实 PG 路径 | 实际指定服务契约与真实执行，见 §6；公共站点 403 不抹掉本地协议证据 |
| HTTP JSON | 本地协议/分页/精确类型；公共 JSON→PG 两行、commit 2/ACK 1/InFlight 0 | 按实际使用的 API 类型/分页/权限声明范围；不以公共 GET 证明其他供应商或 HTTP 写权限 |
| RabbitMQ | 实际 4.2.9 Source→PG+MQ 多目标及来源确认 | UI 能力声明与实际运行关联；不新增自动消息预览 |
| CSV/file | 实际 CSV→处理→PG 和导出 readback→PG | 新 UI 的 Schema 配置/精度往返按其新增范围验收 |

### 4.2 SQL Sink 的真实支持矩阵

C 的 `parseConfig` 与 `configSchema` 一致：默认 Insert；Update/Upsert 要求 `conflict_keys`；**只有 PostgreSQL 允许 Upsert**。其他三个目标的 Upsert 在配置阶段显式拒绝，Catalog 只列 Insert/Update。这是 Planx 当前实现界限，不是数据库能力结论。

| 目标 | Insert | Update | Upsert | 真实执行证据与剩余工作 |
| --- | --- | --- | --- | --- |
| PostgreSQL 18.6 | IMPLEMENTED/VERIFIED | IMPLEMENTED/VERIFIED | IMPLEMENTED/VERIFIED，明确冲突键 | 原生及多条组装路径、exact readback、事务/重复/恢复证据已存在；不得宣称每一种 Source×mode 的笛卡尔积都已测过 |
| SQL Server 2025 / 17.0.4065.4 | IMPLEMENTED，原生组件 VERIFIED | IMPLEMENTED，原生组件 VERIFIED | 未实现，显式拒绝 | **Catalog/API 作为目标的 Insert、Update 具名执行及最终 mode/type 表仍未由 M 的 final-local 更新关闭** |
| MySQL 8.4.8 | IMPLEMENTED，原生组件 VERIFIED | IMPLEMENTED，原生组件 VERIFIED | 未实现，显式拒绝 | **Catalog/API 作为目标的 Insert、Update 具名执行仍 UNVERIFIED**；InnoDB、presence/default/generated、事务回滚和 PG 双向原生对账不等于该产品路径 |
| openGauss 6.0.5 Linux x86_64 | IMPLEMENTED/VERIFIED | IMPLEMENTED/VERIFIED | 未实现，显式拒绝 | 真实登录、目录类型、原生驱动绑定、Insert/Update、精确读回、批次事务回滚、锁等待取消及 Connection/Catalog/API/DAG 路径均有保留证据；不外推其他版本或 Source |

代码定位依据还包括 [MySQL 集成测试](../../planx-engine/internal/builtin/sql/mysql_integration_test.go)、[presence/默认值/计算列测试](../../planx-engine/internal/builtin/sql/presence_integration_test.go)、[原生驱动策略测试](../../planx-engine/internal/builtin/sql/native_drivers_test.go)。它们的原生工厂调用不应被改写成 browser/API 产品运行。对 [API 操作测试](../../planx-engine/internal/api/builtin_operations_test.go) 的检查也表明：connection/compatibility hook 的成功不是 Sink.Write 模式执行。

主实施方可在本轮完成的验收包：

1. 通过现有 Catalog/Resolver/Runtime/API 分别执行 PG→SQL Server Insert/Update、PG→MySQL Insert/Update，并完成 MySQL→PG。无需引入新 Runtime 或恢复退役插件。
2. 使用既有隔离环境中的任务专属 fixture；保留初始/最终目标、实际 execution ID、版本、模式、参数/类型 Schema、每目标 attempted/committed、来源确认与终态 InFlight。Update 要证明键匹配和未选列保留，不把写入调用返回 nil 当完整对账。
3. 将原生负例索引到产品矩阵：unsupported Upsert、missing/NULL、精度/时间缩窄、identity/generated/default、Update 零/多匹配和事务错误。没有执行过的 API 负例保持 UNVERIFIED，不需要为表格美观伪造结果。
4. 明确 MySQL unsigned 值到 PG 的目标类型或显式精确转换；uint64 最大值不能默默塞进 PG bigint。每个 schema/模式拒绝都应在 UI 保持真实。

B §12.2 要求明确支持矩阵，并没有要求所有数据库统一支持全部三种模式。不能把 SQL Server/MySQL/openGauss Upsert 一律列为必须新增的功能；也不能把未实现模式伪装为环境故障。未来若指定场景确需这些 Upsert，再按该需求明确实现与验收。

其他目标已有范围：HTTP 为 JSON Sink 的显式方法/状态/业务成功契约；RabbitMQ 为路由与 publisher confirms；CSV 为 create/append/overwrite 与每批 fsync。不存在由“HTTP Sink”自动推出的通用 SOAP Sink 要求。openGauss Source、Oracle Sink 也不是 B 的本轮输入/目标矩阵。

## 5. Oracle：环境阻塞与真实类型缺口必须分开

**环境条件：**当前没有批准的真实 Oracle 10g 视图测试库。选用 `go-ora/v2 v2.9.0`，代码拒绝 10.1，要求至少 10.2。必须取得实际小版本、字符集/NCHAR 字符集、可见视图/列元数据、真实必要权限和可接受的只读测试数据。较新 Oracle、fake driver 或仅能连通的空库均不能关闭“实际 10g 视图→PG”。

| 类型/能力 | 当前源码事实 | 与原任务的关系和关闭条件 |
| --- | --- | --- |
| 有界 `NUMBER(p,s)` | `p=1..38`、`s=-84..127` 映射精确 Decimal；无约束 NUMBER/FLOAT、缺失精度或歧义 query scale 255 拒绝 | B 明确要求 NUMBER 核查。实际视图中所有需要交付的数值须证明元数据与值精确；必要的显式 bounded CAST 需验证实际值域，不得舍入/截断 |
| 合法小 NUMBER | pure test 暴露正 `1e-130`、`1e-129` 的 pinned-driver 有损往返；`oracleNumber` 明确失败 | 这是**驱动/实现限制**，不是 Oracle 本身不允许这些数值，也不是已修好兼容性。若业务需要该值域，需无损修复/可验证适配并真实 roundtrip；拒绝只完成防损保护 |
| `DATE` / `TIMESTAMP` | civil DateTime；`TIMESTAMP WITH TIME ZONE` 为 UTC instant；不保留原 offset | B 明确要求时间语义。实际 server 元数据、NLS/session、精度、NULL 和目标缩窄行为仍需验证；当前 session 设 UTC 不等于 LTZ 支持 |
| LOB | native descriptor 和 mapper 未实现 LOB | B §12.1 明确点名 LOB，不能宣布 Oracle 核查完成。实际必需 LOB 字段需要有界且保真读取/解码，或对该字段获得明确、实测的转换契约；只取前 N 字符/只改成 String 标签不能当无损交付 |
| LONG | 未实现；需要显式可支持的标量转换或实现 | B 没有要求普适支持所有 Oracle 类型，但 M 明确保留此未决项。必须用实际视图字段清单判定是否涉及；涉及成功交付就是真实实现/转换工作，不能仅写“等环境” |
| `TIMESTAMP WITH LOCAL TIME ZONE` / LTZ | 明确未实现 | 同样依实际视图与时间契约处置；需要证明 session/时区规范化及精确目标值，不能等同于普通 Timestamp 或以 UTC session 猜测正确 |
| 字符/RAW/NULL | 声明支持字符/RAW 子集；Oracle 已把空字符串视为 NULL；参数空字符/空 RAW 明确拒绝且有大小限额 | 必须在真实字符集和权限下核查；不承诺恢复数据库已经消失的 empty/NULL 区分 |
| 恢复与游标 | Oracle 不提供 durable cursor，Catalog 移除该配置；bounded read 有只读事务和期限 | 无稳定键的视图不能宣称可靠增量。B 要求准确能力声明，不强制给任意 Oracle 视图发明 CDC |

这里的“仍需处置”不等于另行要求实现 Oracle 全类型全集。B §7 允许明确拒绝不支持类型或显式转换；但**实际要求交付的字段不能被排除后仍声称原场景成功**。LONG/LTZ/无约束 NUMBER 是否为该场景必需，目前缺真实视图契约，不能提前写成 OUT OF SCOPE。即使实例可用，上述不支持字段仍可能留下真实实现工作。

可先安全推进：保留现有 fail-closed 保护、整理字段/类型/权限验收模板，落实已明确的无损类型适配和其离线回归。依赖未知真实视图或 10.1 支持的决定不得猜测。需要环境的真实读取、PG 对账和供应方类型确认保持 BLOCKED。

## 6. SOAP：协议、返回类型、目标模式和实际端点是四个门

现有 X 支持 SOAP 1.1/1.2、namespace-expanded names、Envelope/Body/Fault、转义标量参数及 page/cursor 绑定、重复元素成行、属性和有限嵌套类型、显式 secondary JSON/XML 解码、业务状态与资源限制。它不是任意 WSDL/XPath 执行器，不支持任意嵌套请求模板、WS-Security、自定义签名或脚本鉴权。B 将超出现有能力的复杂供应商认证列为明确扩展项，不能自动新增为普适交付要求。

[本地 API 参考测试](../../planx-engine/internal/api/builtin_http_reference_test.go) 已有 native HTTP/SOAP→Mapping 精确 Decimal→Validate→真实 PG Insert，经实际 API HTTP server、Resolver 和 Runtime；记录 source=5、commit=5、delivery/ACK=3，并覆盖非终止空页。该证据关闭了 X 早期的“尚未 assembled”状态，但不证明任意供应商返回的全部字段或 PG 所有写入模式。

| 尚需明确/执行的门 | 最小要求 | 归类 |
| --- | --- | --- |
| 指定服务契约 | 版本、endpoint、action、operation namespace、必需参数、认证、业务成功/Fault、分页终止、调用是否有业务副作用 | 可先整理已有契约；供应方/环境缺失部分 BLOCKED。配置本身不是成功请求 |
| 返回类型及提取模式 | 实际 response/inner document 的 rows/field paths、重复元素、NULL/缺失/empty、精确 int/Decimal、日期/时间及所需 Binary/嵌套；schema 与实际样本逐字段对应 | 本地支持的配置可安全补齐并验证；实际必需结构超出现有 scalar request/decoder 能力时属于真实实现或明确扩展，不能全部称网络问题 |
| PG 目标类型 | 用处理后的 Schema 对真实 PG 列精度/scale/nullability/时间语义做检查；List/Struct/Uint64 等依实际目标和显式转换，不因公共类型存在就认定可直接写 | 已有 PG/typed 能力可复用；runtime 仍拒绝有损转换。临时服务返回 Decimal `98.6` 不证明院内记录全集 |
| PG 写入模式 | 选定实际 Insert/Update/Upsert 与必要键；记录目标已有数据、事务和失败行为 | SOAP 参考已证明 Insert。需要的具体模式须有相应交付证据，但 B 不要求穷举所有 SOAP 服务×所有 PG 模式；没有要求新建 SOAP Sink |
| 真实完整执行 | 指定服务→公共 Typed Records→必要处理→PG→真实 readback，对账 commit/ACK/InFlight 和错误阶段 | 当前实际公共 SOAP 成功交付仍 BLOCKED；HEAD、仅 Source.Read 或 synthetic fixture 均不能替代 |

S 的准确阻塞事实：原 W3Schools SOAP DAG 收到 397 bytes 后失败、零 target/ACK，原 HTTP status 未保留；随后唯一额外获准的 bounded Source.Read 收到 **HTTP 403、399-byte Access Denied HTML、private HTTPStatusError，无 transport error**。后者证明端点拒绝，不证明 SOAP parser 故障，也不能反推第一请求的 status。公共 JSON 子测试成功不改变整体公共测试的 SOAP 失败。

**不再向该站点重试，不更换身份/站点绕过限制。** 后续需要可使用的批准测试服务、供应方允许的访问或其正式测试环境。取得前提后才执行受限真实调用；本文不提供额外公共 POST 授权。本地契约/类型工作可以继续，不必等网络门才能做其他收尾。

## 7. 新 UI 的完整操作流，不能止于 source-only preview

U 已验证 metadata-driven Mapping/Lookup 结构化数组、增删排序/撤销、嵌套对象、JSON fallback、无损数值、invalid draft、enum unset/unknown/default、桌面和 375px 布局；**31 文件、249 测试与 TypeScript/Vite build 通过**。实际浏览器只配置了 Mapping/Lookup 草稿并执行 Validate Config；该草稿没有 Source/Sink/Connection，没有真实运行。

| 工作包 | 已有与剩余 | 可接受的完成证据 |
| --- | --- | --- |
| 处理后样本 | U 明确仅 source evidence；main 正在实现 processed preview | 复用已有组件/Runtime 语义，Mapping/CEL/Lookup/Validate/Filter 后的有界 typed 值和 Schema；显示输入/输出、过滤和错误位置。无目标写入、Source ACK、checkpoint 或自动 MQ/SOAP 业务调用；不另造前端 CEL |
| 来源 Schema 配置 | 表单增补未完成来源 record-schema authoring | 可配置 precision/scale/timePrecision/nullability/paths，保留未知和不支持原因；样本不足或不可取样时允许显式契约，不能猜首批数据为全量 Schema |
| 目标字段与类型检查 | 现有兼容 hook 独立存在；U 未关闭 target reconciliation | 真实处理后 Schema 对每个目标逐字段检查；显示模式/键/类型/UNKNOWN/不兼容，精确值无损；不得将 source schema 伪装为 transformed schema |
| Lookup 与质量规则 | 键/返回字段可编辑已验证，尚无此草稿的 lookup execution | 真实有界维表匹配、snapshot/batch/缺失/多匹配/冲突策略、Validate 与 Filter 后果；显示样本范围，不编造缓存命中率或把过滤算提交 |
| 连接与组件流程 | 组件选择、connection probe 已有；W 的就地连接编辑等为后续设计 | 在来源/Lookup/目标配置中使用真实租户资源，连接失败保留输入；声明探查范围，不用“连接正常”代替可写/已写 |
| 配置与执行后果 | W §13 仍说明新建会创建并运行、已有运行服务端保存版本 | 若交付 W 的保存草稿动作，必须有独立持久保存契约且不执行；尚未实现时保留真实按钮后果和显式运行确认，不能改名冒充草稿。无需新建版本历史平台 |
| 失效与异步/草稿保护 | U 只证明 entry editor 的 invalid draft 守卫；W 说明来源修改仍清空结果而非旧样本过期对照 | 区分来源、处理、目标变更影响；过期/旧异步响应不覆盖当前检查，切换节点/布局不重取样或丢配置；未保存编辑、刷新/离开与断线行为真实可解释 |
| 运行与结果核对 | 旧真实 UI gate 已通过，新工作台整体路径未因此通过 | 从新 UI 完成配置/检查/确认/运行，绑定实际 execution 和配置，核对真实目标；逐目标 committed/unknown、Source ACK、InFlight、离线/取消状态不混合 |
| 工作台交互与范围收尾 | 保留品牌和工作区组织；结构化控件已做局部响应式检查 | 新功能的键盘/焦点、窄屏、错误回链与上下文保持；未接线控件有明确原因。正式路径完成后处置隔离原型，不长期维护第二产品实现 |

前五项和真实运行/精度属于 B 的人工使用范围；草稿持久化、细粒度失效及页面交互细节来自 W 的后续操作流程方向，应与原任务区分记录。W 的原型中“本轮不接真实后端”只界定那次原型任务，不能作为整个用户后续请求的永久 OUT OF SCOPE。

以上由主实施方负责。普通安全实现与已有隔离资源内验收无需再次向用户请求“继续”；该结论不授权 audit 方运行服务，也不授权未允许的 SOAP 请求或生产变更。

## 8. 许可、重新打包和最终证据收尾

### 8.1 许可：原任务要求与 release 审查不同

B §5 和 A 明确要求迁移时带上必要许可说明。因此“私有 alpha”不是可以遗漏实际迁移代码、资源和已分发依赖之必要 LICENSE/NOTICE 的理由。

P 已证明旧最终镜像包含项目 LICENSE、Go notices、JS notices，三个文件 mode 0644 且 non-root 可读/hash 匹配。JS collection 记录当时安装图 159 项、实际 bundle 71 项及 19 项未安装/平台可选条目；Victory 补全了 13 个已安装 nested vendor license 与精确版本上游文本。`@napi-rs/wasm-runtime@1.1.5` 和 `@tybys/wasm-util@0.10.2` 的文本缺口仍明确，且当时未在实际 bundle 观察到。这些数字是 P 的快照，不是新 UI bundle 的复核结果。

本轮可关闭的必要工作是把当前迁移代码/实际包含资产的许可来源、锁定依赖、实际 bundle 与 notices 对应起来，并在新 artifact 保留必要文件及可读性。若 dependency/资产范围未变化，可引用原文本和来源，再提供当前输入对应关系；无需无意义地重采集全部历史依赖。未携带的 build-only/optional 项与真正分发缺口分开记录，不能隐藏，也不能不分对象地全部升格为运行阻塞。

P 明确未做 per-file/vendor code、艺术/字体/商标、base image、source-offer 全套法律 release audit，亦未证明 npm peer compatibility 或漏洞状态。B 未规定必须完成一套全面法律意见/安全认证后才可交付本地 alpha；这些不能自动作为新增大项目。但若核查发现实际分发物缺必要许可或义务，必须处理或明确阻塞该分发，不能用“法律审查在范围外”抹掉 B 的必要说明。

### 8.2 旧镜像仍有效，但不是最新 UI 的交付物

P 的最后有效镜像是 `planx-engine-delivery:final-lfk13o-v2`，ID `sha256:d5071aa16f341ddd7ee362206782f9774de492d69f073de8b6d260bc863df61f`。其 287 个 production inputs、`index-DxUVBYlb.js`、Go 1.25.14 linux/arm64 binary、non-root/read-only smoke 和文件权限检查在**当时快照**已经通过。

新 U 的结构化配置以及本轮 processed preview/UI 发生在其后。不能继续用旧镜像的“与 workspace hash 一致”描述今天所有改动，也不能将旧镜像改名就算刷新。需由主实施方完成下列最终包：

1. 等实现收敛，固定五个必要模块的生产输入及实际 dependency/UI build，记录新二进制/镜像/asset/hash、工具链和对应日志。普通文档改动本身不要求重跑数据链路。
2. 对本轮行为改动运行相应 Engine/API/UI 检查；最终组合门覆盖真实可用 PG/SQL Server/MySQL/RabbitMQ。公共服务和长慢目标仍按显式 opt-in/实际执行分别记账，不能把 SKIP 算 PASS，也不用重复已无变化的全部 benchmark。
3. 构建并运行**新的**隔离单 Engine artifact，检查 normal cwd、embedded UI、health、Catalog 实际新 schema/capability、metrics、SQLite ownership、non-root/read-only 约束及 LICENSE/NOTICE。旧实例和真实证据数据不得被清空来完成 smoke。
4. 根 Compose 曾通过 `config --quiet`，未执行 `up`。若交付声明包含 Compose 一键启动，应在独立项目/端口/存储执行该入口，或明确保留 UNVERIFIED；不要写成现有数据卷已经成功升级。
5. 更新最终证据索引到新 UI、processed preview、target API 和 artifact；按既有唯一方式 `sh planx-spec/scripts/sync-workspace-rules.sh --write` 再 `--check` 收尾。本文只记录这个主实施方检查项，不执行、不编辑镜像。

不用为达到“最终”标签进行 push/release、远端归档、生产部署或清除历史失败数据。

## 9. 环境阻塞清单

| 阻塞 | 精确前提 | 本轮仍可做什么 | 不允许的替代 |
| --- | --- | --- | --- |
| Oracle 10g 实际视图 | 批准的真实数据库；实际 10.1/10.2 小版本、视图/字符集/权限/必需字段。10.1 另有现驱动不支持的问题 | 完成已知子集/失败保护/验收配置准备；明确 LOB/LONG/NUMBER/LTZ 的处置和条件实现，不冒充实测 | 用新版本代替 10g；只接通即宣布兼容；未知镜像或医院生产数据 |
| 实际 SOAP 服务 | W3Schools 的唯一补充诊断已返回 403；需批准且可调用的测试端点/访问条件及对应业务契约 | 处理本地类型/请求/目标配置和安全预览的不支持说明，保留真实失败 | 重试原 endpoint、轮换身份/站点或绕过控制；用 local fixture 取代真实兼容性 |

两项当前环境条件只阻塞其依赖验收，不阻止其他收尾。原 openGauss
ARM64 条件已由获批 x86_64 主机上的真实子集验收关闭，但不转化为 ARM64
兼容声明。它们也不自动解释 Oracle/实际 SOAP 必需格式的未实现能力。

## 10. 范围外与有限声明

| 项目 | 归类理由 |
| --- | --- |
| 登录/密码/SSO/IdP/RBAC | B 明确不开发；可信身份边界是公开生产部署前提，资源 scope 校验仍为本轮必需 |
| HA、多 Engine 分布式恢复、跨目标事务、exactly-once | 不是 B 的同机持久 cursor/recovery；不能以缺这些为本轮未完成实现 |
| 固定 24 小时生产 endurance、通用 RSS 硬上限、所有历史数据库版本兼容 | 当前没有这类验收承诺；B 的实际资源/慢目标/取消/性能证据仍需提供，不可两者混同 |
| 历史维表 temporal join、任意流式 Join/watermark/聚合 | 明确超出当前 Lookup/current-dimension 与限定 append 语义 |
| Marketplace、协作、AI 自动生成图、版本历史平台、脚本 Runtime、通用 retry/scheduler | B 的明确非目标；普通安全纠错和显式恢复并不因此被禁止 |
| 通用 SOAP Sink、Oracle Sink、openGauss Source | 不在原请求的 source/target 表；不能自动添加 |
| 所有 SQL 目标 Upsert、全 Oracle 类型、任意 SOAP 供应商鉴权 | 没有普适要求；实际指定业务场景所必需的类型/模式仍须实现或明确解决，不能拿本行排除已知必需字段 |
| 远端 repo 归档/删除、push、发布、registry push、生产操作、新付费资源 | 本任务未授权；本地可交付性不以这些操作为前提 |
| 完整法律 release opinion、全面供应链/漏洞认证 | P 未执行，B 未把这些定义为本地 alpha 的全面认证门；不豁免实际分发物必要许可说明 |

## 11. 主实施方最终检查表

方框表示**本审计尚无完成证据的当前收尾条件**，不是要求审计方越权实施，也不是要求用户逐项批准。已有通过项见 §3，不重复列成未实现。

- [ ] 将本轮 processed preview 的实际结果、Schema、过滤/错误、资源与无写入/ACK/checkpoint 边界接入正式 UI，附具名测试/真实操作证据。
- [ ] 完成来源 Schema、Lookup/质量、处理后→目标字段/类型/模式检查和新工作台真实配置→运行→逐目标对账；诚实区分草稿与执行、样本与运行、UNKNOWN 与不兼容。
- [ ] 为 MySQL Source→PG 及 SQL Server/MySQL target Insert/Update 补 Catalog/API/统一 Runtime 的实际执行与 readback；复用现有原生证据但不改称其来源。
- [x] openGauss 6.0.5 Linux x86_64 Sink 子集完成真实 Insert/Update/type/API、批次回滚和取消验收；Oracle 的真实环境与类型需求及真实 SOAP 仍保持具名 BLOCKED。
- [ ] 对本轮新增/修改路径执行适当最终组合门，并索引 §20 全部类别已有的正例、负例和限制；实际凭据轮换等没有相应证据的项目继续 UNVERIFIED，不靠全包 PASS 推断。
- [ ] 固定最新生产输入，刷新 standalone/embedded UI/image，完成相应隔离 smoke、所声明 Compose 入口及必要 notices 对应关系；记录新 artifact 身份。
- [ ] 最终报告覆盖 B §21 十项交付内容，分开已验证子集、真实实现残项、环境阻塞和范围外；现有 canonical/mirror 仅由主实施方使用同步脚本收尾。
- [ ] 不再要求普通安全工作另获“继续”批准；不增加原公共 SOAP allowance，不操作生产，不做未授权远端发布/退役，不清除保留证据。

本轮能诚实收尾的是：**把可用环境内的产品操作、产品运行矩阵及最新 artifact 做实，并明确留下仍需真实环境或指定类型实现的原任务条目。** 当前仍没有 Oracle/实际 SOAP 的必要证据，最终表述应为“本轮可安全完成项已完成，原完整任务仍有这些具名阻塞/缺口”，不能写“全部任务完成，只差上线”。

## 12. Final local closeout after this audit

The audit tables and unchecked checklist above describe the evidence available
at audit time. Their current resolution is recorded in
[the final workbench delivery report](2026-09-09-builtin-workbench-final-delivery.md)
and the appended checkpoint in the original acceptance matrix. They must not be
read as additional unimplemented copies of already closed work.

Closed with new evidence: five SQLServer/MySQL product-path gates; processed
preview and actual output-schema target compatibility; recursive source Schema
configuration; draft/staleness/confirmation safety; UI-created six-node delivery
and independent actual SQLServer/PG readback; execution-detail/list agreement;
375px UI operation; latest full Engine race and 316 frontend tests/build; current
image build, notices and actual isolated Compose launch; and real PostgreSQL
credential rotation, resource-version fencing, explicit Lookup reopen and final
connection cleanup. Production code was unchanged by the final rotation test.

Still open: sections 5/6/9's actual Oracle view and required-type disposition,
and an approved callable SOAP endpoint/response contract. The openGauss 6.0.5
Linux x86_64 Sink subset was closed by the later 2026-09-12 real gate.
LOB is a real implementation gap; required LONG/LTZ/NUMBER values cannot be
excluded before the actual view contract is known. These remain BLOCKED or
UNVERIFIED, not OUT OF SCOPE. All broader limited claims in section10 remain.
No additional approval was sought for safe local implementation or fixes; no
remote, production, privileged or paid operation was used to close a gate.
