/*
  탭트레이 램프 - 최종 코드
  - 터치센서 TTP223 SIG -> D2  (VCC 5V, GND)
  - LED 스트립: D9 -> 1kΩ -> NPN 트랜지스터 베이스, 컬렉터 -> 스트립 (-), 스트립 (+) -> 5V, 이미터 -> GND
  동작
  - 꺼진 상태에서 톡: 100%로 켜짐
  - 켜진 상태에서 톡: 100 -> 70 -> 40 -> 15 -> 100 ... 순서로 밝기 변경
  - 톡톡(0.35초 안에 두 번): 켜져 있으면 천천히 꺼짐, 꺼져 있으면 100%로 켜짐
  - 뽀모도로(웹에서 시작): 집중 25분은 100%, 휴식 5분은 40%. 시간이 끝나면 빛이 세 번 숨 쉬듯
    깜빡인 뒤 다음 시간으로 넘어감. 램프가 시간을 직접 재므로 웹을 닫아도 계속됨. 톡톡으로 끄면 멈춤
  웹사이트 연동 (시리얼 9600)
  - 보냄: "S,<켜짐 0/1>,<밝기 %>"  상태가 바뀔 때마다, "E,TAP" / "E,DOUBLE" 터치 순간
          "F,<0 없음/1 집중/2 휴식>,<남은 초>" 뽀모도로 중 1초마다, "E,FOCUS_END" / "E,BREAK_END" 시간이 끝날 때
  - 받음: 't' 톡, 'd' 톡톡, '?' 현재 상태 다시 보내기
          'p' 뽀모도로 시작, 'q' 데모 뽀모도로(25초/5초), 'x' 뽀모도로 멈춤
*/

const uint8_t TOUCH_PIN = 2;
const uint8_t LED_PIN   = 9;

const uint8_t LEVELS[]   = {100, 70, 40, 15};   // 밝기 단계 (%)
const uint8_t LEVEL_COUNT = 4;

const unsigned long DEBOUNCE_MS   = 30;    // 이보다 짧은 신호는 무시
const unsigned long DOUBLE_TAP_MS = 350;   // 두 번째 톡을 기다리는 시간
// 웹 화면의 전환 시간과 같은 값 (웹 CSS --dur-on / --dur-step / --dur-off)
const unsigned long FADE_ON_MS   = 400;
const unsigned long FADE_STEP_MS = 300;
const unsigned long FADE_OFF_MS  = 800;

// 뽀모도로
const unsigned long FOCUS_MS      = 25UL * 60 * 1000;   // 집중 25분
const unsigned long BREAK_MS      = 5UL * 60 * 1000;    // 휴식 5분
const unsigned long DEMO_FOCUS_MS = 25000;              // 데모: 25초
const unsigned long DEMO_BREAK_MS = 5000;               // 데모: 5초
const uint8_t       BREAK_LEVEL   = 2;                  // 휴식 밝기 LEVELS[2] = 40%
const unsigned long CUE_MS        = 3000;               // 알림: 1초에 한 번씩 세 번 숨쉬기

bool    isOn = false;
uint8_t levelIndex = 0;

uint8_t pomo = 0;            // 0 없음, 1 집중, 2 휴식
bool    pomoDemo = false;
unsigned long phaseStart = 0, phaseLen = 0, lastTick = 0, cueStart = 0;
bool    cue = false;

// 페이드
float   pwmNow = 0, pwmFrom = 0, pwmTo = 0;
unsigned long fadeStart = 0, fadeDur = 1;

// 터치
bool    rawLast = false, stable = false;
unsigned long rawChangedAt = 0;
uint8_t tapCount = 0;
unsigned long firstTapAt = 0;

uint8_t pctToPwm(uint8_t pct) {
  // 사람 눈에 고르게 보이도록 감마 2.0 적용
  float x = pct / 100.0;
  return (uint8_t)(255.0 * x * x + 0.5);
}

void fadeTo(uint8_t pct, unsigned long dur) {
  pwmFrom = pwmNow;
  pwmTo = pctToPwm(pct);
  fadeStart = millis();
  fadeDur = dur;
}

void sendState() {
  Serial.print("S,");
  Serial.print(isOn ? 1 : 0);
  Serial.print(",");
  Serial.println(isOn ? LEVELS[levelIndex] : 0);
}

