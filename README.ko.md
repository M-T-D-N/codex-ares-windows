# Windows용 Codex Ares

**0.1.0-preview.7은 마지막 소스 프리뷰의 오류 정정판입니다.** Main이 긴 작업을 수행하는 동안 Luna 연결을 유지하고 Luna가 응답하지 않아도 사용자가 직접 정한 강도를 우선합니다. 별도 폴더에서 새로 빌드하세요. [실제 Desktop과 모델 검증 기록](docs/validation.md)은 preview.6 기준입니다. 정정판은 로컬 모의 공급자로 검증했습니다. 개발 종료 방침은 유지합니다.

아래 Windows Desktop 버전에서만 사용하세요. 이후 Codex 업데이트로 Ares가 시작되지 않을 수 있습니다. 이 경우 Codex 기본 아이콘으로 실행하세요. 추가 호환성 및 보안 업데이트 계획은 없습니다.

Ares는 Codex Desktop에서 선택한 메인 모델을 유지하면서 생성 단계별 추론 강도를 조정합니다. 현재 공급자가 해당 기본 모델과 Luna High를 제공하면 **Astra 6.3-Ares**, **Astra 6.2-Ares**, **Sol 6.2-Ares**, **Terra 6.1-Ares**를 선택할 수 있습니다. Luna가 권고를 보내기 전에 사용자가 강도를 바꿨다면 사용자의 설정을 우선합니다.

[English](README.md) · [한국어](README.ko.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md)

**Local Work로 이 PC에서 PowerShell을 실행한다면 기본 Desktop 아이콘으로 시작하세요.** 이전 Desktop 26.1120.6357.0에서는 Ares로 시작한 뒤 Local Work도 Ares CLI를 선택했고, 원격 명령은 PowerShell 시작 전에 실패했습니다. 아래 사전검사는 모델 백엔드를 확인합니다. 전환 전 [Windows 호환 범위](docs/compatibility.md)를 확인하세요.

## 설치와 실행

대상은 **Windows x64, Codex Desktop 26.1218.5643.0, 네이티브 0.180.0**입니다. Git, Node 22 이상과 npm, Visual Studio x64 C++ 도구가 필요합니다. Rust와 Cargo는 1.99.1로 고정합니다. [빌드 안내](docs/build.md)에 따라 소스와 Cargo 캐시의 경로를 짧게 지정하세요. 소스 압축을 푼 프로젝트 폴더에서 PowerShell로 실행하세요.

```powershell
npm run setup
.\scripts\doctor.ps1
.\scripts\start.ps1 -PreflightOnly
```

설치 스크립트가 소스를 복원하고 CLI와 동반 실행 파일 4개를 빌드한 뒤 번들과 로컬 프로토콜 검증 결과를 생성합니다. 위 검사가 통과하면 다른 Codex 작업을 마치고 Desktop을 정상 종료하세요. `.\scripts\start.ps1`로 시작하고 `.\scripts\status.ps1`에서 현재 창에 연결된 백엔드를 확인할 수 있습니다. 오프라인 빌드, 업데이트, 복구와 제거 절차는 [빌드 안내](docs/build.md)에 있습니다.

## 대화에서 Ares 선택하기

사용할 대화의 모델 목록에서 **Astra 6.3-Ares**처럼 이름 끝에 `-Ares`가 붙은 항목을 고르고 초기 추론 강도를 **Medium** 등으로 지정하세요. 일반 Astra 6.3을 선택하면 Luna가 동작하지 않습니다. Ares 항목이 없으면 시험 메시지를 보내기 전에 `.\scripts\status.ps1`로 연결된 백엔드를 확인하고 [호환 범위](docs/compatibility.md)를 확인하세요.

## 검증과 데이터

Windows 소스 복원은 일반 파일 11,367개와 링크 1개의 내용·Git 모드를 대조하고, 배포된 SQL 마이그레이션 81개의 줄바꿈 바이트를 보존합니다. 실제 확인한 실행 파일, Desktop, 서비스와 각 시험 결과는 [검증 기록](docs/validation.md)에 구분했습니다.

Main과 Luna는 사용자가 구성한 공급자를 이용합니다. Luna가 작업 맥락을 전송하고 토큰을 추가로 사용할 수 있습니다. 응답 완료나 강도 기록만으로 공급자 내부 연산량, 품질 또는 비용 절감을 판단할 수 없습니다. 공개물에는 소스만 배포하며 인증정보·대화·로그·DB·복구 사본은 제외합니다. [개인정보](docs/privacy.md) · [호환 범위](docs/compatibility.md) · [변경 내역](docs/changes.ko.md) · [라이선스](LICENSE) · [제3자 고지](THIRD_PARTY_NOTICES.md)
