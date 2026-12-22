"""Exercise named tunnel configuration without opening a network connection."""
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

if __package__:
    from .share import ingress, settings
else:
    from share import ingress, settings


class SharingTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory(prefix="Shero test ")
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name)
        self.host = self.home / "team-hostname.txt"
        self.host.write_text("team.example.com\n")
        self.credentials = self.home / "team-tunnel.json"
        self.id_value = str(uuid4())
        self.credentials.write_text(json.dumps({"TunnelID": self.id_value, "TunnelSecret": "unused"}))
        self.credentials.chmod(0o600)

    def test_credential_is_private_and_required(self):
        self.credentials.chmod(0o644)
        with self.assertRaises(ValueError):
            settings(self.home)
        self.credentials.unlink()
        with self.assertRaises(FileNotFoundError):
            settings(self.home)

    def test_only_a_single_fixed_hostname_is_allowed(self):
        for invalid in ("", "localhost", "127.0.0.1", "*.example.org", "https://team.example.com",
                        "team.example.org:3211", "team.example.org/evil", "team.example.org\nextra"):
            with self.subTest(host=invalid), self.assertRaises(ValueError):
                self.host.write_text(invalid)
                settings(self.home)

    def test_public_traffic_only_reaches_team_listener(self):
        values = settings(self.home)
        self.assertEqual(values, ("team.example.com", self.id_value, self.credentials))
        for port in (34565, 45831):
            config = ingress(*values, port)
            self.assertIn(f"tunnel: {self.id_value}\n", config)
            self.assertNotIn("unused", config)
            self.assertEqual(config.split("ingress:\n")[1].splitlines(), [
                "  - hostname: team.example.com",
                f"    service: http://127.0.0.1:{port}",
                "  - service: http_status:404",
            ])
        with self.assertRaises(ValueError):
            ingress(*values, 3211)
