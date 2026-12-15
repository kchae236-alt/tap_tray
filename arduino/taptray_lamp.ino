/*
  탭트레이 램프 - 최종 코드
  - 터치센서 TTP223 SIG -> D2  (VCC 5V, GND)
  - LED 스트립: D9 -> 1kΩ -> NPN 트랜지스터 베이스, 컬렉터 -> 스트립 (-), 스트립 (+) -> 5V, 이미터 -> GND
  동작
  - 꺼진 상태에서 톡: 100%로 켜짐
  - 켜진 상태에서 톡: 100 -> 70 -> 40 -> 15 -> 100 ... 순서로 밝기 변경
  - 길게 누름(0.6초 이상): 누르고 있는 동안 빛이 천천히 줄어듦 (초당 30%, 최저 5%)
    꺼진 상태에서 길게 누르면 켜짐
  - 톡톡(0.35초 안에 두 번): 천천히 꺼짐
  웹사이트 연동 (시리얼 9600)
  - 보냄: "S,<켜짐 0/1>,<밝기 %>"  상태가 바뀔 때마다 (길게 누르는 동안 0.1초마다)
          "E,TAP" / "E,DOUBLE" / "E,HOLD" 터치 순간
  - 받음: 't' 톡, 'd' 톡톡, 'h' 길게 누르기 시작, 'u' 길게 누르기 끝, '?' 현재 상태 다시 보내기
*/

const uint8_t TOUCH_PIN = 2;
const uint8_t LED_PIN   = 9;

const uint8_t LEVELS[]   = {100, 70, 40, 15};   // 밝기 단계 (%)
const uint8_t LEVEL_COUNT = 4;

const unsigned long DEBOUNCE_MS   = 30;    // 이보다 짧은 신호는 무시
const unsigned long DOUBLE_TAP_MS = 350;   // 두 번째 톡을 기다리는 시간
const unsigned long HOLD_MS       = 600;   // 이만큼 누르고 있으면 길게 누름
const float         HOLD_RATE     = 30.0;  // 길게 누르는 동안 초당 줄어드는 밝기 (%)
const float         HOLD_MIN      = 5.0;   // 길게 눌러 내려갈 수 있는 가장 낮은 밝기 (%)
// 웹 화면의 전환 시간과 같은 값 (웹 CSS --dur-on / --dur-step / --dur-off)
const unsigned long FADE_ON_MS   = 400;
const unsigned long FADE_STEP_MS = 300;
const unsigned long FADE_OFF_MS  = 800;

bool  isOn = false;
float pct  = 0;          // 지금 밝기 (%)

// 페이드
float   pwmNow = 0, pwmFrom = 0, pwmTo = 0;
unsigned long fadeStart = 0, fadeDur = 1;

// 터치
bool    rawLast = false, stable = false;
unsigned long rawChangedAt = 0, pressAt = 0;
uint8_t tapCount = 0;
unsigned long firstTapAt = 0;
bool    pressUsed = false;   // 이번 누름이 이미 길게 누름이나 톡톡으로 쓰였는지

// 길게 누르기
bool    holding = false;
unsigned long holdLastAt = 0, holdSentAt = 0;

float pctToPwm(float p) {
  // 사람 눈에 고르게 보이도록 감마 2.0 적용
  float x = p / 100.0;
  return 255.0 * x * x;
}

void fadeTo(float p, unsigned long dur) {
  pwmFrom = pwmNow;
  pwmTo = pctToPwm(p);
  fadeStart = millis();
  fadeDur = dur;
}

void sendState() {
  Serial.print("S,");
  Serial.print(isOn ? 1 : 0);
  Serial.print(",");
  Serial.println(isOn ? (int)(pct + 0.5) : 0);
}

// 지금 밝기보다 낮은 다음 단계, 없으면 100%
float nextLevel() {
  for (uint8_t i = 0; i < LEVEL_COUNT; i++) {
    if (LEVELS[i] < pct - 0.5) return LEVELS[i];
  }
  return LEVELS[0];
}

void singleTap() {
  Serial.println("E,TAP");
  if (!isOn) {
    isOn = true;
    pct = LEVELS[0];
    fadeTo(pct, FADE_ON_MS);
  } else {
    pct = nextLevel();
    fadeTo(pct, FADE_STEP_MS);
  }
  sendState();
}

void doubleTap() {
  Serial.println("E,DOUBLE");
  holding = false;
  if (isOn) {
    isOn = false;
    pct = 0;
    fadeTo(0, FADE_OFF_MS);
  }
  sendState();
}

void startHold() {
  if (!isOn) { singleTap(); return; }   // 꺼져 있으면 켜기만 함
  Serial.println("E,HOLD");
  holding = true;
  holdLastAt = millis();
}

void endHold() {
  if (!holding) return;
  holding = false;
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
      pressAt = now;
      pressUsed = false;
      if (tapCount == 0) firstTapAt = now;
      tapCount++;
      if (tapCount >= 2) { doubleTap(); tapCount = 0; pressUsed = true; }
    } else {                            // 손을 뗀 순간
      endHold();
    }
  }
  // 누른 채로 0.6초가 지나면 길게 누름
  if (stable && !pressUsed && tapCount == 1 && now - pressAt >= HOLD_MS) {
    tapCount = 0;
    pressUsed = true;
    startHold();
  }
  // 손을 뗐고 두 번째 톡이 안 오면 한 번 톡으로 처리
  if (tapCount == 1 && !stable && now - firstTapAt > DOUBLE_TAP_MS) {
    tapCount = 0;
    singleTap();
  }

  // 2) 웹에서 온 명령
  while (Serial.available()) {
    char c = Serial.read();
    if (c == 't') singleTap();
    else if (c == 'd') doubleTap();
    else if (c == 'h') startHold();
    else if (c == 'u') endHold();
    else if (c == '?') sendState();
  }

  // 3) 길게 누르는 동안 천천히 어둡게
  if (holding && isOn) {
    pct -= HOLD_RATE * (now - holdLastAt) / 1000.0;
    holdLastAt = now;
    if (pct < HOLD_MIN) pct = HOLD_MIN;
    pwmFrom = pwmTo = pctToPwm(pct);
    if (now - holdSentAt >= 100) { holdSentAt = now; sendState(); }
  }

  // 4) 페이드 진행
  float t = (now - fadeStart) / (float)fadeDur;
  if (t > 1) t = 1;
  float e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) * (-2 * t + 2) / 2;   // ease-in-out
  pwmNow = pwmFrom + (pwmTo - pwmFrom) * e;
  analogWrite(LED_PIN, (int)(pwmNow + 0.5));
}
