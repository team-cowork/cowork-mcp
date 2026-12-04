# cowork-mcp

`COWORK_API_URL`에 cowork gateway 주소를 설정합니다. 채널 ID와 스레드 ID를 알고 있고 메시지만 읽으려면 `cowork-mcp login --scope chat:read`를 실행합니다. 브라우저에서 채팅 읽기 권한 하나에 동의하면 `read_thread`를 사용할 수 있습니다.

팀·채널·스레드 목록도 조회하려면 `cowork-mcp login`을 실행합니다. 스레드에 메시지를 보내려면 `cowork-mcp login --write`로 쓰기 권한도 요청합니다.

MCP 호스트에는 명령을 `cowork-mcp`, 전송 방식을 `stdio`로 지정하고 로그인할 때 사용한 `COWORK_API_URL`을 설정합니다. CLI는 사용자 프로필에 저장한 gateway별 세션을 읽고 토큰을 자동 갱신합니다. 기존 `COWORK_AGENT_TOKEN`을 설정한 호스트는 해당 토큰을 우선 사용하므로 브라우저 로그인을 사용하려면 이 변수를 해제합니다.
