// 온라인 리더보드(Firebase Firestore) 설정.
// 비워 두면 리더보드는 이 기기에만 저장된다(오프라인 모드).
//
// 채우는 법 (FIREBASE_SETUP.md 참고):
//   Firebase 콘솔 → 프로젝트 설정 → 내 앱(웹 </>) → "SDK 설정 및 구성"의 firebaseConfig 값을 그대로 붙여넣기.
//   이 값들은 공개되어도 되는 웹 식별자다. 실제 보호는 firestore.rules(보안 규칙)가 맡는다.
//
// season: 랭킹 시즌 이름(영문/숫자/_/-). 바꾸면 빈 랭킹으로 새로 시작한다(이전 기록은 DB에 그대로 남음).
window.FIREBASE_CONFIG = {
  apiKey: 'AIzaSyBkTe9S5Ua3IkiZDiOXtEF-TPbCi-J7lbc',
  authDomain: 'exodash-board.firebaseapp.com',
  projectId: 'exodash-board',
  storageBucket: 'exodash-board.firebasestorage.app',
  messagingSenderId: '786279840397',
  appId: '1:786279840397:web:cfcf87748d2adf432180c4',
  season: 'expo2026',
};
