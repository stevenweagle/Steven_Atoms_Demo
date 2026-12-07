# Steven Atoms Demo

> 一句话想法 → Agent 流水线观感 → 页内可交互应用预览 → 本地 JSON 或线上 Blobs 可回看。

面向 [深度赋智 / ROOT](https://atoms.dev/) **AI Native 全栈** 笔试的可运行 Atoms 风格 Demo。  
参考产品：[Atoms](https://atoms.dev/)（对齐「智能体驱动生成 + 可视化展示」的能力与交互范式，**不复刻全站**）。

**无需注册 · 无需 API Key**。默认 Mock 模板生成；主示例是可玩的 **贪吃蛇**。

**本地调试：Windows 10+ 与 macOS 都支持。** 不需要 WSL。装好 Node.js 和 npm 后，PowerShell、cmd、macOS 终端用同一套 `npm install` 和 `npm run dev`。

## 线上地址

https://steven-atoms-demo.netlify.app/

---

## 1. 背景与目标

### 为什么做这个

官方主句要求：做一个可运行网页应用，**通过智能体驱动的方式完成代码（应用）生成，并将生成的应用以可视化网页形式展示**。Highlight 强调：不考「用 Atoms 做 Atoms」，而考能否借助 AI 工具，在有限时间内交出 **可运行、可体验、可扩展** 的产品原型。

### 本仓库怎么对齐

| 官方诉求 | Demo 落点 |
| --- | --- |
| 智能体驱动生成 | 一次提交后自动跑 Planner→…→Publisher 五阶段；服务端异步 `building → ready` |
| 可视化 + 真实交互 | iframe `srcDoc` 预览；模板应用可点可玩（蛇 / 记账 / PPT 等） |
| 持久化 | 本地 `data/*.json`；公网 Netlify Blobs |
| 无需注册 | 无登录墙；顶栏「免登录」只弹出说明 |
| 至少一个延展 | Agent 阶段呈现 + Workspace 隔离 + 构建中列表 + Credits 流水 + 中英/主题 |

### 两种「AI」不要混

| 类型 | 含义 |
| --- | --- |
| **Build-time AI** | 用 Cursor 等编写本工程（Highlight 的 vibe coding） |
| **Runtime 智能体体验** | 用户在 Demo 里一句话 → 流水线 → 生成应用并预览 |

Atoms 平台本身仅作 **UI/流程参考**，不是本仓运行时依赖。

---

## 2. 快速开始

### 环境（Windows / macOS）

| 系统 | 本地调试 |
| --- | --- |
| Windows 10+ | 支持。PowerShell 或 cmd |
| macOS | 支持。终端 |

不需要 WSL。下面的命令两边相同。

- Node.js ≥ 18（本机 18 或 20 或 22 均可；Netlify 构建用 22）
- npm
- 现代浏览器（Chrome / Edge）

### 安装与启动

```bash
cd Steven_Atoms_Demo
npm install --registry=https://registry.npmmirror.com
npm run dev
```

浏览器打开终端提示的地址（默认 [http://localhost:5173](http://localhost:5173)）。

克隆下来就能本地调试。`server/`、`templates/` 和 `vite.config.ts` 都在仓库里。初始数据在 `data/defaults/`。`data/projects.json`、`data/workspaces.json`、`data/billing.json` 被 `.gitignore` 挡住，本机试玩结果不会进 Git。第一次 `npm run dev` 并打开 Dashboard 时，会把 `data/defaults/` 复制成这三份本地文件。已有本地文件时不会覆盖。

| 路径 | 说明 |
| --- | --- |
| `/` | 极简 Landing（示例 CTA） |
| `/dashboard` | 主工作台：生成 / 阶段 / 预览 / 项目 / 账单 |

### 建议验收路径（约 3 分钟）

1. 打开 Dashboard → 点 **立即生成贪吃蛇**（或首页模板卡）  
2. 左侧栏出现 **构建中** 进度；Agent 五阶段走完 → 预览区用方向键玩游戏  
3. 再生成记账、店铺、PPT、房贷或个人主页，确认预览里能点能算，不只是贪吃蛇  
4. 试一次该模板自己的迭代「预设词」→ 账单页能看到按工作区/项目记账  
5. 刷新页面 → 项目仍在对应 Workspace；右上角 **回首页** 可回 Landing；侧栏状态带 `local` 或 `online`  
6. （可选）把余额花低 → Free 引导升 Pro / Plus；Pro/Plus 可 Mock 充值  
7. （可选）设置页 **Reset data**：本地只清 `data/*.json`，公网只清 Blobs  

---

## 3. 功能一览（评审可点）

- **生成台**：自由 prompt 或模板一键生成；Mock 路由到可运行 HTML  
- **六个可玩模板**（画廊里这 6 张，预览都能操作，不只有贪吃蛇）：
  - 贪吃蛇：方向键 / WASD，得分，重新开始
  - 记账本：记一笔、看汇总
  - 外贸店铺：浏览 SKU、发询盘
  - PPT：翻页
  - 房贷计算器：改年限 / 利率并出月供
  - 个人主页：页内「联系我」（演示环境不发真邮件）
  - 对不上这 6 个关键词时，落到兜底页 `counter.html`（可加减）。它不在模板画廊里
- **Agent 流水线**：Planner / Product / Engineer / Reviewer / Publisher；按创建时间推进，轮询不会卡在 Reviewer  
- **构建中列表**：归属当前 Workspace；前端约 1s 轮询 `status/progress`；完成后从列表消失  
- **Workspace**：可创建 / 切换 / 删除（默认「Steven Workspace」不可删；删工作区会硬删其下项目）。名称按界面语言显示后缀  
- **项目库**：按工作区过滤；可删除；卡片和预览条展示累计 `credits_used`  
- **对话迭代（Mock）**：每个模板自己的预设词，点一下就改当前预览；自由输入按关键词匹配，对不上会拒绝。详见 §6  
- **Credits / 会员**：余额不足则禁止新建（至少 6）和迭代（至少 2）；Free 升 Pro / Plus 会 Mock 到账；只有 Pro / Plus 能充值。详见 §6  
- **账单**：流水写明工作区、项目、动作、Credits；可看全部工作区或只看当前工作区  
- **Reset data**：设置页底部。先看本次是 `local` 还是 `online`，只清这一边的项目、额外工作区和账单，并回到默认工作区。套餐、余额、主题、语言、API Key 留在浏览器  
- **导航**：Dashboard 顶栏 **回首页**；品牌区也可回 `/`。没有 `/app`  
- **Skills / 定时任务**：工作台信息架构示意，非真执行  
- **中英切换**：产品文案双语；`API Key` / `Mock` / `Credits` / `Skills` / `PPT` / `SEO` / `Pro` / `Plus` / `Reset data` 保留英文。切换主题或语言后，工作区、构建列表、账单、预设词仍然可用  
- **主题**：默认 Christmas（素材全离线）；可切 Classic  
- **没有登录**：显示名默认 Steven，不是账号。线上所有访客共用一份项目 / 工作区 / 账单；每人浏览器里的套餐和 Credits 各算各的  

---

## 4. 技术架构

### 选型

| 层 | 选择 | 理由 |
| --- | --- | --- |
| 前端 | Vite + React 18 + TypeScript + react-router | 构建快、与已验证的 Netlify 静态发布路径一致 |
| 本地 API | Vite 中间件（`server/local-api-plugin.mjs`） | `npm run dev` 即可联调，不必先装 Netlify CLI |
| 本地持久化 | `data/defaults/` 进 Git；运行时 `data/*.json` 不进 Git | 克隆后第一次启动复制出干净数据；试玩记录留在本机 |
| 生产 | Netlify 静态站 + Function + Blobs | 免费 HTTPS；不把本地 JSON 当线上存储 |
| 生成默认 | Mock 模板库（`templates/*.html`） | 无 Key 也能交付可玩产物；可靠性优先 |
| LLM（预留） | 设置与弹窗共用一套 OpenAI 兼容分类；默认 DeepSeek `deepseek-flash` | 只保存 Key，生成仍走 Mock |

### 运行时拓扑

```
Browser (React SPA)
  → 本地  Vite  /api/*  → local-api-plugin.mjs
                            ├─ store.mjs       data/projects.json · workspaces.json
                            ├─ billing.mjs     data/billing.json
                            ├─ generate.mjs    模板路由
                            └─ build-jobs.mjs  按 created_at 推进 building→ready
  → 公网  Netlify /api/* → functions/api.mjs（Functions 2.0）→ blob-repo.mjs / Blobs
                            Blobs 店名 steven-atoms（projects / workspaces / billing）
```

`server/runtime.mjs` 给两条入口打上 `local` 或 `online`。本地请求不会去连 Blobs，线上请求不会去写 `data/*.json`。`GET /api/health` 的 `storage` 字段就是当前这一边。

### 目录结构（阅读入口）

```
Steven_Atoms_Demo/
├── src/
│   ├── pages/           # Landing + Dashboard（当前主路径）
│   ├── components/      # Topbar / Gallery / Theme / Modal
│   ├── lib/             # api · i18n · settings · creditTariff · templates · mockIterate
│   └── styles/          # tokens / app / christmas
├── server/              # 本地 API、Blobs 仓储、runtime 检测
├── templates/           # 可运行 HTML 模板（蛇、记账、外贸站…）
├── public/              # Logo、圣诞离线素材、本地字体
├── data/defaults/       # 进 Git 的空数据。本地 data/*.json 由它复制，不进 Git
├── netlify/functions/   # api.mjs 承接全部 /api/*
├── netlify.toml
└── README.md            # 本文件（交卷说明以这里为准）
```

> 私有工程规格 / 进度草稿在本地 `docs/`（**不进 Git**），评审请只看本 README。

---

## 5. API 与数据模型

### HTTP API（本地与公网同一套）

| Method | Path | 说明 |
| --- | --- | --- |
| `GET` | `/api/health` | 健康检查；`mode` 与 `storage`（`local` \| `online`） |
| `GET` | `/api/projects?workspaceId=` | 项目列表 |
| `GET` | `/api/projects/:id` | 详情（含 html） |
| `PATCH` | `/api/projects/:id` | 更新 html；`charge=iterate` 时记账 |
| `DELETE` | `/api/projects/:id` | 删除 |
| `POST` | `/api/generate` | 创建 `building` 项目；进度按 `created_at` 推进，约 5 秒走完 |
| `GET/POST` | `/api/workspaces` | 列表 / 新建 |
| `PUT` | `/api/workspaces/active` | 切换当前工作区 |
| `DELETE` | `/api/workspaces/:id` | 删除工作区及其项目 |
| `GET` | `/api/billing?workspaceId=` | Credits 流水 |
| `POST` | `/api/billing/topup` | Mock 充值入账 |
| `POST` | `/api/reset` | 按当前运行环境清空：本地清 JSON，线上清 Blobs |

### Project（核心字段）

| 字段 | 说明 |
| --- | --- |
| `id` / `title` / `prompt` / `html` | 标识与产物 |
| `workspace_id` | 归属工作区 |
| `status` | `building` \| `ready` \| `failed` |
| `progress` | 0–100（构建中） |
| `credits_used` | 项目累计消耗（生成 + 多轮迭代累加） |
| `template_id` / `stages` / `mode` | 模板、阶段条、`mock` |
| `created_at` / `updated_at` | 时间戳 |

### 本地落盘

| 文件 | 内容 |
| --- | --- |
| `data/projects.json` | 项目 |
| `data/workspaces.json` | 工作区 + `active_id` |
| `data/billing.json` | Credits 流水 |

浏览器 `localStorage`（键 `steven-atoms-demo.settings.v1`）：主题 / 语言 / API Key / **plan + credits 余额**。这是本机偏好，不进 Git，也不跟项目存在一起。

线上 Blobs 强一致只保证「写完再读能读到最新的那一份」。没有按人分库。两个人同时生成，后写入的整份列表可能盖住前一次。Credits 不在这份额度里，所以两台浏览器的余额可以不一样，账单却是同一份。

---

## 6. Mock 生成、构建与计费

### 模板路由（节选）

| 条件 | 模板 |
| --- | --- |
| `snake` / 贪吃蛇 | `templates/snake.html` |
| 记账 / ledger | `ledger.html` |
| 外贸 / 独立站 | `trade-shop.html` |
| PPT / 幻灯 | `ppt.html` |
| 房贷 / 月供 | `mortgage.html` |
| 个人主页 / portfolio | `profile.html` |
| 都对不上 | `counter.html`（兜底页，不进画廊） |

这是 **有意的取舍**：Demo 用确定性模板扮演 Engineer 产物，保证「预览能玩」；真多模型编排写在扩展设计里，而不是用空转动画冒充交付。

### 各模板预设词

画廊里的 6 个模板各有一套预设词，按 `template_id` 切换。自由输入对不上该模板的关键词时，会提示不支持，不会假装改成功。兜底页 `counter` 另有一套，只在没命中上面 6 个模板时出现。

| 模板 | 预设词 |
| --- | --- |
| 贪吃蛇 | 变慢 / 变快 / 加大棋盘 / 蛇身变绿 |
| 记账本 | 改成美元 / 加一笔示例 / 放大汇总 / 深色账本 |
| 外贸店铺 | 加 WhatsApp / 降低起订量 / 加一个 SKU / 浅色店铺 |
| PPT | 加问答页 / 放大标题 / 浅色幻灯 / 中文致谢 |
| 房贷 | 默认 20 年 / 显示总还款 / 利率 2.6% / 深色计算器 |
| 个人主页 | 加 Python / 放大名字 / 深色主页 / 换成演示邮箱 |
| 计数器 | 步进 ±5 / 改标题 / 深色 / 更紧凑 |

### 异步构建

1. `POST /api/generate` 立刻返回 `status=building` 的项目（占位 HTML + `result_html`）  
2. 每次读项目时按 `created_at` **materialize** 阶段与 `progress`（约 5s 内走完五阶段）  
3. 前端有构建任务时 **约 1s 轮询** `/api/projects`；完成后 `status=ready`，预览换成真实模板 HTML  
4. 余额不足时前端预检拦截，**不会发起构建**  

### Mock 计费与会员

**扣费公式（与 `server/billing.mjs` / `src/lib/creditTariff.ts` 对齐）**

| 动作 | 公式 | 上限 |
| --- | --- | --- |
| 生成 | `6 + 模板权重 + 提示词长度费` | 16 |
| 迭代 | `2 + 指令长度费` | 6 |

余额不足：生成至少要 **6**、迭代至少要 **2**；不够会提示并跳到账单页，侧栏 Credits 标红，相关按钮禁用。

**套餐（Demo 不真扣款）**

| 方案 | 月度到账（升到此档时 Mock 赠送） | 单独充值 |
| --- | --- | --- |
| Free | 200（初始余额） | ❌ 不支持，须升档 |
| Pro | +2,000 | ✅ Mock +100 / +500 / +2000（≥500 送 20%） |
| Plus | +8,000 | ✅ 同上 |

- 升档：一键切档并到账对应 Credits，流水记为套餐到账  
- 降档：只改方案，**已有余额保留**  
- 账单流水按 **工作区 / 项目 / 动作 / Credits** 展示；项目卡与预览条显示累计 `credits_used`  

主题 / 语言 / API Key / **plan + credits 余额** 存在浏览器 `localStorage`；项目消耗与流水在服务端（本地 JSON / 公网 Blobs）。

数据太乱时：Dashboard → **设置** → **Reset data**。服务端先判断自己是本地还是线上，只清当前这一边：本地清 `data/*.json`，线上清 Blobs。另一边不会被调用。套餐和 Credits 余额仍在浏览器里。线上是共享数据，清一次所有访客都会看到空列表。

---

## 7. Multi-Agent 编排设计（完整设计 · Demo 仅观感层）

目标架构（**运行时未实现真引擎**）：

| 角色 | 输出 | 成功标准 |
| --- | --- | --- |
| Planner | Brief | 可被 Product 消费 |
| Product | Spec（含验收用例） | 可测 |
| Architect | Plan（单页约束） | 可执行 |
| Engineer | Artifact（HTML） | 可打开 |
| Reviewer | Report | 验收通过或列缺陷 |
| Publisher | PreviewRef | 预览可用 |

控制面设想：Orchestrator（SOP/DAG）+ append-only Ledger + 失败回退 Gate + Run 内 Memory。

| 设计角色 | Demo UI | Demo 真相 |
| --- | --- | --- |
| Planner / Product | 阶段 1–2 | 文案与进度 |
| Engineer | 阶段 3 | **真实** Mock HTML 产物 |
| Reviewer / Publisher | 阶段 4–5 | html 非空即交付 |

---

## 8. 思路与取舍

1. **可交付性优先**：无 Key 也能完整演示；主轴是「生成 + 可玩预览」，不是炫酷空转。  
2. **本地优先联调**：开发期用 Vite 中间件 + JSON 文件；避免中途反复推仓/线上改。  
3. **生产路径复用 Netlify**：静态站 + 一个 Function，数据在 Blobs，而不是线上写本地磁盘。  
4. **产品壳适可而止**：Workspace / Skills / Billing / 主题是为了像 Atoms 工作台，但不做真支付、真登录、真 Multi-Agent 总线。  
5. **计费漏斗可演示**：Free 用完只能升档；Pro/Plus 才能充值——像 SaaS，但全程 Mock、零扣款。  
6. **诚实暴露边界**：迭代只支持预设词和少量关键词；开放问题会明确说不支持（Mock）。  
7. **存储按进程分开**：本地和线上各写各的，Reset data 也只清当前这一边。线上没有账号，项目板是共享的。  

---

## 9. 当前能力与边界

现在可以用的：

- Landing + Dashboard：生成、五阶段进度、构建中列表、页内预览  
- 六个可玩模板（蛇、记账、店铺、PPT、房贷、主页）；未命中关键词时用 `counter.html` 兜底  
- Workspace 创建 / 切换 / 删除（默认工作区不可删），项目可删除、刷新后仍在  
- 按模板定制的预设词；自由输入对不上会拒绝  
- Credits 门禁、Free 升 Pro/Plus 到账、仅 Pro/Plus 可 Mock 充值；账单按工作区和项目记账  
- 中英界面、Christmas / Classic 主题  
- 顶栏回首页；设置里 Reset data 按 `local` / `online` 只清当前存储  
- 公网同一套 `/api/*`，数据在 Netlify Blobs  

当前边界：

- 设置里可以保存 API Key，生成仍走 Mock  
- 没有真 Multi-Agent 总线、工具沙箱、SOP 引擎  
- 没有赛马、真支付、真登录、真定时任务，Skills 只是示意  

---

## 10. 后续可以做

1. `stages` 升级为服务端状态机，并留下可回放的 ledger（仍可先单模型）  
2. `GENERATION_MODE=auto`：配了 Key 就走 LLM，失败再降回 Mock  
3. 多模型分角色，Engineer 赛马 2–3 路  
4. 多文件工程产物和沙箱预览  
5. 人工批准闸门，以及 Skills 真执行  

---

## 11. 上 GitHub + 公网（Netlify）

本地 `npm run dev` 用 `data/*.json`。公网用同一套 `/api/*`，数据进 **Netlify Blobs**（`server/blob-repo.mjs`）。`docs/` 已在 `.gitignore`，不会进仓。

如果目录里还没有 Git 仓库，在项目根目录：

```bash
cd C:\Z\AI\Steven_Atoms_Demo
npm install
git init
git add .
git status
```

`git status` 里不应出现 `docs/`、`node_modules/`、`dist/`、`.env`，也不应出现 `data/projects.json`、`data/workspaces.json`、`data/billing.json`。这三份是本机数据。仓库里只提交 `data/defaults/`。然后：

```bash
git commit -m "Steven Atoms Demo: generate, preview, workspaces, mock billing"
```

GitHub 上新建一个 **Public** 空仓库（不要勾 README），按页面给的地址：

```bash
git remote add origin https://github.com/<you>/<repo>.git
git branch -M main
git push -u origin main
```

Netlify：

1. [https://app.netlify.com](https://app.netlify.com) → **Add new site** → **Import an existing project** → 选这个 GitHub 仓库。  
2. 构建设置不用改，以仓库 `netlify.toml` 为准：`npm run build`，发布目录 `dist`，函数目录 `netlify/functions`，Node 22。  
3. 站点地址：https://steven-atoms-demo.netlify.app/ 。Blobs 随站点自动可用，不用另建数据库。  
4. 冒烟：打开 `/dashboard`，状态应为 `online` → 生成贪吃蛇 → 流水线走完 → 预览能玩 → 再点开另一个模板确认能操作 → 刷新后项目还在 → 账单有扣费。可选试 Free 升 Pro、Pro Mock 充值，以及设置里的 Reset data（只会清这个站点的 Blobs）。

本地仍用 `npm run dev`。不要用生产站点调试文件存储；线上读写都在 Blobs。

---

## 12. 品牌与体验

- Logo：官方 Atoms 图标（页面用 `public/brand/atoms-logo.png`）  
- 色板对齐 atoms.dev：雾灰底 + `#4267FF` 蓝 + 少量紫强调  
- 默认 Christmas GUI；素材与字体均在仓库内，**运行时不依赖外链 CDN**  

---

## License / 说明

本仓库为笔试演示工程。Atoms 为深度赋智产品品牌；本 Demo 仅作能力对齐参考实现，不构成官方附属或开源授权声明。
