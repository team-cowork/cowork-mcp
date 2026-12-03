# 배포

`develop`은 기능 PR의 기본 대상 브랜치입니다. 처음에는 현재 `main`에서 `develop`을 만들고, GitHub 브랜치 규칙에서 `main`에 릴리스 PR 검사와 리뷰를 요구합니다. Codex 마켓플레이스는 `main`을 읽습니다.

1. 최신 `develop`에서 `chore/release-YYYYMMDD.n` 브랜치를 만듭니다. 같은 날의 첫 배포에는 `n=0`을 사용하고, 이후 배포마다 1씩 올립니다.
2. `.github/release-tag`에 `vYYYYMMDD.n` 태그를 적습니다. 변경 범위에 맞춰 `.claude-plugin/plugin.json`의 SemVer를 올립니다. `node scripts/plugin-version.mjs --write`로 Codex와 Antigravity 매니페스트를 동기화합니다. stdio 패키지를 게시하는 동안에는 `npm version <같은 버전> --no-git-tag-version`으로 npm 버전도 맞춥니다.
3. `release vYYYYMMDD.n` 형식으로 `main`에 PR을 엽니다. 검사가 통과하면 병합하고, 릴리스 커밋을 `develop`에 동기화합니다.

Release 워크플로는 GitHub 태그와 릴리스를 생성합니다. 전환 기간에는 `@team-cowork/cowork-mcp`도 npm에 게시합니다. npm 게시에는 `NPM_PACKAGE_NAME` 변수와 `publish.yml`에 등록된 trusted publishing을 사용합니다. 첫 게시용 `NPM_TOKEN`은 trusted publisher를 등록하기 전까지의 예비 인증입니다.

원격 MCP 서버는 cowork-server의 Prod CD가 배포합니다.
