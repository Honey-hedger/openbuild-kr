# OG 이미지 전용 폰트

`app/opengraph-image.tsx`가 서버에서 읽는 Noto Sans KR(SIL Open Font License 1.1) 글자 부분 집합입니다.
OG 이미지에 쓰는 글자만 들어 있어 파일이 작습니다. 이미지 문구를 바꾸면 아래 글자 목록에 새 글자를 더하고 다시 받으세요.

글자 목록: ` &.012569?AIbdeiklnopru·→가개걸검겠국그기까니된드들떤러로만새색소스습시어없에오이인작장저증탐픈한`

받는 방법: `https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@700&text=<글자 목록 URL 인코딩>`을
TTF를 돌려주는 User-Agent로 요청하고, CSS 안의 `fonts.gstatic.com` 주소를 내려받습니다(400도 같은 방법).
