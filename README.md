# 탭트레이 램프

손끝으로 톡 켜는 수납형 데스크 램프. 디자인프로토타이핑 기말 Track A.

- `index.html` 제품 소개 웹사이트 (발표자료 페이지)
- `arduino/taptray_lamp.ino` 램프 제어 코드 (터치 D2, LED D9)
- `img/` 렌더 이미지, `img/photo/` 실물 사진 자리

## 실물 사진 넣는 자리 (img/photo/)
| 파일 이름 | 들어갈 사진 |
|---|---|
| use-1.jpg | 손가락으로 트레이의 동그라미를 누르는 장면 |
| use-2.jpg | 켜 둔 램프 옆에서 이어폰이나 열쇠를 트레이에 올려 두는 장면 |
| use-3.jpg | 두 번 눌러 끄는 장면 |
| ideation.jpg | AI 아이데이션 이미지 |
| real.jpg | 조립한 실물 전체 |
| joint.jpg | 뚜껑과 몸통 끼움 부분 |
| inside.jpg | 바닥 안의 아두이노와 브레드보드 |
| cap.jpg | 하우징 마개와 전선 |
| print.jpg | 출력 과정 |

사진이 없으면 use 사진은 렌더로 대신 나오고, 나머지 칸은 자동으로 숨겨짐.

## 배포 (GitHub Pages)
1. GitHub에서 새 저장소 만들기 (예: taptray, Public)
2. 이 폴더 안의 파일을 전부 올리기
3. Settings → Pages → Branch: main, 폴더: / (root) → Save
4. 1~2분 뒤 `https://<아이디>.github.io/taptray/` 로 접속

## 램프와 연결
노트북 크롬에서 페이지를 열고 '램프 연결'을 누른 뒤 아두이노 포트를 고르면 됨.
아두이노 IDE의 시리얼 모니터가 열려 있으면 연결이 안 되니 닫아야 함.
