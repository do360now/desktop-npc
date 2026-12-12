// Ai-01's ears on macOS: Apple's speech recogniser on the default microphone.
// Prints "#ready" once listening, then one line per phrase (a phrase ends after
// a short silence). Built by scripts/build-mac-helper.js into build/ai01-listen.
import AVFoundation
import Foundation
import Speech

setvbuf(stdout, nil, _IOLBF, 0)

let silence: TimeInterval = 1.2
let engine = AVAudioEngine()
var recognizer: SFSpeechRecognizer?
var request: SFSpeechAudioBufferRecognitionRequest?
var task: SFSpeechRecognitionTask?
var heard = ""
var endOfPhrase: Timer?

func fail(_ code: String) -> Never {
    print(code)
    exit(1)
}

// Start (or restart) one recognition pass; each pass yields one phrase.
func listen() {
    task?.cancel()
    heard = ""
    let pass = SFSpeechAudioBufferRecognitionRequest()
    pass.shouldReportPartialResults = true
    if recognizer?.supportsOnDeviceRecognition == true {
        pass.requiresOnDeviceRecognition = true
    }
    request = pass
    task = recognizer?.recognitionTask(with: pass) { result, error in
        DispatchQueue.main.async {
            guard pass === request else { return } // a late callback from a finished pass
            if let result = result {
                heard = result.bestTranscription.formattedString
                endOfPhrase?.invalidate()
                endOfPhrase = Timer.scheduledTimer(withTimeInterval: silence, repeats: false) { _ in
                    if !heard.isEmpty { print(heard) }
                    listen()
                }
            } else if error != nil {
                // nothing recognised in this pass (silence, noise): begin another
                endOfPhrase?.invalidate()
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
                    if pass === request { listen() }
                }
            }
        }
    }
}

func start() {
    guard let found = SFSpeechRecognizer(locale: Locale(identifier: "en-US")), found.isAvailable else {
        fail("#unavailable")
    }
    recognizer = found
    let input = engine.inputNode
    input.installTap(onBus: 0, bufferSize: 1024, format: input.outputFormat(forBus: 0)) { buffer, _ in
        request?.append(buffer)
    }
    engine.prepare()
    do {
        try engine.start()
    } catch {
        fail("#nomicrophone")
    }
    print("#ready")
    listen()
}

SFSpeechRecognizer.requestAuthorization { status in
    DispatchQueue.main.async {
        if status == .authorized { start() } else { fail("#denied") }
    }
}
RunLoop.main.run()