void sendPomo() {
  unsigned long left = 0;
  if (pomo) {
    unsigned long gone = millis() - phaseStart;
    left = gone < phaseLen ? (phaseLen - gone + 999) / 1000 : 0;
  }
  Serial.print("F,");
  Serial.print(pomo);
  Serial.print(",");
  Serial.println(left);
}

void startPhase(uint8_t p) {
  pomo = p;
  phaseStart = millis();
  lastTick = phaseStart;
  if (p == 1) phaseLen = pomoDemo ? DEMO_FOCUS_MS : FOCUS_MS;
  else        phaseLen = pomoDemo ? DEMO_BREAK_MS : BREAK_MS;
  isOn = true;
  levelIndex = p == 1 ? 0 : BREAK_LEVEL;
  fadeTo(LEVELS[levelIndex], FADE_ON_MS);
  sendState();
  sendPomo();
}

void stopPomo() {
  if (!pomo) return;
  pomo = 0;
  cue = false;
  sendPomo();
}

void singleTap() {
  Serial.println("E,TAP");
  if (!isOn) {
    isOn = true;
    levelIndex = 0;
    fadeTo(LEVELS[levelIndex], FADE_ON_MS);
  } else {
    levelIndex = (levelIndex + 1) % LEVEL_COUNT;
    fadeTo(LEVELS[levelIndex], FADE_STEP_MS);
  }
  sendState();
}

void doubleTap() {
  Serial.println("E,DOUBLE");
  if (isOn) {
    isOn = false;
    fadeTo(0, FADE_OFF_MS);
    stopPomo();                         // 끄면 뽀모도로도 멈춤
  } else {
    isOn = true;
    levelIndex = 0;
    fadeTo(LEVELS[levelIndex], FADE_ON_MS);
  }
  sendState();
}

void setup() {
  pinMode(TOUCH_PIN, INPUT);
  pinMode(LED_PIN, OUTPUT);
  analogWrite(LED_PIN, 0);
  Serial.begin(9600);
  Serial.println("READY");
  sendState();
}

void loop() {
  unsigned long now = millis();

  // 1) 터치 읽기 (디바운스)
  bool raw = digitalRead(TOUCH_PIN) == HIGH;
  if (raw != rawLast) { rawLast = raw; rawChangedAt = now; }
  if (now - rawChangedAt > DEBOUNCE_MS && raw != stable) {
    stable = raw;
    if (stable) {                       // 손가락이 닿는 순간
      if (tapCount == 0) firstTapAt = now;
      tapCount++;
      if (tapCount >= 2) { doubleTap(); tapCount = 0; }
    }
  }
  // 첫 톡 뒤 두 번째가 안 오면 한 번 톡으로 처리
  if (tapCount == 1 && now - firstTapAt > DOUBLE_TAP_MS) {
    tapCount = 0;
    singleTap();
  }

  // 2) 웹에서 온 명령
  while (Serial.available()) {
    char c = Serial.read();
    if (c == 't') singleTap();
    else if (c == 'd') doubleTap();
    else if (c == '?') { sendState(); sendPomo(); }
    else if (c == 'p') { pomoDemo = false; startPhase(1); }
    else if (c == 'q') { pomoDemo = true;  startPhase(1); }
    else if (c == 'x') stopPomo();
  }

  // 3) 뽀모도로 시간 재기
  if (pomo && !cue) {
    if (now - lastTick >= 1000) { lastTick += 1000; sendPomo(); }
    if (now - phaseStart >= phaseLen) {
      cue = true;
      cueStart = now;
      Serial.println(pomo == 1 ? "E,FOCUS_END" : "E,BREAK_END");
    }
  }
  if (cue && now - cueStart >= CUE_MS) {
    cue = false;
    startPhase(pomo == 1 ? 2 : 1);      // 집중 -> 휴식 -> 집중 ...
  }

  // 4) 페이드 진행
  float t = (now - fadeStart) / (float)fadeDur;
  if (t > 1) t = 1;
  float e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) * (-2 * t + 2) / 2;   // ease-in-out
  pwmNow = pwmFrom + (pwmTo - pwmFrom) * e;
  float out = pwmNow;
  if (cue) {                            // 숨쉬기: 밝기가 30%까지 내려갔다 돌아옴
    float ph = ((now - cueStart) % 1000) / 1000.0;
    out *= 0.3 + 0.7 * (0.5 + 0.5 * cos(2 * PI * ph));
  }
  analogWrite(LED_PIN, (int)(out + 0.5));
}
