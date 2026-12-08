"""Test package: pins the public address before the app modules read it."""
import os

os.environ.setdefault("PUBLIC_URL", "https://xubu.example.test")
