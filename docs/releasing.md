# 배포

버전 변경은 릴리스 전용 PR에서 진행합니다.

1. 최신 `main`에서 `chore/release-YYYYMMDD.n` 브랜치를 만듭니다. 같은 날의 첫 배포에는 `n=0`을 사용하고, 이후 배포마다 1씩 올립니다.
2. `.github/release-tag`에 배포 태그를 적습니다. npm 버전은 변경 범위에 맞춰 SemVer로 올립니다. 패치 배포라면 `npm version patch --no-git-tag-version`으로 `package.json`과 `package-lock.json`을 함께 갱신합니다.
3. `release vYYYYMMDD.n` 형식으로 PR을 열고, 검사가 통과하면 `main`에 병합합니다.

병합 후 Release 워크플로가 npm 패키지를 게시하고, 병합된 커밋에 GitHub 태그와 릴리스를 생성합니다. 패키지는 npm org `team-cowork`가 소유하는 `@team-cowork/cowork-mcp`입니다. 워크플로는 저장소 변수 `NPM_PACKAGE_NAME`으로 게시 대상을 확인합니다.

npm 인증에는 trusted publishing(OIDC)을 사용합니다. npm 패키지 설정의 Trusted Publisher에 저장소 `team-cowork/cowork-mcp`와 워크플로 `publish.yml`을 등록합니다. `NPM_TOKEN` 시크릿은 패키지가 아직 없어 trusted publisher를 등록할 수 없는 첫 게시에만 씁니다. 첫 게시가 끝나면 이 시크릿과 npm 토큰을 삭제합니다.

npm 게시 후 GitHub 릴리스 생성에 실패하면 같은 워크플로 실행을 다시 실행합니다. npm에 게시된 패키지가 이번 실행에서 만든 패키지와 같으면 GitHub 릴리스 생성을 이어서 진행합니다.

게시한 CLI의 플러그인 연결은 [로컬 MCP 플러그인 설치](plugins.md)에 따라 확인합니다.
