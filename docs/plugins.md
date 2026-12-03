# 로컬 MCP 플러그인 설치

Claude Code, Codex, Antigravity에서 플러그인을 설치하면 호스트가 `cowork-mcp` 명령을 실행하고 표준 입출력으로 연결합니다. 각 호스트에서 `cowork-thread` 스킬과 스레드 도구 네 개를 사용할 수 있습니다.

## CLI 준비

Node.js 22.13 이상에서 다음 명령으로 CLI를 설치합니다.

```sh
npm install --global @team-cowork/cowork-mcp
```

MCP 호스트가 `PATH`에서 `cowork-mcp`를 찾을 수 있어야 합니다. `COWORK_API_URL`에는 경로를 제외한 cowork gateway 주소를 설정하고, 그 환경에서 호스트를 시작합니다. 데스크톱 앱은 앱이 실행되는 환경에 변수를 설정한 뒤 다시 시작합니다.

| 설치한 CLI | 인증 방법 |
| --- | --- |
| npm 버전 `0.1.2` | 호스트 환경에 `COWORK_AGENT_TOKEN`을 설정합니다. |
| 브라우저 로그인을 지원하는 CLI | 같은 사용자 계정과 gateway 주소로 터미널에서 `cowork-mcp login`을 한 번 실행합니다. `COWORK_AGENT_TOKEN`이 설정되어 있으면 CLI가 그 토큰을 우선 사용합니다. |

## 호스트에 플러그인 등록

아래 설치 명령은 플러그인이 `main`에 반영된 후 사용할 수 있습니다.

**Claude Code**

```sh
claude plugin marketplace add team-cowork/cowork-mcp
claude plugin install cowork-mcp@cowork-mcp
```

**Codex**

```sh
codex plugin marketplace add team-cowork/cowork-mcp --ref main
codex plugin add cowork-mcp@cowork-mcp
```

**Antigravity**

```sh
git clone --branch main https://github.com/team-cowork/cowork-mcp.git
agy plugin install ./cowork-mcp
```

등록 후 호스트에서 새 세션을 시작합니다. 읽기 권한이 있는 채널과 스레드의 ID로 `read_thread`를 호출해 연결을 확인할 수 있습니다.
