# GPTXDS 0.1 · ACP 多智能体工作台

桌面客户端，面向 Windows 和 macOS。通过标准输入输出连接本机的 ACP v1 Agent。每条配置启动一个独立进程。支持独立窗口、双栏、四格、流式文本、计划、工具状态、权限选择和取消。

## 启动

安装 Node.js 22.12+ 或 24，在本项目目录运行以下命令。首次安装需要下载 Electron。

```sh
npm ci
npm start
```

点击「添加 Agent」，选择目标项目目录。命令和参数分开填。先在终端完成 Agent 的安装、登录和模型设置。优先使用原生可执行文件绝对路径，尤其是从 macOS Finder 启动时。Windows 不直接执行 .cmd 或 .bat。

| 场景 | 程序 | 启动参数 |
| --- | --- | --- |
| 本地离线演示 | node | ["C:/dev/GPTXDS/desktop/fixture.cjs"] 或 ["/Users/me/GPTXDS/desktop/fixture.cjs"]，替换成实际路径 |
| OpenCode | opencode | ["acp"] |
| 已安装的 Codex ACP 适配器 | codex-acp | [] |

离线演示可添加两次，取不同名称。保存后分别点连接、发送任意内容，检查两个模拟权限请求。演示只回显文本，不读文件、不调用模型。
真实使用时参考 [OpenCode ACP](https://opencode.ai/docs/acp/) 和 [Codex ACP](https://github.com/zed-industries/codex-acp)。中转站和模型在相应 Agent 里设置。API 地址不能直接作为 ACP 程序。

## 面板

- 顶部切换单栏、双栏和四格。拖动左边的会话调整分组顺序。点击列表或按 Ctrl / ⌘ + 1–9 切换到对应面板所在的一组。更窄的窗口自动纵向排列。
- Ctrl / ⌘ + Enter 发送。Shift + Ctrl / ⌘ + O 或 ↗ 弹出当前会话，可拖到第二块屏幕。关闭独立窗口不会结束后台会话。主窗口与独立窗口同步消息和审批，草稿各自独立。
- 选择「断开」或退出应用会结束连接。重连新建上下文。配置与顺序保存在 Electron 用户数据目录的 agents.json 中。消息仅在内存中保留最近 300 条。编辑配置会清空该面板记录。
- 仅运行可信 Agent，子进程继承本机环境。客户端没有给 Agent 加操作系统沙箱。审批仅覆盖 Agent 主动发起的请求。多个 Agent 编辑同一文件可能冲突，推荐使用独立 worktree。不要在启动参数中填写密钥。
- 当前未实现自动委派、历史会话恢复、客户端代管文件及终端、内置登录或模型选择。部分 Agent 依赖这些能力，兼容性需逐个测试。

## 开发

运行 npm test 做离线测试。在目标系统执行 npm run pack，输出在 out/，属于未签名的本地应用目录。旧版 MCP 与网页工具见 [独立说明](LEGACY.md)。
