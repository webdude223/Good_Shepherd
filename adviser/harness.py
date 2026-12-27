"""No public port, external network, database password or application tokens."""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from providers import configured

router = configured()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path != "/health":
            return self.send_error(404)
        self.respond(router.health())

    def do_POST(self):
        if self.path not in ("/plan", "/explain"):
            return self.send_error(404)
        try:
            self.connection.settimeout(3)
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 16384:
                raise ValueError()
            request = json.loads(self.rfile.read(size))
            question = request["question"]
            if not isinstance(question, str) or not 0 < len(question.strip()) <= 400:
                raise ValueError()
        except (ValueError, TypeError, KeyError, OSError):
            return self.send_error(400)
        try:
            if self.path == "/plan":
                result = {"topic": router.predict(question), "model": type(router).__name__}
            else:
                facts = request["facts"]
                if not isinstance(facts, str) or len(facts) > 2400:
                    raise ValueError()
                result = {"text": router.explain(question, facts)}
        except Exception:
            return self.send_error(503)
        self.respond(result)

    def respond(self, result):
        data = json.dumps(result).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8070), Handler).serve_forever()
