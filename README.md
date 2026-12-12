# Ai-01

A little pixel robot that lives on your desktop (Windows and macOS). It stands on the
taskbar or Dock,
walks left and right, jumps, and walks away "into" the monitor and back. An AI model
decides what it does and says. It can talk aloud, listen through the microphone and,
with a vision-capable model, look through the camera.

## Install

**Windows:** run `Ai-01-Setup-<version>.exe`. It is not code-signed, so SmartScreen
will warn on first run (More info > Run anyway).

**macOS:** open `Ai-01-<version>-mac-<arch>.dmg` and drag Ai-01 to Applications.
It is not signed or notarised, so the first time, right-click the app and choose Open.
Ai-01 lives in the menu bar (no Dock icon). The Mac package has to be built on a Mac;
see Build from source.

## Give it a brain

Out of the box Ai-01 looks for [Ollama](https://ollama.com) on this PC and uses
`qwen3:8b` (about 5 GB, fits an 8 GB graphics card):

    ollama pull qwen3:8b

Right-click the tray icon > Brain to switch to any other model Ollama has installed;
bigger GPUs can run bigger models. Brain settings in the same menu adds:

- other local servers that speak the OpenAI API (llama.cpp `llama-server`, LM Studio)
- cloud providers with your own API key: OpenAI, Google Gemini, xAI Grok,
  OpenRouter, Anthropic Claude

Keys are stored encrypted for your Windows account. With a local model nothing
leaves the PC. With a cloud provider, your conversation (and camera frames, if the
camera is on) is sent to that provider, and each decision Ai-01 makes is a paid call;
untick Alive in the tray menu to have it act only when spoken to.

## Using it

| Do this | To |
| --- | --- |
| Ctrl+Alt+N, or click the tray icon (on the Mac: Control+Option+N, or the menu-bar menu) | call Ai-01 or send it away |
| Ctrl+Alt+T | type to it |
| Ctrl+Alt+L | switch the microphone on or off |
| Click Ai-01 | take the controls (click again or Esc to let go) |
| Arrow keys or WASD | walk; Up walks into the screen, Down comes back |
| Space | jump |
| Enter (while in control) | open the text box |
| Drag Ai-01 | pick it up and drop it |

The tray menu also has: Alive (the model decides what it does), Speak aloud,
Listen (microphone), See (camera), Show controls, Start with Windows.

On the Mac the same shortcuts use Control+Option in place of Ctrl+Alt.

Microphone and camera are off until you switch them on. Listening uses Windows'
built-in offline speech recognition (rough) or Apple's speech recognition on the Mac;
macOS asks for permission the first time. The camera only does anything
with a model that can see images.

## Build from source

Needs [Node.js](https://nodejs.org) 20 or later and git.

    git clone https://github.com/do360now/desktop-npc
    cd desktop-npc
    npm install
    npm start          # run it straight from source

To build a package into `dist/`:

    npm run dist       # on Windows: the installer (.exe)
    npm run dist:mac   # on a Mac: the .dmg and .zip

A package can only be built on its own system: the Windows installer on Windows,
the Mac app on a Mac.

### Setting up on a Mac

1. Install Node.js 20 or later.
2. For Listen (microphone), install Apple's command line tools before building:
   `xcode-select --install`. Without them the app still builds, with Listen
   unavailable.
3. Clone, `npm install`, then `npm start` to try it or `npm run dist:mac` to
   build the app.
4. For the default brain, install [Ollama](https://ollama.com) and run
   `ollama pull qwen3:8b`. Any other brain can be chosen in Brain settings.
5. The built app is not signed, so the first time, right-click it and choose Open.

Listen only works in the packaged Mac app, not under `npm start`. macOS asks for
microphone, speech recognition and camera permission the first time each is
switched on.

The Mac version has not been tested yet. If the build or first run fails, the
output it prints is the thing to report.
