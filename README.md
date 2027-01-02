# SoundDesk

A Windows desktop app for recording office audio: your microphone, and the computer's sound from Zoom or other meetings.

## Features

- Record the microphone and system audio, separately or at the same time
- Capture system audio without a screen-share dialog
- Live waveform and level meter, with pause and resume
- Schedule recordings by office hours and days
- Runs in the system tray, with an option to start with Windows
- Saves recordings to `Documents\SoundDesk`, with separate `Mic` and `Zoom` folders
- Choice of 96, 192 or 320 kbps

## Recording settings
In the app you can choose the audio format, switch noise suppression, echo cancellation and auto gain control on or off, split long recordings every hour, and turn notifications off. Your choices are saved for next time.

## Tests
`npm test` checks that changing a setting reaches the recorder, including after a restart.

## Run from source

You need Node.js.

```bash
npm install
npm start
```

## Built with

Electron · JavaScript · HTML · CSS · Web Audio and MediaRecorder APIs · IndexedDB

## Recording responsibly

Many places require you to tell people, or get their consent, before recording a conversation. Check the rules that apply to you before using SoundDesk.
