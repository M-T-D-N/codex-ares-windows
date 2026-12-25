# Codex Ares for Windows · v0.1.0-preview.9

[English](README.md) · [한국어](README.ko.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md)

**対応範囲を限定した独立プロジェクトの最終リファレンスです。ソースのみを配布します。**

preview.9 では GitHub ホストの `windows-2022` ランナーでのソース復元を修正し、CI の Cargo パスを短縮しました。preview.8 の実行時の動作と制限は変わりません。

Windows x64 · Codex Desktop `26.1218.6710.0` · Codex `0.180.0`

Ares は選択したメインモデルを維持します。同じターン内でも、条件を満たす生成の前に Luna High が推論強度を提案します。プロバイダーがベースモデルと Luna を提供している場合、会話のモデル選択画面で以下のモデルと初期強度を選んでください。

- **Astra 6.3-Ares**
- **Astra 6.2-Ares**
- **Sol 6.2-Ares**
- **Terra 6.1-Ares**

通常モデルでは評価器は動作しません。標準の `gpt-6.3-astra` による応答 2 件で Ares イベントは 0 件でした。Luna の評価では作業の文脈がプロバイダーに送られ、追加の使用量が発生する場合があります。品質向上やトークン削減の効果は実証していません。

**6710 での実測**　後続ターンでは 4 モデルすべてが Luna High の評価を経て応答しました。Astra 6.2 は 66.6 秒の Windows ツール実行の前後で `high → medium` に変化しました。Astra 6.3 は初回生成時に `medium` から `xhigh` に変わり、次の生成でも `xhigh` を維持しました。最後の起動判定の修正は再起動せずに稼働中のセッションと照合しました。

**制限事項**　`codex_app::create_thread` 経由の最初のターンでは全モデルで `required_evidence_missing` が発生し、ネイティブの High にフォールバックしました。通常の GUI 入力への影響は未確認です。6710 では Stop、`/compact`、ターン途中の手動変更を再検証していません。初期設定の `xhigh` が `medium` に変更された例があります。

**Local Work**　`CODEX_TPP_LOCAL_EXECUTOR_CLI_PATH` で検証済みの公式 CLI を指定しても、バックエンド用の `CODEX_CLI_PATH` が Registered Core の初期化を抑止します（[openai/codex#60582](https://github.com/openai/codex/issues/60582)）。リモート PowerShell の出力は確認できましたが、どの実行プロセスが処理したかは確認できませんでした。Local Work が必須なら標準の Codex を使用してください。

ZIP からの復元には外部依存関係と対象バージョンの Desktop が必要です。非公開の再起動ヘルパー、DB バックアップ、アカウント情報は含みません。

## ビルドと起動

短いパスの新規フォルダー、32 GiB の空き容量、Git、npm 付き Node.js 22 以上、Visual Studio x64 C++ ツール、Rust/Cargo 1.99.1 用の rustup を用意します。V8 のため `CARGO_HOME` には 11 文字以内の専用の絶対パスを推奨します。展開先で新しい PowerShell を開き、エラーが出たら中止してください。

```powershell
$env:CARGO_HOME = Read-Host "Short absolute path for a new Ares Cargo cache"
$env:CARGO_INCREMENTAL = "0"
.\scripts\setup.ps1
.\scripts\doctor.ps1 --require-bundle
.\scripts\start.ps1 -PreflightOnly
```

`DESKTOP_CONTRACT_VERIFIED`、バンドル検証と事前確認の成功を確認します。作業を終えて Desktop を通常終了し、`.\scripts\start.ps1` で起動して `.\scripts\status.ps1` でバックエンドを確認します。

## 復元、標準 Codex への復帰、削除

検証済み ZIP を別フォルダーで再ビルドし、動作するまで復旧用データを保管します。標準環境に戻すには通常終了後、Ares の環境変数を設定せず標準 Codex を開きます。会話を確認し、変更したショートカットを元に戻してから Ares 専用フォルダーとキャッシュだけを削除します。Codex ホーム、認証、DB、共有ツールは保持してください。

preview.6 で開発を終了し、preview.7 で実行時の不具合を修正しました。preview.8 は互換性の最終記録です。今後のバージョン対応やセキュリティ更新の予定はありません。派生作業の大半に OpenAI Codex を使用しました。

[ビルド](docs/build.md) · [互換性](docs/compatibility.md) · [検証記録](docs/validation.md) · [プライバシー](docs/privacy.md) · [ライセンス](LICENSE) · [第三者に関する告知](THIRD_PARTY_NOTICES.md)
