# 目标岗位生成

一个面向学生和求职者的职业发展辅助工具。用户输入专业方向后，应用结合技能数据生成匹配的目标岗位，并提供岗位说明和后续发展建议。

## 功能

- 输入专业方向，生成匹配的目标岗位
- 展示岗位描述、匹配理由和职业发展建议
- 支持 DashScope 兼容接口调用大模型
- 内置技能列表数据，支持后续扩展岗位和技能匹配逻辑
- 提供浏览器端开发模式和 Node.js API 服务模式

## 技术栈

- React 19
- TypeScript
- Vite
- React Router
- Node.js 原生 HTTP 服务
- DashScope 兼容 OpenAI API 的模型接口

## 快速开始

### 安装依赖

```bash
npm install
```

### 启动前端

```bash
npm run dev
```

启动后访问终端输出的本地地址，默认由 Vite 提供开发服务。

### 构建项目

```bash
npm run build
```

### 预览构建结果

```bash
npm run preview
```

## AI 服务配置

项目支持通过环境变量配置 DashScope：

```powershell
$env:DASHSCOPE_API_KEY = "your-api-key"
$env:DASHSCOPE_BASE_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1"
$env:DASHSCOPE_MODEL = "qwen3-next-80b-a3b-instruct"
```

前端直连模式使用 `VITE_DASHSCOPE_API_KEY`。生产环境建议使用后端代理，避免将 API Key 暴露给浏览器。

启动后端代理：

```bash
npm run api
```

后端默认监听 `8787` 端口，提供岗位推荐接口：

```text
POST /api/recommend
Content-Type: application/json

{"major":"计算机科学与技术"}
```

不要将真实 API Key 写入源码、提交到 Git 或发布到前端构建产物。

## 数据文件

`技能列表.xlsx` 是项目使用的技能参考数据，可用于补充技能标签、岗位映射和推荐规则。修改数据文件后，根据应用的数据加载逻辑重新整理或导入相关内容。

## 目录结构

```text
.
├── public/                 静态资源
├── scripts/                辅助脚本
├── server/                 后端 API 代理
├── src/                    React 前端源码
│   ├── services/           大模型服务调用
│   └── ...
├── 技能列表.xlsx           技能参考数据
├── package.json            项目脚本和依赖
└── vite.config.ts          Vite 配置
```

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 启动前端开发服务 |
| `npm run build` | 类型检查并构建生产文件 |
| `npm run preview` | 预览生产构建 |
| `npm run api` | 启动岗位推荐 API 服务 |
| `npm run lint` | 执行 ESLint 检查 |
| `npm run test:dashscope` | 检查 DashScope 配置 |

