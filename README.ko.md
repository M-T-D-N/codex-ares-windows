# Codex Ares for Windows · v0.1.0-preview.9

[English](README.md) · [한국어](README.ko.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md)

**제한된 호환 범위를 기록한 독립 프로젝트의 최종 소스 레퍼런스입니다. 실행 파일은 포함하지 않습니다.**

preview.9는 GitHub 호스팅 `windows-2022` 러너의 소스 복원 오류를 수정하고 CI Cargo 경로를 줄였습니다. preview.8의 실행 동작과 제약은 동일합니다.

Windows x64 · Codex Desktop `26.1218.6710.0` · Codex `0.180.0`

Ares는 선택한 메인 모델을 유지합니다. 같은 턴에서 응답을 생성할 때마다 조건이 맞으면 Luna High가 추론 강도를 권고합니다. 공급자가 기본 모델과 Luna를 제공하면 대화의 모델 선택기에서 아래 모델과 시작 강도를 선택하세요.

- **Astra 6.3-Ares**
- **Astra 6.2-Ares**
- **Sol 6.2-Ares**
- **Terra 6.1-Ares**

일반 모델에는 평가기가 개입하지 않습니다. 순정 `gpt-6.3-astra` 응답 2건에서 Ares 이벤트는 0건이었습니다. Luna 평가 시 작업 맥락이 공급자에게 전송되고 추가 사용량이 발생할 수 있습니다. 품질 향상이나 토큰 절감은 입증하지 않았습니다.

**6710 실측 결과** 후속 턴에서 4종 모두 Luna High 평가를 거쳐 응답했습니다. Astra 6.2는 66.6초 걸린 Windows 도구 실행 전후로 `high → medium`으로 바뀌었습니다. Astra 6.3은 첫 생성 시 `medium`에서 `xhigh`로 바뀌고 두 번째도 `xhigh`를 유지했습니다. 마지막 기동 수정은 재시작 없이 실행 중인 세션과 대조했습니다.

**확인된 한계** `codex_app::create_thread`로 전달된 첫 턴은 4종 모두 `required_evidence_missing`으로 네이티브 High를 사용했습니다. 일반 GUI 첫 입력에 같은 결과를 적용할 수 없습니다. 6710에서 Stop, `/compact`, 턴 진행 중 수동 강도 변경은 재검증하지 못했습니다. 시작 시 지정한 `xhigh`가 `medium`으로 변경된 사례가 있습니다.

**Local Work** `CODEX_TPP_LOCAL_EXECUTOR_CLI_PATH`로 검증한 공식 CLI를 지정해도 백엔드용 `CODEX_CLI_PATH`가 Registered Core 초기화를 억제합니다([openai/codex#60582](https://github.com/openai/codex/issues/60582)). 원격 PowerShell 출력은 확인했지만 해당 실행기가 처리했는지 확인하지 못했습니다. Local Work가 필수이면 기본 Codex를 사용하세요.

ZIP으로 복원하려면 외부 의존성과 일치하는 Desktop 설치본이 필요합니다. 비공개 재시작 도우미, DB 백업과 계정 정보는 포함하지 않습니다.

## 빌드와 실행

짧은 새 경로, 여유 디스크 32 GiB, Git, npm을 포함한 Node.js 22 이상, Visual Studio x64 C++ 도구, Rust/Cargo 1.99.1용 rustup을 준비하세요. V8 경로 문제를 피하려면 `CARGO_HOME`에 11자 이하의 전용 절대 경로를 권장합니다. 압축을 푼 폴더에서 새 PowerShell로 실행하고 오류가 나면 중단하세요.

```powershell
$env:CARGO_HOME = Read-Host "Short absolute path for a new Ares Cargo cache"
$env:CARGO_INCREMENTAL = "0"
.\scripts\setup.ps1
.\scripts\doctor.ps1 --require-bundle
.\scripts\start.ps1 -PreflightOnly
```

`DESKTOP_CONTRACT_VERIFIED`, 번들 검증과 사전 검사 성공을 확인하세요. 진행 중인 작업을 끝내고 Desktop을 정상 종료한 뒤 `.\scripts\start.ps1`로 실행하고 `.\scripts\status.ps1`로 백엔드를 확인하세요.

## 복원·기본 Codex 복귀·제거

검증한 ZIP을 별도 폴더에서 다시 빌드하고 정상 동작할 때까지 복구본을 보존하세요. 기본 환경으로 돌아가려면 정상 종료 후 Ares 환경 변수 없이 기본 Codex를 여세요. 대화를 확인하고 변경한 바로가기를 복원한 다음 Ares 전용 폴더와 캐시만 제거하세요. Codex 홈, 인증, DB와 공유 도구는 보존하세요.

preview.6에서 개발을 종료하고 preview.7에서 실행 오류를 정정했습니다. preview.8은 최종 호환 기록입니다. 이후 버전 지원과 보안 업데이트 계획은 없습니다. 파생 작업 대부분에 OpenAI Codex를 사용했습니다.

[빌드](docs/build.md) · [호환성](docs/compatibility.md) · [검증 기록](docs/validation.md) · [개인정보](docs/privacy.md) · [라이선스](LICENSE) · [제3자 고지](THIRD_PARTY_NOTICES.md)
