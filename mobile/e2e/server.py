# like a host that ignores Range: always sends the whole file from the start
import http.server,sys
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a,**k): super().__init__(*a,directory=sys.argv[1],**k)
    def log_message(s,*a): pass
    def end_headers(s): s.send_header('Access-Control-Allow-Origin','*'); super().end_headers()
http.server.ThreadingHTTPServer(('0.0.0.0',int(sys.argv[2])),H).serve_forever()
