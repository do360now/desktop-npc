# S29 probe: a Linux .deb to try (not a release)

Built 2026-12-13 by the coordinator on cmc's Linux machine `workstation`, from `roadmap` @ `35328f0`,
in a throwaway clone. The Linux build config was passed in a separate file, so nothing in the repo changed.
The S29 plan (draft, in review) is in the hub room `ai-01-roadmap`, #7657, with the build findings in #7658.

- File: `~/builds/ai-01/Ai-01-0.10.1-linux-amd64.deb` on `workstation` (user `cmc`), 116 MB
- sha256: `7bc53dc73d57e8c694c11920c9ad7089c2f38cd3401e52bfaf9d077b078ba482` (also in
  `Ai-01-0.10.1-linux-amd64.deb.sha256` next to it)

On the other Ubuntu machine:

    scp cmc@workstation:builds/ai-01/Ai-01-0.10.1-linux-amd64.deb* .
    sha256sum -c Ai-01-0.10.1-linux-amd64.deb.sha256
    sudo apt install ./Ai-01-0.10.1-linux-amd64.deb
    ai-01            # or Ai-01 from the app menu
    sudo apt remove ai-01

What it is: 0.10.1 code with a Linux build target, and none of S29's fixes. Expect Ai-01
not to be clickable (click-through) and maybe not to stay on top in a Wayland session.
Write down what you see, in a Wayland session and in Xorg if you can: it tells S29
what really breaks. The maintainer field is a placeholder.
