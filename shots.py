import base64, json, os, socket, struct, subprocess, sys, time, urllib.request

PORT_CDP = 9225
BASE = "http://127.0.0.1:4173/"

def start_chrome():
    prof = "/tmp/chromeprof_mihfaz"
    subprocess.run(["rm", "-rf", prof])
    p = subprocess.Popen(["google-chrome", "--headless=new", "--no-sandbox", "--disable-gpu",
                          f"--remote-debugging-port={PORT_CDP}", f"--user-data-dir={prof}",
                          "--no-first-run", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required",
                          "about:blank"],
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(40):
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{PORT_CDP}/json/version", timeout=1).read()
            return p
        except Exception:
            time.sleep(0.4)
    raise RuntimeError("chrome did not start")

class WS:
    def __init__(self, url):
        rest = url.split("://", 1)[1]
        hostport, path = rest.split("/", 1)
        host, port = hostport.split(":")
        self.s = socket.create_connection((host, int(port)), timeout=30)
        key = base64.b64encode(os.urandom(16)).decode()
        req = (f"GET /{path} HTTP/1.1\r\nHost: {hostport}\r\nUpgrade: websocket\r\n"
               f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n")
        self.s.sendall(req.encode())
        buf = b""
        while b"\r\n\r\n" not in buf:
            buf += self.s.recv(4096)
        self.buf = buf.split(b"\r\n\r\n", 1)[1]
        self.mid = 0

    def send(self, obj):
        payload = json.dumps(obj).encode()
        hdr = bytearray([0x81]); n = len(payload)
        if n < 126: hdr.append(0x80 | n)
        elif n < 65536: hdr.append(0x80 | 126); hdr += struct.pack(">H", n)
        else: hdr.append(0x80 | 127); hdr += struct.pack(">Q", n)
        mask = os.urandom(4); hdr += mask
        self.s.sendall(bytes(hdr) + bytes(b ^ mask[i % 4] for i, b in enumerate(payload)))

    def _recv(self, n):
        while len(self.buf) < n:
            chunk = self.s.recv(1 << 20)
            if not chunk: raise RuntimeError("closed")
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def recv(self):
        while True:
            b0, b1 = self._recv(2)
            op = b0 & 0x0F; n = b1 & 0x7F
            if n == 126: n = struct.unpack(">H", self._recv(2))[0]
            elif n == 127: n = struct.unpack(">Q", self._recv(8))[0]
            data = self._recv(n)
            if op == 1: return json.loads(data.decode())
            if op == 8: raise RuntimeError("ws closed")

    def call(self, method, params=None, timeout=30):
        self.mid += 1; mid = self.mid
        self.send({"id": mid, "method": method, "params": params or {}})
        end = time.time() + timeout
        while time.time() < end:
            m = self.recv()
            if m.get("id") == mid: return m
        raise TimeoutError(method)

DEMO = [
    {"id":"demo1","name":"عبد الرحمن","fromJuz":1,"toJuz":5,
     "suggestion":"اسمع سورة الملك كلها مرتين مع الحصري المعلم، وبعدها احفظ أول ٥ آيات. لو صعبت عليك، كرّر الآية ١٠ مرات وردّدها معاه.",
     "updatedAt":1797300000000,"reciterId":"husary-muallim"},
    {"id":"demo2","name":"مريم","fromJuz":28,"toJuz":30,"suggestion":"","updatedAt":0,"reciterId":"minshawy-teacher"},
    {"id":"demo3","name":"يوسف","fromJuz":1,"toJuz":12,
     "suggestion":"راجع من جزء ١ لـ ٦ كل يوم صفحة، وبعدها نكمل في جزء ١٣.",
     "updatedAt":1797200000000,"reciterId":"husary"},
]

def main():
    chrome = start_chrome()
    try:
        targets = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{PORT_CDP}/json/list").read())
        page = [t for t in targets if t["type"] == "page"][0]
        ws = WS(page["webSocketDebuggerUrl"])
        ws.call("Page.enable")
        ws.call("Runtime.enable")
        ws.call("Emulation.setDeviceMetricsOverride", {"width": 390, "height": 844, "deviceScaleFactor": 2, "mobile": True})

        ws.call("Page.navigate", {"url": BASE}); time.sleep(2.5)
        ws.call("Runtime.evaluate", {"expression":
            "localStorage.setItem('mihfaz.v1', %s)" % json.dumps(json.dumps(DEMO, ensure_ascii=False))})
        ws.call("Page.navigate", {"url": BASE}); time.sleep(2.5)
        shot(ws, "/downloads/mihfaz-home.png")

        ws.call("Page.navigate", {"url": BASE + "#/s/demo1"}); time.sleep(2.5)
        shot(ws, "/downloads/mihfaz-student-top.png")

        ws.call("Runtime.evaluate", {"expression": "window.scrollTo(0, 430)"}); time.sleep(0.6)
        shot(ws, "/downloads/mihfaz-student-sugg.png")

        ws.call("Runtime.evaluate", {"expression": "window.scrollTo(0, document.body.scrollHeight)"}); time.sleep(0.6)
        shot(ws, "/downloads/mihfaz-student-player.png")

        # parent link, built the same way the app builds it
        payload = json.dumps({"n":"عبد الرحمن","f":1,"t":5,"g":DEMO[0]["suggestion"],"r":"husary-muallim"}, ensure_ascii=False)
        code = base64.b64encode(payload.encode()).decode().replace("+","-").replace("/","_").rstrip("=")
        ws.call("Page.navigate", {"url": BASE + "#/p/" + code}); time.sleep(2.5)
        shot(ws, "/downloads/mihfaz-parent.png")

        # audio sanity: does an ayah actually load in the page?
        r = ws.call("Runtime.evaluate", {"expression":
            "(async()=>{const a=new Audio('https://everyayah.com/data/Husary_Muallim_128kbps/001001.mp3');"
            "return await new Promise(res=>{a.onloadedmetadata=()=>res('ok '+a.duration.toFixed(1)+'s');"
            "a.onerror=()=>res('error');setTimeout(()=>res('timeout'),8000);a.load();});})()",
            "awaitPromise": True, "returnByValue": True})
        print("audio check:", r["result"]["result"].get("value"))
    finally:
        chrome.terminate()

def shot(ws, out):
    r = ws.call("Page.captureScreenshot", {"format": "png", "captureBeyondViewport": False})
    open(out, "wb").write(base64.b64decode(r["result"]["data"]))
    print(out, os.path.getsize(out))

main()
