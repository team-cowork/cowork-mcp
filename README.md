# cowork-mcp

cowork의 팀과 채널에서 스레드를 찾고, 메시지를 읽고, 승인한 답변을 게시합니다. 플러그인은 도구 4개와 `cowork-thread` 스킬을 제공합니다. 원격 서버를 운영에 배포한 뒤 아래 방법으로 연결할 수 있습니다. 브라우저에서 인증을 시작하면 cowork 앱에서 요청 권한을 확인하고 승인합니다.

## Claude Code

```sh
claude plugin marketplace add team-cowork/cowork-mcp
claude plugin install cowork-mcp@cowork-mcp
```

Claude Code에서 `/mcp`를 열고 cowork 서버를 선택한 뒤 인증합니다. 플러그인이 원격 HTTP 서버를 등록합니다. [Claude Code MCP 문서](https://code.claude.com/docs/en/mcp) · [Claude Code 클라이언트 메타데이터](https://claude.ai/oauth/claude-code-client-metadata)

## Codex

```sh
codex plugin marketplace add team-cowork/cowork-mcp --ref main
codex plugin add cowork-mcp@cowork-mcp
```

플러그인이 원격 HTTP 서버를 등록합니다. Codex에서 `/mcp`를 열고 cowork 서버의 인증을 완료합니다. 플러그인 MCP 서버를 읽지 않는 클라이언트에서 서버만 등록하려면 다음 명령을 사용합니다. CIMD를 지원하는 Codex 버전이 필요합니다. [Codex 플러그인 패키징](https://developers.openai.com/plugins/build/plugins) · [Codex MCP와 CIMD](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)

```sh
codex mcp add cowork --url https://cowork.https.gsmsv.site/mcp
codex mcp login cowork --oauth-client-registration cimd
```

## Antigravity

```sh
git clone --branch main https://github.com/team-cowork/cowork-mcp.git
agy plugin install ./cowork-mcp
```

Antigravity에서 설치된 플러그인을 켭니다. Antigravity CLI에서는 `/mcp`에서 연결 상태를 확인합니다. 플러그인이 `mcp_config.json`의 원격 서버를 등록하고 Antigravity가 CIMD로 OAuth를 시작합니다. [Antigravity 플러그인 문서](https://antigravity.google/docs/build-plugins/) · [Antigravity MCP OAuth 문서](https://antigravity.google/docs/mcp#oauth)

## 기존 stdio 연결

원격 배포 확인 전까지 기존 npm 패키지와 설정을 사용할 수 있습니다. 에이전트 토큰은 이전과 같이 `COWORK_AGENT_TOKEN`으로 설정합니다.

```sh
npx -y @team-cowork/cowork-mcp
```

기존 설정의 `COWORK_API_URL`에는 gateway origin이 필요합니다. 서버 실행과 배포 절차는 [릴리스 문서](docs/releasing.md)에 있습니다.
