"""What the assistant does when Google's Gemini service is overloaded.

    python -m unittest discover -s chatbot/tests

Google is faked at httpx's transport, so the real client and endpoint run. No key, no network.
"""
import json
import logging
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

# Set before config is imported: a dummy key, and a rate-limit file that is not the real one.
os.environ.update(
    GEMINI_API_KEY="dummy", GEMINI_MODEL="main-model", GEMINI_BACKUP_MODEL="backup-model",
    RATE_PER_MINUTE="1000", RATE_PER_DAY="1000",
    RATE_STATE_PATH=str(Path(tempfile.mkdtemp()) / "rate_state.json"),
)
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import httpx
from fastapi.testclient import TestClient

import server

RealAsyncClient = httpx.AsyncClient
TIMEOUT = httpx.ReadTimeout("no answer")


def says(text):
    return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": text}]}}]})


def calls_tool():
    call = {"functionCall": {"name": "query_holdings", "args": {"limit": 1}}}
    return httpx.Response(200, json={"candidates": [{"content": {"parts": [call]}}]})


def fails(status):
    return httpx.Response(status, json={"error": {"status": "FAKE"}})


class Overload(unittest.TestCase):
    def ask(self, **answers):
        """Ask one question. `main` and `backup` list what each model answers, in order."""
        self.calls = []      # (model, contents) for every request Google receives
        queues = {"main-model": list(answers.get("main", [])), "backup-model": list(answers.get("backup", []))}

        def google(request):
            model = request.url.path.split("/")[-1].split(":")[0]
            self.calls.append((model, json.loads(request.content)["contents"]))
            answer = queues[model].pop(0)
            if isinstance(answer, Exception):
                raise answer
            return answer

        client = lambda **kw: RealAsyncClient(transport=httpx.MockTransport(google))
        with mock.patch("httpx.AsyncClient", client), mock.patch("asyncio.sleep", mock.AsyncMock()) as self.sleep:
            return TestClient(server.app).post("/api/chat", json={"message": "Biggest position?"})

    def models(self):
        return [model for model, _ in self.calls]

    def setUp(self):
        logging.disable(logging.CRITICAL)
        self.addCleanup(logging.disable, logging.NOTSET)

    def test_a_brief_overload_is_retried_on_the_same_model(self):
        r = self.ask(main=[fails(503), says("NVIDIA")])
        self.assertEqual((r.status_code, r.json().get("reply")), (200, "NVIDIA"))
        self.assertEqual(self.models(), ["main-model", "main-model"])
        self.sleep.assert_any_await(1)

    def test_a_lasting_overload_goes_to_the_backup(self):
        for status in (500, 502, 503, 504):
            with self.subTest(status=status):
                r = self.ask(main=[fails(status), fails(status)], backup=[says("NVIDIA")])
                self.assertEqual((r.status_code, r.json().get("reply")), (200, "NVIDIA"))
                self.assertEqual(self.models(), ["main-model", "main-model", "backup-model"])

    def test_a_timeout_goes_straight_to_the_backup(self):
        # It has already cost the visitor GEMINI_TIMEOUT seconds, so it is not worth waiting out twice.
        r = self.ask(main=[TIMEOUT], backup=[says("NVIDIA")])
        self.assertEqual((r.status_code, r.json().get("reply")), (200, "NVIDIA"))
        self.assertEqual(self.models(), ["main-model", "backup-model"])

    def test_the_backup_starts_the_question_over(self):
        # The main model's tool call carries its own signature, which is not the backup's to continue.
        r = self.ask(main=[calls_tool(), fails(503), fails(503)], backup=[calls_tool(), says("NVIDIA")])
        self.assertEqual((r.status_code, r.json().get("reply")), (200, "NVIDIA"))
        first_to_backup = next(contents for model, contents in self.calls if model == "backup-model")
        self.assertEqual(first_to_backup, [{"role": "user", "parts": [{"text": "Biggest position?"}]}])

    def test_when_both_are_overloaded_the_visitor_is_told_to_try_again(self):
        r = self.ask(main=[fails(503), fails(503)], backup=[fails(503), fails(503)])
        self.assertEqual(r.status_code, 503)
        self.assertIn("busy", r.json()["error"])
        self.assertIn("try again", r.json()["error"])

    def test_our_own_mistakes_are_not_retried(self):
        for status in (400, 401, 403, 404, 429):
            with self.subTest(status=status):
                self.ask(main=[fails(status)])
                self.assertEqual(self.models(), ["main-model"])


if __name__ == "__main__":
    unittest.main()
