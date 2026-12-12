# DevLog 자동 검사와 운영 배포

Node.js 24에서 `frontend` 폴더로 이동해 다음 명령을 실행합니다.

```sh
npm ci
npm run lint
npm test
npm run build
```

Vitest와 jsdom으로 실제 React 화면, 라우팅과 API 요청 구성을 검사합니다. 테스트는 모의 응답을 사용하므로 운영 API 주소, 로그인 계정, 이메일 발송 키가 필요 없습니다.

## 배포 순서

1. 변경 사항을 `dev`에 반영하고 GitHub Actions의 **DevLog frontend** 검사가 성공했는지 확인합니다. 같은 검사는 `dev`, `main`, `deploy`로 보내는 푸시와 풀 리퀘스트에서 실행됩니다.
2. 검증한 커밋을 그대로 `deploy`로 보냅니다. 예를 들어 `git fetch origin` 후 `git rev-parse origin/dev`가 성공한 검사의 커밋과 같은지 확인하고 `git push origin origin/dev:refs/heads/deploy`를 실행합니다.
3. GitHub의 `deploy` 필수 검사 규칙이 통과하지 않은 커밋의 반영을 차단합니다. 새 커밋을 만들었거나 검사가 실패하면 먼저 `dev`에서 다시 검사합니다. 브랜치가 갈라졌다면 변경을 통합한 다음 검사합니다.
4. `deploy`의 재검사와 Vercel 배포 결과를 확인합니다. 이 규칙은 GitHub 브랜치 업데이트에 적용됩니다. 호스팅 대시보드에서 임의 커밋을 직접 배포하는 작업은 적용 범위 밖입니다.
