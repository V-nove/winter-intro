@echo off
cd /d "%~dp0..\.."
echo Starting local Breeze TTS relay on 127.0.0.1:3910...
start "WINTER TTS relay" /min "voice\.venv\Scripts\python.exe" -X utf8 "winter-intro\tts-relay\relay.py"
echo Starting public tunnel for the voice service...
start "WINTER TTS tunnel" /min powershell -NoProfile -Command "ssh -T -o StrictHostKeyChecking=no -o ServerAliveInterval=30 -R 80:127.0.0.1:3910 nokey@localhost.run"
echo Voice relay is up. Keep this machine awake while visitors are listening.
