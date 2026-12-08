/*
 * 유니비 단톡방 공지 봇 — MessengerBot R(레거시 API)용 스크립트
 *
 * 하는 일
 *  1) POLL_MINUTES마다 유니비 서버에 새 공고가 있는지 묻고, 있으면 ROOMS에 공지한다.
 *  2) 매일 DIGEST_HOUR시에 마감 임박 공모전을 한 번 올린다.
 *  3) 방에 '!'로 시작하는 글(!마감, !새공고, !검색 …)이 오면 서버가 만든 답을 올린다.
 *
 * 무엇을 어떻게 알릴지는 모두 서버(/api/bot/*)가 정한다. 문구를 바꿔도 이 파일은 그대로 둔다.
 *
 * 주의: 카카오톡은 방에서 메시지를 한 번이라도 받아야 그 방에 먼저 글을 보낼 수 있다.
 *       봇을 켠 뒤 각 방에서 아무 글이나(예: !도움말) 한 번 올려 주세요.
 */

/* ───────── 설정 ───────── */
var SITE = "https://contest-radar-tau.vercel.app"; // 유니비 주소(끝의 / 없이)
var ROOMS = ["공모전 알림방"];                       // 공지를 올릴 단톡방 이름(카톡에 보이는 그대로)
var POLL_MINUTES = 10;                               // 새 공고 확인 간격(분)
var DIGEST_HOUR = 9;                                 // 마감 임박 요약을 올릴 시각(0~23, 한국 시간). -1이면 끔
var DIGEST_LIMIT = 5;                                // 요약에 넣을 공고 수
var STATE_FILE = "/sdcard/msgbot/unibee-state.json";

/* ───────── 도우미 ───────── */
function fetchJson(path) {
  var body = org.jsoup.Jsoup.connect(SITE + path)
    .ignoreContentType(true).ignoreHttpErrors(true)
    .userAgent("unibee-kakao-bot").timeout(15000)
    .execute().body();
  return JSON.parse(body);
}

function loadState() {
  try {
    var text = FileStream.read(STATE_FILE);
    if (text) return JSON.parse(text);
  } catch (e) {}
  return { cursor: null, digestDay: null };
}

function saveState(state) {
  try { FileStream.write(STATE_FILE, JSON.stringify(state)); } catch (e) { Log.e("unibee: 상태 저장 실패 " + e); }
}

function koreaNow() {
  var zone = java.time.ZoneId.of("Asia/Seoul");
  return java.time.ZonedDateTime.now(zone);
}

function broadcast(message) {
  for (var i = 0; i < ROOMS.length; i++) {
    var sent = Api.replyRoom(ROOMS[i], message);
    if (!sent) Log.e("unibee: '" + ROOMS[i] + "' 방에 보내지 못했어요. 그 방에서 글을 한 번 받아야 보낼 수 있어요.");
    java.lang.Thread.sleep(1500); // 연달아 보내지 않도록 잠깐 쉰다.
  }
}

/* ───────── 주기 작업 ───────── */
function tick() {
  var state = loadState();

  // 1) 새 공고 공지
  try {
    var updates = fetchJson("/api/bot/updates" + (state.cursor ? "?after=" + encodeURIComponent(state.cursor) : ""));
    if (updates.ok) {
      if (updates.message) broadcast(updates.message);
      state.cursor = updates.cursor;
    }
  } catch (e) { Log.e("unibee: 새 공고 확인 실패 " + e); }

  // 2) 하루 한 번 마감 임박 요약
  try {
    var now = koreaNow();
    var today = now.toLocalDate().toString();
    if (DIGEST_HOUR >= 0 && now.getHour() >= DIGEST_HOUR && state.digestDay !== today) {
      var feed = fetchJson("/api/bot/feed?limit=" + DIGEST_LIMIT);
      if (feed.ok && feed.items.length) broadcast(feed.message);
      state.digestDay = today;
    }
  } catch (e) { Log.e("unibee: 요약 실패 " + e); }

  saveState(state);
}

/*
 * 스크립트를 다시 컴파일해도 예전 반복 작업이 겹쳐 돌지 않도록 세대 번호를 둔다.
 * 새 세대가 시작되면 이전 스레드는 스스로 멈춘다.
 */
var GENERATION = String(java.lang.System.currentTimeMillis());
java.lang.System.setProperty("unibee.generation", GENERATION);
new java.lang.Thread(new java.lang.Runnable({
  run: function () {
    while (java.lang.System.getProperty("unibee.generation") == GENERATION) {
      try { tick(); } catch (e) { Log.e("unibee: " + e); }
      java.lang.Thread.sleep(POLL_MINUTES * 60 * 1000);
    }
  },
})).start();

/* ───────── 방 명령어 ───────── */
function response(room, msg, sender, isGroupChat, replier, imageDB, packageName) {
  if (ROOMS.indexOf(room) < 0 || !msg || msg.charAt(0) !== "!") return;
  try {
    var result = fetchJson("/api/bot/command?text=" + encodeURIComponent(msg.slice(0, 200)));
    if (result.ok && result.reply) replier.reply(result.reply);
  } catch (e) {
    Log.e("unibee: 명령 처리 실패 " + e);
  }
}
