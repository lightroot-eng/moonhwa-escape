// 수학 방탈출 설정 파일. 이 파일만 고치면 됩니다.
window.ESCAPE_CONFIG = {
  // 앱스크립트 웹앱 배포 주소(…/exec로 끝나는 주소)를 따옴표 안에 붙여 넣으세요.
  // 비워 두면 기록 없이 학생 화면만 작동합니다.
  API_URL: 'https://script.google.com/macros/s/AKfycbxFCq9L68WkTWxfBB5toeOcKGpoQA552cWHhYUSzxBk5q5zjMnM1L-QbExTp4tURvkD6g/exec',

  // 조 개수 (학생이 고르는 조 번호 1 ~ 이 숫자)
  TEAM_COUNT: 10,

  // 봉투 정답을 틀렸을 때 다시 입력할 수 있기까지 기다리는 시간(초)
  WRONG_WAIT_SECONDS: 60,

  // 조마다 쓸 수 있는 힌트 수
  HINTS_PER_TEAM: 2,

  // 학생 화면이 선생님 공개 여부를 확인하는 간격(초), 교사 진행판 새로고침 간격(초)
  STATUS_POLL_SECONDS: 15,
  BOARD_POLL_SECONDS: 5,

  // 미션 2 '학교 지도' 카드 빈칸. 비워 두면 '(  )층'처럼 빈칸으로 나옵니다.
  // 예: 도서관: '3층',  급식실: '식생활교육관 1층'
  MAP: {
    도서관: '3층',
    상담실: '4층',
    보건실: '2층',
    급식실: '급식실',
    '1학년 교실': '4층',
  },
};
