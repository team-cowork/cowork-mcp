# 배포

`develop`은 기능 PR의 기본 대상 브랜치입니다. 처음에는 현재 `main`에서 `develop`을 만들고, GitHub 브랜치 규칙에서 `main`에 릴리스 PR 검사와 리뷰를 요구합니다. Codex 마켓플레이스는 `main`을 읽습니다.

1. 최신 `develop`에서 `chore/release-YYYYMMDD.n` 브랜치를 만듭니다. 같은 날의 첫 배포에는 `n=0`을 사용하고, 이후 배포마다 1씩 올립니다.
2. `.github/release-tag`에 `vYYYYMMDD.n` 태그를 적습니다. 변경 범위에 맞춰 SemVer를 올립니다. 패치 배포라면 `npm version patch --no-git-tag-version`으로 `package.json`과 `package-lock.json`을 갱신합니다. `node scripts/plugin-version.mjs --write`로 플러그인 매니페스트 세 개의 버전을 맞춥니다.
3. `release vYYYYMMDD.n` 형식으로 `main`에 PR을 엽니다. 검사가 통과하면 병합하고, 릴리스 커밋을 `develop`에 동기화합니다.

Release 워크플로는 GHCR에 `ghcr.io/team-cowork/cowork-mcp:vYYYYMMDD.n` 이미지를 올리고 GitHub 태그와 릴리스를 생성합니다. 전환 기간에는 `@team-cowork/cowork-mcp`도 npm에 게시합니다. npm 게시에는 `NPM_PACKAGE_NAME` 변수와 `publish.yml`에 등록된 trusted publishing을 사용합니다. 첫 게시용 `NPM_TOKEN`은 trusted publisher를 등록하기 전까지의 예비 인증입니다.

## 첫 원격 배포

1. 검토된 MCP 커밋에서 아래 명령으로 후보 이미지를 만듭니다. 태그에 사용한 커밋 SHA와 GHCR이 반환한 이미지 digest를 기록합니다. 첫 원격 검증을 마친 뒤에 플러그인 릴리스 PR을 `main`에 병합합니다.

   ```sh
   docker buildx build --platform linux/amd64 --push -t ghcr.io/team-cowork/cowork-mcp:sha-$(git rev-parse HEAD) .
   ```

2. cowork-server에 `Prod-CD(mcp)` 환경을 만들고, 새 배포 선언이 들어 있는 체크아웃에서 기존 Vault bootstrap으로 `prod-settings-mcp`를 등록합니다. Nomad가 이미지를 가져올 수 있도록 GHCR 읽기 권한을 설정합니다.
3. cowork-server의 공통 GitHub 변수 `PUBLIC_API_BASE_URL`에 `https://cowork.https.gsmsv.site`, `MCP_RESOURCE_URL`에 `https://cowork.https.gsmsv.site/mcp`를 설정합니다. 같은 `MCP_RESOURCE_URL`이 인가 서버와 MCP에 들어갑니다. `COWORK_MCP_IMAGE`에 `ghcr.io/team-cowork/cowork-mcp@sha256:<digest>`를 지정하고, 배포 선언을 포함한 cowork-server 릴리스를 진행합니다. 후속 이미지도 새 digest를 지정한 뒤 cowork-server production Release를 통해 배포합니다.
4. 보호 리소스 메타데이터가 공개되는지, 토큰 없는 `/mcp` 요청이 `resource_metadata`를 담은 401을 반환하는지 확인합니다. 플러그인 릴리스 전에 검토된 로컬 체크아웃의 지시 파일로 Claude Code와 Codex에서 브라우저 동의를 확인합니다. 두 사용자로 도구 네 개, `cowork-thread`, 권한 경계와 동시 호출을 확인합니다. cowork 앱에서 동의 화면을 사용할 수 있어야 합니다.
5. 원격 플러그인 릴리스를 완료한 뒤 별도 변경으로 npm 게시 단계와 OIDC 권한을 제거합니다. `package.json`의 `bin`, `files`, `prepack`, 잠금 파일의 bin 항목, `src/index.ts`와 stdio 전용 토큰 교환 코드 및 테스트, README의 기존 연결 안내도 같이 제거합니다. 이미 게시된 npm 버전은 기존 설치에서 계속 사용할 수 있습니다.

## 로컬 HTTP 실행

`npm ci`, `npm run build` 이후 `npm start`를 실행합니다.

| 환경 변수 | 값 |
| --- | --- |
| `COWORK_API_URL` | 신뢰하는 gateway origin. Nomad는 Consul mesh의 `http://127.0.0.1:18080`을 사용합니다. |
| `PUBLIC_API_BASE_URL` | 공개 gateway origin이자 OAuth issuer |
| `MCP_RESOURCE_URL` | 같은 공개 origin의 `/mcp`까지 포함한 OAuth 리소스 URL |
| `PORT` | HTTP 포트. 기본값은 `8080`입니다. |

MCP는 토큰의 발급자, 유효기간, 두 대상을 확인하고 동일한 JWT를 mesh를 통해 gateway로 보냅니다. 현재 gateway의 `HEAD /api/team/teams`는 JWT 서명과 만료를 검증한 뒤, 인증된 에이전트에만 scope 필터의 403을 반환합니다. 모든 에이전트 scope에서 이 HEAD 요청이 차단되므로 팀 데이터 조회나 쓰기가 일어나지 않습니다. 이 경로와 메서드 및 상태 코드는 gateway 배포 계약입니다. 두 대상이 있는 토큰은 해당 MCP 요청의 도구 호출에서만 cowork gateway로 전달합니다. [서버 인증 변경](https://github.com/team-cowork/cowork-server/pull/1180)
