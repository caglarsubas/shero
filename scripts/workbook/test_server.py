"""Exercise the HTTP service against temporary copies of the workbook."""

import gzip
import json
import os
import shutil
import threading
import unittest
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory

if __package__:
    from .server import BOOK, XLSX, Handler, Workbook
else:
    from server import BOOK, XLSX, Handler, Workbook


class ServerTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "source"
        shutil.copy2(BOOK, self.path)
        self.http = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.addCleanup(self.http.server_close)
        self.http.book = Workbook(self.path)
        thread = threading.Thread(target=self.http.serve_forever, args=(0.02,))
        thread.start()
        self.addCleanup(thread.join)
        self.addCleanup(self.http.shutdown)

    def request(self, path="/api/workbook", status=200, method="GET", **headers):
        client = HTTPConnection(*self.http.server_address, timeout=5)
        try:
            client.request(method, path, headers=headers)
            response = client.getresponse()
            body = response.read()
            self.assertEqual(response.status, status)
            return response.headers, body
        finally:
            client.close()

    def test_conditional_refresh_and_download(self):
        headers, data = self.request(Host=f"localhost:{self.http.server_port}")
        self.assertEqual(len(json.loads(data)["sheets"]), 6)
        tag = headers["ETag"]
        self.assertTrue(tag)
        _, body = self.request(status=304, **{"If-None-Match": tag})
        self.assertEqual(body, b"")
        _, compressed = self.request(**{"Accept-Encoding": "gzip"})
        self.assertEqual(gzip.decompress(compressed), data)
        headers, raw = self.request(f"/{BOOK.name}")
        self.assertEqual(headers["Content-Type"], XLSX)
        self.assertEqual(raw, self.path.read_bytes())

    def test_recovery_after_interrupted_save(self):
        headers, original = self.request()
        conditional = {"If-None-Match": headers["ETag"]}
        staged = self.path.rename(self.path.with_name("replacement"))
        with self.assertLogs(level="ERROR"):
            self.request(status=503, **conditional)
            self.path.touch()  # Empty placeholder during a save.
            self.request(status=503, **conditional)
            self.request(f"/{BOOK.name}", status=503)
        saved = json.loads(original)["saved"] + 2000
        os.utime(staged, ns=(saved * 1_000_000,) * 2)
        staged.replace(self.path)
        updated, data = self.request(**conditional)
        self.assertNotEqual(updated["ETag"], headers["ETag"])
        self.assertEqual(json.loads(data)["saved"], saved)

    def test_only_known_paths_and_hosts(self):
        self.request("/resources/docs/BUILD_STATUS.md", status=404)
        self.request(Host="other.invalid", status=403)
        self.request(method="POST", status=501)


if __name__ == "__main__":
    unittest.main()
