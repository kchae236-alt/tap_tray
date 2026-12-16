/*
  탭트레이 램프 - 최종 코드
  - 터치센서 TTP223 SIG -> D2  (VCC 5V, GND)
  - LED 스트립: D9 -> 1kΩ -> NPN 트랜지스터 베이스, 컬렉터 -> 스트립 (-), 스트립 (+) -> 5V, 이미터 -> GND
  동작
  - 꺼진 상태에서 톡: 100%로 켜짐
  - 켜진 상태에서 톡: 100 -> 70 -> 40 -> 15 -> 100 ... 순서로 밝기 변경
  - 톡톡(0.35초 안에 두 번): 켜져 있으면 천천히 꺼짐, 꺼져 있으면 100%로 켜짐
  웹사이트 연동 (시리얼 9600)
  - 보냄: "S,<켜짐 0/1>,<밝기 %>"  상태가 바뀔 때마다, "E,TAP" / "E,DOUBLE" 터치 순간
  - 받음: 't' 톡, 'd' 톡톡, '?' 현재 상태 다시 보내기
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

bool    isOn = false;
uint8_t levelIndex = 0;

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
    else if (c == '?') sendState();
  }

  // 3) 페이드 진행
  float t = (now - fadeStart) / (float)fadeDur;
  if (t > 1) t = 1;
  float e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) * (-2 * t + 2) / 2;   // ease-in-out
  pwmNow = pwmFrom + (pwmTo - pwmFrom) * e;
  analogWrite(LED_PIN, (int)(pwmNow + 0.5));
}
