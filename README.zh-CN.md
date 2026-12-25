# Codex Ares for Windows · v0.1.0-preview.9

[English](README.md) · [한국어](README.ko.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md)

**这是独立项目的最终参考版本，兼容范围有限。仅提供源代码。**

preview.9 修复了 GitHub 托管的 `windows-2022` 运行器上的源码还原问题，并缩短了 CI 的 Cargo 路径。preview.8 的运行时行为和限制保持不变。

Windows x64 · Codex Desktop `26.1218.6710.0` · Codex `0.180.0`

Ares 保留所选的主模型。在同一轮对话中，每次符合条件的生成开始前，Luna High 都可建议推理强度。如果服务提供商支持对应的基础模型和 Luna，请在对话的模型选择器中选择以下模型和初始强度。

- **Astra 6.3-Ares**
- **Astra 6.2-Ares**
- **Sol 6.2-Ares**
- **Terra 6.1-Ares**

普通模型不会触发评估器。标准 `gpt-6.3-astra` 的两次回复均未产生 Ares 事件。Luna 评估可能会向服务提供商发送任务上下文并产生额外用量。尚未证实回答质量有所提升或能节省令牌。

**6710 实测结果**　四个模型均在后续轮次中完成了 Luna High 评估并返回回复。Astra 6.2 在一次耗时 66.6 秒的 Windows 工具调用前后的强度变化为 `high → medium`。Astra 6.3 在首次生成时由 `medium` 调整为 `xhigh`，第二次生成仍为 `xhigh`。最后一次启动检查修正已在运行中的会话上核对，未重新启动应用。

**已知限制**　通过 `codex_app::create_thread` 传入的首轮请求在四个模型上均出现 `required_evidence_missing`，回退到原生 High。尚未确定普通 GUI 输入是否受影响。未在 6710 上重新验证 Stop、`/compact` 和轮次进行中的手动强度变更。曾观察到初始 `xhigh` 被调整为 `medium`。

**Local Work**　即使通过 `CODEX_TPP_LOCAL_EXECUTOR_CLI_PATH` 指定经验证的官方 CLI，后端使用的 `CODEX_CLI_PATH` 仍会抑制 Registered Core 初始化（[openai/codex#60582](https://github.com/openai/codex/issues/60582)）。远程 PowerShell 返回了结果，但未能确认具体由哪个执行进程处理。依赖 Local Work 时请使用标准 Codex。

从 ZIP 恢复需要外部依赖和匹配版本的 Desktop。压缩包不含私有重启工具、数据库备份或账户信息。

## 构建和运行

准备路径较短的新目录、32 GiB 可用磁盘空间、Git、带 npm 的 Node.js 22 或更高版本、Visual Studio x64 C++ 工具和用于安装 Rust/Cargo 1.99.1 的 rustup。为避免 V8 路径过长，建议将 `CARGO_HOME` 设为不超过 11 个字符的专用绝对路径。在解压目录中新开 PowerShell 窗口，遇到错误立即停止。

```powershell
$env:CARGO_HOME = Read-Host "Short absolute path for a new Ares Cargo cache"
$env:CARGO_INCREMENTAL = "0"
.\scripts\setup.ps1
.\scripts\doctor.ps1 --require-bundle
.\scripts\start.ps1 -PreflightOnly
```

确认状态为 `DESKTOP_CONTRACT_VERIFIED`，且程序包验证和预检均通过。结束当前工作并正常退出 Desktop，然后用 `.\scripts\start.ps1` 启动，用 `.\scripts\status.ps1` 检查实际后端。

## 恢复、切回标准 Codex 和移除

在单独目录中从已验证的 ZIP 重新构建，确认运行正常前请保留恢复点。切回时先正常退出，再从未设置 Ares 环境变量的环境中启动标准 Codex。检查会话、恢复自定义快捷方式后，仅移除 Ares 专用目录和缓存。保留 Codex 主目录、身份验证数据、数据库和共享工具。

开发已于 preview.6 结束，preview.7 修正了运行时问题。preview.8 是最终兼容性记录。没有后续版本支持或安全更新计划。大部分衍生工作使用 OpenAI Codex 完成。

[构建](docs/build.md) · [兼容性](docs/compatibility.md) · [验证记录](docs/validation.md) · [隐私](docs/privacy.md) · [许可证](LICENSE) · [第三方声明](THIRD_PARTY_NOTICES.md)
